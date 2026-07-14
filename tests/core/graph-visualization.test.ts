import { describe, expect, it } from "vitest";
import {
  buildRetrievalFocus,
  createGraphNodeFallbackDetail,
  filterGraphWithSourceTrail,
  layoutKnowledgeGraph,
  resolveGraphPresentation,
  shouldApplyBrainQueryResponse,
  shouldApplyKnowledgeGraphResponse,
  selectRenderableNodes
} from "../../components/brain/graph-visualization";

const graph = {
  nodes: [
    { id: "source", type: "source", clusterId: "sources", importance: 100, activation: undefined },
    { id: "doc-a", type: "document", clusterId: "cluster-a", importance: 80, activation: undefined },
    { id: "chunk-a", type: "chunk", clusterId: "cluster-a", importance: 60, activation: 0.93 },
    { id: "doc-b", type: "document", clusterId: "cluster-b", importance: 70, activation: undefined },
    { id: "chunk-b", type: "chunk", clusterId: "cluster-b", importance: 50, activation: undefined }
  ],
  edges: [
    { id: "source-doc-a", source: "source", target: "doc-a", type: "source" },
    { id: "doc-a-chunk-a", source: "doc-a", target: "chunk-a", type: "source" },
    { id: "source-doc-b", source: "source", target: "doc-b", type: "source" },
    { id: "doc-b-chunk-b", source: "doc-b", target: "chunk-b", type: "source" },
    { id: "chunk-link", source: "chunk-a", target: "chunk-b", type: "similarity" },
    { id: "query-link", source: "query", target: "chunk-a", type: "query" }
  ],
  clusters: [],
  updatedAt: "2026-07-11T00:00:00.000Z",
  queryNode: { id: "query", type: "query", importance: 1, activation: 1 },
  activeNodeIds: ["chunk-a"]
} as any;

describe("buildRetrievalFocus", () => {
  it("keeps retrieved memories and their complete source trail while excluding unrelated branches", () => {
    const focus = buildRetrievalFocus(graph, ["chunk-a"]);

    expect([...focus.primaryNodeIds]).toEqual(["chunk-a"]);
    expect(focus.focusNodeIds).toEqual(new Set(["chunk-a", "doc-a", "source", "query"]));
    expect(focus.focusEdgeIds).toEqual(new Set(["source-doc-a", "doc-a-chunk-a", "query-link"]));
    expect(focus.focusNodeIds.has("doc-b")).toBe(false);
    expect(focus.focusEdgeIds.has("chunk-link")).toBe(false);
  });
});

describe("filterGraphWithSourceTrail", () => {
  it("preserves source ancestors when a memory cluster is selected", () => {
    const filtered = filterGraphWithSourceTrail(graph, "cluster-a");

    expect(filtered?.nodes.map((node: any) => node.id)).toEqual(["source", "doc-a", "chunk-a"]);
    expect(filtered?.edges.map((edge: any) => edge.id)).toEqual([
      "source-doc-a",
      "doc-a-chunk-a",
      "query-link"
    ]);
  });
});

describe("resolveGraphPresentation", () => {
  it("keeps the memory map visible until an extracted knowledge graph actually exists", () => {
    expect(resolveGraphPresentation("knowledge-graph-workflow", false)).toBe("memory-map");
    expect(resolveGraphPresentation("knowledge-graph-workflow", true)).toBe("knowledge-graph");
    expect(resolveGraphPresentation("fluid-light", true)).toBe("memory-map");
  });
});

describe("shouldApplyKnowledgeGraphResponse", () => {
  it("rejects a late extracted graph after the visualization mode changes", () => {
    expect(
      shouldApplyKnowledgeGraphResponse(
        "knowledge-graph-workflow",
        4,
        "knowledge-graph-workflow",
        4
      )
    ).toBe(true);
    expect(
      shouldApplyKnowledgeGraphResponse("knowledge-graph-workflow", 4, "fluid-light", 5)
    ).toBe(false);
    expect(
      shouldApplyKnowledgeGraphResponse(
        "knowledge-graph-workflow",
        4,
        "knowledge-graph-workflow",
        6
      )
    ).toBe(false);
  });
});

