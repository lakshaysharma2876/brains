import { describe, expect, it } from "vitest";
import { embedText } from "@/lib/core/embedding";
import { ExactVectorIndex } from "@/lib/core/vector-index";

describe("vector index", () => {
  it("returns nearest chunks sorted by cosine similarity", () => {
    const index = new ExactVectorIndex();
    index.upsert([
      {
        id: "alpha",
        vector: embedText("Alpha project client kickoff action items").vector,
        metadata: { label: "Alpha Project" }
      },
      {
        id: "travel",
        vector: embedText("Flights and hotel booking for Vancouver").vector,
        metadata: { label: "Travel" }
      }
    ]);

    const results = index.search(embedText("client action items for Alpha").vector, { limit: 2 });

    expect(results.map((result) => result.id)).toEqual(["alpha", "travel"]);
    expect(results[0].score).toBeGreaterThan(results[1].score);
    expect(results[0].metadata.label).toBe("Alpha Project");
  });

  it("supports metadata filters", () => {
    const index = new ExactVectorIndex();
    index.upsert([
      { id: "email", vector: embedText("legal contract").vector, metadata: { type: "email" } },
      { id: "pdf", vector: embedText("legal contract").vector, metadata: { type: "pdf" } }
    ]);

    const [result] = index.search(embedText("contract").vector, {
      limit: 5,
      filter: (item) => item.metadata.type === "pdf"
    });

    expect(result.id).toBe("pdf");
  });
});
