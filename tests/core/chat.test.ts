import { describe, expect, it } from "vitest";
import { createChatResponse } from "@/lib/core/chat";
import { buildSemanticGraph } from "@/lib/core/graph";
import { chunkDocuments } from "@/lib/core/ingestion";
import type { KnowledgeDocument } from "@/lib/core/types";

const documents: KnowledgeDocument[] = [
  {
    id: "doc-alpha-kickoff",
    title: "Alpha Project Kickoff",
    content:
      "Alpha Project approved the phase two scope. Krishna owns the pricing proposal, legal review owns the MSA summary, and the delivery team needs the February milestone plan.",
    sourceType: "email",
    sourceName: "test-corpus.mbox",
    createdAt: "2026-01-12T10:24:00.000Z",
    tags: ["project", "legal", "finance"],
    metadata: { from: "client@example.com", to: "tong@example.com" }
  },
  {
    id: "doc-misty-studio",
    title: "Misty Interactive Studios Brand Notes",
    content:
      "Misty Interactive Studios should present the platform as a real second brain with source-grounded memories, graph activation, and clear cost visibility.",
    sourceType: "text",
    sourceName: "brand-notes.txt",
    createdAt: "2026-01-13T10:24:00.000Z",
    tags: ["brand"],
    metadata: {}
  }
];

describe("retrieval chat", () => {
  it("answers with citations, activated graph nodes, and priced usage", () => {
    const chunks = chunkDocuments(documents, { maxTokens: 80 });
    const graph = buildSemanticGraph(documents, chunks);

    const response = createChatResponse({
      question: "What did Alpha Project decide and who needs to act?",
      documents,
      chunks,
      graph
    });

    expect(response.answer).toContain("Alpha Project");
    expect(response.citations.length).toBeGreaterThan(0);
    expect(response.activatedNodeIds.length).toBeGreaterThan(0);
    expect(response.cost.customerCostUsd).toBeGreaterThan(response.cost.modelCostUsd);
    expect(response.cost.markupRate).toBe(0.3);
  });

  it("does not hallucinate identity answers when the indexed corpus has no strong match", () => {
    const chunks = chunkDocuments(documents, { maxTokens: 80 });
    const graph = buildSemanticGraph(documents, chunks);

    const response = createChatResponse({
      question: "Who is Tong Guan?",
      documents,
      chunks,
      graph
    });

    expect(response.answer).toContain("not indexed");
    expect(response.citations).toHaveLength(0);
    expect(response.activatedNodeIds).toHaveLength(0);
  });
});