describe("shouldApplyBrainQueryResponse", () => {
  it("rejects an in-flight query after a new chat or history load changes the request version", () => {
    expect(shouldApplyBrainQueryResponse(7, 7)).toBe(true);
    expect(shouldApplyBrainQueryResponse(7, 8)).toBe(false);
  });
});

describe("createGraphNodeFallbackDetail", () => {
  it("keeps transient citation nodes inspectable when no persisted node endpoint exists", () => {
    const transientGraph = {
      ...graph,
      nodes: [
        ...graph.nodes,
        {
          id: "citation-123",
          type: "chunk",
          label: "Retrieved source",
          metadata: { text: "The exact OpenAI file-search excerpt.", retrievedCitation: true }
        }
      ],
      edges: [
        ...graph.edges,
        { id: "query-citation", source: "query", target: "citation-123", type: "query", weight: 0.92 }
      ]
    };

    const detail = createGraphNodeFallbackDetail(transientGraph as any, "citation-123");

    expect(detail?.node.metadata.text).toBe("The exact OpenAI file-search excerpt.");
    expect(detail?.neighbors).toEqual([]);
  });
});

describe("selectRenderableNodes", () => {
  it("caps background meshes without dropping focused or selected memories", () => {
    const crowded = {
      ...graph,
      nodes: [
        ...graph.nodes,
        ...Array.from({ length: 800 }, (_, index) => ({
          id: `background-${index}`,
          type: "chunk",
          importance: index,
          activation: undefined
        }))
      ]
    };
    const focus = buildRetrievalFocus(crowded as any, ["chunk-a"]);
    const rendered = selectRenderableNodes(crowded as any, focus.focusNodeIds, "background-0", 120);
    const ids = new Set(rendered.map((node: any) => node.id));

    expect(rendered).toHaveLength(120);
    expect(ids.has("chunk-a")).toBe(true);
    expect(ids.has("doc-a")).toBe(true);
    expect(ids.has("source")).toBe(true);
    expect(ids.has("background-0")).toBe(true);
  });
});

describe("layoutKnowledgeGraph", () => {
  it("creates a deterministic, non-overlapping hierarchy for extracted graph nodes", () => {
    const nodes = [
      { id: "q", label: "Query", type: "query" },
      { id: "d", label: "Document", type: "document" },
      { id: "c", label: "Chunk", type: "chunk" },
      { id: "e1", label: "Entity A", type: "entity" },
      { id: "e2", label: "Entity B", type: "entity" }
    ] as any;
    const edges = [
      { id: "q-c", source: "q", target: "c" },
      { id: "d-c", source: "d", target: "c" },
      { id: "c-e1", source: "c", target: "e1" },
      { id: "c-e2", source: "c", target: "e2" }
    ] as any;

    const first = layoutKnowledgeGraph(nodes, edges);
    const second = layoutKnowledgeGraph(nodes, edges);
    const positions = first.map((node) => `${node.x!.toFixed(3)}:${node.y!.toFixed(3)}:${node.z!.toFixed(3)}`);
    const byId = new Map(first.map((node) => [node.id, node]));

    expect(first).toEqual(second);
    expect(new Set(positions).size).toBe(nodes.length);
    expect(byId.get("q")!.y!).toBeGreaterThan(byId.get("d")!.y!);
    expect(byId.get("d")!.y!).toBeGreaterThan(byId.get("c")!.y!);
    expect(byId.get("c")!.y!).toBeGreaterThan(byId.get("e1")!.y!);
  });

  it("keeps semantic positions stable when the API returns fresh UUIDs", () => {
    const first = layoutKnowledgeGraph(
      [
        { id: "uuid-a", label: "Query", type: "query", content: "Who owns approval?" },
        { id: "uuid-b", label: "Maya", type: "entity", content: "Person: final approver" }
      ] as any,
      [{ id: "edge-a", source: "uuid-a", target: "uuid-b" }] as any
    );
    const second = layoutKnowledgeGraph(
      [
        { id: "uuid-x", label: "Query", type: "query", content: "Who owns approval?" },
        { id: "uuid-y", label: "Maya", type: "entity", content: "Person: final approver" }
      ] as any,
      [{ id: "edge-b", source: "uuid-x", target: "uuid-y" }] as any
    );

    expect(first.map(({ id: _id, ...node }) => node)).toEqual(
      second.map(({ id: _id, ...node }) => node)
    );
  });
});
