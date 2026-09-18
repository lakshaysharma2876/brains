import { beforeEach, describe, expect, it } from "vitest";
import { GET as getState } from "@/app/api/brain/state/route";
import { POST as importSource } from "@/app/api/brain/import/route";
import { POST as queryBrain } from "@/app/api/brain/query/route";
import { GET as getNode } from "@/app/api/brain/node/[id]/route";
import { GET as exportDataset } from "@/app/api/brain/export/route";
import { GET as getSkills, POST as updateSkills } from "@/app/api/brain/skills/route";
import { createTongAuthToken } from "@/lib/server/client-auth";
import { resetBrainStoreForTests } from "@/lib/server/store";

const AUTH_COOKIE = `tong_client_auth=${createTongAuthToken()}`;

describe("brain API routes", () => {
  beforeEach(() => {
    process.env.BRAINHQ_CLIENT_ID = "tong";
    process.env.BRAINHQ_CLIENT_NAME = "Tong Guan";
    process.env.BRAIN_INDEX_PATH = "data/private/__missing-test-brain-index.json";
    delete process.env.BRAIN_INDEX_URL;
    delete process.env.OPENAI_BRAIN_INDEX_FILE_ID;
    delete process.env.OPENAI_VECTOR_STORE_ID;
    resetBrainStoreForTests();
  });

  it("requires the Tong client passphrase cookie", async () => {
    const response = await getState(new Request("http://localhost/api/brain/state"));
    const json = await response.json();

    expect(response.status).toBe(401);
    expect(json.error).toContain("Passphrase");
  });

  it("returns an unindexed Tong Dats state with no synthetic memories", async () => {
    const response = await getState(authedRequest("http://localhost/api/brain/state"));
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json.graph.nodes.length).toBe(0);
    expect(json.sources[0].name).toBe("Set1.zip");
    expect(json.stats.documentCount).toBe(0);
    expect(json.stats.chunkCount).toBe(0);
    expect(json.corpus.clientName).toBe("Tong Guan");
    expect(json.corpus.indexStatus).toBe("unindexed");
    expect(json.corpus.realEmailCorpusIndexed).toBe(false);
    expect(json.corpus.indexedSource).toBe("none");
  });

  it("imports text-like content into a temporary index and rebuilds the graph", async () => {
    const response = await importSource(
      authedRequest("http://localhost/api/brain/import", {
        method: "POST",
        body: JSON.stringify({
          name: "new-note.txt",
          content: "Client Beta asked Krishna to prepare a pricing proposal and legal summary.",
          sourceType: "text"
        }),
        headers: { "content-type": "application/json" }
      })
    );
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json.importedDocuments).toBe(1);
    expect(json.state.stats.documentCount).toBe(1);
    expect(json.state.corpus.indexStatus).toBe("ephemeral_import");
    expect(json.state.corpus.realEmailCorpusIndexed).toBe(false);
    expect(json.state.graph.nodes.some((node: { label: string }) => node.label.includes("Client Beta"))).toBe(true);
  });

  it("deduplicates repeated imports by document id", async () => {
    const request = () =>
      importSource(
        authedRequest("http://localhost/api/brain/import", {
          method: "POST",
          body: JSON.stringify({
            name: "duplicate-note.txt",
            content: "Client Beta asked Krishna to prepare a pricing proposal and legal summary.",
            sourceType: "text"
          }),
          headers: { "content-type": "application/json" }
        })
      );

    await request();
    const response = await request();
    const json = await response.json();

    expect(json.importedDocuments).toBe(0);
    expect(json.state.stats.documentCount).toBe(1);
  });

  it("refuses memory answers until the real corpus is indexed", async () => {
    const response = await queryBrain(
      authedRequest("http://localhost/api/brain/query", {
        method: "POST",
        body: JSON.stringify({ question: "Who is Tong Guan?" }),
        headers: { "content-type": "application/json" }
      })
    );
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json.answer).toContain("has not been indexed");
    expect(json.citations).toHaveLength(0);
    expect(json.activatedNodeIds).toHaveLength(0);
    expect(json.cost.customerCostUsd).toBe(0);
  });

  it("returns node details by id", async () => {
    await importSource(
      authedRequest("http://localhost/api/brain/import", {
        method: "POST",
        body: JSON.stringify({
          name: "node-note.txt",
          content:
            "Client Beta asked Krishna to prepare a pricing proposal and legal summary. ".repeat(40) +
            "The team also needs follow up owners, project scope, finance review, and an operations handoff.",
          sourceType: "text"
        }),
        headers: { "content-type": "application/json" }
      })
    );
    const state = await (await getState(authedRequest("http://localhost/api/brain/state"))).json();
    const nodeId = state.graph.nodes[0].id;
    const response = await getNode(authedRequest(`http://localhost/api/brain/node/${encodeURIComponent(nodeId)}`), {
      params: Promise.resolve({ id: encodeURIComponent(nodeId) })
    });
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json.node.id).toBe(nodeId);
    expect(json.neighbors.length).toBeGreaterThan(0);
  });

  it("exports RAG and fine-tuning datasets", async () => {
    await importSource(
      authedRequest("http://localhost/api/brain/import", {
        method: "POST",
        body: JSON.stringify({
          name: "export-note.txt",
          content: "Client Beta asked Krishna to prepare a pricing proposal and legal summary.",
          sourceType: "text"
        }),
        headers: { "content-type": "application/json" }
      })
    );
    const ragResponse = await exportDataset(authedRequest("http://localhost/api/brain/export?format=rag"));
    const fineTuneResponse = await exportDataset(authedRequest("http://localhost/api/brain/export?format=finetune"));

    expect(ragResponse.status).toBe(200);
    expect(await ragResponse.text()).toContain("expected_chunk_id");
    expect(await fineTuneResponse.text()).toContain("\"messages\"");
  });

  it("updates skills.md style memory instructions", async () => {
    const update = await updateSkills(
      authedRequest("http://localhost/api/brain/skills", {
        method: "POST",
        body: JSON.stringify({ markdown: "# Follow Up\nAlways include owner and due date." }),
        headers: { "content-type": "application/json" }
      })
    );
    const get = await getSkills(authedRequest("http://localhost/api/brain/skills"));
    const json = await get.json();

    expect(update.status).toBe(200);
    expect(json.skills[0].name).toBe("Follow Up");
  });
});

function authedRequest(input: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("cookie", `tong_client_auth=${createTongAuthToken()}`);
  return new Request(input, { ...init, headers });
}
