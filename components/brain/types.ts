import type { ActivatedGraph, CostEstimate, GraphNode, KnowledgeChunk, KnowledgeDocument, SemanticGraph, SkillDefinition } from "@/lib/core/types";

export interface BrainState {
  graph: SemanticGraph | ActivatedGraph;
  documents: Array<Pick<KnowledgeDocument, "id" | "title" | "sourceName" | "sourceType" | "createdAt" | "tags">>;
  sources: Array<{ name: string; path: string; bytes: number; note: string }>;
  skills: SkillDefinition[];
  stats: {
    documentCount: number;
    chunkCount: number;
    edgeCount: number;
    clusterCount: number;
    estimatedEmbeddingCostUsd: number;
    estimatedCustomerEmbeddingCostUsd: number;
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
