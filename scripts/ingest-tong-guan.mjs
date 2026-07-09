#!/usr/bin/env node
import { createReadStream, createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, extname, join, resolve } from "node:path";
import { spawn } from "node:child_process";
import { pipeline } from "node:stream/promises";

const DEFAULT_SOURCE = "/Volumes/External 1/Second Brain Clients/Tong Dats";
const DEFAULT_OUTPUT = "data/private/brain-index.json";
const DEFAULT_OWNER_EMAILS = [
  "tong@dowhatuluv.ca",
  "tong@dwul.io",
  "tongguan@dowhatuluv.ca",
  "tongguan@dwul.io"
];
const STOPWORDS = new Set([
  "about",
  "after",
  "also",
  "and",
  "are",
  "because",
  "been",
  "but",
  "can",
  "for",
  "from",
  "have",
  "into",
  "not",
  "our",
  "that",
  "the",
  "their",
  "then",
  "there",
  "this",
  "was",
  "with",
  "you",
  "your"
]);

const args = parseArgs(process.argv.slice(2));
const clientId = args.clientId ?? process.env.BRAINHQ_CLIENT_ID ?? process.env.NEXT_PUBLIC_BRAINHQ_CLIENT_ID ?? "";
const clientName = args.clientName ?? "Tong Guan";
const graphMode = args.graphMode ?? (isTongClient(clientId, clientName) ? "legacy" : "knowledge-weave");
const sourceLabel = args.sourceLabel ?? `${clientName} Gmail export`;
const vectorStoreName = args.vectorStoreName ?? `${clientName} Gmail Corpus ${new Date().toISOString()}`;
const source = resolve(args.source ?? DEFAULT_SOURCE);
const output = resolve(args.output ?? DEFAULT_OUTPUT);
const embeddingModel = args.embeddingModel ?? "text-embedding-3-small";
const maxMessages = args.maxMessages ? Number(args.maxMessages) : Number.POSITIVE_INFINITY;
const batchSize = args.batchSize ? Number(args.batchSize) : 64;
const graphNodeLimit = args.graphNodeLimit ? Number(args.graphNodeLimit) : 3000;
const maxTrainingExamples = args.maxTrainingExamples ? Number(args.maxTrainingExamples) : 2000;
const shardMaxMessages = args.shardMaxMessages ? Number(args.shardMaxMessages) : 1000;
const shardMaxBytes = args.shardMaxBytes ? Number(args.shardMaxBytes) : 18_000_000;
const ownerEmails = [...DEFAULT_OWNER_EMAILS, ...args.ownerEmail].map((email) => email.toLowerCase());
const useLocalEmbeddings = Boolean(args.localEmbeddings);
const useVectorStore = Boolean(args.vectorStore);
const apiKey = process.env.OPENAI_API_KEY;

if (!existsSync(source)) {
  fail(`Source not found: ${source}`);
}

if (!useLocalEmbeddings && !apiKey) {
  fail("OPENAI_API_KEY is required for real embedding ingestion. Use --local-embeddings only for parser smoke tests.");
}

const state = {
  documents: [],
  chunks: [],
  pendingChunks: [],
  visualDocuments: [],
  visualChunks: [],
  trainingExamples: [],
  sentBodies: [],
  sourcePaths: [],
  sourceMessageCounts: new Map(),
  messageCount: 0,
  documentCount: 0,
  sentMessageCount: 0,
  embeddingDimensions: 0,
  vectorStoreId: args.vectorStoreId ?? "",
  vectorStoreFiles: [],
  currentShard: null,
  shardSequence: 0,
  startedAt: Date.now()
};

console.log(`Starting ${clientName} ingestion from ${source}`);
console.log(`Embedding model: ${useVectorStore ? "OpenAI Vector Store file_search" : useLocalEmbeddings ? "local-hash-embedding-v1 smoke test" : embeddingModel}`);
console.log(`Visual graph mode: ${graphMode}`);
console.log(`Output: ${output}`);

const tempDir = await mkdtemp(join(tmpdir(), "tong-ingest-"));
try {
  if (useVectorStore && !state.vectorStoreId) {
    state.vectorStoreId = await createVectorStore();
    console.log(`Created OpenAI vector store: ${state.vectorStoreId}`);
  }

  await processSource(source);
  if (useVectorStore) {
    await flushVectorShard();
  } else {
    await flushEmbeddings();
  }

  const index = {
    version: 1,
    builtAt: new Date().toISOString(),
    corpus: {
      clientName,
      sourceLabel,
      sourcePaths: state.sourcePaths,
      messageCount: state.messageCount,
      sentMessageCount: state.sentMessageCount,
      documentCount: state.documentCount,
      chunkCount: useVectorStore ? state.documentCount : state.chunks.length,
      embeddingModel: useVectorStore ? "openai-vector-store" : useLocalEmbeddings ? "local-hash-embedding-v1" : embeddingModel,
      embeddingDimensions: state.embeddingDimensions,
      vectorStoreId: state.vectorStoreId || undefined,
      vectorStoreFileCount: state.vectorStoreFiles.length
    },
    documents: useVectorStore ? state.visualDocuments : state.documents,
    chunks: useVectorStore ? state.visualChunks : state.chunks,
    graph: buildGraph(useVectorStore ? state.visualDocuments : state.documents, (useVectorStore ? state.visualChunks : state.chunks).slice(0, graphNodeLimit), { mode: graphMode }),
    styleProfile: buildStyleProfile(),
    trainingExamples: state.trainingExamples
  };

  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, JSON.stringify(index), "utf8");
  let brainIndexFileId = "";
  if (useVectorStore && args.uploadIndexFile !== "false") {
    brainIndexFileId = await uploadOpenAIFile(output, "fine-tune");
    console.log(`Uploaded brain index file: ${brainIndexFileId}`);
  }
  console.log(`Indexed ${state.messageCount.toLocaleString()} messages into ${useVectorStore ? `${state.vectorStoreFiles.length.toLocaleString()} vector-store shard files` : `${state.chunks.length.toLocaleString()} embedded chunks`}.`);
  console.log(`Captured ${state.trainingExamples.length.toLocaleString()} sent-email training examples.`);
  if (state.vectorStoreId) {
    console.log(`OPENAI_VECTOR_STORE_ID=${state.vectorStoreId}`);
  }
  if (brainIndexFileId) {
    console.log(`OPENAI_BRAIN_INDEX_FILE_ID=${brainIndexFileId}`);
  }
  console.log(`Wrote private brain index: ${output}`);
} finally {
  await closeCurrentShard();
  rmSync(tempDir, { recursive: true, force: true });
}

