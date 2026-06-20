import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { getBrainStore, resetBrainStoreForTests } from "@/lib/server/store";
import type { BrainIndex } from "@/lib/core/types";

const originalEnv = { ...process.env };
let tempDir: string | null = null;

describe("brain store", () => {
  afterEach(() => {
    if (tempDir) {
      rmSync(tempDir, { recursive: true, force: true });
      tempDir = null;
    }
    process.env = { ...originalEnv, BRAIN_INDEX_PATH: "data/private/__missing-test-brain-index.json" };
    delete process.env.BRAIN_INDEX_URL;
    delete process.env.OPENAI_BRAIN_INDEX_FILE_ID;
    delete process.env.OPENAI_VECTOR_STORE_ID;
    resetBrainStoreForTests();
  });

  it("reports full corpus counts separately from the bounded visual graph", async () => {
    tempDir = mkdtempSync(join(tmpdir(), "brain-store-test-"));
    const indexPath = join(tempDir, "brain-index.json");
    const index: BrainIndex = {
      version: 1,
      builtAt: "2026-06-20T00:00:00.000Z",
      corpus: {
        clientName: "Tong Guan",
        sourceLabel: "Tong Guan Gmail export",
        sourcePaths: ["fixture.mbox"],
        messageCount: 359933,
        sentMessageCount: 39776,
        documentCount: 358050,
        chunkCount: 358050,
        embeddingModel: "openai-vector-store",
        embeddingDimensions: 64,
        vectorStoreId: "vs_fixture",
        vectorStoreFileCount: 73
      },
      documents: [],
      chunks: [],
      graph: {
        nodes: [
          {
            id: "node_fixture",
            label: "Fixture",
            type: "document",
            clusterId: "cluster_fixture",
            x: 0,
            y: 0,
            z: 0,
            size: 1,
            color: "#72ff6a",
            importance: 1,
            metadata: {}
          }
        ],
        edges: [],
        clusters: [],
        updatedAt: "2026-06-20T00:00:00.000Z"
      },
      styleProfile: {
        ownerName: "Tong Guan",
        ownerEmails: [],
        sampleCount: 0,
        commonSignoffs: [],
        commonPhrases: [],
        averageSentenceLength: 0,
        toneSummary: "Fixture"
      },
      trainingExamples: []
    };
    writeFileSync(indexPath, JSON.stringify(index));
    process.env.BRAIN_INDEX_PATH = indexPath;
    delete process.env.BRAIN_INDEX_URL;
    delete process.env.OPENAI_BRAIN_INDEX_FILE_ID;
    resetBrainStoreForTests();

    const snapshot = (await getBrainStore()).snapshot();

    expect(snapshot.stats.documentCount).toBe(358050);
    expect(snapshot.stats.chunkCount).toBe(358050);
    expect(snapshot.stats.visualNodeCount).toBe(1);
    expect(snapshot.corpus.messageCount).toBe(359933);
    expect(snapshot.corpus.realEmailCorpusIndexed).toBe(true);
  });
});
