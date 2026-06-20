import { describe, expect, it } from "vitest";
import { createBrainIndex } from "@/lib/core/brain-index";
import { embedText } from "@/lib/core/embedding";
import type { KnowledgeChunk, KnowledgeDocument, StyleProfile } from "@/lib/core/types";

describe("brain index artifact", () => {
  it("keeps all embedded chunks for retrieval while capping the visual graph", () => {
    const documents: KnowledgeDocument[] = Array.from({ length: 12 }, (_, index) => ({
      id: `doc-${index}`,
      title: `Message ${index}`,
      content: `Project memory ${index}`,
      sourceType: "email",
      sourceName: "fixture.mbox",
      createdAt: "2026-01-01T00:00:00.000Z",
      tags: ["project"],
      metadata: {}
    }));
    const chunks: KnowledgeChunk[] = documents.map((document) => ({
      id: `${document.id}:chunk-0`,
      documentId: document.id,
      text: document.content,
      tokenCount: 4,
      embedding: embedText(document.content).vector
    }));
    const styleProfile: StyleProfile = {
      ownerName: "Tong Guan",
      ownerEmails: ["tong@example.com"],
      sampleCount: 0,
      commonSignoffs: [],
      commonPhrases: [],
      averageSentenceLength: 0,
      toneSummary: "No sent-email samples were available."
    };

    const index = createBrainIndex({
      documents,
      chunks,
      styleProfile,
      trainingExamples: [],
      sourcePaths: ["fixture.mbox"],
      embeddingModel: "text-embedding-3-small",
      embeddingDimensions: 1536,
      graphNodeLimit: 5
    });

    expect(index.chunks).toHaveLength(12);
    expect(index.graph.nodes).toHaveLength(5);
    expect(index.corpus.chunkCount).toBe(12);
  });
});