async function processSource(path) {
  if (state.messageCount >= maxMessages) {
    return;
  }

  const stats = statSync(path);
  if (stats.isDirectory()) {
    for (const entry of readdirSync(path).sort((left, right) => left.localeCompare(right))) {
      await processSource(join(path, entry));
      if (state.messageCount >= maxMessages) {
        return;
      }
    }
    return;
  }

  const extension = extname(path).toLowerCase();
  if (extension === ".mbox") {
    await processMboxStream(createReadStream(path, { encoding: "utf8", highWaterMark: 1024 * 1024 }), path);
    return;
  }

  if (extension === ".zip") {
    await processZip(path);
  }
}

async function processZip(zipPath) {
  const entries = (await execText("unzip", ["-Z1", zipPath]))
    .split("\n")
    .map((entry) => entry.trim())
    .filter(Boolean);

  for (const entry of entries) {
    if (state.messageCount >= maxMessages) {
      return;
    }
    const lower = entry.toLowerCase();
    if (lower.endsWith(".mbox")) {
      const child = spawn("unzip", ["-p", zipPath, entry], { stdio: ["ignore", "pipe", "pipe"] });
      const childExit = waitForChild(child);
      watchChildErrors(child, `unzip ${basename(zipPath)}:${entry}`);
      await processMboxStream(child.stdout.setEncoding("utf8"), `${zipPath}::${entry}`, { child, childExit });
    }
  }

  for (const entry of entries) {
    if (state.messageCount >= maxMessages) {
      return;
    }
    if (!entry.toLowerCase().endsWith(".zip")) {
      continue;
    }
    const nestedPath = join(tempDir, `${stableHash(`${zipPath}:${entry}`).toString(16)}-${basename(entry)}`);
    const child = spawn("unzip", ["-p", zipPath, entry], { stdio: ["ignore", "pipe", "pipe"] });
    const childExit = waitForChild(child);
    watchChildErrors(child, `extract nested ${basename(zipPath)}:${entry}`);
    await pipeline(child.stdout, createWriteStream(nestedPath));
    await childExit;
    await processSource(nestedPath);
  }
}

async function processMboxStream(stream, sourceName, childProcess) {
  state.sourcePaths.push(sourceName);
  let buffer = "";
  try {
    for await (const chunk of stream) {
      buffer += chunk;
      const parts = buffer.split(/\n(?=From [^\n]+\n)/g);
      buffer = parts.pop() ?? "";
      for (const part of parts) {
        await handleMessage(part, sourceName);
        if (state.messageCount >= maxMessages) {
          stream.destroy?.();
          childProcess?.child?.kill("SIGTERM");
          return;
        }
      }
    }
    if (buffer.trim() && state.messageCount < maxMessages) {
      await handleMessage(buffer, sourceName);
    }
  } finally {
    await childProcess?.childExit;
  }
}

async function handleMessage(rawMessage, sourceName) {
  const document = parseMessage(rawMessage, sourceName, state.messageCount);
  state.messageCount += 1;
  state.sourceMessageCounts.set(sourceName, (state.sourceMessageCounts.get(sourceName) ?? 0) + 1);

  if (!document || document.content.length < 20) {
    return;
  }

  if (!useVectorStore) {
    state.documents.push(document);
  }
  state.documentCount += 1;
  const chunks = chunkDocument(document);
  if (useVectorStore) {
    await appendDocumentToVectorShard(document);
    addVisualSample(document, chunks);
  } else {
    state.pendingChunks.push(...chunks);
  }

  const from = String(document.metadata.from ?? "").toLowerCase();
  const isSentByOwner = ownerEmails.some((email) => from.includes(email));
  if (isSentByOwner) {
    state.sentMessageCount += 1;
    if (state.sentBodies.length < maxTrainingExamples) {
      state.sentBodies.push(document.content);
    }
    if (state.trainingExamples.length < maxTrainingExamples) {
      state.trainingExamples.push({
        id: `train-${document.id}`,
        sourceDocumentId: document.id,
        prompt: buildTrainingPrompt(document),
        completion: document.content.slice(0, 2800),
        createdAt: document.createdAt
      });
    }
  }

  if (!useVectorStore && state.pendingChunks.length >= batchSize) {
    await flushEmbeddings();
  }

  if (state.messageCount % 500 === 0) {
    const elapsed = Math.max(1, Math.round((Date.now() - state.startedAt) / 1000));
    console.log(
      `Processed ${state.messageCount.toLocaleString()} messages, ${useVectorStore ? state.vectorStoreFiles.length.toLocaleString() : state.chunks.length.toLocaleString()} ${useVectorStore ? "uploaded shards" : "chunks"}, ${elapsed}s elapsed.`
    );
  }
}

