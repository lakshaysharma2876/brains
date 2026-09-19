import { NextResponse } from "next/server";
import { getOpenAIClient, getClientVectorStoreId, getChatModel, getEmbeddingModel } from "@/lib/openai";
import { getClientId, getClientName, getAssistantFallbackName } from "@/lib/server/client-os";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request) {
  const clientId = getClientId();
  const clientName = getClientName();
  const assistantName = getAssistantFallbackName();
  const chatModel = getChatModel();
  const embeddingModel = getEmbeddingModel();
  const billingMode = process.env.BRAINHQ_CHAT_BILLING_MODE || "customer_key";

  let vectorStoreStatus = "unconfigured";
  let vectorStoreId: string | null = null;
  let fileCounts: { in_progress: number; completed: number; failed: number; cancelled: number; total: number } | null = null;
  let vectorStoreError: string | null = null;

  try {
    vectorStoreId = getClientVectorStoreId();
    const openai = getOpenAIClient();
    const vectorStores = openai.vectorStores || (openai as any).beta?.vectorStores;
    const vs = await vectorStores.retrieve(vectorStoreId);
    vectorStoreStatus = vs.status;
    fileCounts = vs.file_counts;
  } catch (error) {
    vectorStoreError = error instanceof Error ? error.message : "Vector store unreachable";
    if (vectorStoreId) {
      vectorStoreStatus = "error";
    }
  }

  return NextResponse.json({
    status:
      vectorStoreStatus === "in_progress" || vectorStoreStatus === "completed" || vectorStoreStatus === "ready"
        ? "healthy"
        : vectorStoreStatus === "unconfigured"
          ? "unconfigured"
          : "degraded",
    clientId,
    clientName,
    assistantName,
    chatModel,
    embeddingModel,
    billingMode,
    vectorStore: {
      id: vectorStoreId,
      status: vectorStoreStatus,
      fileCounts,
      error: vectorStoreError,
    }
  });
}
