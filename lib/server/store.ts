import { seedDocuments } from "@/data/seed-documents";
import { tongDatsManifest } from "@/data/tong-dats-manifest";
import { createChatResponse } from "@/lib/core/chat";
import { calculateEmbeddingCost, EMBEDDING_PRICING, MODEL_PRICING } from "@/lib/core/cost";
import { exportFineTuneJsonl, exportRagEvalJsonl } from "@/lib/core/export";
import { buildSemanticGraph } from "@/lib/core/graph";
import { chunkDocuments, ingestText, parseMbox } from "@/lib/core/ingestion";
import { parseSkillsMarkdown } from "@/lib/core/skills";
import type { ChatModel, EmbeddingModel } from "@/lib/core/cost";
import type { GraphEdge, GraphNode, KnowledgeChunk, KnowledgeDocument, SemanticGraph, SkillDefinition, SourceType } from "@/lib/core/types";

export interface BrainSnapshot {
  graph: SemanticGraph;
  documents: Array<Pick<KnowledgeDocument, "id" | "title" | "sourceName" | "sourceType" | "createdAt" | "tags">>;
  sources: typeof tongDatsManifest;
  skills: SkillDefinition[];
  stats: {
    documentCount: number;
    chunkCount: number;
    edgeCount: number;
    clusterCount: number;
    estimatedEmbeddingCostUsd: number;
    estimatedCustomerEmbeddingCostUsd: number;
  };
  pricing: {
    chat: typeof MODEL_PRICING;
    embeddings: typeof EMBEDDING_PRICING;
    markupRate: 0.3;
  };
}

export interface ImportPayload {
  name: string;
  content: string;
  sourceType?: SourceType;
}

class BrainStore {
  private documents: KnowledgeDocument[] = structuredClone(seedDocuments);
  private chunks: KnowledgeChunk[] = [];
  private graph: SemanticGraph;
  private skills: SkillDefinition[] = parseSkillsMarkdown(`# Legal Review
Extract contract obligations, renewal dates, owners, and missing signatures.

## Follow Up Tone
Reply concisely with owner, next action, and source citation.
`);

  constructor() {
    this.chunks = chunkDocuments(this.documents, { maxTokens: 80 });
    this.graph = buildSemanticGraph(this.documents, this.chunks);
  }

  snapshot(): BrainSnapshot {
    const embeddingTokens = this.chunks.reduce((sum, chunk) => sum + chunk.tokenCount, 0);
    const embeddingCost = calculateEmbeddingCost({
      model: "text-embedding-3-small",
      inputTokens: embeddingTokens
    });

    return {
      graph: this.graph,
      documents: this.documents.map(({ id, title, sourceName, sourceType, createdAt, tags }) => ({
        id,
        title,
        sourceName,
        sourceType,
        createdAt,
        tags
      })),
      sources: tongDatsManifest,
      skills: this.skills,
      stats: {
        documentCount: this.documents.length,
        chunkCount: this.chunks.length,
        edgeCount: this.graph.edges.length,
        clusterCount: this.graph.clusters.length,
        estimatedEmbeddingCostUsd: embeddingCost.modelCostUsd,
        estimatedCustomerEmbeddingCostUsd: embeddingCost.customerCostUsd
      },
      pricing: {
        chat: MODEL_PRICING,
        embeddings: EMBEDDING_PRICING,
        markupRate: 0.3
      }
    };
  }

  import(payload: ImportPayload): { importedDocuments: number; state: BrainSnapshot } {
    const documents =
      payload.name.toLowerCase().endsWith(".mbox") || payload.content.startsWith("From ")
        ? parseMbox(payload.content, payload.name)
        : ingestText(payload.content, payload.name, payload.sourceType ?? "text");

    this.documents = [...documents, ...this.documents];
    this.rebuild();

    return {
      importedDocuments: documents.length,
      state: this.snapshot()
    };
  }

  query(question: string, model: ChatModel = "gpt-5.5") {
    const response = createChatResponse({
      question,
      documents: this.documents,
      chunks: this.chunks,
      graph: this.graph,
      model
    });
    this.graph = {
      nodes: response.graph.nodes,
      edges: response.graph.edges,
      clusters: response.graph.clusters,
      updatedAt: response.graph.updatedAt
    };
    return response;
  }

  nodeDetail(id: string) {
    const node = this.graph.nodes.find((candidate) => candidate.id === id);
    if (!node) {
      return null;
    }
    const neighbors = getNeighbors(node, this.graph.nodes, this.graph.edges);
    const document = node.documentId ? this.documents.find((candidate) => candidate.id === node.documentId) : undefined;
    const chunk = node.chunkId ? this.chunks.find((candidate) => candidate.id === node.chunkId) : undefined;
    return {
      node,
      document,
      chunk,
      neighbors
    };
  }

  export(format: "rag" | "finetune" = "rag"): string {
    return format === "finetune" ? exportFineTuneJsonl(this.documents) : exportRagEvalJsonl(this.chunks);
  }

  getSkills(): SkillDefinition[] {
    return this.skills;
  }

  updateSkills(markdown: string): SkillDefinition[] {
    this.skills = parseSkillsMarkdown(markdown);
    return this.skills;
  }

  private rebuild(): void {
    this.chunks = chunkDocuments(this.documents, { maxTokens: 80 });
    this.graph = buildSemanticGraph(this.documents, this.chunks);
  }
}

let store = new BrainStore();

export function getBrainStore(): BrainStore {
  return store;
}

export function resetBrainStoreForTests(): void {
  store = new BrainStore();
}

export function isChatModel(model: string): model is ChatModel {
  return model in MODEL_PRICING;
}

export function isEmbeddingModel(model: string): model is EmbeddingModel {
  return model in EMBEDDING_PRICING;
}

function getNeighbors(node: GraphNode, nodes: GraphNode[], edges: GraphEdge[]) {
  const nodeById = new Map(nodes.map((candidate) => [candidate.id, candidate]));
  return edges
    .filter((edge) => edge.source === node.id || edge.target === node.id)
    .map((edge) => ({
      edge,
      node: nodeById.get(edge.source === node.id ? edge.target : edge.source)
    }))
    .filter((item): item is { edge: GraphEdge; node: GraphNode } => Boolean(item.node))
    .sort((a, b) => b.edge.weight - a.edge.weight)
    .slice(0, 8);
}