function addVisualSample(document, chunks) {
  if (state.visualChunks.length >= graphNodeLimit) {
    return;
  }
  state.visualDocuments.push({ ...document, content: document.content.slice(0, 1800) });
  for (const chunk of chunks) {
    if (state.visualChunks.length >= graphNodeLimit) {
      break;
    }
    state.visualChunks.push({
      ...chunk,
      embedding: embedLocal(`${document.title}\n${chunk.text}`).vector
    });
  }
  state.embeddingDimensions = 64;
}

async function flushEmbeddings() {
  if (state.pendingChunks.length === 0) {
    return;
  }

  const batch = state.pendingChunks.splice(0, batchSize);
  const inputs = batch.map((chunk) => `${chunk.metadata.title}\n${chunk.text}`);
  const vectors = useLocalEmbeddings ? inputs.map((input) => embedLocal(input).vector) : await embedOpenAI(inputs);

  vectors.forEach((embedding, index) => {
    state.embeddingDimensions = embedding.length;
    state.chunks.push({
      ...batch[index],
      embedding
    });
  });

  if (state.pendingChunks.length >= batchSize) {
    await flushEmbeddings();
  }
}

async function embedOpenAI(inputs) {
  let lastError;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const response = await fetch("https://api.openai.com/v1/embeddings", {
        method: "POST",
        headers: {
          authorization: `Bearer ${apiKey}`,
          "content-type": "application/json"
        },
        body: JSON.stringify({
          model: embeddingModel,
          input: inputs
        })
      });
      const json = await response.json();
      if (!response.ok) {
        throw new Error(`OpenAI embeddings failed ${response.status}: ${JSON.stringify(json).slice(0, 400)}`);
      }
      return json.data.sort((left, right) => left.index - right.index).map((item) => item.embedding);
    } catch (error) {
      lastError = error;
      await sleep(750 * (attempt + 1));
    }
  }
  throw lastError;
}

async function appendDocumentToVectorShard(document) {
  if (!state.currentShard || state.currentShard.messageCount >= shardMaxMessages || state.currentShard.bytes >= shardMaxBytes) {
    await flushVectorShard();
    await openVectorShard();
  }

  const entry = formatVectorStoreDocument(document);
  await writeToShard(entry);
  state.currentShard.messageCount += 1;
  state.currentShard.bytes += Buffer.byteLength(entry, "utf8");
}

async function openVectorShard() {
  const path = join(tempDir, `tong-guan-shard-${String(state.shardSequence).padStart(5, "0")}.txt`);
  state.shardSequence += 1;
  state.currentShard = {
    path,
    stream: createWriteStream(path, { encoding: "utf8" }),
    messageCount: 0,
    bytes: 0
  };
}

async function writeToShard(text) {
  const stream = state.currentShard.stream;
  if (stream.write(text)) {
    return;
  }
  await new Promise((resolvePromise) => stream.once("drain", resolvePromise));
}

async function flushVectorShard() {
  if (!state.currentShard || state.currentShard.messageCount === 0) {
    await closeCurrentShard();
    return;
  }

  const shard = state.currentShard;
  await closeCurrentShard();
  const fileId = await uploadOpenAIFile(shard.path, "assistants");
  await attachFileToVectorStore(fileId);
  await waitForVectorStoreFile(fileId);
  state.vectorStoreFiles.push({
    fileId,
    path: basename(shard.path),
    messageCount: shard.messageCount,
    bytes: shard.bytes
  });
  console.log(
    `Uploaded shard ${state.vectorStoreFiles.length.toLocaleString()}: ${shard.messageCount.toLocaleString()} messages, ${formatBytes(shard.bytes)}, file ${fileId}`
  );
  rmSync(shard.path, { force: true });
}

async function closeCurrentShard() {
  if (!state.currentShard) {
    return;
  }
  const stream = state.currentShard.stream;
  await new Promise((resolvePromise, rejectPromise) => {
    stream.once("error", rejectPromise);
    stream.end(resolvePromise);
  });
  state.currentShard = null;
}

function formatVectorStoreDocument(document) {
  return [
    `Memory-ID: ${document.id}`,
    `Subject: ${document.title}`,
    `Date: ${document.createdAt}`,
    `From: ${document.metadata.from ?? ""}`,
    `To: ${document.metadata.to ?? ""}`,
    `CC: ${document.metadata.cc ?? ""}`,
    `Source: ${document.sourceName}`,
    `Tags: ${document.tags.join(", ")}`,
    "",
    document.content,
    "",
    "\n--- END MEMORY ---\n\n"
  ].join("\n");
}

async function createVectorStore() {
  const json = await openaiJson("https://api.openai.com/v1/vector_stores", {
    method: "POST",
    body: JSON.stringify({
      name: vectorStoreName
    })
  });
  return json.id;
}

async function uploadOpenAIFile(path, purpose) {
  const form = new FormData();
  form.set("purpose", purpose);
  form.set("file", new Blob([readFileSync(path)], { type: "text/plain" }), basename(path));
  const response = await fetch("https://api.openai.com/v1/files", {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`
    },
    body: form
  });
  const json = await response.json();
  if (!response.ok) {
    throw new Error(`OpenAI file upload failed ${response.status}: ${JSON.stringify(json).slice(0, 500)}`);
  }
  return json.id;
}

async function attachFileToVectorStore(fileId) {
  await openaiJson(`https://api.openai.com/v1/vector_stores/${state.vectorStoreId}/files`, {
    method: "POST",
    body: JSON.stringify({ file_id: fileId })
  });
}

