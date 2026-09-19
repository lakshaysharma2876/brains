import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getOpenAIClient,
  getClientVectorStoreId,
  getChatModel,
  getEmbeddingModel,
  getOrCreateClientAssistant,
  resetOpenAIClientCacheForTests
} from "@/lib/openai";

describe("OpenAI client and environment validation", () => {
  beforeEach(() => {
    resetOpenAIClientCacheForTests();
    delete process.env.OPENAI_API_KEY;
    delete process.env.OPENAI_VECTOR_STORE_ID;
    delete process.env.OPENAI_CHAT_MODEL;
    delete process.env.OPENAI_EMBEDDING_MODEL;
    delete process.env.BRAINHQ_ASSISTANT_NAME;
  });

  describe("getOpenAIClient", () => {
    it("throws when OPENAI_API_KEY is not set", () => {
      expect(() => getOpenAIClient()).toThrow("OPENAI_API_KEY is not configured on this client brain.");
    });

    it("returns an OpenAI instance when OPENAI_API_KEY is configured", () => {
      process.env.OPENAI_API_KEY = "sk-test-key-12345";
      const client = getOpenAIClient();
      expect(client).toBeDefined();
      expect(client.apiKey).toBe("sk-test-key-12345");
    });
  });

  describe("getClientVectorStoreId", () => {
    it("throws when OPENAI_VECTOR_STORE_ID is not set", () => {
      expect(() => getClientVectorStoreId()).toThrow("OPENAI_VECTOR_STORE_ID is not configured on this client brain.");
    });

    it("returns the vector store id when configured", () => {
      process.env.OPENAI_VECTOR_STORE_ID = "vs_12345abcde";
      expect(getClientVectorStoreId()).toBe("vs_12345abcde");
    });
  });

  describe("getChatModel", () => {
    it("defaults to gpt-4o", () => {
      expect(getChatModel()).toBe("gpt-4o");
    });

    it("returns custom chat model when set", () => {
      process.env.OPENAI_CHAT_MODEL = "gpt-4.5-preview";
      expect(getChatModel()).toBe("gpt-4.5-preview");
    });
  });

  describe("getEmbeddingModel", () => {
    it("defaults to text-embedding-3-small", () => {
      expect(getEmbeddingModel()).toBe("text-embedding-3-small");
    });

    it("returns custom embedding model when set", () => {
      process.env.OPENAI_EMBEDDING_MODEL = "text-embedding-3-large";
      expect(getEmbeddingModel()).toBe("text-embedding-3-large");
    });
  });

  describe("getOrCreateClientAssistant", () => {
    it("creates an assistant attached to the client vector store", async () => {
      process.env.OPENAI_API_KEY = "sk-test-key";
      process.env.OPENAI_VECTOR_STORE_ID = "vs_test_store";
      process.env.BRAINHQ_ASSISTANT_NAME = "Custom Assistant";

      const client = getOpenAIClient();
      const createSpy = vi.spyOn(client.beta.assistants, "create").mockResolvedValueOnce({
        id: "asst_123",
        name: "Custom Assistant",
        model: "gpt-4o",
        tools: [{ type: "file_search" }],
        tool_resources: {
          file_search: {
            vector_store_ids: ["vs_test_store"],
          },
        },
      } as any);

      const assistant = await getOrCreateClientAssistant();
      expect(assistant.id).toBe("asst_123");
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Custom Assistant",
          model: "gpt-4o",
          tools: [{ type: "file_search" }],
          tool_resources: {
            file_search: {
              vector_store_ids: ["vs_test_store"],
            },
          },
        })
      );
    });
  });
});
