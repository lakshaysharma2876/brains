import { describe, expect, it } from "vitest";
import { calculateEmbeddingCost, calculateModelCost, MODEL_PRICING } from "@/lib/core/cost";

describe("cost calculation", () => {
  it("applies current gpt-5.5 input/output pricing and 30 percent markup", () => {
    const cost = calculateModelCost({
      model: "gpt-5.5",
      inputTokens: 1_000_000,
      outputTokens: 1_000_000
    });

    expect(MODEL_PRICING["gpt-5.5"].inputPerMillion).toBe(5);
    expect(MODEL_PRICING["gpt-5.5"].outputPerMillion).toBe(30);
    expect(cost.modelCostUsd).toBeCloseTo(35, 5);
    expect(cost.customerCostUsd).toBeCloseTo(45.5, 5);
    expect(cost.markupRate).toBe(0.3);
  });

  it("prices text-embedding-3-small ingestion with markup", () => {
    const cost = calculateEmbeddingCost({
      model: "text-embedding-3-small",
      inputTokens: 1_000_000
    });

    expect(cost.modelCostUsd).toBeCloseTo(0.02, 5);
    expect(cost.customerCostUsd).toBeCloseTo(0.026, 5);
  });
});
