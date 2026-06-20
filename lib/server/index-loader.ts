import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { BrainIndex } from "@/lib/core/types";

const DEFAULT_INDEX_PATH = resolve(process.cwd(), "data/private/brain-index.json");

let cachedIndex: BrainIndex | null | undefined;

export async function loadBrainIndex(): Promise<BrainIndex | null> {
  if (cachedIndex !== undefined) {
    return cachedIndex;
  }

  const remoteUrl = process.env.BRAIN_INDEX_URL;
  if (remoteUrl) {
    const response = await fetch(remoteUrl, { cache: "no-store" });
    if (!response.ok) {
      return handleBrainIndexLoadFailure(`Failed to load BRAIN_INDEX_URL: ${response.status}`);
    }
    cachedIndex = validateBrainIndex((await response.json()) as BrainIndex);
    return cachedIndex;
  }

  const openaiFileId = process.env.OPENAI_BRAIN_INDEX_FILE_ID;
  if (openaiFileId) {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      throw new Error("OPENAI_API_KEY is required when OPENAI_BRAIN_INDEX_FILE_ID is set.");
    }
    const response = await fetch(`https://api.openai.com/v1/files/${openaiFileId}/content`, {
      cache: "no-store",
      headers: {
        authorization: `Bearer ${apiKey}`
      }
    });
    if (!response.ok) {
      return handleBrainIndexLoadFailure(`Failed to load OPENAI_BRAIN_INDEX_FILE_ID: ${response.status}`);
    }
    cachedIndex = validateBrainIndex((await response.json()) as BrainIndex);
    return cachedIndex;
  }

  const indexPath = process.env.BRAIN_INDEX_PATH ? resolve(process.env.BRAIN_INDEX_PATH) : DEFAULT_INDEX_PATH;
  if (!existsSync(indexPath)) {
    cachedIndex = null;
    return cachedIndex;
  }

  cachedIndex = validateBrainIndex(JSON.parse(readFileSync(indexPath, "utf8")) as BrainIndex);
  return cachedIndex;
}

export function resetBrainIndexCacheForTests(): void {
  cachedIndex = undefined;
}

function validateBrainIndex(index: BrainIndex): BrainIndex {
  if (index.version !== 1 || !Array.isArray(index.documents) || !Array.isArray(index.chunks)) {
    throw new Error("Invalid brain index artifact.");
  }
  return index;
}

function handleBrainIndexLoadFailure(message: string): BrainIndex | null {
  if (process.env.OPENAI_VECTOR_STORE_ID) {
    console.warn(`${message}. Continuing with OPENAI_VECTOR_STORE_ID only.`);
    cachedIndex = null;
    return cachedIndex;
  }
  throw new Error(message);
}
