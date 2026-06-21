import { tongDatsManifest } from "@/data/tong-dats-manifest";
import { EMBEDDING_PRICING } from "@/lib/core/cost";
import type { BrainIndex } from "@/lib/core/types";
import { loadBrainIndex } from "@/lib/server/index-loader";

const GIB = 1024 * 1024 * 1024;

export const FILE_SEARCH_PRICING = {
  storagePerGbDayUsd: 0.1,
  freeStorageGb: 1,
  toolCallPerThousandUsd: 2.5,
  source: "https://developers.openai.com/api/docs/pricing"
} as const;

export const CLIENT_PACKAGES = [
  {
    id: "starter",
    name: "Starter Memory",
    dataLimitGb: 5,
    setupUsd: 2500,
    monthlyUsd: 250,
    description: "For a compact inbox, founder archive, or focused project memory."
  },
  {
    id: "growth",
    name: "Growth Brain",
    dataLimitGb: 25,
    setupUsd: 6500,
    monthlyUsd: 650,
    description: "For active teams with multi-year Gmail, Outlook, documents, and images."
  },
  {
    id: "archive",
    name: "Archive Brain",
    dataLimitGb: 75,
    setupUsd: 12000,
    monthlyUsd: 1250,
    description: "For large exports, multiple inboxes, historical projects, and heavy source review."
  },
  {
    id: "enterprise",
    name: "Enterprise Brain",
    dataLimitGb: null,
    setupUsd: null,
    monthlyUsd: null,
    description: "Custom package for multi-client, regulated, or very large private corpora."
  }
] as const;

export type ClientPackageId = (typeof CLIENT_PACKAGES)[number]["id"];

export interface ManagedClient {
  id: string;
  name: string;
  slug: string;
  status: "live" | "needs_index";
  packageId: ClientPackageId;
  clientPath: string;
  sourceLabel: string;
  rawDataBytes: number;
  messageCount: number;
  documentCount: number;
  chunkCount: number;
  sentExampleCount: number;
  visualNodeCount: number;
  vectorStoreId: string | null;
  vectorStoreFileCount: number;
  vectorStoreUsageBytes: number | null;
  vectorStoreStatus: string | null;
  embeddingModel: string | null;
  builtAt: string | null;
  setupApiCostUsd: number;
  estimatedVectorStorageUsdPerDay: number | null;
  estimatedFileSearchToolUsdPerQuery: number;
  trainingSummary: string;
}

export interface AdminDashboardState {
  clients: ManagedClient[];
  packages: typeof CLIENT_PACKAGES;
  pricing: typeof FILE_SEARCH_PRICING;
  openAiPricingSource: string;
}

interface VectorStoreMetadata {
  usageBytes: number | null;
  status: string | null;
}

export async function getAdminDashboardState(): Promise<AdminDashboardState> {
  const index = await loadBrainIndex();
  const tongClient = await getTongClient(index);
  return {
    clients: [tongClient],
    packages: CLIENT_PACKAGES,
    pricing: FILE_SEARCH_PRICING,
    openAiPricingSource: FILE_SEARCH_PRICING.source
  };
}

export function getPackageForDataBytes(bytes: number): ClientPackageId {
  const gigabytes = bytes / 1_000_000_000;
  const packageMatch = CLIENT_PACKAGES.find((candidate) => candidate.dataLimitGb !== null && gigabytes <= candidate.dataLimitGb);
  return packageMatch?.id ?? "enterprise";
}

export function formatAdminBytes(bytes: number): string {
  if (bytes >= 1_000_000_000) {
    return `${(bytes / 1_000_000_000).toFixed(1)} GB`;
  }
  if (bytes >= 1_000_000) {
    return `${(bytes / 1_000_000).toFixed(0)} MB`;
  }
  return `${bytes} B`;
}

async function getTongClient(index: BrainIndex | null): Promise<ManagedClient> {
  const rawDataBytes = tongDatsManifest.reduce((sum, source) => sum + source.bytes, 0);
  const vectorStoreId = index?.corpus.vectorStoreId ?? process.env.OPENAI_VECTOR_STORE_ID ?? null;
  const vectorMetadata = vectorStoreId ? await fetchVectorStoreMetadata(vectorStoreId) : null;
  const visualTokenCount = index?.chunks.reduce((sum, chunk) => sum + chunk.tokenCount, 0) ?? 0;
  const directEmbeddingModel = index?.corpus.embeddingModel && index.corpus.embeddingModel in EMBEDDING_PRICING ? index.corpus.embeddingModel : null;
  const directEmbeddingCostUsd = directEmbeddingModel
    ? (visualTokenCount / 1_000_000) * EMBEDDING_PRICING[directEmbeddingModel as keyof typeof EMBEDDING_PRICING].inputPerMillion
    : 0;
  const usageBytes = vectorMetadata?.usageBytes ?? null;

  return {
    id: "tong",
    name: "Tong Guan",
    slug: "tong",
    status: index || vectorStoreId ? "live" : "needs_index",
    packageId: getPackageForDataBytes(rawDataBytes),
    clientPath: "/client/tong",
    sourceLabel: index?.corpus.sourceLabel ?? "Tong Guan Gmail export",
    rawDataBytes,
    messageCount: index?.corpus.messageCount ?? 0,
    documentCount: index?.corpus.documentCount ?? 0,
    chunkCount: index?.corpus.chunkCount ?? 0,
    sentExampleCount: index?.corpus.sentMessageCount ?? 0,
    visualNodeCount: index?.graph.nodes.length ?? 0,
    vectorStoreId,
    vectorStoreFileCount: index?.corpus.vectorStoreFileCount ?? 0,
    vectorStoreUsageBytes: usageBytes,
    vectorStoreStatus: vectorMetadata?.status ?? null,
    embeddingModel: index?.corpus.embeddingModel ?? (vectorStoreId ? "openai-vector-store" : null),
    builtAt: index?.builtAt ?? null,
    setupApiCostUsd: Number(directEmbeddingCostUsd.toFixed(6)),
    estimatedVectorStorageUsdPerDay: usageBytes === null ? null : estimateVectorStoreStorageCostPerDay(usageBytes),
    estimatedFileSearchToolUsdPerQuery: FILE_SEARCH_PRICING.toolCallPerThousandUsd / 1000,
    trainingSummary: vectorStoreId
      ? "Built with OpenAI Vector Store file_search. The script uploaded text shards and kept a local visual graph sample for the 3D canvas."
      : "No durable vector store is connected yet."
  };
}

function estimateVectorStoreStorageCostPerDay(usageBytes: number): number {
  const billableGb = Math.max(0, usageBytes / GIB - FILE_SEARCH_PRICING.freeStorageGb);
  return Number((billableGb * FILE_SEARCH_PRICING.storagePerGbDayUsd).toFixed(6));
}

async function fetchVectorStoreMetadata(vectorStoreId: string): Promise<VectorStoreMetadata | null> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return null;
  }

  try {
    const response = await fetch(`https://api.openai.com/v1/vector_stores/${vectorStoreId}`, {
      cache: "no-store",
      headers: {
        authorization: `Bearer ${apiKey}`
      }
    });
    if (!response.ok) {
      return null;
    }
    const json = (await response.json()) as { usage_bytes?: number; status?: string };
    return {
      usageBytes: typeof json.usage_bytes === "number" ? json.usage_bytes : null,
      status: json.status ?? null
    };
  } catch {
    return null;
  }
}