async function waitForVectorStoreFile(fileId) {
  for (let attempt = 0; attempt < 180; attempt += 1) {
    const json = await openaiJson(`https://api.openai.com/v1/vector_stores/${state.vectorStoreId}/files/${fileId}`, {
      method: "GET"
    });
    if (json.status === "completed") {
      return;
    }
    if (json.status === "failed" || json.status === "cancelled") {
      throw new Error(`Vector store indexing ${json.status} for ${fileId}: ${JSON.stringify(json.last_error ?? {})}`);
    }
    await sleep(Math.min(10_000, 1000 + attempt * 250));
  }
  throw new Error(`Timed out waiting for vector store indexing: ${fileId}`);
}

async function openaiJson(url, init) {
  const response = await fetch(url, {
    ...init,
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
      ...(init.headers ?? {})
    }
  });
  const json = await response.json();
  if (!response.ok) {
    throw new Error(`OpenAI request failed ${response.status}: ${JSON.stringify(json).slice(0, 500)}`);
  }
  return json;
}

function parseMessage(message, sourceName, index) {
  const withoutEnvelope = message.replace(/^From [^\n]*\n/, "");
  const boundary = withoutEnvelope.search(/\n\s*\n/);
  if (boundary === -1) {
    return null;
  }

  const rawHeaders = withoutEnvelope.slice(0, boundary);
  const body = withoutEnvelope.slice(boundary).trim();
  const headers = parseHeaders(rawHeaders);
  const title = cleanHeader(headers.subject) || `Email ${index + 1}`;
  const date = headers.date ? new Date(headers.date) : new Date(0);
  const createdAt = Number.isNaN(date.getTime()) ? new Date(0).toISOString() : date.toISOString();
  const content = stripMimeNoise(body);
  if (!content) {
    return null;
  }

  return {
    id: `email-${stableHash(`${sourceName}:${headers["message-id"] ?? index}:${title}:${content.slice(0, 120)}`).toString(16)}`,
    title,
    content,
    sourceType: "email",
    sourceName,
    createdAt,
    tags: inferTags(`${title}\n${content}`),
    metadata: {
      from: cleanHeader(headers.from),
      to: cleanHeader(headers.to),
      cc: cleanHeader(headers.cc),
      date: headers.date,
      subject: title,
      messageId: headers["message-id"]
    }
  };
}

