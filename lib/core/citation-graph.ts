import { stableHash } from "./embedding";
import type {
  ActivatedGraph,
  GraphCluster,
  GraphEdge,
  GraphNode,
  KnowledgeChunk,
  KnowledgeDocument,
  SemanticGraph
} from "./types";

export interface CitationMemory {
  documentId: string;
  chunkId: string;
  title: string;
  sourceName: string;
  score: number;
  excerpt: string;
}

interface CitationMemoryMetadata {
  memoryId?: string;
  subject?: string;
  source?: string;
}

export function activateGraphForCitations(
  graph: SemanticGraph,
  chunks: KnowledgeChunk[],
  documents: KnowledgeDocument[],
  citations: CitationMemory[],
  query: string,
  limit = 12
): ActivatedGraph {
  const rankedCitations = deduplicateCitations(citations.filter(hasCitationSignal)).slice(0, limit);
  const documentById = new Map(documents.map((document) => [document.id, document]));
  const graphNodeByChunkId = new Map(
    graph.nodes
      .filter((node): node is GraphNode & { chunkId: string } => Boolean(node.chunkId))
      .map((node) => [node.chunkId, node])
  );
  const usedNodeIds = new Set<string>();
  const activationByNodeId = new Map<string, number>();
  const transientNodeById = new Map<string, GraphNode>();
  const contextNodeById = new Map<string, GraphNode>();
  const contextEdgeById = new Map<string, GraphEdge>();
  const activeNodeIds: string[] = [];

  rankedCitations.forEach((citation, index) => {
    const match = findCitationChunkMatch(citation, chunks, documentById, graphNodeByChunkId);
    const activation = citationActivation(citation.score, index);
    if (match) {
      recordActivation(match.node.id, activation, usedNodeIds, activationByNodeId, activeNodeIds);
      ensureCitationSourceTrail(
        graph,
        match.node,
        documentById.get(match.chunk.documentId),
        citation,
        contextNodeById,
        contextEdgeById
      );
      return;
    }

    const transientNode = createCitationNode(citation, index, rankedCitations.length, activation);
    transientNodeById.set(transientNode.id, transientNode);
    recordActivation(transientNode.id, activation, usedNodeIds, activationByNodeId, activeNodeIds);
    ensureCitationSourceTrail(
      graph,
      transientNode,
      findCitationDocument(citation, documents),
      citation,
      contextNodeById,
      contextEdgeById
    );
  });

  const transientNodes = [...transientNodeById.values()];
  const contextNodes = [...contextNodeById.values()];
  const nodes = [
    ...graph.nodes.map((node) => ({
      ...node,
      activation: activationByNodeId.get(node.id)
    })),
    ...contextNodes,
    ...transientNodes
  ];
  const strongest = nodes.find((node) => node.id === activeNodeIds[0]);
  const queryNode = createCitationQueryNode(query, strongest);
  const queryEdges: GraphEdge[] = activeNodeIds.map((nodeId, index) => ({
    id: `${queryNode.id}->${nodeId}`,
    source: queryNode.id,
    target: nodeId,
    weight: activationByNodeId.get(nodeId) ?? citationActivation(0, index),
    type: "query"
  }));
  const retrievedCluster = createRetrievedCluster([
    ...transientNodes,
    ...contextNodes.filter((node) => node.clusterId === "retrieved")
  ]);

  return {
    ...graph,
    nodes,
    edges: [...graph.edges, ...contextEdgeById.values(), ...queryEdges],
    clusters: retrievedCluster ? [...graph.clusters, retrievedCluster] : graph.clusters,
    queryNode,
    activeNodeIds
  };
}

