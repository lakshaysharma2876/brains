export type SourceType = "email" | "pdf" | "doc" | "text" | "image" | "chat" | "code" | "structured";

export type Vector = number[];

export interface KnowledgeDocument {
  id: string;
  title: string;
  content: string;
  sourceType: SourceType;
  sourceName: string;
  createdAt: string;
  tags: string[];
  metadata: Record<string, string | number | boolean | string[] | undefined>;
}

export interface KnowledgeChunk {
  id: string;
  documentId: string;
  text: string;
  tokenCount: number;
  embedding?: Vector;
  metadata?: Record<string, string | number | boolean | undefined>;
}

export interface EmbeddingResult {
  vector: Vector;
  tokenCount: number;
  dimensions: number;
  model: string;
}

export interface VectorItem {
  id: string;
  vector: Vector;
  metadata: Record<string, unknown>;
}

export interface VectorSearchResult extends VectorItem {
  score: number;
}

export type GraphBuildMode = "legacy" | "knowledge-weave";

export interface GraphNode {
  id: string;
  label: string;
  type: "source" | "document" | "chunk" | "entity" | "cluster" | "query";
  clusterId: string;
  documentId?: string;
  chunkId?: string;
  sourceType?: SourceType;
  sourceName?: string;
  x: number;
  y: number;
  z: number;
  size: number;
  color: string;
  importance: number;
  activation?: number;
  metadata: Record<string, unknown>;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  weight: number;
  type: "similarity" | "source" | "query" | "citation";
}

export interface GraphCluster {
  id: string;
  label: string;
  color: string;
  nodeIds: string[];
  centroid: [number, number, number];
  intensity: number;
}

export interface SemanticGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
  clusters: GraphCluster[];
  updatedAt: string;
}

export interface ActivatedGraph extends SemanticGraph {
  queryNode: GraphNode;
  activeNodeIds: string[];
}

export interface CostEstimate {
  model: string;
  inputTokens: number;
  outputTokens: number;
  modelCostUsd: number;
  customerCostUsd: number;
  markupRate: number;
}

export interface SkillDefinition {
  id: string;
  name: string;
  instruction: string;
}

export interface StyleProfile {
  ownerName: string;
  ownerEmails: string[];
  sampleCount: number;
  commonSignoffs: string[];
  commonPhrases: string[];
  averageSentenceLength: number;
  toneSummary: string;
}

export interface TrainingExample {
  id: string;
  sourceDocumentId: string;
  prompt: string;
  completion: string;
  createdAt: string;
}

export interface BrainIndex {
  version: 1;
  builtAt: string;
  corpus: {
    clientName: string;
    sourceLabel: string;
    sourcePaths: string[];
    messageCount: number;
    sentMessageCount: number;
    documentCount: number;
    chunkCount: number;
    embeddingModel: string;
    embeddingDimensions: number;
    vectorStoreId?: string;
    vectorStoreFileCount?: number;
    brainIndexFileId?: string;
  };
  documents: KnowledgeDocument[];
  chunks: Required<Pick<KnowledgeChunk, "id" | "documentId" | "text" | "tokenCount" | "embedding">>[];
  graph: SemanticGraph;
  styleProfile: StyleProfile;
  trainingExamples: TrainingExample[];
}
