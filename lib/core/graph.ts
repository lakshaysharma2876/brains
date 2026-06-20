import { cosineSimilarity, embedText, stableHash } from "./embedding";
import type { ActivatedGraph, GraphCluster, GraphEdge, GraphNode, KnowledgeChunk, KnowledgeDocument, SemanticGraph } from "./types";

const CLUSTER_COLORS = ["#66f5ff", "#72ff6a", "#f0c060", "#d7dee0", "#8dd8ff", "#9bffa3", "#eef3ef"];

export function buildSemanticGraph(documents: KnowledgeDocument[], chunks: KnowledgeChunk[]): SemanticGraph {
  const documentById = new Map(documents.map((document) => [document.id, document]));
  const clusterForDocument = new Map<string, string>();
  const clusterLabels = new Map<string, string>();

  for (const document of documents) {
    const label = chooseClusterLabel(document);
    const id = slugify(label);
    clusterForDocument.set(document.id, id);
    clusterLabels.set(id, label);
  }

  const clusterIds = Array.from(clusterLabels.keys()).sort();
  const nodes = chunks.map((chunk, index) => {
    const document = documentById.get(chunk.documentId);
    const clusterId = clusterForDocument.get(chunk.documentId) ?? "memory";
    const clusterIndex = Math.max(0, clusterIds.indexOf(clusterId));
    const coordinate = coordinateForNode(chunk.id, clusterIndex, clusterIds.length, index);

    return {
      id: `node-${chunk.id}`,
      label: document?.title ?? chunk.id,
      type: "chunk" as const,
      clusterId,
      documentId: chunk.documentId,
      chunkId: chunk.id,
      sourceType: document?.sourceType,
      sourceName: document?.sourceName,
      x: coordinate[0],
      y: coordinate[1],
      z: coordinate[2],
      size: 0.55 + Math.min(2.2, Math.sqrt(chunk.tokenCount) / 6),
      color: CLUSTER_COLORS[clusterIndex % CLUSTER_COLORS.length],
      importance: chunk.tokenCount,
      metadata: {
        text: chunk.text,
        tags: document?.tags ?? [],
        createdAt: document?.createdAt,
        sourceName: document?.sourceName
      }
    } satisfies GraphNode;
  });

  const edges = buildEdges(chunks);
  const clusters = buildClusters(nodes, clusterLabels);

  return {
    nodes,
    edges,
    clusters,
    updatedAt: new Date().toISOString()
  };
}

export function activateGraphForQuery(graph: SemanticGraph, chunks: KnowledgeChunk[], query: string, limit = 12): ActivatedGraph {
  const queryEmbedding = embedText(query).vector;
  const scores = chunks
    .map((chunk) => ({
      chunk,
      score: cosineSimilarity(queryEmbedding, chunk.embedding ?? embedText(chunk.text).vector)
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  const activeNodeIds = scores.map(({ chunk }) => `node-${chunk.id}`);
  const scoreByNodeId = new Map(scores.map(({ chunk, score }) => [`node-${chunk.id}`, score]));
  const nodes = graph.nodes.map((node) => ({
    ...node,
    activation: scoreByNodeId.get(node.id)
  }));
  const strongest = nodes.find((node) => node.id === activeNodeIds[0]) ?? nodes[0];
  const queryNode: GraphNode = {
    id: `query-${stableHash(query).toString(16)}`,
    label: query,
    type: "query",
    clusterId: "query",
    x: strongest ? strongest.x * 0.62 : 0,
    y: strongest ? strongest.y * 0.62 + 4 : 0,
    z: strongest ? strongest.z * 0.62 : 0,
    size: 4,
    color: "#72ff6a",
    importance: 1,
    activation: 1,
    metadata: { query }
  };
  const queryEdges = activeNodeIds.map((nodeId, index) => ({
    id: `${queryNode.id}->${nodeId}`,
    source: queryNode.id,
    target: nodeId,
    weight: scores[index]?.score ?? 0,
    type: "query" as const
  }));

  return {
    ...graph,
    nodes,
    edges: [...graph.edges, ...queryEdges],
    queryNode,
    activeNodeIds
  };
}

function chooseClusterLabel(document: KnowledgeDocument): string {
  const primary = document.tags[0] ?? "memory";
  const labels: Record<string, string> = {
    project: "Projects",
    legal: "Legal",
    finance: "Finance",
    people: "People",
    travel: "Travel",
    operations: "Operations",
    brand: "Brand",
    memory: "Core Identity"
  };
  return labels[primary] ?? titleCase(primary);
}

function buildEdges(chunks: KnowledgeChunk[]): GraphEdge[] {
  const edges: GraphEdge[] = [];
  for (let left = 0; left < chunks.length; left += 1) {
    const candidates: Array<{ id: string; score: number }> = [];
    for (let right = 0; right < chunks.length; right += 1) {
      if (left === right) {
        continue;
      }
      const score = cosineSimilarity(
        chunks[left].embedding ?? embedText(chunks[left].text).vector,
        chunks[right].embedding ?? embedText(chunks[right].text).vector
      );
      candidates.push({ id: chunks[right].id, score });
    }

    candidates
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .forEach((candidate) => {
        const source = `node-${chunks[left].id}`;
        const target = `node-${candidate.id}`;
        if (source >= target) {
          return;
        }
        edges.push({
          id: `${source}->${target}`,
          source,
          target,
          weight: Number(candidate.score.toFixed(4)),
          type: "similarity"
        });
      });
  }
  return edges;
}

function buildClusters(nodes: GraphNode[], labels: Map<string, string>): GraphCluster[] {
  return Array.from(labels.entries()).map(([id, label], index) => {
    const nodeIds = nodes.filter((node) => node.clusterId === id).map((node) => node.id);
    const members = nodes.filter((node) => node.clusterId === id);
    const centroid = members.reduce<[number, number, number]>(
      (sum, node) => [sum[0] + node.x, sum[1] + node.y, sum[2] + node.z],
      [0, 0, 0]
    );
    const divisor = Math.max(1, members.length);

    return {
      id,
      label,
      color: CLUSTER_COLORS[index % CLUSTER_COLORS.length],
      nodeIds,
      centroid: [centroid[0] / divisor, centroid[1] / divisor, centroid[2] / divisor],
      intensity: Math.min(1, 0.2 + members.length / 30)
    };
  });
}

function coordinateForNode(id: string, clusterIndex: number, clusterCount: number, sequence: number): [number, number, number] {
  const hash = stableHash(id);
  const clusterAngle = (clusterIndex / Math.max(1, clusterCount)) * Math.PI * 2;
  const clusterRadius = 13 + (clusterIndex % 3) * 5;
  const localAngle = ((hash % 360) / 360) * Math.PI * 2;
  const localRadius = 1.8 + ((hash >>> 8) % 1000) / 260;
  const wave = Math.sin(sequence * 0.9 + clusterIndex);

  return [
    Math.cos(clusterAngle) * clusterRadius + Math.cos(localAngle) * localRadius,
    wave * 2.4 + (((hash >>> 16) % 100) / 100 - 0.5) * 3,
    Math.sin(clusterAngle) * clusterRadius + Math.sin(localAngle) * localRadius
  ];
}

function slugify(input: string): string {
  return input.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "memory";
}

function titleCase(input: string): string {
  return input.replace(/\b\w/g, (letter) => letter.toUpperCase());
}
