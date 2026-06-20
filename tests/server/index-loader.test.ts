import { afterEach, describe, expect, it, vi } from "vitest";
import { loadBrainIndex, resetBrainIndexCacheForTests } from "@/lib/server/index-loader";
import type { BrainIndex } from "@/lib/core/types";

const originalEnv = { ...process.env };

describe("brain index loader", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    process.env = { ...originalEnv };
    resetBrainIndexCacheForTests();
  });

  it("loads a private brain index from an OpenAI file id", async () => {
    const index: BrainIndex = {
      version: 1,
      builtAt: "2026-06-20T00:00:00.000Z",
      corpus: {
        clientName: "Tong Guan",
        sourceLabel: "Tong Guan Gmail export",
        sourcePaths: ["fixture.mbox"],
        messageCount: 2,
        sentMessageCount: 1,
        documentCount: 1,
        chunkCount: 1,
        embeddingModel: "openai-vector-store",
        embeddingDimensions: 0,
        vectorStoreId: "vs_fixture"
      },
      documents: [],
      chunks: [],
      graph: { nodes: [], edges: [], clusters: [], updatedAt: "2026-06-20T00:00:00.000Z" },
      styleProfile: {
        ownerName: "Tong Guan",
        ownerEmails: ["tong@example.com"],
        sampleCount: 1,
        commonSignoffs: [],
        commonPhrases: [],
        averageSentenceLength: 8,
        toneSummary: "Fixture"
      },
      trainingExamples: []
    };
    process.env.OPENAI_API_KEY = "test-key";
    process.env.OPENAI_BRAIN_INDEX_FILE_ID = "file_fixture";
    delete process.env.BRAIN_INDEX_PATH;
    delete process.env.BRAIN_INDEX_URL;
    const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
      expect(init?.headers).toMatchObject({ authorization: "Bearer test-key" });
      return new Response(JSON.stringify(index), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const loaded = await loadBrainIndex();

    expect(loaded?.corpus.vectorStoreId).toBe("vs_fixture");
    expect(fetchMock).toHaveBeenCalledWith("https://api.openai.com/v1/files/file_fixture/content", expect.any(Object));
  });

  it("falls back to vector-store-only mode when the optional OpenAI brain index file is not downloadable", async () => {
    process.env.OPENAI_API_KEY = "test-key";
    process.env.OPENAI_BRAIN_INDEX_FILE_ID = "file_not_downloadable";
    process.env.OPENAI_VECTOR_STORE_ID = "vs_fixture";
    delete process.env.BRAIN_INDEX_PATH;
    delete process.env.BRAIN_INDEX_URL;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ error: { message: "Not allowed to download files of purpose: assistants" } }), { status: 400 }))
    );
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);

    await expect(loadBrainIndex()).resolves.toBeNull();
    expect(warn).toHaveBeenCalledWith("Failed to load OPENAI_BRAIN_INDEX_FILE_ID: 400. Continuing with OPENAI_VECTOR_STORE_ID only.");
  });
});
