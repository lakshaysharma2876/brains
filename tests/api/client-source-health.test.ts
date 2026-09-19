import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getSourceHealth } from "@/app/api/client/source-health/route";
import { GET as getClientStatus } from "@/app/api/client/status/route";
import { GET as getSourceSync, POST as postSourceSync } from "@/app/api/client/source-sync/route";
import { resetOpenAIClientCacheForTests } from "@/lib/openai";

vi.mock("@/lib/server/client-os", async () => {
  const actual = await vi.importActual<typeof import("@/lib/server/client-os")>("@/lib/server/client-os");
  return {
    ...actual,
    syncClientSources: vi.fn().mockResolvedValue({
      syncedConnections: 1,
      ingestedMemories: 5,
      uploadedFiles: ["file_123"],
      errors: [],
      connections: []
    })
  };
});

describe("Client health, status, and source sync endpoints", () => {
  beforeEach(() => {
    resetOpenAIClientCacheForTests();
    delete process.env.OPENAI_API_KEY;
    delete process.env.OPENAI_VECTOR_STORE_ID;
    delete process.env.OPENAI_CHAT_MODEL;
    delete process.env.OPENAI_EMBEDDING_MODEL;
    delete process.env.CLIENT_SOURCE_SECRET;
    delete process.env.CLIENT_OS_ADMIN_TOKEN;
    delete process.env.BRAINHQ_CLIENT_ID;
  });

  describe("GET /api/client/source-health", () => {
    it("returns error status 500 when OPENAI_VECTOR_STORE_ID or API key are missing", async () => {
      const response = await getSourceHealth(new Request("http://localhost/api/client/source-health"));
      const json = await response.json();

      expect(response.status).toBe(500);
      expect(json.status).toBe("error");
      expect(json.error).toContain("OPENAI_API_KEY");
    });

    it("returns healthy vector store status when reachable", async () => {
      process.env.OPENAI_API_KEY = "sk-test-key";
      process.env.OPENAI_VECTOR_STORE_ID = "vs_test_store";

      const openaiModule = await import("@/lib/openai");
      const client = openaiModule.getOpenAIClient();
      const vectorStores = client.vectorStores || (client as any).beta?.vectorStores;
      vi.spyOn(vectorStores, "retrieve").mockResolvedValueOnce({
        id: "vs_test_store",
        status: "completed",
        file_counts: {
          in_progress: 0,
          completed: 10,
          failed: 0,
          cancelled: 0,
          total: 10
        }
      } as any);

      const response = await getSourceHealth(new Request("http://localhost/api/client/source-health"));
      const json = await response.json();

      expect(response.status).toBe(200);
      expect(json).toEqual({
        status: "healthy",
        vectorStoreId: "vs_test_store",
        vectorStoreStatus: "completed",
        fileCounts: {
          in_progress: 0,
          completed: 10,
          failed: 0,
          cancelled: 0,
          total: 10
        }
      });
    });
  });

  describe("GET /api/client/status", () => {
    it("returns status overview for client", async () => {
      process.env.BRAINHQ_CLIENT_ID = "test-client";
      process.env.OPENAI_API_KEY = "sk-test-key";
      process.env.OPENAI_VECTOR_STORE_ID = "vs_test_store";

      const openaiModule = await import("@/lib/openai");
      const client = openaiModule.getOpenAIClient();
      const vectorStores = client.vectorStores || (client as any).beta?.vectorStores;
      vi.spyOn(vectorStores, "retrieve").mockResolvedValueOnce({
        id: "vs_test_store",
        status: "completed",
        file_counts: {
          in_progress: 0,
          completed: 5,
          failed: 0,
          cancelled: 0,
          total: 5
        }
      } as any);

      const response = await getClientStatus(new Request("http://localhost/api/client/status"));
      const json = await response.json();

      expect(response.status).toBe(200);
      expect(json.status).toBe("healthy");
      expect(json.clientId).toBe("test-client");
      expect(json.chatModel).toBe("gpt-4o");
      expect(json.embeddingModel).toBe("text-embedding-3-small");
      expect(json.vectorStore.id).toBe("vs_test_store");
      expect(json.vectorStore.status).toBe("completed");
    });
  });

  describe("source sync authentication", () => {
    it("rejects unauthorized sync requests with 401", async () => {
      const getRes = await getSourceSync(new Request("http://localhost/api/client/source-sync"));
      expect(getRes.status).toBe(401);

      const postRes = await postSourceSync(new Request("http://localhost/api/client/source-sync", { method: "POST" }));
      expect(postRes.status).toBe(401);
    });

    it("allows sync requests authorized via CLIENT_SOURCE_SECRET", async () => {
      process.env.CLIENT_SOURCE_SECRET = "secret-source-token";

      const getRes = await getSourceSync(
        new Request("http://localhost/api/client/source-sync", {
          headers: { authorization: "Bearer secret-source-token" }
        })
      );
      expect(getRes.status).toBe(200);
      const getJson = await getRes.json();
      expect(getJson.syncedConnections).toBe(1);

      const postRes = await postSourceSync(
        new Request("http://localhost/api/client/source-sync", {
          method: "POST",
          headers: { authorization: "Bearer secret-source-token" }
        })
      );
      expect(postRes.status).toBe(200);
    });

    it("allows sync requests authorized via CLIENT_OS_ADMIN_TOKEN", async () => {
      process.env.CLIENT_OS_ADMIN_TOKEN = "admin-os-token";

      const postRes = await postSourceSync(
        new Request("http://localhost/api/client/source-sync", {
          method: "POST",
          headers: { authorization: "Bearer admin-os-token" }
        })
      );
      expect(postRes.status).toBe(200);
    });
  });
});
