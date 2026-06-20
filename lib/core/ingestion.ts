import { embedText, estimateTokens, stableHash, tokenize } from "./embedding";
import type { KnowledgeChunk, KnowledgeDocument, SourceType } from "./types";

export interface ChunkOptions {
  maxTokens?: number;
  overlapTokens?: number;
}

export function parseMbox(input: string, sourceName: string): KnowledgeDocument[] {
  return splitMboxMessages(input)
    .map((message, index) => parseMessage(message, sourceName, index))
    .filter((document): document is KnowledgeDocument => Boolean(document));
}

export function ingestText(input: string, sourceName: string, sourceType: SourceType = "text"): KnowledgeDocument[] {
  const title = firstMeaningfulLine(input) || sourceName;
  return [
    {
      id: `doc-${stableHash(`${sourceName}:${input.slice(0, 240)}`).toString(16)}`,
      title,
      content: input.trim(),
      sourceType,
      sourceName,
      createdAt: new Date().toISOString(),
      tags: inferTags(`${title}\n${input}`),
      metadata: { bytes: input.length }
    }
  ];
}

export function chunkDocuments(documents: KnowledgeDocument[], options: ChunkOptions = {}): KnowledgeChunk[] {
  const maxTokens = options.maxTokens ?? 110;
  const overlapTokens = Math.min(options.overlapTokens ?? 16, Math.floor(maxTokens / 2));
  const chunks: KnowledgeChunk[] = [];

  for (const document of documents) {
    const words = tokenize(document.content);
    if (words.length === 0) {
      continue;
    }

    let chunkIndex = 0;
    for (let start = 0; start < words.length; start += Math.max(1, maxTokens - overlapTokens)) {
      const slice = words.slice(start, start + maxTokens);
      if (slice.length === 0) {
        break;
      }

      const text = slice.join(" ");
      chunks.push({
        id: `${document.id}:chunk-${chunkIndex}`,
        documentId: document.id,
        text,
        tokenCount: Math.min(maxTokens, estimateTokens(text)),
        embedding: embedText(`${document.title}\n${text}`).vector,
        metadata: {
          sourceName: document.sourceName,
          sourceType: document.sourceType,
          title: document.title
        }
      });

      chunkIndex += 1;
      if (start + maxTokens >= words.length) {
        break;
      }
    }
  }

  return chunks;
}

export function inferTags(text: string): string[] {
  const lower = text.toLowerCase();
  const tags = new Set<string>();
  const rules: Array<[string, RegExp]> = [
    ["project", /\b(project|milestone|scope|roadmap|kickoff)\b/],
    ["legal", /\b(legal|contract|msa|agreement|privacy|terms)\b/],
    ["finance", /\b(invoice|payment|budget|revenue|cost)\b/],
    ["people", /\b(hiring|team|owner|client|customer|partner)\b/],
    ["travel", /\b(flight|hotel|travel|booking|vancouver)\b/],
    ["operations", /\b(ops|operations|process|workflow|follow up|status)\b/],
    ["brand", /\b(brand|marketing|visual|studio|demo|design)\b/]
  ];

  for (const [tag, pattern] of rules) {
    if (pattern.test(lower)) {
      tags.add(tag);
    }
  }

  if (tags.size === 0) {
    tags.add("memory");
  }

  return Array.from(tags);
}

function splitMboxMessages(input: string): string[] {
  const normalized = input.replace(/\r\n/g, "\n");
  return normalized
    .split(/\n(?=From [^\n]+\n)/g)
    .map((message) => message.trim())
    .filter(Boolean);
}

function parseMessage(message: string, sourceName: string, index: number): KnowledgeDocument | null {
  const withoutEnvelope = message.replace(/^From [^\n]*\n/, "");
  const [rawHeaders, ...bodyParts] = withoutEnvelope.split(/\n\n/);
  const body = bodyParts.join("\n\n").trim();
  if (!body) {
    return null;
  }

  const headers = parseHeaders(rawHeaders);
  const title = headers.subject || `Email ${index + 1}`;
  const date = headers.date ? new Date(headers.date) : new Date(0);
  const createdAt = Number.isNaN(date.getTime()) ? new Date(0).toISOString() : date.toISOString();
  const content = stripMimeNoise(body);

  return {
    id: `email-${stableHash(`${sourceName}:${index}:${title}:${content.slice(0, 120)}`).toString(16)}`,
    title,
    content,
    sourceType: "email",
    sourceName,
    createdAt,
    tags: inferTags(`${title}\n${content}`),
    metadata: {
      from: headers.from,
      to: headers.to,
      date: headers.date,
      subject: title
    }
  };
}

function parseHeaders(rawHeaders: string): Record<string, string> {
  const headers: Record<string, string> = {};
  let current = "";

  for (const line of rawHeaders.split("\n")) {
    if (/^\s/.test(line) && current) {
      headers[current] = `${headers[current]} ${line.trim()}`.trim();
      continue;
    }
    const match = line.match(/^([^:]+):\s*(.*)$/);
    if (!match) {
      continue;
    }
    current = match[1].toLowerCase();
    headers[current] = decodeHeader(match[2].trim());
  }

  return headers;
}

function decodeHeader(value: string): string {
  return value.replace(/=\?UTF-8\?Q\?([^?]+)\?=/gi, (_, encoded: string) =>
    encoded.replace(/_/g, " ").replace(/=([A-F0-9]{2})/gi, (_hex: string, code: string) =>
      String.fromCharCode(Number.parseInt(code, 16))
    )
  );
}

function stripMimeNoise(body: string): string {
  return body
    .replace(/--[a-z0-9=_-]{8,}/gi, "\n")
    .replace(/Content-Type:[^\n]+/gi, "")
    .replace(/Content-Transfer-Encoding:[^\n]+/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function firstMeaningfulLine(input: string): string {
  return input
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0)
    ?.slice(0, 90) ?? "";
}