export function collectActivatedMemoryContext(
  graph: SemanticGraph | ActivatedGraph,
  chunks: KnowledgeChunk[],
  documents: KnowledgeDocument[],
  activeNodeIds: string[]
): { chunkTexts: string[]; documentTexts: string[] } {
  const nodeById = new Map(graph.nodes.map((node) => [node.id, node]));
  const chunkById = new Map(chunks.map((chunk) => [chunk.id, chunk]));
  const documentById = new Map(documents.map((document) => [document.id, document]));
  const chunkTexts = new Set<string>();
  const documentTexts = new Set<string>();

  for (const nodeId of activeNodeIds) {
    const node = nodeById.get(nodeId);
    const chunkId = node?.chunkId ?? (nodeId.startsWith("node-") ? nodeId.slice("node-".length) : undefined);
    const chunk = chunkId ? chunkById.get(chunkId) : undefined;
    const memoryText = chunk?.text ?? readMetadataText(node);
    if (memoryText) {
      chunkTexts.add(memoryText);
    }

    const documentId = chunk?.documentId ?? node?.documentId;
    const document = documentId ? documentById.get(documentId) : undefined;
    if (document?.content) {
      documentTexts.add(document.content);
    }
  }

  return {
    chunkTexts: [...chunkTexts],
    documentTexts: [...documentTexts]
  };
}

function deduplicateCitations(citations: CitationMemory[]) {
  const citationByIdentity = new Map<string, CitationMemory>();
  for (const citation of citations) {
    const identity = citationIdentity(citation);
    const existing = citationByIdentity.get(identity);
    if (!existing || citation.score > existing.score) {
      citationByIdentity.set(identity, citation);
    }
  }
  return [...citationByIdentity.values()];
}

function citationIdentity(citation: CitationMemory) {
  const metadata = parseCitationMemoryMetadata(citation.excerpt);
  if (metadata.memoryId) {
    return `memory:${metadata.memoryId}`;
  }
  const excerpt = normalizeText(citation.excerpt);
  return excerpt
    ? `${citation.documentId}:${excerpt}`
    : `${citation.documentId}:${citation.chunkId}:${normalizeText(citation.title || citation.sourceName)}`;
}

function recordActivation(
  nodeId: string,
  activation: number,
  usedNodeIds: Set<string>,
  activationByNodeId: Map<string, number>,
  activeNodeIds: string[]
) {
  activationByNodeId.set(nodeId, Math.max(activationByNodeId.get(nodeId) ?? 0, activation));
  if (!usedNodeIds.has(nodeId)) {
    usedNodeIds.add(nodeId);
    activeNodeIds.push(nodeId);
  }
}

function findCitationChunkMatch(
  citation: CitationMemory,
  chunks: KnowledgeChunk[],
  documentById: Map<string, KnowledgeDocument>,
  graphNodeByChunkId: Map<string, GraphNode>
) {
  const candidates: Array<{ chunk: KnowledgeChunk; node: GraphNode; score: number }> = [];
  const citationMetadata = parseCitationMemoryMetadata(citation.excerpt);
  const targetedDocumentIds = new Set(
    [...documentById.values()]
      .filter((document) => citationTargetsDocument(citation, document, citationMetadata))
      .map((document) => document.id)
  );

  for (const chunk of chunks) {
    if (targetedDocumentIds.size > 0 && !targetedDocumentIds.has(chunk.documentId)) {
      continue;
    }
    const node = graphNodeByChunkId.get(chunk.id);
    if (!node) {
      continue;
    }
    const document = documentById.get(chunk.documentId);
    const score = citationChunkScore(citation, chunk, document);
    if (score > 0) {
      candidates.push({ chunk, node, score });
    }
  }

  candidates.sort(
    (left, right) =>
      right.score - left.score ||
      right.node.importance - left.node.importance ||
      left.node.id.localeCompare(right.node.id)
  );
  const best = candidates[0];
  const runnerUp = candidates[1];
  if (!best || best.score < 0.78) {
    return undefined;
  }
  if (runnerUp && best.score - runnerUp.score < 0.1) {
    return undefined;
  }
  return best;
}

