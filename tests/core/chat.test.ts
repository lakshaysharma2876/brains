import { describe, expect, it } from "vitest";
import { createChatResponse } from "@/lib/core/chat";
import { buildSemanticGraph } from "@/lib/core/graph";
import { chunkDocuments } from "@/lib/core/ingestion";
import { seedDocuments } from "@/data/seed-documents";

describe("retrieval chat", () => {
  it("answers with citations, activated graph nodes, and priced usage", () => {
    const chunks = chunkDocuments(seedDocuments, { maxTokens: 80 });
    const graph = buildSemanticGraph(seedDocuments, chunks);

    const response = createChatResponse({
      question: "What did Alpha Project decide and who needs to act?",
      documents: seedDocuments,
      chunks,
      graph
    });

    expect(response.answer).toContain("Alpha Project");
    expect(response.citations.length).toBeGreaterThan(0);
    expect(response.activatedNodeIds.length).toBeGreaterThan(0);
    expect(response.cost.customerCostUsd).toBeGreaterThan(response.cost.modelCostUsd);
    expect(response.cost.markupRate).toBe(0.3);
  });
});
