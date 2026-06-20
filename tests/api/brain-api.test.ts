import { beforeEach, describe, expect, it } from "vitest";
import { GET as getState } from "@/app/api/brain/state/route";
import { POST as importSource } from "@/app/api/brain/import/route";
import { POST as queryBrain } from "@/app/api/brain/query/route";
import { GET as getNode } from "@/app/api/brain/node/[id]/route";
import { GET as exportDataset } from "@/app/api/brain/export/route";
import { GET as getSkills, POST as updateSkills } from "@/app/api/brain/skills/route";
import { resetBrainStoreForTests } from "@/lib/server/store";

describe("brain API routes", () => {
  beforeEach(() => {
    resetBrainStoreForTests();
  });

  it("returns seeded graph state and Tong Dats manifest", async () => {
    const response = await getState();
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json.graph.nodes.length).toBeGreaterThan(0);
    expect(json.sources[0].name).toBe("Set1.zip");
    expect(json.stats.documentCount).toBeGreaterThan(0);
  });

  it("imports text-like content and rebuilds the graph", async () => {
    const response = await importSource(
      new Request("http://localhost/api/brain/import", {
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
    expect(json.state.stats.documentCount).toBeGreaterThan(6);
    expect(json.state.graph.nodes.some((node: { label: string }) => node.label.includes("Client Beta"))).toBe(true);
  });

  it("runs retrieval chat and returns graph activation with cost", async () => {
    const response = await queryBrain(
      new Request("http://localhost/api/brain/query", {
        method: "POST",
        body: JSON.stringify({ question: "What were Alpha Project decisions and action items?" }),
        headers: { "content-type": "application/json" }
      })
    );
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json.answer).toContain("Alpha Project");
    expect(json.activatedNodeIds.length).toBeGreaterThan(0);
    expect(json.cost.customerCostUsd).toBeGreaterThan(json.cost.modelCostUsd);
  });

  it("returns node details by id", async () => {
    const state = await (await getState()).json();
    const nodeId = state.graph.nodes[0].id;
    const response = await getNode(new Request(`http://localhost/api/brain/node/${encodeURIComponent(nodeId)}`), {
      params: Promise.resolve({ id: encodeURIComponent(nodeId) })
    });
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json.node.id).toBe(nodeId);
    expect(json.neighbors.length).toBeGreaterThan(0);
  });

  it("exports RAG and fine-tuning datasets", async () => {
    const ragResponse = await exportDataset(new Request("http://localhost/api/brain/export?format=rag"));
    const fineTuneResponse = await exportDataset(new Request("http://localhost/api/brain/export?format=finetune"));

    expect(ragResponse.status).toBe(200);
    expect(await ragResponse.text()).toContain("expected_chunk_id");
    expect(await fineTuneResponse.text()).toContain("\"messages\"");
  });

  it("updates skills.md style memory instructions", async () => {
    const update = await updateSkills(
      new Request("http://localhost/api/brain/skills", {
        method: "POST",
        body: JSON.stringify({ markdown: "# Follow Up\nAlways include owner and due date." }),
        headers: { "content-type": "application/json" }
      })
    );
    const get = await getSkills();
    const json = await get.json();

    expect(update.status).toBe(200);
    expect(json.skills[0].name).toBe("Follow Up");
  });
});
