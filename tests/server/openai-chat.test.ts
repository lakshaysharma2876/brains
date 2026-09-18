import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/server/client-os", async () => {
  const actual = await vi.importActual<typeof import("@/lib/server/client-os")>("@/lib/server/client-os");
  return {
    ...actual,
    getAssistantFallbackName: () => "BrainHQ",
    getClientName: () => "Client",
    getSourceConnectors: () => []
  };
});

describe("OpenAI response helpers", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
    delete process.env.OPENAI_API_KEY;
  });

  it("extracts citations from file_search results", async () => {
    const { parseFileSearchCitations } = await import("@/lib/server/openai-chat");
    const citations = parseFileSearchCitations({
      output: [
        {
          type: "file_search_call",
          results: [
            {
              file_id: "file_123",
              filename: "tong-shard-0001.txt",
              score: 0.91,
              text: "Tong asked Krishna to prepare the follow up proposal."
            }
          ]
        }
      ]
    });

    expect(citations).toEqual([
      {
        documentId: "file_123",
        chunkId: "file_123:0",
        title: "tong-shard-0001.txt",
        sourceName: "tong-shard-0001.txt",
        score: 0.91,
        excerpt: "Tong asked Krishna to prepare the follow up proposal."
      }
    ]);
  });

  it("stores an API key locally when Supabase is unavailable", async () => {
    delete process.env.OPENAI_API_KEY;
    const { saveOpenAIApiKey, getOpenAIApiKey, deleteOpenAIApiKey } = await import("@/lib/server/client-os");

    await saveOpenAIApiKey("sk-test-key");
    expect(await getOpenAIApiKey()).toBe("sk-test-key");

    await deleteOpenAIApiKey();
    expect(await getOpenAIApiKey()).toBeNull();
  });

  it("loads the API key dynamically for each request", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        output_text: "The answer is in the retrieved memory.",
        usage: { input_tokens: 12, output_tokens: 4 }
      })
    });
    vi.stubGlobal("fetch", fetchMock);

    const clientOsModule = await import("@/lib/server/client-os");
    vi.spyOn(clientOsModule, "getOpenAIApiKey")
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce("sk-test-key");

    const { generateGroundedAnswer } = await import("@/lib/server/openai-chat");

    const firstResult = await generateGroundedAnswer({
      question: "What happened?",
      citations: [{ title: "Doc", sourceName: "Doc", score: 1, excerpt: "Memo", documentId: "doc-1", chunkId: "doc-1:0" }],
      styleProfile: null,
      skills: [],
      model: "gpt-5.5"
    });

    const secondResult = await generateGroundedAnswer({
      question: "What happened?",
      citations: [{ title: "Doc", sourceName: "Doc", score: 1, excerpt: "Memo", documentId: "doc-1", chunkId: "doc-1:0" }],
      styleProfile: null,
      skills: [],
      model: "gpt-5.5"
    });

    expect(firstResult).toBeNull();
    expect(secondResult?.answer).toBe("The answer is in the retrieved memory.");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({ authorization: "Bearer sk-test-key" });
  });

  it("generates an answer when citations is empty using OpenAI chat completions", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              role: "assistant",
              content: "I am ready to help you with your question."
            }
          }
        ],
        usage: { prompt_tokens: 20, completion_tokens: 10 }
      })
    });
    vi.stubGlobal("fetch", fetchMock);

    const clientOsModule = await import("@/lib/server/client-os");
    vi.spyOn(clientOsModule, "getOpenAIApiKey").mockResolvedValue("sk-test-key");

    const { generateGroundedAnswer } = await import("@/lib/server/openai-chat");

    const result = await generateGroundedAnswer({
      question: "Hello, what can you do?",
      citations: [],
      styleProfile: null,
      skills: [],
      model: "gpt-5.5"
    });

    expect(result).not.toBeNull();
    expect(result?.answer).toBe("I am ready to help you with your question.");
    expect(result?.inputTokens).toBe(20);
    expect(result?.outputTokens).toBe(10);
  });
});
