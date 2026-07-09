import { buildSemanticGraph } from "./graph";
import type { BrainIndex, GraphBuildMode, KnowledgeChunk, KnowledgeDocument, SemanticGraph, StyleProfile, TrainingExample } from "./types";

export function createEmptyGraph(): SemanticGraph {
  return {
    nodes: [],
    edges: [],
    clusters: [],
    updatedAt: new Date().toISOString()
  };
}

export function createBrainIndex({
  documents,
  chunks,
  styleProfile,
  trainingExamples,
  sourcePaths,
  embeddingModel,
  embeddingDimensions,
  clientName = process.env.BRAINHQ_CLIENT_NAME ?? process.env.NEXT_PUBLIC_BRAINHQ_CLIENT_NAME ?? "Client",
  sourceLabel = `${process.env.BRAINHQ_CLIENT_NAME ?? process.env.NEXT_PUBLIC_BRAINHQ_CLIENT_NAME ?? "Client"} memory export`,
  graphNodeLimit = 3000,
  graphMode = "legacy"
}: {
  documents: KnowledgeDocument[];
  chunks: KnowledgeChunk[];
  styleProfile: StyleProfile;
  trainingExamples: TrainingExample[];
  sourcePaths: string[];
  embeddingModel: string;
  embeddingDimensions: number;
  clientName?: string;
  sourceLabel?: string;
  graphNodeLimit?: number;
  graphMode?: GraphBuildMode;
}): BrainIndex {
  const embeddedChunks = chunks.filter(
    (chunk): chunk is Required<Pick<KnowledgeChunk, "id" | "documentId" | "text" | "tokenCount" | "embedding">> =>
      Array.isArray(chunk.embedding)
  );
  const visualChunks = embeddedChunks.slice(0, graphNodeLimit);
  const visualDocumentIds = new Set(visualChunks.map((chunk) => chunk.documentId));
  const visualDocuments = documents.filter((document) => visualDocumentIds.has(document.id));
  const graph = buildSemanticGraph(visualDocuments, visualChunks, { mode: graphMode });

  return {
    version: 1,
    builtAt: new Date().toISOString(),
    corpus: {
      clientName,
      sourceLabel,
      sourcePaths,
      messageCount: documents.length,
      sentMessageCount: trainingExamples.length,
      documentCount: documents.length,
      chunkCount: embeddedChunks.length,
      embeddingModel,
      embeddingDimensions
    },
    documents,
    chunks: embeddedChunks,
    graph,
    styleProfile,
    trainingExamples
  };
}
