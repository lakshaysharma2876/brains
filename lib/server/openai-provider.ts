import { createChatResponse, type ChatRequest, type ChatResponse } from "@/lib/core/chat";

export async function answerWithBestAvailableModel(request: ChatRequest): Promise<ChatResponse> {
  if (!process.env.OPENAI_API_KEY) {
    return createChatResponse(request);
  }

  // The local retriever remains the source of truth for citations and graph activation.
  // Production deployments can replace this with a Responses API call that uses the same retrieved context.
  return createChatResponse(request);
}