function parseHeaders(rawHeaders) {
  const headers = {};
  let current = "";
  for (const line of rawHeaders.replace(/\r\n/g, "\n").split("\n")) {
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

function cleanHeader(value = "") {
  return String(value).replace(/\s+/g, " ").trim();
}

function decodeHeader(value) {
  return String(value)
    .replace(/=\?UTF-8\?Q\?([^?]+)\?=/gi, (_, encoded) =>
      encoded.replace(/_/g, " ").replace(/=([A-F0-9]{2})/gi, (_hex, code) => String.fromCharCode(Number.parseInt(code, 16)))
    )
    .replace(/=\?UTF-8\?B\?([^?]+)\?=/gi, (_, encoded) => Buffer.from(encoded, "base64").toString("utf8"));
}

function stripMimeNoise(body) {
  const normalized = body.replace(/\r\n/g, "\n");
  return cleanText(extractMimeText(normalized) || normalized);
}

function extractMimeText(body) {
  if (!/Content-Type:/i.test(body)) {
    return "";
  }

  const textPlain = [];
  const textHtml = [];
  for (const part of splitMimeParts(body)) {
    const boundary = part.search(/\n\s*\n/);
    if (boundary === -1) {
      continue;
    }
    const headers = parseHeaders(part.slice(0, boundary));
    const contentType = String(headers["content-type"] ?? "").toLowerCase();
    const encoding = String(headers["content-transfer-encoding"] ?? "").toLowerCase();
    const content = decodeTransfer(part.slice(boundary).trim(), encoding);
    if (contentType.includes("text/plain")) {
      textPlain.push(content);
    } else if (contentType.includes("text/html")) {
      textHtml.push(content);
    }
  }

  if (textPlain.length > 0) {
    return textPlain.join("\n\n");
  }
  return textHtml.join("\n\n");
}

function splitMimeParts(body) {
  return body
    .split(/\n--[^\n]+\n/g)
    .map((part) => part.trim())
    .filter((part) => /Content-Type:/i.test(part));
}

function decodeTransfer(content, encoding) {
  if (encoding.includes("base64")) {
    const compact = content.replace(/[^A-Za-z0-9+/=]/g, "");
    if (compact.length > 0) {
      return Buffer.from(compact, "base64").toString("utf8");
    }
  }
  if (encoding.includes("quoted-printable")) {
    return decodeQuotedPrintable(content);
  }
  return content;
}

function cleanText(text) {
  return text
    .replace(/=\n/g, "")
    .replace(/=([A-F0-9]{2})/gi, (_hex, code) => String.fromCharCode(Number.parseInt(code, 16)))
    .replace(/--[a-z0-9=_+./?-]{8,}/gi, "\n")
    .replace(/Content-Type:[^\n]+/gi, "")
    .replace(/Content-Transfer-Encoding:[^\n]+/gi, "")
    .replace(/Content-Disposition:[^\n]+/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function decodeQuotedPrintable(content) {
  return content
    .replace(/=\n/g, "")
    .replace(/=([A-F0-9]{2})/gi, (_hex, code) => String.fromCharCode(Number.parseInt(code, 16)));
}

function chunkDocument(document) {
  const maxTokens = 180;
  const overlapTokens = 28;
  const words = tokenize(document.content);
  const chunks = [];
  for (let start = 0, chunkIndex = 0; start < words.length; start += maxTokens - overlapTokens, chunkIndex += 1) {
    const slice = words.slice(start, start + maxTokens);
    if (slice.length === 0) {
      break;
    }
    const text = slice.join(" ");
    chunks.push({
      id: `${document.id}:chunk-${chunkIndex}`,
      documentId: document.id,
      text,
      tokenCount: estimateTokens(text),
      metadata: {
        sourceName: document.sourceName,
        sourceType: document.sourceType,
        title: document.title
      }
    });
    if (start + maxTokens >= words.length) {
      break;
    }
  }
  return chunks;
}

function buildTrainingPrompt(document) {
  const to = document.metadata.to ? ` to ${document.metadata.to}` : "";
  return `Write a reply in Tong Guan's email style for the thread "${document.title}"${to}. Keep the response useful, concise, and grounded in the thread context.`;
}

function buildStyleProfile() {
  const bodies = state.sentBodies.slice(0, maxTrainingExamples);
  const sentences = bodies.flatMap((body) => body.split(/[.!?]+/).map((sentence) => tokenize(sentence).length)).filter(Boolean);
  const signoffs = countTop(
    bodies
      .flatMap((body) => body.split("\n").slice(-8))
      .map((line) => line.trim().toLowerCase().replace(/[,!.]+$/g, ""))
      .filter((line) => /^(thanks|thank you|best|cheers|regards|kind regards)/.test(line)),
    8
  );
  const phraseCounts = new Map();
  for (const body of bodies) {
    const words = tokenize(body).filter((word) => !STOPWORDS.has(word));
    for (let index = 0; index < words.length - 2; index += 1) {
      const phrase = words.slice(index, index + 3).join(" ");
      phraseCounts.set(phrase, (phraseCounts.get(phrase) ?? 0) + 1);
    }
  }

  const averageSentenceLength =
    sentences.length === 0 ? 0 : Number((sentences.reduce((sum, value) => sum + value, 0) / sentences.length).toFixed(1));
  return {
    ownerName: "Tong Guan",
    ownerEmails,
    sampleCount: bodies.length,
    commonSignoffs: signoffs,
    commonPhrases: Array.from(phraseCounts.entries())
      .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
      .slice(0, 12)
      .map(([phrase]) => phrase),
    averageSentenceLength,
    toneSummary:
      bodies.length > 0
        ? `Derived from ${bodies.length} sent emails. Average sentence length is ${averageSentenceLength} tokens.`
        : "No owner sent-email samples were detected. Add owner email addresses with --owner-email."
  };
}

function buildGraph(documents, chunks, options = {}) {
  if (options.mode === "knowledge-weave") {
    return buildKnowledgeWeaveGraph(documents, chunks);
  }
  return buildLegacyGraph(documents, chunks);
}

function buildLegacyGraph(documents, chunks) {
  const documentById = new Map(documents.map((document) => [document.id, document]));
  const clusterLabels = new Map();
  const clusterForDocument = new Map();
  for (const document of documents) {
    const label = chooseClusterLabel(document);
    const id = slugify(label);
    clusterForDocument.set(document.id, id);
    clusterLabels.set(id, label);
  }
  const clusterIds = Array.from(clusterLabels.keys()).sort();
  const nodes = chunks.map((chunk, index) => {
    const document = documentById.get(chunk.documentId);
    const clusterId = clusterForDocument.get(chunk.documentId) ?? "memory";
    const clusterIndex = Math.max(0, clusterIds.indexOf(clusterId));
    const coordinate = coordinateForNode(chunk.id, clusterIndex, clusterIds.length, index);
    return {
      id: `node-${chunk.id}`,
      label: document?.title ?? chunk.id,
      type: "chunk",
      clusterId,
      documentId: chunk.documentId,
      chunkId: chunk.id,
      sourceType: document?.sourceType,
      sourceName: document?.sourceName,
      x: coordinate[0],
      y: coordinate[1],
      z: coordinate[2],
      size: 0.55 + Math.min(2.2, Math.sqrt(chunk.tokenCount) / 6),
      color: clusterColor(clusterIndex),
      importance: chunk.tokenCount,
      metadata: {
        text: chunk.text,
        tags: document?.tags ?? [],
        createdAt: document?.createdAt,
        sourceName: document?.sourceName
      }
    };
  });
  return {
    nodes,
    edges: buildSimilarityGraphEdges(chunks, 3),
    clusters: buildClusters(nodes, clusterLabels),
    updatedAt: new Date().toISOString()
  };
}

function buildKnowledgeWeaveGraph(documents, chunks) {
  if (chunks.length === 0) {
    return { nodes: [], edges: [], clusters: [], updatedAt: new Date().toISOString() };
  }
  const visualDocumentIds = new Set(chunks.map((chunk) => chunk.documentId));
  const visualDocuments = documents.filter((document) => visualDocumentIds.has(document.id));
  const documentById = new Map(visualDocuments.map((document) => [document.id, document]));
  const chunksByDocument = groupChunksByDocument(chunks);
  const clusterLabels = new Map([["sources", "Data Sources"]]);
  const clusterForDocument = new Map();

  for (const document of visualDocuments) {
    const label = chooseClusterLabel(document);
    const id = slugify(label);
    clusterForDocument.set(document.id, id);
    clusterLabels.set(id, label);
  }

  const clusterIds = Array.from(clusterLabels.keys()).sort((left, right) => {
    if (left === "sources") return -1;
    if (right === "sources") return 1;
    return left.localeCompare(right);
  });
  const documentCountsByCluster = countDocumentsByCluster(visualDocuments, clusterForDocument);

  const sourceRecords = createSourceRecords(visualDocuments);
  const sourceNodes = sourceRecords.map(({ id, label, sourceType, documentIds }, index) => {
    const coordinate = coordinateForSource(id, index, sourceRecords.length);
    return {
      id,
      label,
      type: "source",
      clusterId: "sources",
      sourceType,
      sourceName: label,
      x: coordinate[0],
      y: coordinate[1],
      z: coordinate[2],
      size: 2.1 + Math.min(2.4, Math.sqrt(documentIds.length) * 0.22),
      color: clusterColor(0),
      importance: documentIds.length * 12,
      metadata: {
        text: `${documentIds.length.toLocaleString()} documents indexed from ${label}.`,
        sourceName: label,
        documentCount: documentIds.length
      }
    };
  });
  const sourceByDocumentId = new Map();
  for (const source of sourceRecords) {
    for (const documentId of source.documentIds) {
      sourceByDocumentId.set(documentId, source.id);
    }
  }

  const documentSequenceByCluster = new Map();
  const documentCoordinateById = new Map();
  const documentNodes = visualDocuments.map((document) => {
    const clusterId = clusterForDocument.get(document.id) ?? "memory";
    const clusterIndex = Math.max(0, clusterIds.indexOf(clusterId));
    const sequence = documentSequenceByCluster.get(clusterId) ?? 0;
    documentSequenceByCluster.set(clusterId, sequence + 1);
    const coordinate = coordinateForDocument(document.id, clusterIndex, clusterIds.length, sequence, documentCountsByCluster.get(clusterId) ?? 1);
    documentCoordinateById.set(document.id, coordinate);
    const documentChunks = chunksByDocument.get(document.id) ?? [];
    return {
      id: `document-${document.id}`,
      label: document.title,
      type: "document",
      clusterId,
      documentId: document.id,
      sourceType: document.sourceType,
      sourceName: document.sourceName,
      x: coordinate[0],
      y: coordinate[1],
      z: coordinate[2],
      size: 1.05 + Math.min(2.6, Math.sqrt(documentChunks.length) * 0.3 + document.content.length / 9500),
      color: clusterColor(clusterIndex),
      importance: Math.max(8, document.content.length / 24 + documentChunks.length * 8),
      metadata: {
        text: excerpt(document.content, 420),
        tags: document.tags,
        createdAt: document.createdAt,
        sourceName: document.sourceName,
        chunkCount: documentChunks.length
      }
    };
  });

  const chunkSequenceByDocument = new Map();
  const chunkNodes = chunks.map((chunk) => {
    const document = documentById.get(chunk.documentId);
    const clusterId = document ? clusterForDocument.get(document.id) ?? "memory" : "memory";
    const clusterIndex = Math.max(0, clusterIds.indexOf(clusterId));
    const sequence = chunkSequenceByDocument.get(chunk.documentId) ?? 0;
    chunkSequenceByDocument.set(chunk.documentId, sequence + 1);
    const documentCoordinate = documentCoordinateById.get(chunk.documentId) ?? coordinateForNode(chunk.id, clusterIndex, clusterIds.length, sequence);
    const documentChunkCount = chunksByDocument.get(chunk.documentId)?.length ?? 1;
    const coordinate = coordinateForChunk(chunk.id, documentCoordinate, sequence, documentChunkCount);
    return {
      id: `node-${chunk.id}`,
      label: document?.title ?? chunk.id,
      type: "chunk",
      clusterId,
      documentId: chunk.documentId,
      chunkId: chunk.id,
      sourceType: document?.sourceType,
      sourceName: document?.sourceName,
      x: coordinate[0],
      y: coordinate[1],
      z: coordinate[2],
      size: 0.48 + Math.min(2, Math.sqrt(chunk.tokenCount) / 6.5),
      color: clusterColor(clusterIndex),
      importance: chunk.tokenCount,
      metadata: {
        text: chunk.text,
        tags: document?.tags ?? [],
        createdAt: document?.createdAt,
        sourceName: document?.sourceName
      }
    };
  });

  const sourceEdges = visualDocuments.flatMap((document) => {
    const sourceId = sourceByDocumentId.get(document.id);
    if (!sourceId) {
      return [];
    }
    return [
      {
        id: `${sourceId}->document-${document.id}`,
        source: sourceId,
        target: `document-${document.id}`,
        weight: 1,
        type: "source"
      }
    ];
  });
  const documentEdges = chunks.map((chunk) => ({
    id: `document-${chunk.documentId}->node-${chunk.id}`,
    source: `document-${chunk.documentId}`,
    target: `node-${chunk.id}`,
    weight: 1,
    type: "source"
  }));
  const similarityEdges = buildSimilarityGraphEdges(chunks, 5);
  const nodes = [...sourceNodes, ...documentNodes, ...chunkNodes];
  return {
    nodes,
    edges: [...sourceEdges, ...documentEdges, ...similarityEdges],
    clusters: buildClusters(nodes, clusterLabels),
    updatedAt: new Date().toISOString()
  };
}

function buildSimilarityGraphEdges(chunks, neighborLimit) {
  const edges = [];
  const windowSize = 120;
  for (let left = 0; left < chunks.length; left += 1) {
    const candidates = [];
    for (let right = left + 1; right < Math.min(chunks.length, left + windowSize); right += 1) {
      const score = cosineSimilarity(chunks[left].embedding, chunks[right].embedding);
      if (score >= 0.18) {
        candidates.push({ id: chunks[right].id, score });
      }
    }
    candidates
      .sort((a, b) => b.score - a.score)
      .slice(0, neighborLimit)
      .forEach((candidate) => {
        const source = `node-${chunks[left].id}`;
        const target = `node-${candidate.id}`;
        edges.push({
          id: `${source}->${target}`,
          source,
          target,
          weight: Number(candidate.score.toFixed(4)),
          type: "similarity"
        });
      });
  }
  return edges;
}

function groupChunksByDocument(chunks) {
  const grouped = new Map();
  for (const chunk of chunks) {
    const existing = grouped.get(chunk.documentId) ?? [];
    existing.push(chunk);
    grouped.set(chunk.documentId, existing);
  }
  return grouped;
}

function countDocumentsByCluster(documents, clusterForDocument) {
  const counts = new Map();
  for (const document of documents) {
    const clusterId = clusterForDocument.get(document.id) ?? "memory";
    counts.set(clusterId, (counts.get(clusterId) ?? 0) + 1);
  }
  return counts;
}

function createSourceRecords(documents) {
  const grouped = new Map();
  for (const document of documents) {
    const label = sourceLabel(document.sourceName);
    const key = `${document.sourceType}:${label}`;
    const existing = grouped.get(key) ?? { label, sourceType: document.sourceType, documentIds: [] };
    existing.documentIds.push(document.id);
    grouped.set(key, existing);
  }
  return Array.from(grouped.entries())
    .sort((left, right) => left[0].localeCompare(right[0]))
    .map(([key, value]) => ({
      id: `source-${stableHash(key).toString(16)}`,
      ...value
    }));
}

function buildClusters(nodes, labels) {
  return Array.from(labels.entries()).map(([id, label], index) => {
    const members = nodes.filter((node) => node.clusterId === id);
    const centroid = members.reduce((sum, node) => [sum[0] + node.x, sum[1] + node.y, sum[2] + node.z], [0, 0, 0]);
    const divisor = Math.max(1, members.length);
    return {
      id,
      label,
      color: clusterColor(index),
      nodeIds: members.map((node) => node.id),
      centroid: [centroid[0] / divisor, centroid[1] / divisor, centroid[2] / divisor],
      intensity: Math.min(1, 0.2 + members.length / 30)
    };
  });
}

function chooseClusterLabel(document) {
  const primary = document.tags[0] ?? "memory";
  const labels = {
    project: "Projects",
    legal: "Legal",
    finance: "Finance",
    people: "People",
    travel: "Travel",
    operations: "Operations",
    brand: "Brand",
    memory: "Core Identity"
  };
  return labels[primary] ?? titleCase(primary);
}

function inferTags(text) {
  const lower = text.toLowerCase();
  const tags = new Set();
  const rules = [
    ["project", /\b(project|milestone|scope|roadmap|kickoff|launch)\b/],
    ["legal", /\b(legal|contract|msa|agreement|privacy|terms|liability)\b/],
    ["finance", /\b(invoice|payment|budget|revenue|cost|pricing|quote)\b/],
    ["people", /\b(hiring|team|owner|client|customer|partner|candidate)\b/],
    ["travel", /\b(flight|hotel|travel|booking|vancouver|airport)\b/],
    ["operations", /\b(ops|operations|process|workflow|follow up|status|handoff)\b/],
    ["brand", /\b(brand|marketing|visual|studio|demo|design|website)\b/]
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

function embedLocal(text, dimensions = 64) {
  const vector = Array.from({ length: dimensions }, () => 0);
  const tokens = tokenize(text);
  tokens.forEach((token, index) => {
    const hash = stableHash(token);
    const bucket = hash % dimensions;
    const sign = hash % 2 === 0 ? 1 : -1;
    vector[bucket] += sign;
    if (index < tokens.length - 1) {
      const nextHash = stableHash(`${token}|${tokens[index + 1]}`);
      vector[nextHash % dimensions] += (nextHash % 2 === 0 ? 1 : -1) * 0.35;
    }
  });
  return { vector: normalize(vector), dimensions };
}

function tokenize(text) {
  return (String(text).toLowerCase().match(/[a-z0-9][a-z0-9'_-]*/gi) ?? []).filter((token) => token.length > 1);
}

function estimateTokens(text) {
  return Math.max(1, Math.ceil(tokenize(text).length * 1.25));
}

function cosineSimilarity(left, right) {
  const length = Math.min(left?.length ?? 0, right?.length ?? 0);
  let dot = 0;
  let magLeft = 0;
  let magRight = 0;
  for (let index = 0; index < length; index += 1) {
    dot += left[index] * right[index];
    magLeft += left[index] * left[index];
    magRight += right[index] * right[index];
  }
  if (magLeft === 0 || magRight === 0) {
    return 0;
  }
  return Math.max(0, Math.min(1, dot / (Math.sqrt(magLeft) * Math.sqrt(magRight))));
}

function normalize(vector) {
  const magnitude = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
  return magnitude === 0 ? vector : vector.map((value) => Number((value / magnitude).toFixed(8)));
}

function stableHash(input) {
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function coordinateForNode(id, clusterIndex, clusterCount, sequence) {
  const hash = stableHash(id);
  const clusterAngle = (clusterIndex / Math.max(1, clusterCount)) * Math.PI * 2;
  const clusterRadius = 13 + (clusterIndex % 3) * 5;
  const localAngle = ((hash % 360) / 360) * Math.PI * 2;
  const localRadius = 1.8 + ((hash >>> 8) % 1000) / 260;
  const wave = Math.sin(sequence * 0.9 + clusterIndex);
  return [
    Math.cos(clusterAngle) * clusterRadius + Math.cos(localAngle) * localRadius,
    wave * 2.4 + (((hash >>> 16) % 100) / 100 - 0.5) * 3,
    Math.sin(clusterAngle) * clusterRadius + Math.sin(localAngle) * localRadius
  ];
}

function coordinateForSource(id, sourceIndex, sourceCount) {
  const hash = stableHash(id);
  const x = (sourceIndex - (sourceCount - 1) / 2) * 12.5;
  return [x, 8.6 + (((hash >>> 10) % 1000) / 1000 - 0.5) * 1.8, -6.2 + (((hash >>> 20) % 1000) / 1000 - 0.5) * 3.4];
}

function coordinateForDocument(id, clusterIndex, clusterCount, sequence, clusterDocumentCount) {
  const hash = stableHash(id);
  const x = (clusterIndex - (clusterCount - 1) / 2) * 9.8 + (((hash >>> 7) % 1000) / 1000 - 0.5) * 1.9;
  const y = (sequence - (clusterDocumentCount - 1) / 2) * 1.45 + (((hash >>> 11) % 1000) / 1000 - 0.5) * 0.54;
  const z = Math.sin(clusterIndex * 1.35) * 5.4 + (((hash >>> 17) % 1000) / 1000 - 0.5) * 3.8;
  return [x, y, z];
}

function coordinateForChunk(id, documentCoordinate, sequence, documentChunkCount) {
  const hash = stableHash(id);
  const angle = ((hash % 1000) / 1000) * Math.PI * 2;
  const orbit = 0.72 + ((hash >>> 8) % 1000) / 1850;
  const stack = (sequence - (documentChunkCount - 1) / 2) * 0.32;
  return [
    documentCoordinate[0] + Math.cos(angle) * orbit,
    documentCoordinate[1] + stack + (((hash >>> 18) % 1000) / 1000 - 0.5) * 0.42,
    documentCoordinate[2] + Math.sin(angle) * orbit
  ];
}

function clusterColor(index) {
  return ["#66f5ff", "#72ff6a", "#f0c060", "#d7dee0", "#8dd8ff", "#9bffa3", "#eef3ef"][index % 7];
}

function countTop(values, limit) {
  const counts = new Map();
  values.forEach((value) => counts.set(value, (counts.get(value) ?? 0) + 1));
  return Array.from(counts.entries())
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
    .slice(0, limit)
    .map(([value]) => value);
}

async function execText(command, commandArgs) {
  const child = spawn(command, commandArgs, { stdio: ["ignore", "pipe", "pipe"] });
  let stdout = "";
  let stderr = "";
  child.stdout.setEncoding("utf8");
  child.stderr.setEncoding("utf8");
  child.stdout.on("data", (chunk) => {
    stdout += chunk;
  });
  child.stderr.on("data", (chunk) => {
    stderr += chunk;
  });
  const code = await waitForChild(child);
  if (code !== 0) {
    throw new Error(`${command} exited ${code}: ${stderr}`);
  }
  return stdout;
}

function watchChildErrors(child, label) {
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk) => {
    if (chunk.trim()) {
      console.warn(`${label}: ${chunk.trim()}`);
    }
  });
}

function waitForChild(child) {
  if (!child) {
    return Promise.resolve(0);
  }
  return new Promise((resolvePromise, rejectPromise) => {
    child.once("error", rejectPromise);
    child.once("close", (code, signal) => {
      if (signal === "SIGTERM") {
        resolvePromise(0);
        return;
      }
      resolvePromise(code ?? 0);
    });
  });
}

function sleep(ms) {
  return new Promise((resolvePromise) => setTimeout(resolvePromise, ms));
}

function formatBytes(bytes) {
  if (bytes >= 1_000_000_000) {
    return `${(bytes / 1_000_000_000).toFixed(2)} GB`;
  }
  if (bytes >= 1_000_000) {
    return `${(bytes / 1_000_000).toFixed(1)} MB`;
  }
  if (bytes >= 1000) {
    return `${(bytes / 1000).toFixed(1)} KB`;
  }
  return `${bytes} B`;
}

function slugify(input) {
  return input.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "memory";
}

function sourceLabel(sourceName) {
  return String(sourceName).split(/[\\/]/).filter(Boolean).pop() || String(sourceName || "Uploaded source");
}

function excerpt(input, length) {
  const text = String(input).replace(/\s+/g, " ").trim();
  return text.length > length ? `${text.slice(0, length - 1)}...` : text;
}

function isTongClient(id, name) {
  return String(id).toLowerCase() === "tong" || /\btong\b/i.test(String(name));
}

function titleCase(input) {
  return input.replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function parseArgs(argv) {
  const parsed = { ownerEmail: [] };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--local-embeddings" || arg === "--vector-store") {
      const key = arg.slice(2).replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
      parsed[key] = true;
      continue;
    }
    if (arg === "--owner-email") {
      parsed.ownerEmail.push(requireValue(argv, ++index, arg));
      continue;
    }
    if (arg.startsWith("--")) {
      const key = arg.slice(2).replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
      parsed[key] = requireValue(argv, ++index, arg);
      continue;
    }
    if (!parsed.source) {
      parsed.source = arg;
    } else if (!parsed.output) {
      parsed.output = arg;
    }
  }
  return parsed;
}

function requireValue(argv, index, flag) {
  const value = argv[index];
  if (!value || value.startsWith("--")) {
    fail(`${flag} requires a value.`);
  }
  return value;
}

function fail(message) {
  console.error(message);
  process.exit(1);
}
