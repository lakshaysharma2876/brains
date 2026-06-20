import { cosineSimilarity } from "./embedding";
import type { Vector, VectorItem, VectorSearchResult } from "./types";

export interface VectorIndex {
  upsert(items: VectorItem[]): void;
  search(vector: Vector, options?: VectorSearchOptions): VectorSearchResult[];
  all(): VectorItem[];
  clear(): void;
}

export interface VectorSearchOptions {
  limit?: number;
  minScore?: number;
  filter?: (item: VectorItem) => boolean;
}

export class ExactVectorIndex implements VectorIndex {
  private readonly items = new Map<string, VectorItem>();

  upsert(items: VectorItem[]): void {
    for (const item of items) {
      this.items.set(item.id, item);
    }
  }

  search(vector: Vector, options: VectorSearchOptions = {}): VectorSearchResult[] {
    const limit = options.limit ?? 10;
    const minScore = options.minScore ?? 0;

    return Array.from(this.items.values())
      .filter((item) => (options.filter ? options.filter(item) : true))
      .map((item) => ({
        ...item,
        score: cosineSimilarity(vector, item.vector)
      }))
      .filter((item) => item.score >= minScore)
      .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
      .slice(0, limit);
  }

  all(): VectorItem[] {
    return Array.from(this.items.values());
  }

  clear(): void {
    this.items.clear();
  }
}

export const VECTOR_ADAPTERS = [
  "exact-local",
  "pgvector",
  "qdrant",
  "milvus",
  "weaviate",
  "lancedb",
  "faiss",
  "hnsw"
] as const;

export type VectorAdapterName = (typeof VECTOR_ADAPTERS)[number];
