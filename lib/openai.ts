import OpenAI from "openai";

let cachedClient: { apiKey: string; client: OpenAI } | null = null;

export function getOpenAIClient(): OpenAI {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is not configured on this client brain.");
  }
  if (cachedClient && cachedClient.apiKey === apiKey) {
    return cachedClient.client;
  }
  const client = new OpenAI({ apiKey });
  cachedClient = { apiKey, client };
  return client;
}

export function resetOpenAIClientCacheForTests(): void {
  cachedClient = null;
}

export function getClientVectorStoreId(): string {
  const vectorStoreId = process.env.OPENAI_VECTOR_STORE_ID?.trim();
  if (!vectorStoreId) {
    throw new Error("OPENAI_VECTOR_STORE_ID is not configured on this client brain.");
  }
  return vectorStoreId;
}

export function getChatModel(): string {
  return process.env.OPENAI_CHAT_MODEL?.trim() || "gpt-4o";
}

export function getEmbeddingModel(): string {
  return process.env.OPENAI_EMBEDDING_MODEL?.trim() || "text-embedding-3-small";
}

export async function getOrCreateClientAssistant() {
  const openai = getOpenAIClient();
  const vectorStoreId = getClientVectorStoreId();
  const assistantName = process.env.BRAINHQ_ASSISTANT_NAME || "Second Brain Assistant";

  const assistant = await openai.beta.assistants.create({
    name: assistantName,
    instructions:
      "You are the personal Second Brain assistant. Answer questions using the attached memory vector store and citations.",
    model: getChatModel(),
    tools: [{ type: "file_search" }],
    tool_resources: {
      file_search: {
        vector_store_ids: [vectorStoreId],
      },
    },
  });

  return assistant;
}
