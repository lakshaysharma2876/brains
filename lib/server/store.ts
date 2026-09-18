import { tongDatsManifest } from "@/data/tong-dats-manifest";
import { createEmptyGraph } from "@/lib/core/brain-index";
import { createChatResponse } from "@/lib/core/chat";
import { activateGraphForCitations, collectActivatedMemoryContext } from "@/lib/core/citation-graph";
import { calculateEmbeddingCost, calculateModelCost, EMBEDDING_PRICING, MODEL_PRICING } from "@/lib/core/cost";
import { exportFineTuneJsonl, exportRagEvalJsonl } from "@/lib/core/export";
import { activateGraphForQuery, buildSemanticGraph } from "@/lib/core/graph";
import { stableHash } from "@/lib/core/embedding";
import { chunkDocuments, inferTags, ingestText, parseMbox } from "@/lib/core/ingestion";
import { parseSkillsMarkdown } from "@/lib/core/skills";
import { loadBrainIndex, resetBrainIndexCacheForTests } from "@/lib/server/index-loader";
import { generateGroundedAnswer, generateVectorStoreAnswer } from "@/lib/server/openai-chat";
import { processKnowledgeGraphWorkflow } from "@/lib/server/knowledge-graph";
import { getAssistantFallbackName, getClientId, getClientName, TONG_CLIENT_ID } from "@/lib/server/client-os";
import { listClientTrainingJobs, type ClientTrainingFile, type ClientTrainingJob } from "@/lib/server/client-platform";
import type { ChatModel, EmbeddingModel } from "@/lib/core/cost";
import type { ChatMemoryContext } from "@/lib/server/chat-memory";
import type {
  BrainIndex,
  ActivatedGraph,
  GraphEdge,
  GraphNode,
  KnowledgeChunk,
  KnowledgeDocument,
  SemanticGraph,
  SkillDefinition,
  SourceType,
  StyleProfile,
  TrainingExample
} from "@/lib/core/types";

export type CorpusIndexStatus = "ready" | "unindexed" | "ephemeral_import";
export type SourceManifestEntry = { name: string; path: string; bytes: number; note: string };

