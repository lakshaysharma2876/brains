import { cosineSimilarity, embedText, stableHash } from "./embedding";
import type { ActivatedGraph, GraphBuildMode, GraphCluster, GraphEdge, GraphNode, KnowledgeChunk, KnowledgeDocument, SemanticGraph } from "./types";

const CLUSTER_COLORS = ["#66f5ff", "#72ff6a", "#f0c060", "#d7dee0", "#8dd8ff", "#9bffa3", "#eef3ef"];

interface GraphBuildOptions {
  mode?: GraphBuildMode;
  similarityNeighborLimit?: number;
}

export function buildSemanticGraph(documents: KnowledgeDocument[], chunks: KnowledgeChunk[], options: GraphBuildOptions = {}): SemanticGraph {
  if (options.mode === "knowledge-weave") {
    return buildKnowledgeWeaveGraph(documents, chunks, options);
  }
  return buildLegacySemanticGraph(documents, chunks, options);
}

function buildLegacySemanticGraph(documents: KnowledgeDocument[], chunks: KnowledgeChunk[], options: GraphBuildOptions): SemanticGraph {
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

  const edges = buildSimilarityEdges(chunks, options.similarityNeighborLimit ?? 3);
  const clusters = buildClusters(nodes, clusterLabels);

  return {
    nodes,
    edges,
    clusters,
    updatedAt: new Date().toISOString()
  };
}

