import { describe, expect, it } from "vitest";
import { cosineSimilarity, embedText } from "@/lib/core/embedding";

describe("local deterministic embeddings", () => {
  it("creates stable normalized vectors with token estimates", () => {
    const first = embedText("Alpha Project approved the revised scope and legal review.");
    const second = embedText("Alpha Project approved the revised scope and legal review.");

    expect(first.model).toBe("local-hash-embedding-v1");
    expect(first.dimensions).toBe(64);
    expect(first.tokenCount).toBeGreaterThan(6);
    expect(first.vector).toEqual(second.vector);

    const magnitude = Math.sqrt(first.vector.reduce((sum, value) => sum + value * value, 0));
    expect(magnitude).toBeCloseTo(1, 5);
  });

  it("scores related text above unrelated text", () => {
    const query = embedText("client project contract scope").vector;
    const related = embedText("The client approved the contract scope for the project.").vector;
    const unrelated = embedText("A recipe for sourdough starter and weekend gardening.").vector;

    expect(cosineSimilarity(query, related)).toBeGreaterThan(cosineSimilarity(query, unrelated));
  });

  it("does not treat inherited object keys as synonym hint lists", () => {
    const result = embedText("constructor prototype toString");

    expect(result.vector).toHaveLength(64);
    expect(result.tokenCount).toBeGreaterThan(0);
  });
});