export interface BrainSnapshot {
  graph: SemanticGraph;
  documents: Array<Pick<KnowledgeDocument, "id" | "title" | "sourceName" | "sourceType" | "createdAt" | "tags">>;
  sources: SourceManifestEntry[];
  skills: SkillDefinition[];
  styleProfile: StyleProfile | null;
  trainingExamples: Pick<TrainingExample, "id" | "createdAt" | "sourceDocumentId">[];
  corpus: {
    clientName: string;
    indexStatus: CorpusIndexStatus;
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
  private readonly index: BrainIndex | null;
  private documents: KnowledgeDocument[];
  private chunks: KnowledgeChunk[];
  private graph: SemanticGraph;
  private indexStatus: CorpusIndexStatus;
  private styleProfile: StyleProfile | null;
  private trainingExamples: TrainingExample[];
  private vectorStoreId: string | null;
  private lastTrainingHydratedAt = 0;
  private skills: SkillDefinition[] = parseSkillsMarkdown(`# ${getAssistantFallbackName()} Voice
${getAssistantFallbackName()} is ${getClientName()}'s private second brain. Be helpful to the client and their team while keeping factual claims grounded in retrieved memories.

## Client Voice
Answer in ${getClientName()}'s style only when the real corpus index has sent-message examples. Keep factual claims grounded in retrieved memories.

## Memory Discipline
If the corpus has not been indexed or no strong source match exists, say that instead of guessing.
`);

  private constructor(index: BrainIndex | null) {
    this.index = index;
    this.documents = index?.documents ?? [];
    this.chunks = index?.chunks ?? [];
    this.graph = index?.graph ?? createEmptyGraph();
    this.vectorStoreId = index?.corpus.vectorStoreId ?? process.env.OPENAI_VECTOR_STORE_ID ?? null;
    this.indexStatus = index || this.vectorStoreId ? "ready" : "unindexed";
    this.styleProfile = index?.styleProfile ?? null;
    this.trainingExamples = index?.trainingExamples ?? [];
  }

  static async create(): Promise<BrainStore> {
    const store = new BrainStore(await loadBrainIndex());
    await store.refreshFromBrainHqTrainingJobs({ force: true, processQueued: true });
    return store;
  }

  async refreshFromBrainHqTrainingJobs(options: { force?: boolean; processQueued?: boolean } = {}): Promise<void> {
    if (!options.force && Date.now() - this.lastTrainingHydratedAt < 10_000) {
      return;
    }
    this.lastTrainingHydratedAt = Date.now();
    await this.hydrateFromBrainHqTrainingJobs(Boolean(options.processQueued));
  }

  snapshot(): BrainSnapshot {
    const embeddingTokens = this.chunks.reduce((sum, chunk) => sum + chunk.tokenCount, 0);
    const sources = this.sourceManifest();
    const privateEmailBytesAvailable = sources.reduce((sum, source) => sum + source.bytes, 0);
    const embeddingCost = calculateEmbeddingCost({
      model: "text-embedding-3-small",
      inputTokens: embeddingTokens
    });
    const realEmailCorpusIndexed = this.indexStatus === "ready" && Boolean(this.index || this.vectorStoreId);
    const indexedDocumentCount = this.index?.corpus.documentCount ?? this.documents.length;
    const indexedChunkCount = this.index?.corpus.chunkCount ?? this.chunks.length;
    const nextStep = this.index
      ? "Real corpus index loaded."
      : this.vectorStoreId && this.documents.length > 0
        ? "Vector memory is connected and uploaded files are available in the visual map."
        : this.vectorStoreId
          ? "Vector memory is connected. The visual map appears after uploaded files or connected sources finish training."
          : "No source memory is indexed yet. Upload files or connect sources, then run training for this client.";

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
      sources,
      skills: this.skills,
      styleProfile: this.styleProfile,
      trainingExamples: this.trainingExamples.map(({ id, createdAt, sourceDocumentId }) => ({ id, createdAt, sourceDocumentId })),
      corpus: {
        clientName: getClientName(),
        indexStatus: this.indexStatus,
        realEmailCorpusIndexed,
        privateEmailBytesAvailable,
        indexedSource: realEmailCorpusIndexed ? "brain_index" : this.indexStatus === "ephemeral_import" ? "ephemeral_upload" : "none",
        messageCount: this.index?.corpus.messageCount ?? this.documents.length,
        sentMessageCount: this.index?.corpus.sentMessageCount ?? this.trainingExamples.length,
        embeddingModel: this.index?.corpus.embeddingModel ?? (this.vectorStoreId ? "openai-vector-store" : null),
        nextStep
      },
      stats: {
        documentCount: indexedDocumentCount,
        chunkCount: indexedChunkCount,
        edgeCount: this.graph.edges.length,
        clusterCount: this.graph.clusters.length,
        estimatedEmbeddingCostUsd: embeddingCost.modelCostUsd,
        estimatedCustomerEmbeddingCostUsd: embeddingCost.customerCostUsd,
        visualNodeCount: this.graph.nodes.length
      },
      pricing: {
        chat: MODEL_PRICING,
        embeddings: EMBEDDING_PRICING,
        markupRate: 0.3
      }
    };
  }

  private sourceManifest(): SourceManifestEntry[] {
    if (this.index?.corpus.sourcePaths?.length) {
      const label = this.index.corpus.sourceLabel || "Indexed source";
      return this.index.corpus.sourcePaths.map((sourcePath, index) => ({
        name: cleanSourceName(sourcePath) || `${label} ${index + 1}`,
        path: sourcePath,
        bytes: 0,
        note: label
      }));
    }

    if (this.documents.length > 0) {
      const grouped = new Map<string, { name: string; path: string; bytes: number; type: SourceType; count: number }>();
      for (const document of this.documents) {
        const name = document.sourceName || document.sourceType || "Uploaded memory";
        const existing =
          grouped.get(name) ??
          ({
            name,
            path: name,
            bytes: 0,
            type: document.sourceType,
            count: 0
          } satisfies { name: string; path: string; bytes: number; type: SourceType; count: number });
        existing.count += 1;
        existing.bytes += numericMetadata(document.metadata.bytes);
        existing.path = String(document.metadata.path ?? document.metadata.storagePath ?? existing.path);
        grouped.set(name, existing);
      }
      return Array.from(grouped.values()).map((source) => ({
        name: source.name,
        path: source.path,
        bytes: source.bytes,
        note: `${source.count.toLocaleString()} indexed ${source.type} ${source.count === 1 ? "item" : "items"}`
      }));
    }

    if (getClientId() === "tong") {
      return tongDatsManifest.map((source) => ({ ...source }));
    }

    return [];
  }

