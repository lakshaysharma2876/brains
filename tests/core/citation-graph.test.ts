import { describe, expect, it } from "vitest";
import { activateGraphForCitations, collectActivatedMemoryContext } from "@/lib/core/citation-graph";
import { embedText } from "@/lib/core/embedding";
import { buildSemanticGraph } from "@/lib/core/graph";
import type { KnowledgeChunk, KnowledgeDocument } from "@/lib/core/types";

const documents: KnowledgeDocument[] = [
  {
    id: "doc-launch",
    title: "Launch approval",
    content: "Tony approved the September launch after Krishna confirmed the final budget.",
    sourceType: "email",
    sourceName: "set3.mbox",
    createdAt: "2026-06-10T10:00:00.000Z",
    tags: ["project"],
    metadata: {}
  },
  {
    id: "doc-travel",
    title: "Travel details",
    content: "The Vancouver flight leaves on Monday morning.",
    sourceType: "email",
    sourceName: "set3.mbox",
    createdAt: "2026-06-11T10:00:00.000Z",
    tags: ["travel"],
    metadata: {}
  }
];

const chunks: KnowledgeChunk[] = documents.map((document) => ({
  id: `${document.id}:chunk-0`,
  documentId: document.id,
  text: document.content,
  tokenCount: 12,
  embedding: embedText(document.content).vector
}));