function citationChunkScore(
  citation: CitationMemory,
  chunk: KnowledgeChunk,
  document: KnowledgeDocument | undefined
) {
  const excerpt = normalizeText(citation.excerpt);
  const memory = normalizeText(chunk.text);
  if (!excerpt || !memory) {
    return 0;
  }

  const citationMetadata = parseCitationMemoryMetadata(citation.excerpt);
  const authoritativeDocument = citationTargetsDocument(citation, document, citationMetadata);
  const citationSource = normalizeSource(citationMetadata.source || citation.sourceName || citation.title);
  const documentSource = normalizeSource(document?.sourceName ?? "");
  const sourceMatch = Boolean(citationSource && documentSource && (citationSource === documentSource || citationSource.includes(documentSource) || documentSource.includes(citationSource)));
  const citationTitle = normalizeText(citationMetadata.subject || citation.title);
  const documentTitle = normalizeText(document?.title ?? "");
  const titleMatch = Boolean(citationTitle && documentTitle && (citationTitle.includes(documentTitle) || documentTitle.includes(citationTitle)));
  const phraseOverlap = shingleOverlap(excerpt, memory, 5);
  const lexicalOverlap = tokenJaccard(excerpt, memory);
  const passageMatch = containsSubstantialPassage(excerpt, memory);
  if (!authoritativeDocument && !sourceMatch && !titleMatch && !passageMatch) {
    return 0;
  }
  return Math.min(
    1,
    (passageMatch ? 0.82 : 0) +
      phraseOverlap * 0.72 +
      lexicalOverlap * 0.18 +
      (authoritativeDocument ? 0.08 : sourceMatch || titleMatch ? 0.04 : 0)
  );
}

function tokenJaccard(left: string, right: string) {
  const leftTokens = new Set(left.split(" ").filter((token) => token.length > 2));
  const rightTokens = new Set(right.split(" ").filter((token) => token.length > 2));
  if (leftTokens.size === 0 || rightTokens.size === 0) {
    return 0;
  }
  let matches = 0;
  for (const token of leftTokens) {
    if (rightTokens.has(token)) {
      matches += 1;
    }
  }
  return matches / (leftTokens.size + rightTokens.size - matches);
}

function shingleOverlap(left: string, right: string, size: number) {
  const leftShingles = createShingles(left, size);
  const rightShingles = createShingles(right, size);
  if (leftShingles.size === 0 || rightShingles.size === 0) {
    return 0;
  }
  let matches = 0;
  for (const shingle of leftShingles) {
    if (rightShingles.has(shingle)) {
      matches += 1;
    }
  }
  return matches / Math.min(leftShingles.size, rightShingles.size);
}

function createShingles(value: string, size: number) {
  const tokens = value.split(" ").filter(Boolean);
  const shingles = new Set<string>();
  for (let index = 0; index <= tokens.length - size; index += 1) {
    shingles.add(tokens.slice(index, index + size).join(" "));
  }
  return shingles;
}

function containsSubstantialPassage(left: string, right: string) {
  const shorter = left.length <= right.length ? left : right;
  const longer = left.length <= right.length ? right : left;
  return shorter.length >= 64 && longer.includes(shorter);
}

function citationTargetsDocument(
  citation: CitationMemory,
  document: KnowledgeDocument | undefined,
  citationMetadata = parseCitationMemoryMetadata(citation.excerpt)
) {
  if (!document) {
    return false;
  }
  const openaiFileId = document.metadata.openaiFileId;
  return (
    citationMetadata.memoryId === document.id ||
    citation.documentId === document.id ||
    (typeof openaiFileId === "string" && citation.documentId === openaiFileId)
  );
}

function findCitationDocument(citation: CitationMemory, documents: KnowledgeDocument[]) {
  const metadata = parseCitationMemoryMetadata(citation.excerpt);
  return documents.find((document) => citationTargetsDocument(citation, document, metadata));
}