  import(payload: ImportPayload): { importedDocuments: number; state: BrainSnapshot } {
    const documents =
      payload.name.toLowerCase().endsWith(".mbox") || payload.content.startsWith("From ")
        ? parseMbox(payload.content, payload.name)
        : ingestText(payload.content, payload.name, payload.sourceType ?? "text");

    const existingDocumentIds = new Set(this.documents.map((document) => document.id));
    const newDocuments = documents.filter((document) => !existingDocumentIds.has(document.id));
    this.documents = [...newDocuments, ...this.documents];
    if (newDocuments.length > 0) {
      this.rebuild();
    }
    if (newDocuments.length > 0 && this.indexStatus === "unindexed") {
      this.indexStatus = "ephemeral_import";
    }

    return {
      importedDocuments: newDocuments.length,
      state: this.snapshot()
    };
  }

  async query(question: string, model: ChatModel = "gpt-5.5", chatMemory?: ChatMemoryContext, simulationTheme?: string) {
    const chatRecallAnswer = createChatRecallAnswer(question, chatMemory);
    if (chatRecallAnswer) {
      return {
        answer: chatRecallAnswer,
        citations: [],
        activatedNodeIds: [],
        graph: { ...this.graph, queryNode: createQueryPlaceholder(question), activeNodeIds: [] },
        cost: {
          model,
          inputTokens: 0,
          outputTokens: 0,
          modelCostUsd: 0,
          customerCostUsd: 0,
          markupRate: 0.3
        }
      };
    }

    if (this.vectorStoreId) {
      const vectorAnswer = await generateVectorStoreAnswer({
        question,
        vectorStoreId: this.vectorStoreId,
        styleProfile: this.styleProfile,
        skills: this.skills,
        model,
        chatMemory
      });
      if (vectorAnswer) {
        const citations = vectorAnswer.citations ?? [];
        const graph =
          citations.length > 0
            ? activateGraphForCitations(this.graph, this.chunks, this.documents, citations, question, 12)
            : { ...this.graph, queryNode: createQueryPlaceholder(question), activeNodeIds: [] };
        const knowledgeGraph = await buildKnowledgeGraphForQuery(
          simulationTheme,
          question,
          graph,
          this.chunks,
          this.documents
        );
        
        return {
          answer: vectorAnswer.answer,
          citations: vectorAnswer.citations ?? [],
          activatedNodeIds: graph.activeNodeIds,
          graph,
          knowledgeGraph,
          cost: calculateModelCost({
            model,
            inputTokens: vectorAnswer.inputTokens,
            outputTokens: vectorAnswer.outputTokens
          })
        };
      }
    }

    if (this.chunks.length === 0) {
      const generated = await generateGroundedAnswer({
        question,
        citations: [],
        styleProfile: this.styleProfile,
        skills: this.skills,
        model,
        chatMemory
      });
      if (generated) {
        return {
          answer: generated.answer,
          citations: [],
          activatedNodeIds: [],
          graph: { ...this.graph, queryNode: createQueryPlaceholder(question), activeNodeIds: [] },
          cost: calculateModelCost({
            model,
            inputTokens: generated.inputTokens,
            outputTokens: generated.outputTokens
          })
        };
      }

      const answer =
        `${getClientName()}'s memory has not been indexed yet. Upload files or connect sources, then run training before asking archive questions.`;
      return {
        answer,
        citations: [],
        activatedNodeIds: [],
        graph: { ...this.graph, queryNode: createQueryPlaceholder(question), activeNodeIds: [] },
        cost: {
          model,
          inputTokens: 0,
          outputTokens: 0,
          modelCostUsd: 0,
          customerCostUsd: 0,
          markupRate: 0.3
        }
      };
    }

    const response = createChatResponse({
      question,
      documents: this.documents,
      chunks: this.chunks,
      graph: this.graph,
      model
    });
    const generated = await generateGroundedAnswer({
      question,
      citations: response.citations,
      styleProfile: this.styleProfile,
      skills: this.skills,
      model,
      chatMemory
    });
    if (generated) {
      response.answer = generated.answer;
      response.cost = calculateModelCost({
        model,
        inputTokens: generated.inputTokens,
        outputTokens: generated.outputTokens
      });
    }
    this.graph = {
      nodes: response.graph.nodes.map((node) => ({ ...node, activation: undefined })),
      edges: response.graph.edges.filter((edge) => edge.type !== "query"),
      clusters: response.graph.clusters,
      updatedAt: response.graph.updatedAt
    };
    
    const knowledgeGraph = await buildKnowledgeGraphForQuery(
      simulationTheme,
      question,
      response.graph,
      this.chunks,
      this.documents
    );
    
    return { ...response, knowledgeGraph };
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
    return format === "finetune" ? exportFineTuneJsonl(this.documents, this.trainingExamples) : exportRagEvalJsonl(this.chunks);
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
    this.graph = buildSemanticGraph(this.documents, this.chunks, { mode: graphModeForClient() });
  }

