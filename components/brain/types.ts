import type {
  ActivatedGraph,
  CostEstimate,
  GraphNode,
  KnowledgeChunk,
  KnowledgeDocument,
  SemanticGraph,
  SkillDefinition,
  StyleProfile,
  TrainingExample
} from "@/lib/core/types";
import type { KGNode, KGEdge } from "@/lib/client/knowledge-graph-store";

export interface BrainState {
  graph: SemanticGraph | ActivatedGraph;
  documents: Array<Pick<KnowledgeDocument, "id" | "title" | "sourceName" | "sourceType" | "createdAt" | "tags">>;
  sources: Array<{ name: string; path: string; bytes: number; note: string }>;
  skills: SkillDefinition[];
  styleProfile: StyleProfile | null;
  trainingExamples: Pick<TrainingExample, "id" | "createdAt" | "sourceDocumentId">[];
  corpus: {
    clientName: string;
    indexStatus: "ready" | "unindexed" | "ephemeral_import";
    realEmailCorpusIndexed: boolean;
    privateEmailBytesAvailable: number;
    indexedSource: "brain_index" | "none" | "ephemeral_upload";
    messageCount: number;
    sentMessageCount: number;
    embeddingModel: string | null;
    nextStep: string;
  };
  stats: {
    documentCount: number;
    chunkCount: number;
    edgeCount: number;
    clusterCount: number;
    estimatedEmbeddingCostUsd: number;
    estimatedCustomerEmbeddingCostUsd: number;
    visualNodeCount: number;
  };
  pricing: Record<string, unknown>;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  cost?: CostEstimate;
  citations?: Array<{
    title: string;
    sourceName: string;
    score: number;
    excerpt: string;
  }>;
}

export interface QueryResponse {
  answer: string;
  citations: ChatMessage["citations"];
  activatedNodeIds: string[];
  graph: ActivatedGraph;
  cost: CostEstimate;
  sessionId?: string;
  learning?: { mode: "self" | "forced"; content: string } | null;
  chatPersistenceWarning?: string;
  knowledgeGraph?: { nodes: KGNode[]; edges: KGEdge[] };
}

export interface NodeDetail {
  node: GraphNode;
  document?: KnowledgeDocument;
  chunk?: KnowledgeChunk;
  neighbors: Array<{
    edge: { id: string; weight: number; type: string };
    node: GraphNode;
  }>;
}