function buildKnowledgeWeaveGraph(documents: KnowledgeDocument[], chunks: KnowledgeChunk[], options: GraphBuildOptions): SemanticGraph {
  if (chunks.length === 0) {
    return {
      nodes: [],
      edges: [],
      clusters: [],
      updatedAt: new Date().toISOString()
    };
  }

  const visualDocumentIds = new Set(chunks.map((chunk) => chunk.documentId));
  const visualDocuments = documents.filter((document) => visualDocumentIds.has(document.id));
  const documentById = new Map(visualDocuments.map((document) => [document.id, document]));
  const chunksByDocument = groupChunksByDocument(chunks);
  const clusterForDocument = new Map<string, string>();
  const clusterLabels = new Map<string, string>([["sources", "Data Sources"]]);

  for (const document of visualDocuments) {
    const label = chooseClusterLabel(document);
    const id = slugify(label);
    clusterForDocument.set(document.id, id);
    clusterLabels.set(id, label);
  }

  const clusterIds = Array.from(clusterLabels.keys()).sort((left, right) => {
    if (left === "sources") return -1;
    if (right === "sources") return 1;
    return left.localeCompare(right);
  });
  const documentCountsByCluster = countDocumentsByCluster(visualDocuments, clusterForDocument);

  const sourceRecords = createSourceRecords(visualDocuments);
  const sourceNodes = sourceRecords.map(({ id, label, sourceType, documentIds }, index) => {
    const coordinate = coordinateForSource(id, index, sourceRecords.length);
    return {
      id,
      label,
      type: "source" as const,
      clusterId: "sources",
      sourceType,
      sourceName: label,
      x: coordinate[0],
      y: coordinate[1],
      z: coordinate[2],
      size: 2.1 + Math.min(2.4, Math.sqrt(documentIds.length) * 0.22),
      color: CLUSTER_COLORS[0],
      importance: documentIds.length * 12,
      metadata: {
        text: `${documentIds.length.toLocaleString()} documents indexed from ${label}.`,
        sourceName: label,
        documentCount: documentIds.length
      }
    } satisfies GraphNode;
  });
  const sourceByDocumentId = new Map<string, string>();
  for (const source of sourceRecords) {
    for (const documentId of source.documentIds) {
      sourceByDocumentId.set(documentId, source.id);
    }
  }

  const documentSequenceByCluster = new Map<string, number>();
  const documentCoordinateById = new Map<string, [number, number, number]>();
  const documentNodes = visualDocuments.map((document) => {
    const clusterId = clusterForDocument.get(document.id) ?? "memory";
    const clusterIndex = Math.max(0, clusterIds.indexOf(clusterId));
    const sequence = documentSequenceByCluster.get(clusterId) ?? 0;
    documentSequenceByCluster.set(clusterId, sequence + 1);
    const coordinate = coordinateForDocument(document.id, clusterIndex, clusterIds.length, sequence, documentCountsByCluster.get(clusterId) ?? 1);
    documentCoordinateById.set(document.id, coordinate);
    const documentChunks = chunksByDocument.get(document.id) ?? [];
    return {
      id: `document-${document.id}`,
      label: document.title,
      type: "document" as const,
      clusterId,
      documentId: document.id,
      sourceType: document.sourceType,
      sourceName: document.sourceName,
      x: coordinate[0],
      y: coordinate[1],
      z: coordinate[2],
      size: 1.05 + Math.min(2.6, Math.sqrt(documentChunks.length) * 0.3 + document.content.length / 9500),
      color: CLUSTER_COLORS[clusterIndex % CLUSTER_COLORS.length],
      importance: Math.max(8, document.content.length / 24 + documentChunks.length * 8),
      metadata: {
        text: excerpt(document.content, 420),
        tags: document.tags,
        createdAt: document.createdAt,
        sourceName: document.sourceName,
        chunkCount: documentChunks.length
      }
    } satisfies GraphNode;
  });

  const chunkSequenceByDocument = new Map<string, number>();
  const chunkNodes = chunks.map((chunk) => {
    const document = documentById.get(chunk.documentId);
    const clusterId = document ? clusterForDocument.get(document.id) ?? "memory" : "memory";
    const clusterIndex = Math.max(0, clusterIds.indexOf(clusterId));
    const sequence = chunkSequenceByDocument.get(chunk.documentId) ?? 0;
    chunkSequenceByDocument.set(chunk.documentId, sequence + 1);
    const documentCoordinate = documentCoordinateById.get(chunk.documentId) ?? coordinateForNode(chunk.id, clusterIndex, clusterIds.length, sequence);
    const documentChunkCount = chunksByDocument.get(chunk.documentId)?.length ?? 1;
    const coordinate = coordinateForChunk(chunk.id, documentCoordinate, sequence, documentChunkCount);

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
      size: 0.48 + Math.min(2, Math.sqrt(chunk.tokenCount) / 6.5),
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

  const sourceEdges = visualDocuments.flatMap((document) => {
    const sourceId = sourceByDocumentId.get(document.id);
    if (!sourceId) {
      return [];
    }
    return [
      {
        id: `${sourceId}->document-${document.id}`,
        source: sourceId,
        target: `document-${document.id}`,
        weight: 1,
        type: "source" as const
      }
    ];
  });
  const documentEdges = chunks.map((chunk) => ({
    id: `document-${chunk.documentId}->node-${chunk.id}`,
    source: `document-${chunk.documentId}`,
    target: `node-${chunk.id}`,
    weight: 1,
    type: "source" as const
  }));
  const similarityEdges = buildSimilarityEdges(chunks, options.similarityNeighborLimit ?? 5);
  const nodes = [...sourceNodes, ...documentNodes, ...chunkNodes];
  const edges = [...sourceEdges, ...documentEdges, ...similarityEdges];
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

function buildSimilarityEdges(chunks: KnowledgeChunk[], neighborLimit: number): GraphEdge[] {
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
      .slice(0, neighborLimit)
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

function groupChunksByDocument(chunks: KnowledgeChunk[]): Map<string, KnowledgeChunk[]> {
  const grouped = new Map<string, KnowledgeChunk[]>();
  for (const chunk of chunks) {
    const existing = grouped.get(chunk.documentId) ?? [];
    existing.push(chunk);
    grouped.set(chunk.documentId, existing);
  }
  return grouped;
}

function countDocumentsByCluster(documents: KnowledgeDocument[], clusterForDocument: Map<string, string>): Map<string, number> {
  const counts = new Map<string, number>();
  for (const document of documents) {
    const clusterId = clusterForDocument.get(document.id) ?? "memory";
    counts.set(clusterId, (counts.get(clusterId) ?? 0) + 1);
  }
  return counts;
}

function createSourceRecords(documents: KnowledgeDocument[]): Array<{ id: string; label: string; sourceType: KnowledgeDocument["sourceType"]; documentIds: string[] }> {
  const grouped = new Map<string, { label: string; sourceType: KnowledgeDocument["sourceType"]; documentIds: string[] }>();
  for (const document of documents) {
    const label = sourceLabel(document.sourceName);
    const key = `${document.sourceType}:${label}`;
    const existing = grouped.get(key) ?? { label, sourceType: document.sourceType, documentIds: [] };
    existing.documentIds.push(document.id);
    grouped.set(key, existing);
  }
  return Array.from(grouped.entries())
    .sort((left, right) => left[0].localeCompare(right[0]))
    .map(([key, value]) => ({
      id: `source-${stableHash(key).toString(16)}`,
      ...value
    }));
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

function coordinateForSource(id: string, sourceIndex: number, sourceCount: number): [number, number, number] {
  const hash = stableHash(id);
  const x = (sourceIndex - (sourceCount - 1) / 2) * 12.5;
  return [x, 8.6 + (((hash >>> 10) % 1000) / 1000 - 0.5) * 1.8, -6.2 + (((hash >>> 20) % 1000) / 1000 - 0.5) * 3.4];
}

function coordinateForDocument(id: string, clusterIndex: number, clusterCount: number, sequence: number, clusterDocumentCount: number): [number, number, number] {
  const hash = stableHash(id);
  const x = (clusterIndex - (clusterCount - 1) / 2) * 9.8 + (((hash >>> 7) % 1000) / 1000 - 0.5) * 1.9;
  const y = (sequence - (clusterDocumentCount - 1) / 2) * 1.45 + (((hash >>> 11) % 1000) / 1000 - 0.5) * 0.54;
  const z = Math.sin(clusterIndex * 1.35) * 5.4 + (((hash >>> 17) % 1000) / 1000 - 0.5) * 3.8;
  return [x, y, z];
}

function coordinateForChunk(id: string, documentCoordinate: [number, number, number], sequence: number, documentChunkCount: number): [number, number, number] {
  const hash = stableHash(id);
  const angle = ((hash % 1000) / 1000) * Math.PI * 2;
  const orbit = 0.72 + ((hash >>> 8) % 1000) / 1850;
  const stack = (sequence - (documentChunkCount - 1) / 2) * 0.32;
  return [
    documentCoordinate[0] + Math.cos(angle) * orbit,
    documentCoordinate[1] + stack + (((hash >>> 18) % 1000) / 1000 - 0.5) * 0.42,
    documentCoordinate[2] + Math.sin(angle) * orbit
  ];
}

function sourceLabel(sourceName: string): string {
  return sourceName.split(/[\\/]/).filter(Boolean).pop() || sourceName || "Uploaded source";
}

function excerpt(input: string, length: number): string {
  const text = input.replace(/\s+/g, " ").trim();
  return text.length > length ? `${text.slice(0, length - 1)}...` : text;
}

function slugify(input: string): string {
  return input.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "memory";
}

function titleCase(input: string): string {
  return input.replace(/\b\w/g, (letter) => letter.toUpperCase());
}