describe("activateGraphForCitations", () => {
  it("highlights the visual node that contains an OpenAI file-search citation", () => {
    const graph = buildSemanticGraph(documents, chunks);
    const result = activateGraphForCitations(
      graph,
      chunks,
      documents,
      [
        {
          documentId: "file-launch",
          chunkId: "file-launch:0",
          title: "set3.mbox",
          sourceName: "set3.mbox",
          score: 0.94,
          excerpt: "Tony approved the September launch after Krishna confirmed the final budget."
        }
      ],
      "What did Tony approve?"
    );

    expect(result.activeNodeIds).toEqual(["node-doc-launch:chunk-0"]);
    expect(result.nodes.find((node) => node.id === "node-doc-launch:chunk-0")?.activation).toBe(0.94);
    expect(result.clusters.some((cluster) => cluster.id === "retrieved")).toBe(false);
    const documentEdge = result.edges.find(
      (edge) => edge.type === "source" && edge.target === "node-doc-launch:chunk-0"
    );
    expect(documentEdge).toBeDefined();
    expect(result.nodes.find((node) => node.id === documentEdge?.source)?.type).toBe("document");
    expect(
      result.edges.some(
        (edge) =>
          edge.type === "source" &&
          edge.target === documentEdge?.source &&
          result.nodes.find((node) => node.id === edge.source)?.type === "source"
      )
    ).toBe(true);

    const context = collectActivatedMemoryContext(result, chunks, documents, result.activeNodeIds);
    expect(context.chunkTexts).toEqual([documents[0].content]);
    expect(context.documentTexts).toEqual([documents[0].content]);
  });

  it("resolves Tong shard citations through their embedded memory provenance", () => {
    const graph = buildSemanticGraph(documents, chunks);
    const excerpt = [
      "Memory-ID: doc-launch",
      "Subject: Launch approval",
      "Date: 2026-06-10T10:00:00.000Z",
      "Source: /exports/set3.mbox",
      "",
      documents[0].content
    ].join("\n");
    const result = activateGraphForCitations(
      graph,
      chunks,
      documents,
      [
        {
          documentId: "file-shard-42",
          chunkId: "file-shard-42:0",
          title: "tong-guan-shard-00042.txt",
          sourceName: "tong-guan-shard-00042.txt",
          score: 0.97,
          excerpt
        }
      ],
      "What did Tony approve?"
    );

    expect(result.activeNodeIds).toEqual(["node-doc-launch:chunk-0"]);
    expect(result.nodes.some((node) => node.metadata.retrievedCitation)).toBe(false);
    expect(result.nodes.find((node) => node.id === result.activeNodeIds[0])?.sourceName).toBe(
      "set3.mbox"
    );
  });

  it("does not force a Memory-ID onto an unrelated projected chunk", () => {
    const graph = buildSemanticGraph(documents, chunks);
    const excerpt = [
      "Memory-ID: doc-launch",
      "Subject: Launch approval",
      "Source: /exports/set3.mbox",
      "",
      "This retrieved passage is outside the projected portion of the long email."
    ].join("\n");
    const result = activateGraphForCitations(
      graph,
      chunks,
      documents,
      [
        {
          documentId: "file-shard-42",
          chunkId: "file-shard-42:7",
          title: "tong-guan-shard-00042.txt",
          sourceName: "tong-guan-shard-00042.txt",
          score: 0.93,
          excerpt
        }
      ],
      "What else was in the launch email?"
    );

    expect(result.activeNodeIds).toHaveLength(1);
    expect(result.activeNodeIds[0]).toMatch(/^citation-/);
    expect(result.activeNodeIds).not.toContain("node-doc-launch:chunk-0");
    expect(result.nodes.find((node) => node.id === result.activeNodeIds[0])?.documentId).toBe(
      "doc-launch"
    );
  });

  it("creates a truthful transient node when the cited memory is outside the visual sample", () => {
    const graph = buildSemanticGraph(documents, chunks, { mode: "knowledge-weave" });
    const memoryBody =
      "A source outside the 3,000-node projection confirms that Maya owns final approval.";
    const excerpt = [
      "Memory-ID: email-outside",
      "Subject: Final approval owner",
      "Source: /exports/set4.mbox",
      "",
      memoryBody
    ].join("\n");
    const result = activateGraphForCitations(
      graph,
      chunks,
      documents,
      [
        {
          documentId: "file-outside",
          chunkId: "file-outside:4",
          title: "tong-guan-shard-00042.txt",
          sourceName: "tong-guan-shard-00042.txt",
          score: 0.88,
          excerpt
        }
      ],
      "Who owns final approval?"
    );

    expect(result.activeNodeIds).toHaveLength(1);
    expect(result.activeNodeIds[0]).toMatch(/^citation-/);
    const transient = result.nodes.find((node) => node.id === result.activeNodeIds[0]);
    expect(transient?.metadata.text).toBe(excerpt);
    expect(transient?.metadata.retrievedCitation).toBe(true);
    expect(transient?.documentId).toBe("email-outside");
    expect(transient?.sourceName).toBe("/exports/set4.mbox");
    expect(result.clusters.find((cluster) => cluster.id === "retrieved")?.nodeIds).toEqual(
      expect.arrayContaining(result.activeNodeIds)
    );
    const documentEdge = result.edges.find(
      (edge) => edge.type === "source" && edge.target === result.activeNodeIds[0]
    );
    const retrievedDocument = result.nodes.find((node) => node.id === documentEdge?.source);
    expect(retrievedDocument?.type).toBe("document");
    expect(retrievedDocument?.label).toBe("Final approval owner");
    const sourceEdge = result.edges.find(
      (edge) => edge.type === "source" && edge.target === retrievedDocument?.id
    );
    expect(result.nodes.find((node) => node.id === sourceEdge?.source)?.sourceName).toBe(
      "/exports/set4.mbox"
    );
    expect(result.nodes.filter((node) => node.activation !== undefined)).toHaveLength(1);

    const context = collectActivatedMemoryContext(result, chunks, documents, result.activeNodeIds);
    expect(context.chunkTexts).toEqual([excerpt]);
    expect(context.documentTexts).toEqual([]);
  });

  it("uses a transient citation when repeated boilerplate makes a visual match ambiguous", () => {
    const boilerplate =
      "This message and any attachments are confidential and intended only for the named recipient. Please delete it if received in error.";
    const ambiguousDocuments: KnowledgeDocument[] = [
      {
        ...documents[0],
        id: "doc-a",
        title: "Approval A",
        content: `${boilerplate} Maya owns approval.`
      },
      {
        ...documents[0],
        id: "doc-b",
        title: "Approval B",
        content: `${boilerplate} Rowan owns approval.`
      }
    ];
    const ambiguousChunks: KnowledgeChunk[] = ambiguousDocuments.map((document) => ({
      id: `${document.id}:chunk-0`,
      documentId: document.id,
      text: document.content,
      tokenCount: 24,
      embedding: embedText(document.content).vector
    }));
    const graph = buildSemanticGraph(ambiguousDocuments, ambiguousChunks);

    const result = activateGraphForCitations(
      graph,
      ambiguousChunks,
      ambiguousDocuments,
      [
        {
          documentId: "file-outside",
          chunkId: "file-outside:0",
          title: "set3.mbox",
          sourceName: "set3.mbox",
          score: 0.91,
          excerpt: boilerplate
        }
      ],
      "Who owns approval?"
    );

    expect(result.activeNodeIds).toHaveLength(1);
    expect(result.activeNodeIds[0]).toMatch(/^citation-/);
    expect(result.nodes.find((node) => node.id === result.activeNodeIds[0])?.metadata.text).toBe(
      boilerplate
    );
  });

  it("deduplicates repeated file-search results before creating nodes and query edges", () => {
    const graph = buildSemanticGraph(documents, chunks, { mode: "knowledge-weave" });
    const excerpt = "A memory outside the visual sample confirms that Maya owns final approval.";
    const duplicate = {
      documentId: "file-outside",
      chunkId: "file-outside:0",
      title: "outside.jsonl",
      sourceName: "outside.jsonl",
      score: 0.82,
      excerpt
    };
    const result = activateGraphForCitations(
      graph,
      chunks,
      documents,
      [duplicate, { ...duplicate, score: 0.96 }],
      "Who owns final approval?"
    );

    expect(result.activeNodeIds).toHaveLength(1);
    expect(new Set(result.activeNodeIds).size).toBe(1);
    expect(result.nodes.filter((node) => node.metadata.retrievedCitation)).toHaveLength(1);
    expect(result.edges.filter((edge) => edge.type === "query")).toHaveLength(1);
    expect(result.clusters.find((cluster) => cluster.id === "retrieved")?.nodeIds).toHaveLength(3);
    expect(result.nodes.find((node) => node.id === result.activeNodeIds[0])?.activation).toBe(0.96);
  });
});
