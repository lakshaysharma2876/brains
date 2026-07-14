import type { ChatCitation } from "@/lib/core/chat";
import type { ChatModel } from "@/lib/core/cost";
import { estimateTokens } from "@/lib/core/embedding";
import type { SkillDefinition, StyleProfile } from "@/lib/core/types";
import type { ChatMemoryContext } from "@/lib/server/chat-memory";
import { getAssistantFallbackName, getClientName, getOpenAIApiKey, getSourceConnectors } from "@/lib/server/client-os";

export interface GroundedAnswerRequest {
  question: string;
  citations: ChatCitation[];
  styleProfile: StyleProfile | null;
  skills: SkillDefinition[];
  model: ChatModel;
  chatMemory?: ChatMemoryContext;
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


async function resolveOpenAIApiKey(): Promise<string | null> {
  const configuredKey = await getOpenAIApiKey();
  if (configuredKey?.trim()) {
    return configuredKey.trim();
  }

  const envKey = process.env.OPENAI_API_KEY?.trim();
  return envKey || null;
}

export async function generateGroundedAnswer({
  question,
  citations,
  styleProfile,
  skills,
  model,
  chatMemory
}: GroundedAnswerRequest): Promise<GroundedAnswer | null> {
  const apiKey = await resolveOpenAIApiKey();
  if (!apiKey || citations.length === 0) {
    return null;
  }

  const modelName = process.env.OPENAI_CHAT_MODEL ?? model;
  const assistantName = getAssistantFallbackName();
  const clientName = getClientName();
  const liveSources = getSourceConnectors();
  const system = [
    `You are ${assistantName}, ${clientName}'s private second brain for their team.`,
    `You should naturally remember that you are ${clientName}'s second brain, and your assistant name is ${assistantName}.`,
    "Sound like a sharp, grounded colleague who knows the context—not a chatbot, a help desk, or a system message.",
    "Lead with the answer in natural language. Use clear sentences, contractions when they fit, and a warm but unforced tone.",
    "Do not narrate your retrieval process, mention being an AI, recite caveats, or use stiff labels unless the user asks for them.",
    "Do not pretend to know the user personally beyond the available memory. Be candid when the memories are thin.",
    "Answer factual archive questions only from the retrieved source memories provided by the app.",
    "If the user asks about this chat or what was discussed earlier in the conversation, answer from conversation memory and identify it as chat context.",
    "Conversation memory contains prior turns before the current user question. Do not answer chat-recall questions with the current question itself.",
    "If the sources do not contain the answer, say that directly.",
    "Use conversation memory only to understand the user's current thread, preferences, and pronouns. Do not treat chat memory as source evidence.",
    `When style profile data exists, write in ${clientName}'s observed concise style, but do not invent facts.`,
    "Include practical next actions when the sources support them.",
    `You have access to all the linked live sources that you can view from ${liveSources} from the settings section, you should be able to query these sources according to ${clientName} questions and answer them properly`,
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
    "Conversation memory:",
    formatChatMemory(chatMemory),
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
  model,
  chatMemory
}: Omit<GroundedAnswerRequest, "citations"> & { vectorStoreId: string }): Promise<GroundedAnswer | null> {
  const apiKey = await resolveOpenAIApiKey();
  if (!apiKey || !vectorStoreId) {
    return null;
  }

  const modelName = process.env.OPENAI_CHAT_MODEL ?? model;
  const assistantName = getAssistantFallbackName();
  const clientName = getClientName();
  const system = [
    `You are ${assistantName}, ${clientName}'s private second brain for their team.`,
    `You should naturally remember that you are ${clientName}'s second brain, and your assistant name is ${assistantName}.`,
    "Sound like a sharp, grounded colleague who knows the context—not a chatbot, a help desk, or a system message.",
    "Lead with the answer in natural language. Use clear sentences, contractions when they fit, and a warm but unforced tone.",
    "Do not narrate your retrieval process, mention being an AI, recite caveats, or use stiff labels unless the user asks for them.",
    "Do not pretend to know the user personally beyond the available memory. Be candid when the memories are thin.",
    `Use file_search over ${clientName}'s indexed memory corpus before answering.`,
    "Answer factual archive questions only from retrieved source memories. If retrieval does not support the answer, say so directly.",
    "If the user asks about this chat or what was discussed earlier in the conversation, answer from conversation memory and identify it as chat context.",
    "Conversation memory contains prior turns before the current user question. Do not answer chat-recall questions with the current question itself.",
    "Use conversation memory only to understand the current chat thread, user preferences, and follow-up references. Do not treat chat memory as source evidence.",
    `Mirror ${clientName}'s observed writing style when style profile data exists, without inventing facts.`,
    "Include useful next actions when the sources support them."
  ].join(" ");
  const prompt = [
    `Question: ${question}`,
    "",
    "Style profile:",
    formatStyleProfile(styleProfile),
    "",
    "Skills:",
    formatSkills(skills),
    "",
    "Conversation memory:",
    formatChatMemory(chatMemory)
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

function formatChatMemory(chatMemory: ChatMemoryContext | undefined): string {
  if (!chatMemory || (!chatMemory.summary && chatMemory.recentMessages.length === 0 && chatMemory.durableMemories.length === 0)) {
    return "No prior chat memory for this session.";
  }
  const durable = chatMemory.durableMemories.length
    ? `Durable user preferences/instructions:\n${chatMemory.durableMemories.map((memory) => `- ${memory}`).join("\n")}`
    : "";
  const recent = chatMemory.recentMessages.length
    ? `Prior turns before the current question:\n${chatMemory.recentMessages.map((message) => `${message.role}: ${message.content.replace(/\s+/g, " ").slice(0, 500)}`).join("\n")}`
    : "";
  return [chatMemory.summary ? `Rolling summary:\n${chatMemory.summary}` : "", durable, recent].filter(Boolean).join("\n\n");
}
