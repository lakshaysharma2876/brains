import type { EmbeddingResult, Vector } from "./types";

export const LOCAL_EMBEDDING_MODEL = "local-hash-embedding-v1";
export const LOCAL_EMBEDDING_DIMENSIONS = 64;

const TOKEN_PATTERN = /[a-z0-9][a-z0-9'_-]*/gi;

const SYNONYM_HINTS: Record<string, string[]> = Object.freeze({
  contract: ["legal", "msa", "agreement", "obligation"],
  legal: ["contract", "msa", "agreement", "privacy"],
  client: ["customer", "account", "project"],
  project: ["scope", "milestone", "action", "client"],
  action: ["owner", "follow", "task", "next"],
  email: ["message", "inbox", "thread"],
  brand: ["marketing", "visual", "studio"],
  finance: ["invoice", "payment", "budget"],
  travel: ["flight", "hotel", "booking"]
});

export function tokenize(text: string): string[] {
  return (text.toLowerCase().match(TOKEN_PATTERN) ?? []).filter((token) => token.length > 1);
}

export function estimateTokens(text: string): number {
  const words = tokenize(text).length;
  return Math.max(1, Math.ceil(words * 1.25));
}

export function embedText(text: string, dimensions = LOCAL_EMBEDDING_DIMENSIONS): EmbeddingResult {
  const tokens = tokenize(text);
  const vector = Array.from({ length: dimensions }, () => 0);
  const weightedTokens = expandTokens(tokens);

  weightedTokens.forEach((token, index) => {
    const hash = stableHash(token);
    const bucket = hash % dimensions;
    const sign = hash % 2 === 0 ? 1 : -1;
    const weight = token.includes(":") ? 0.45 : 1;
    vector[bucket] += sign * weight;

    if (index < weightedTokens.length - 1) {
      const nextHash = stableHash(`${token}|${weightedTokens[index + 1]}`);
      vector[nextHash % dimensions] += (nextHash % 2 === 0 ? 1 : -1) * 0.35;
    }
  });

  return {
    vector: normalize(vector),
    tokenCount: estimateTokens(text),
    dimensions,
    model: LOCAL_EMBEDDING_MODEL
  };
}

export function cosineSimilarity(a: Vector, b: Vector): number {
  const length = Math.min(a.length, b.length);
  let dot = 0;
  let magA = 0;
  let magB = 0;

  for (let index = 0; index < length; index += 1) {
    dot += a[index] * b[index];
    magA += a[index] * a[index];
    magB += b[index] * b[index];
  }

  if (magA === 0 || magB === 0) {
    return 0;
  }

  return Math.max(0, Math.min(1, dot / (Math.sqrt(magA) * Math.sqrt(magB))));
}

export function stableHash(input: string): number {
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function expandTokens(tokens: string[]): string[] {
  const expanded: string[] = [];
  for (const token of tokens) {
    expanded.push(token);
    const hints = Object.hasOwn(SYNONYM_HINTS, token) ? SYNONYM_HINTS[token] : [];
    for (const hint of hints) {
      expanded.push(`hint:${hint}`);
    }
  }
  return expanded;
}

function normalize(vector: Vector): Vector {
  const magnitude = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
  if (magnitude === 0) {
    return vector;
  }
  return vector.map((value) => Number((value / magnitude).toFixed(8)));
}
