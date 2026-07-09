import { calculateModelCost } from "./cost";
import { embedText, estimateTokens } from "./embedding";
import { activateGraphForQuery } from "./graph";
import { ExactVectorIndex } from "./vector-index";
import type { ActivatedGraph, CostEstimate, KnowledgeChunk, KnowledgeDocument, SemanticGraph } from "./types";

export interface ChatRequest {
  question: string;
  documents: KnowledgeDocument[];
  chunks: KnowledgeChunk[];
  graph: SemanticGraph;
  model?: "gpt-5.5" | "gpt-5.4" | "gpt-5.4-mini";
}

export interface ChatCitation {
  documentId: string;
  chunkId: string;
  title: string;
  sourceName: string;
  score: number;
  excerpt: string;
}

export interface ChatResponse {
  answer: string;
  citations: ChatCitation[];
  activatedNodeIds: string[];
  graph: ActivatedGraph;
  cost: CostEstimate;
}

//temperature
const MIN_STRONG_RETRIEVAL_SCORE = 0.3;

export function createChatResponse({ question, documents, chunks, graph, model = "gpt-5.5" }: ChatRequest): ChatResponse {
  const assistantName = process.env.BRAINHQ_ASSISTANT_NAME ?? process.env.NEXT_PUBLIC_BRAINHQ_ASSISTANT_NAME ?? "Personal Assistant";
  const documentById = new Map(documents.map((document) => [document.id, document]));
  const index = new ExactVectorIndex();
  index.upsert(
    chunks.map((chunk) => ({
      id: chunk.id,
      vector: chunk.embedding ?? embedText(chunk.text).vector,
      metadata: {
        documentId: chunk.documentId,
        text: chunk.text
      }
    }))
  );

  const retrievals = index.search(embedText(question).vector, { limit: 5 });
  const topScore = retrievals[0]?.score ?? 0;
  if (topScore < MIN_STRONG_RETRIEVAL_SCORE) {
    const answer = `That answer is not indexed strongly enough in ${assistantName}'s source memories yet. Ask with a name, project, or date, or request a new training update.`;
    const graphForNoMatch = activateGraphForQuery(graph, chunks, question, 0);
    return {
      answer,
      citations: [],
      activatedNodeIds: [],
      graph: {
        ...graphForNoMatch,
        nodes: graph.nodes,
        edges: graph.edges
      },
      cost: calculateModelCost({
        model,
        inputTokens: estimateTokens(question),
        outputTokens: estimateTokens(answer)
      })
    };
  }

  const citations = retrievals.map((result) => {
    const chunk = chunks.find((candidate) => candidate.id === result.id);
    const document = chunk ? documentById.get(chunk.documentId) : undefined;
    return {
      documentId: document?.id ?? String(result.metadata.documentId ?? ""),
      chunkId: result.id,
      title: document?.title ?? "Memory",
      sourceName: document?.sourceName ?? "local",
      score: Number(result.score.toFixed(4)),
      excerpt: String(result.metadata.text ?? "").slice(0, 260)
    };
  });
  const activated = activateGraphForQuery(graph, chunks, question, 12);
  const answer = synthesizeAnswer(question, citations, assistantName);
  const inputTokens = estimateTokens(`${question}\n${citations.map((citation) => citation.excerpt).join("\n")}`);
  const outputTokens = estimateTokens(answer);

  return {
    answer,
    citations,
    activatedNodeIds: activated.activeNodeIds,
    graph: activated,
    cost: calculateModelCost({ model, inputTokens, outputTokens })
  };
}

function synthesizeAnswer(question: string, citations: ChatCitation[], assistantName: string): string {
  if (citations.length === 0) {
    return `I could not find a matching memory for "${question}". Import more source data or add a skill to shape retrieval.`;
  }

  const top = citations[0];
  const supporting = citations.slice(1, 4).map((citation) => citation.title).join(", ");
  const actionSentence = citations
    .map((citation) => citation.excerpt)
    .join(" ")
    .match(/(action item[^.]*\.|approved[^.]*\.|prepare[^.]*\.|review[^.]*\.)/i)?.[0];

  return [
    `The strongest memory is "${top.title}", which connects to ${top.sourceName} with ${(top.score * 100).toFixed(0)}% semantic relevance.`,
    `For ${question}, ${assistantName} found ${citations.length} relevant memories${supporting ? ` across ${supporting}` : ""}.`,
    actionSentence ? `Key signal: ${actionSentence.trim()}` : `Key signal: ${top.excerpt}`,
    "The highlighted graph nodes show where this answer came from so the team can inspect the source trail."
  ].join(" ");
}