function ensureCitationSourceTrail(
  graph: SemanticGraph,
  activeNode: GraphNode,
  document: KnowledgeDocument | undefined,
  citation: CitationMemory,
  contextNodeById: Map<string, GraphNode>,
  contextEdgeById: Map<string, GraphEdge>
) {
  if (graph.edges.some((edge) => edge.type === "source" && edge.target === activeNode.id)) {
    return;
  }

  const clusterId = activeNode.clusterId || "retrieved";
  const citationMetadata = parseCitationMemoryMetadata(citation.excerpt);
  const sourceName =
    document?.sourceName ||
    citationMetadata.source ||
    citation.sourceName ||
    citation.title ||
    "Retrieved source";
  const sourceId = `retrieval-source-${stableHash(sourceName).toString(16)}`;
  const existingSource = graph.nodes.find(
    (node) => node.type === "source" && normalizeSource(node.sourceName ?? node.label) === normalizeSource(sourceName)
  );
  const sourceNode =
    existingSource ??
    contextNodeById.get(sourceId) ??
    createContextSourceNode(sourceId, sourceName, clusterId, activeNode);
  if (!existingSource) {
    contextNodeById.set(sourceNode.id, sourceNode);
  }

  const resolvedDocumentId = document?.id || citationMetadata.memoryId || citation.documentId;
  const existingDocument = graph.nodes.find(
    (node) => node.type === "document" && node.documentId === resolvedDocumentId
  );
  const documentId = `retrieval-document-${stableHash(resolvedDocumentId).toString(16)}`;
  const documentNode =
    existingDocument ??
    contextNodeById.get(documentId) ??
    (document
      ? createContextDocumentNode(documentId, document, clusterId, activeNode)
      : createCitationContextDocumentNode(
          documentId,
          resolvedDocumentId,
          citationMetadata.subject || citation.title || "Retrieved memory",
          sourceName,
          clusterId,
          activeNode,
          citation.excerpt
        ));
  if (!existingDocument) {
    contextNodeById.set(documentNode.id, documentNode);
  }

  const sourceDocumentEdge = createSourceEdge(sourceNode.id, documentNode.id);
  const documentMemoryEdge = createSourceEdge(documentNode.id, activeNode.id);
  contextEdgeById.set(sourceDocumentEdge.id, sourceDocumentEdge);
  contextEdgeById.set(documentMemoryEdge.id, documentMemoryEdge);
}

function createContextSourceNode(
  id: string,
  sourceName: string,
  clusterId: string,
  activeNode: GraphNode
): GraphNode {
  return {
    id,
    label: sourceName,
    type: "source",
    clusterId,
    sourceName,
    x: activeNode.x,
    y: activeNode.y + 5.4,
    z: activeNode.z - 0.8,
    size: 1.45,
    color: activeNode.color,
    importance: 500,
    metadata: {
      text: `Retrieved from ${sourceName}.`,
      retrievedCitationSource: true,
      sourceName
    }
  };
}

function createContextDocumentNode(
  id: string,
  document: KnowledgeDocument,
  clusterId: string,
  activeNode: GraphNode
): GraphNode {
  return {
    id,
    label: document.title,
    type: "document",
    clusterId,
    documentId: document.id,
    sourceType: document.sourceType,
    sourceName: document.sourceName,
    x: activeNode.x,
    y: activeNode.y + 2.7,
    z: activeNode.z - 0.4,
    size: 1.15,
    color: activeNode.color,
    importance: 350,
    metadata: {
      text: document.content.slice(0, 420),
      retrievedCitationDocument: true,
      sourceName: document.sourceName,
      createdAt: document.createdAt,
      tags: document.tags
    }
  };
}

function createCitationContextDocumentNode(
  id: string,
  documentId: string,
  title: string,
  sourceName: string,
  clusterId: string,
  activeNode: GraphNode,
  excerpt: string
): GraphNode {
  return {
    id,
    label: title,
    type: "document",
    clusterId,
    documentId,
    sourceName,
    x: activeNode.x,
    y: activeNode.y + 2.7,
    z: activeNode.z - 0.4,
    size: 1.15,
    color: activeNode.color,
    importance: 350,
    metadata: {
      text: excerpt,
      retrievedCitationDocument: true,
      sourceName
    }
  };
}

function createSourceEdge(source: string, target: string): GraphEdge {
  return {
    id: `${source}->${target}`,
    source,
    target,
    weight: 1,
    type: "source"
  };
}

