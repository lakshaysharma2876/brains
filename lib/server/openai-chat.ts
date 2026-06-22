import { estimateTokens } from "@/lib/core/embedding";
import type { ChatCitation } from "@/lib/core/chat";
import type { ChatModel } from "@/lib/core/cost";
import type { SkillDefinition, StyleProfile } from "@/lib/core/types";

export interface GroundedAnswerRequest {
  question: string;
  citations: ChatCitation[];
  styleProfile: StyleProfile | null;
  skills: SkillDefinition[];
  model: ChatModel;
}

export interface GroundedAnswer {
  answer: string;
  inputTokens: number;
  outputTokens: number;
  citations?: ChatCitation[];
}

type OpenAIResponse = {
  output_text?: string;
  output?: Array<{
    type?: string;
    content?: Array<{ text?: string }>;
    results?: Array<{
      file_id?: string;
      filename?: string;
      score?: number;
      text?: string;
      content?: Array<{ text?: string }>;
      attributes?: Record<string, string | number | boolean>;
    }>;
  }>;
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
  };
  error?: unknown;
};

export async function generateGroundedAnswer({
  question,
  citations,
  styleProfile,
  skills,
  model
}: GroundedAnswerRequest): Promise<GroundedAnswer | null> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey || citations.length === 0) {
    return null;
  }

  const modelName = process.env.OPENAI_CHAT_MODEL ?? model;
  const system = [
    "You are Tony G, Tong Guan's private second brain for his team.",
    "You should naturally remember that you are Tong's second brain, but your real assistant name is Tony G.",
    "Answer only from the retrieved source memories provided by the app.",
    "If the sources do not contain the answer, say that directly.",
    "When style profile data exists, write in Tong's observed concise email style, but do not invent facts.",
    "Include practical next actions when the sources support them."
  ].join(" ");
  const memoryText = citations
    .map(
      (citation, index) =>
        `[${index + 1}] ${citation.title}\nSource: ${citation.sourceName}\nScore: ${citation.score}\nExcerpt: ${citation.excerpt}`
    )
    .join("\n\n");
  const prompt = [
    `Question: ${question}`,
    "",
    "Style profile:",
    formatStyleProfile(styleProfile),
    "",
    "Skills:",
    formatSkills(skills),
    "",
    "Retrieved memories:",
    memoryText
  ].join("\n");

  const json = await callResponsesApi(apiKey, {
    model: modelName,
    input: [
      { role: "system", content: system },
      { role: "user", content: prompt }
    ]
  });
  if (!json) {
    return null;
  }

  const answer = extractText(json).trim();
  if (!answer) {
    return null;
  }

  return {
    answer,
    inputTokens: json.usage?.input_tokens ?? estimateTokens(`${system}\n${prompt}`),
    outputTokens: json.usage?.output_tokens ?? estimateTokens(answer)
  };
}

export async function generateVectorStoreAnswer({
  question,
  vectorStoreId,
  styleProfile,
  skills,
  model
}: Omit<GroundedAnswerRequest, "citations"> & { vectorStoreId: string }): Promise<GroundedAnswer | null> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey || !vectorStoreId) {
    return null;
  }

  const modelName = process.env.OPENAI_CHAT_MODEL ?? model;
  const system = [
    "You are Tony G, Tong Guan's private second brain for his team.",
    "You should naturally remember that you are Tong's second brain, but your real assistant name is Tony G.",
    "Use file_search over Tong Guan's indexed Gmail corpus before answering.",
    "Answer only from retrieved source memories. If retrieval does not support the answer, say so directly.",
    "Mirror Tong's observed writing style when style profile data exists, without inventing facts.",
    "Include useful next actions when the sources support them."
  ].join(" ");
  const prompt = [
    `Question: ${question}`,
    "",
    "Style profile:",
    formatStyleProfile(styleProfile),
    "",
    "Skills:",
    formatSkills(skills)
  ].join("\n");

  const json = await callResponsesApi(apiKey, {
    model: modelName,
    input: [
      { role: "system", content: system },
      { role: "user", content: prompt }
    ],
    tools: [
      {
        type: "file_search",
        vector_store_ids: [vectorStoreId]
      }
    ],
    include: ["file_search_call.results"]
  });
  if (!json) {
    return null;
  }

  const answer = extractText(json).trim();
  if (!answer) {
    return null;
  }

  return {
    answer,
    citations: parseFileSearchCitations(json),
    inputTokens: json.usage?.input_tokens ?? estimateTokens(`${system}\n${prompt}`),
    outputTokens: json.usage?.output_tokens ?? estimateTokens(answer)
  };
}

export function parseFileSearchCitations(json: OpenAIResponse): ChatCitation[] {
  const fileSearchCalls = json.output?.filter((item) => item.type === "file_search_call" || Array.isArray(item.results)) ?? [];
  return fileSearchCalls.flatMap((call) =>
    (call.results ?? []).map((result, index) => {
      const fileId = result.file_id ?? `file_search_${index}`;
      const title = result.filename ?? String(result.attributes?.title ?? "OpenAI vector store memory");
      const excerpt = result.text ?? result.content?.map((content) => content.text ?? "").join("\n") ?? "";
      return {
        documentId: fileId,
        chunkId: `${fileId}:${index}`,
        title,
        sourceName: result.filename ?? "OpenAI vector store",
        score: Number((result.score ?? 0).toFixed(4)),
        excerpt: excerpt.slice(0, 260)
      };
    })
  );
}

async function callResponsesApi(apiKey: string, body: Record<string, unknown>): Promise<OpenAIResponse | null> {
  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json"
    },
    body: JSON.stringify(body)
  });
  const json = (await response.json()) as OpenAIResponse;
  if (!response.ok) {
    console.warn("OpenAI response failed", response.status, json.error);
    return null;
  }
  return json;
}

function extractText(json: { output_text?: string; output?: Array<{ content?: Array<{ text?: string }> }> }): string {
  if (json.output_text) {
    return json.output_text;
  }
  return json.output?.flatMap((item) => item.content ?? []).map((content) => content.text ?? "").join("\n") ?? "";
}

function formatStyleProfile(styleProfile: StyleProfile | null): string {
  return styleProfile
    ? [
        `Owner: ${styleProfile.ownerName}`,
        `Observed sent-email samples: ${styleProfile.sampleCount}`,
        `Average sentence length: ${styleProfile.averageSentenceLength}`,
        `Common signoffs: ${styleProfile.commonSignoffs.join(", ") || "none detected"}`,
        `Common phrases: ${styleProfile.commonPhrases.slice(0, 8).join(", ") || "none detected"}`,
        `Tone: ${styleProfile.toneSummary}`
      ].join("\n")
    : "No style profile is loaded yet.";
}

function formatSkills(skills: SkillDefinition[]): string {
  return skills.map((skill) => `# ${skill.name}\n${skill.instruction}`).join("\n\n") || "No custom skills.";
}