  private async hydrateFromBrainHqTrainingJobs(processQueued: boolean): Promise<void> {
    if (this.index?.documents.length) {
      return;
    }

    let jobs: ClientTrainingJob[];
    try {
      jobs = await listClientTrainingJobs(75, { processQueued });
    } catch {
      return;
    }

    const vectorStoreId = jobs.find((job) => job.vectorStoreId)?.vectorStoreId;
    if (vectorStoreId && !this.vectorStoreId) {
      this.vectorStoreId = vectorStoreId;
      this.indexStatus = "ready";
    }

    const documents = documentsFromTrainingJobs(jobs);
    if (documents.length === 0) {
      return;
    }

    const platformDocumentIds = new Set(documents.map((document) => document.id));
    const nonPlatformDocuments = this.documents.filter((document) => !platformDocumentIds.has(document.id) && document.metadata.brainhqTrainingJob !== true);
    this.documents = [...documents, ...nonPlatformDocuments];
    this.indexStatus = "ready";
    this.rebuild();
  }
}

async function buildKnowledgeGraphForQuery(
  simulationTheme: string | undefined,
  question: string,
  graph: SemanticGraph | ActivatedGraph,
  chunks: KnowledgeChunk[],
  documents: KnowledgeDocument[]
) {
  if (simulationTheme !== "knowledge-graph-workflow" || !("activeNodeIds" in graph) || graph.activeNodeIds.length === 0) {
    return undefined;
  }

  const context = collectActivatedMemoryContext(graph, chunks, documents, graph.activeNodeIds);
  if (context.chunkTexts.length === 0) {
    return undefined;
  }

  try {
    return await processKnowledgeGraphWorkflow(
      question,
      context.chunkTexts,
      context.documentTexts.slice(0, 3)
    );
  } catch (error) {
    console.error("Knowledge graph workflow failed:", error);
    return undefined;
  }
}

function graphModeForClient() {
  return getClientId() === TONG_CLIENT_ID ? "legacy" : "knowledge-weave";
}

let storePromise: Promise<BrainStore> | null = null;

export async function getBrainStore(): Promise<BrainStore> {
  storePromise ??= BrainStore.create();
  const store = await storePromise;
  await store.refreshFromBrainHqTrainingJobs();
  return store;
}

export function resetBrainStore(): void {
  resetBrainIndexCacheForTests();
  storePromise = null;
}