function createCitationNode(
  citation: CitationMemory,
  index: number,
  count: number,
  activation: number
): GraphNode {
  const citationMetadata = parseCitationMemoryMetadata(citation.excerpt);
  const memoryIdentity = citationMetadata.memoryId || `${citation.documentId}:${citation.chunkId}:${citation.excerpt}`;
  const id = `citation-${stableHash(memoryIdentity).toString(16)}`;
  const angle = (index / Math.max(1, count)) * Math.PI * 2 - Math.PI / 2;
  const radius = count === 1 ? 0 : 7 + (index % 3) * 1.35;
  return {
    id,
    label: citationMetadata.subject || citation.title || citation.sourceName || `Retrieved memory ${index + 1}`,
    type: "chunk",
    clusterId: "retrieved",
    documentId: citationMetadata.memoryId || citation.documentId,
    chunkId: citation.chunkId,
    sourceName: citationMetadata.source || citation.sourceName,
    x: Math.cos(angle) * radius,
    y: 1.8 + (index % 2 === 0 ? 1.2 : -1.2),
    z: Math.sin(angle) * radius,
    size: 1.15,
    color: "#b8ff58",
    importance: Math.max(1, Math.round(activation * 1000)),
    activation,
    metadata: {
      text: citation.excerpt,
      retrievedCitation: true,
      retrievalScore: citation.score,
      citationRank: index + 1,
      sourceName: citationMetadata.source || citation.sourceName,
      title: citationMetadata.subject || citation.title,
      memoryId: citationMetadata.memoryId
    }
  };
}

function createCitationQueryNode(query: string, strongest: GraphNode | undefined): GraphNode {
  return {
    id: `query-${stableHash(query).toString(16)}`,
    label: query,
    type: "query",
    clusterId: "query",
    x: strongest ? strongest.x * 0.62 : 0,
    y: strongest ? strongest.y * 0.62 + 5 : 6,
    z: strongest ? strongest.z * 0.62 : 0,
    size: 4,
    color: "#b8ff58",
    importance: 1,
    activation: 1,
    metadata: { query }
  };
}

function createRetrievedCluster(nodes: GraphNode[]): GraphCluster | undefined {
  if (nodes.length === 0) {
    return undefined;
  }
  const centroid = nodes.reduce<[number, number, number]>(
    (sum, node) => [sum[0] + node.x, sum[1] + node.y, sum[2] + node.z],
    [0, 0, 0]
  );
  return {
    id: "retrieved",
    label: "Retrieved sources",
    color: "#b8ff58",
    nodeIds: nodes.map((node) => node.id),
    centroid: [centroid[0] / nodes.length, centroid[1] / nodes.length, centroid[2] / nodes.length],
    intensity: 1
  };
}

function citationActivation(score: number, index: number) {
  return Math.max(0.62, Math.min(1, score || 1 - index * 0.045));
}

function hasCitationSignal(citation: CitationMemory) {
  return Boolean(citation.excerpt.trim() || citation.title.trim() || citation.sourceName.trim());
}

function parseCitationMemoryMetadata(excerpt: string): CitationMemoryMetadata {
  return {
    memoryId: readCitationHeader(excerpt, "Memory-ID"),
    subject: readCitationHeader(excerpt, "Subject"),
    source: readCitationHeader(excerpt, "Source")
  };
}

function readCitationHeader(excerpt: string, header: string) {
  const escapedHeader = header.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return excerpt.match(new RegExp(`(?:^|\\n)${escapedHeader}:\\s*([^\\r\\n]+)`, "i"))?.[1]?.trim();
}

function readMetadataText(node: GraphNode | undefined) {
  const value = node?.metadata.text;
  return typeof value === "string" && value.trim() ? value : undefined;
}

function normalizeText(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeSource(value: string) {
  return value
    .toLowerCase()
    .split(/[\\/]/)
    .filter(Boolean)
    .pop()
    ?.replace(/[^a-z0-9.]+/g, "") ?? "";
}
