import type { CostEstimate } from "./types";

export const DEFAULT_MARKUP_RATE = 0.3;

export const MODEL_PRICING = {
  "gpt-5.5": {
    inputPerMillion: 5,
    cachedInputPerMillion: 0.5,
    outputPerMillion: 30,
    source: "https://openai.com/api/pricing/"
  },
  "gpt-5.4": {
    inputPerMillion: 2.5,
    cachedInputPerMillion: 0.25,
    outputPerMillion: 15,
    source: "https://openai.com/api/pricing/"
  },
  "gpt-5.4-mini": {
    inputPerMillion: 0.75,
    cachedInputPerMillion: 0.075,
    outputPerMillion: 4.5,
    source: "https://openai.com/api/pricing/"
  }
} as const;

export const EMBEDDING_PRICING = {
  "text-embedding-3-small": {
    inputPerMillion: 0.02,
    source: "https://developers.openai.com/api/docs/models/text-embedding-3-small"
  },
  "text-embedding-3-large": {
    inputPerMillion: 0.13,
    source: "https://developers.openai.com/api/docs/models/text-embedding-3-small"
  }
} as const;

export type ChatModel = keyof typeof MODEL_PRICING;
export type EmbeddingModel = keyof typeof EMBEDDING_PRICING;

export function calculateModelCost({
  model,
  inputTokens,
  outputTokens,
  markupRate = DEFAULT_MARKUP_RATE
}: {
  model: ChatModel;
  inputTokens: number;
  outputTokens: number;
  markupRate?: number;
}): CostEstimate {
  const pricing = MODEL_PRICING[model];
  const modelCostUsd =
    (inputTokens / 1_000_000) * pricing.inputPerMillion + (outputTokens / 1_000_000) * pricing.outputPerMillion;

  return roundCost({
    model,
    inputTokens,
    outputTokens,
    modelCostUsd,
    customerCostUsd: modelCostUsd * (1 + markupRate),
    markupRate
  });
}

export function calculateEmbeddingCost({
  model,
  inputTokens,
  markupRate = DEFAULT_MARKUP_RATE
}: {
  model: EmbeddingModel;
  inputTokens: number;
  markupRate?: number;
}): CostEstimate {
  const pricing = EMBEDDING_PRICING[model];
  const modelCostUsd = (inputTokens / 1_000_000) * pricing.inputPerMillion;

  return roundCost({
    model,
    inputTokens,
    outputTokens: 0,
    modelCostUsd,
    customerCostUsd: modelCostUsd * (1 + markupRate),
    markupRate
  });
}

function roundCost(cost: CostEstimate): CostEstimate {
  return {
    ...cost,
    modelCostUsd: Number(cost.modelCostUsd.toFixed(8)),
    customerCostUsd: Number(cost.customerCostUsd.toFixed(8))
  };
}
