import { NextResponse } from "next/server";
import { getOpenAIClient, getClientVectorStoreId } from "@/lib/openai";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request) {
  try {
    const openai = getOpenAIClient();
    const vectorStoreId = getClientVectorStoreId();
    const vectorStores = openai.vectorStores || (openai as any).beta?.vectorStores;

    const vectorStore = await vectorStores.retrieve(vectorStoreId);

    return NextResponse.json({
      status: "healthy",
      vectorStoreId: vectorStore.id,
      vectorStoreStatus: vectorStore.status,
      fileCounts: vectorStore.file_counts,
    });
  } catch (error) {
    return NextResponse.json(
      {
        status: "error",
        error: error instanceof Error ? error.message : "Vector store unreachable",
      },
      { status: 500 }
    );
  }
}
