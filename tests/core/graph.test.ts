import { describe, expect, it } from "vitest";
import { embedText } from "@/lib/core/embedding";
import { buildSemanticGraph, activateGraphForQuery } from "@/lib/core/graph";
import type { KnowledgeChunk, KnowledgeDocument } from "@/lib/core/types";

const documents: KnowledgeDocument[] = [
  {
    id: "doc-alpha",
    title: "Alpha Project Kickoff",
    content: "Client approved project scope and action items.",
    sourceType: "email",
    sourceName: "set3.mbox",
    createdAt: "2024-01-13T18:00:00.000Z",
    tags: ["project", "client"],
    metadata: {}
  },
  {
    id: "doc-legal",
    title: "MSA Legal Review",
    content: "Legal team reviewed contract terms and privacy obligations.",
    sourceType: "email",
    sourceName: "set3.mbox",
    createdAt: "2024-01-14T18:00:00.000Z",
    tags: ["legal"],
    metadata: {}
  },
  {
    id: "doc-travel",
    title: "Vancouver Travel",
    content: "Flight booking and hotel details.",
    sourceType: "email",
    sourceName: "set3.mbox",
    createdAt: "2024-01-15T18:00:00.000Z",
    tags: ["travel"],
    metadata: {}
  }
];

const chunks: KnowledgeChunk[] = documents.map((document) => ({
  id: `${document.id}:chunk-0`,
  documentId: document.id,
  text: document.content,
  tokenCount: 8,
  embedding: embedText(document.content).vector
}));

describe("semantic graph", () => {
  it("creates stable nodes, clusters, and weighted similarity edges", () => {
    const graph = buildSemanticGraph(documents, chunks);

    expect(graph.nodes).toHaveLength(3);
    expect(graph.clusters.length).toBeGreaterThanOrEqual(2);
    expect(graph.edges.length).toBeGreaterThan(0);
    expect(graph.nodes[0]).toHaveProperty("x");
    expect(graph.nodes[0]).toHaveProperty("z");
    expect(graph.edges.every((edge) => edge.weight >= 0 && edge.weight <= 1)).toBe(true);
  });

  it("adds query activation scores without mutating the base graph", () => {
    const graph = buildSemanticGraph(documents, chunks);
    const activated = activateGraphForQuery(graph, chunks, "project action items", 2);

    expect(activated.queryNode.label).toBe("project action items");
    expect(activated.activeNodeIds).toHaveLength(2);
    expect(activated.nodes.find((node) => node.id === graph.nodes[0].id)?.activation).toBeDefined();
    expect(graph.nodes.every((node) => node.activation === undefined)).toBe(true);
  });

  it("connects sources, documents, chunks, and similarity links in knowledge-weave mode", () => {
    const graph = buildSemanticGraph(documents, chunks, { mode: "knowledge-weave" });

    expect(graph.nodes.filter((node) => node.type === "source")).toHaveLength(1);
    expect(graph.nodes.filter((node) => node.type === "document")).toHaveLength(documents.length);
    expect(graph.nodes.filter((node) => node.type === "chunk")).toHaveLength(chunks.length);
    expect(graph.edges.some((edge) => edge.type === "source" && edge.source.startsWith("source-") && edge.target.startsWith("document-"))).toBe(true);
    expect(graph.edges.some((edge) => edge.type === "source" && edge.source.startsWith("document-") && edge.target.startsWith("node-"))).toBe(true);
    expect(graph.edges.some((edge) => edge.type === "similarity")).toBe(true);
  });
});