export function resetBrainStoreForTests(): void {
  resetBrainStore();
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

function cleanSourceName(sourcePath: string): string {
  return sourcePath.split(/[\\/]/).filter(Boolean).pop() ?? sourcePath;
}

function documentsFromTrainingJobs(jobs: ClientTrainingJob[]): KnowledgeDocument[] {
  const documents: KnowledgeDocument[] = [];
  for (const job of jobs) {
    for (const file of job.files ?? []) {
      const document = documentFromTrainingFile(job, file);
      if (document) {
        documents.push(document);
      }
    }
  }
  return documents;
}

function documentFromTrainingFile(job: ClientTrainingJob, file: ClientTrainingFile): KnowledgeDocument | null {
  const name = file.name?.trim() || file.storedName?.trim() || file.path.split("/").pop() || "";
  if (!name) {
    return null;
  }
  // Old completed uploads can lack an individual file size even though the
  // job total is recorded. For a single-file job that total is authoritative.
  const bytes = file.openaiFileBytes || file.size || (job.fileCount === 1 ? job.totalBytes : 0);
  const status = file.vectorStoreFileStatus || job.status;
  const vectorLine = job.vectorStoreId ? `OpenAI vector store: ${job.vectorStoreId}` : "OpenAI vector store pending";
  const content = [
    `# ${name}`,
    "",
    `${name} was uploaded to ${getClientName()}'s BrainHQ memory.`,
    `Training job: ${job.jobId}`,
    `Training status: ${job.status}`,
    `Vector file status: ${status}`,
    vectorLine,
    file.openaiFileId ? `OpenAI file: ${file.openaiFileId}` : "",
    job.notes ? `Training notes: ${job.notes}` : "",
    `Storage path: ${file.path || "not recorded"}`,
    `File size: ${bytes} bytes`
  ]
    .filter(Boolean)
    .join("\n");

  return {
    id: `training-${stableHash(`${job.jobId}:${file.path || name}`).toString(16)}`,
    title: titleFromFileName(name),
    content,
    sourceType: sourceTypeFromFile(name, file.type),
    sourceName: name,
    createdAt: job.updatedAt || job.createdAt,
    tags: inferTags(`${name}\n${job.notes}\n${file.type}`),
    metadata: {
      bytes,
      brainhqTrainingJob: true,
      path: file.path,
      jobId: job.jobId,
      jobStatus: job.status,
      vectorStoreId: job.vectorStoreId,
      openaiFileId: file.openaiFileId,
      vectorStoreFileStatus: status,
      storedName: file.storedName
    }
  };
}

function sourceTypeFromFile(fileName: string, mimeType: string): SourceType {
  const lower = fileName.toLowerCase();
  if (mimeType.startsWith("image/") || /\.(png|jpe?g|webp|gif|heic)$/i.test(lower)) {
    return "image";
  }
  if (mimeType.includes("pdf") || lower.endsWith(".pdf")) {
    return "pdf";
  }
  if (/\.(doc|docx)$/i.test(lower)) {
    return "doc";
  }
  if (/\.(csv|json|xlsx?|numbers)$/i.test(lower)) {
    return "structured";
  }
  if (/\.(mbox|eml|pst|ost)$/i.test(lower)) {
    return "email";
  }
  if (/\.(txt|md|rtf)$/i.test(lower)) {
    return "text";
  }
  return "text";
}

function titleFromFileName(fileName: string): string {
  return fileName
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 90) || fileName;
}

function numericMetadata(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function createQueryPlaceholder(question: string): GraphNode {
  return {
    id: "query-unindexed",
    label: question,
    type: "query",
    clusterId: "query",
    x: 0,
    y: 0,
    z: 0,
    size: 1,
    color: "#72ff6a",
    importance: 0,
    activation: 1,
    metadata: { query: question }
  };
}

function createChatRecallAnswer(question: string, chatMemory: ChatMemoryContext | undefined): string | null {
  if (!chatMemory || !isChatRecallQuestion(question)) {
    return null;
  }
  const normalizedQuestion = normalizeRecallText(question);
  const priorUserMessages = chatMemory.recentMessages
    .filter((message) => message.role === "user")
    .filter((message) => normalizeRecallText(message.content) !== normalizedQuestion)
    .filter((message) => message.content.trim())
    .slice(-6);

  if (priorUserMessages.length === 0) {
    if (chatMemory.summary.trim()) {
      return `From chat context, I have this prior conversation summary:\n\n${chatMemory.summary}`;
    }
    return "I do not have earlier chat context saved in this conversation yet. Ask a few questions in this chat and I will remember them here.";
  }

  const latest = priorUserMessages[priorUserMessages.length - 1];
  const recentLines = priorUserMessages
    .slice(-5)
    .map((message, index) => `${index + 1}. ${message.content.replace(/\s+/g, " ").trim()}`)
    .join("\n");

  return [
    "From chat context, the most recent thing you asked before this was:",
    "",
    `"${latest.content.replace(/\s+/g, " ").trim()}"`,
    "",
    priorUserMessages.length > 1 ? `Recent earlier questions I still have in this thread:\n${recentLines}` : ""
  ]
    .filter(Boolean)
    .join("\n");
}

function isChatRecallQuestion(question: string): boolean {
  const normalized = question.toLowerCase();
  const asksForPriorChat = /\b(what|which|remind|remember|recap|summari[sz]e|history)\b/.test(normalized);
  const mentionsConversation = /\b(ask|asked|say|said|told|chat|conversation|earlier|before|previous|while ago|last time|minutes ago)\b/.test(normalized);
  return asksForPriorChat && mentionsConversation;
}

function normalizeRecallText(value: string): string {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}
