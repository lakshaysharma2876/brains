#!/usr/bin/env node
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { resolve, join, basename } from "node:path";
import OpenAI, { toFile } from "openai";

function parseArgs(args) {
  const parsed = {
    source: null,
    vectorStoreId: null,
    clientId: null,
    clientName: null,
  };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--source" && args[i + 1]) {
      parsed.source = args[++i];
    } else if (arg.startsWith("--source=")) {
      parsed.source = arg.split("=")[1];
    } else if (arg === "--vector-store-id" && args[i + 1]) {
      parsed.vectorStoreId = args[++i];
    } else if (arg.startsWith("--vector-store-id=")) {
      parsed.vectorStoreId = arg.split("=")[1];
    } else if (arg === "--client-id" && args[i + 1]) {
      parsed.clientId = args[++i];
    } else if (arg.startsWith("--client-id=")) {
      parsed.clientId = arg.split("=")[1];
    } else if (arg === "--client-name" && args[i + 1]) {
      parsed.clientName = args[++i];
    } else if (arg.startsWith("--client-name=")) {
      parsed.clientName = arg.split("=")[1];
    }
  }
  return parsed;
}

const args = parseArgs(process.argv.slice(2));
const apiKey = process.env.OPENAI_API_KEY?.trim();
const vectorStoreId = args.vectorStoreId?.trim() || process.env.OPENAI_VECTOR_STORE_ID?.trim();
const clientId = args.clientId?.trim() || process.env.BRAINHQ_CLIENT_ID?.trim() || "client";
const clientName = args.clientName?.trim() || process.env.BRAINHQ_CLIENT_NAME?.trim() || "Second Brain";

if (!apiKey) {
  console.error("Error: OPENAI_API_KEY is required.");
  process.exit(1);
}

const openai = new OpenAI({ apiKey });
const vectorStores = openai.vectorStores || openai.beta?.vectorStores;

async function main() {
  let targetVectorStoreId = vectorStoreId;
  if (!targetVectorStoreId) {
    console.log(`No vector store ID provided. Creating new vector store in client's OpenAI account...`);
    const vs = await vectorStores.create({
      name: `${clientName} Knowledge Index`,
      metadata: { clientId, createdBy: "client-ingest-script" }
    });
    targetVectorStoreId = vs.id;
    console.log(`Created new client vector store: ${targetVectorStoreId}`);
  } else {
    console.log(`Using client vector store: ${targetVectorStoreId}`);
    try {
      const vs = await vectorStores.retrieve(targetVectorStoreId);
      console.log(`Vector store verified: ${vs.name} (${vs.status}) - ${vs.file_counts?.total ?? 0} files`);
    } catch (err) {
      console.error(`Warning: Could not retrieve vector store ${targetVectorStoreId}:`, err.message);
    }
  }

  const sourcePath = args.source ? resolve(args.source) : null;
  if (!sourcePath || !existsSync(sourcePath)) {
    console.log(`Client vector store is ready: ${targetVectorStoreId}`);
    if (sourcePath) {
      console.warn(`Source path not found: ${sourcePath}`);
    }
    return;
  }

  const filesToUpload = [];
  const stat = statSync(sourcePath);
  if (stat.isFile()) {
    filesToUpload.push(sourcePath);
  } else if (stat.isDirectory()) {
    const entries = readdirSync(sourcePath, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isFile()) {
        filesToUpload.push(join(sourcePath, entry.name));
      }
    }
  }

  console.log(`Found ${filesToUpload.length} file(s) to ingest.`);
  const uploadedFileIds = [];

  for (const filePath of filesToUpload) {
    const fileName = basename(filePath);
    console.log(`Uploading ${fileName} to OpenAI...`);
    try {
      const fileBuffer = readFileSync(filePath);
      const fileObj = await toFile(fileBuffer, fileName);
      const uploaded = await openai.files.create({
        file: fileObj,
        purpose: "assistants"
      });
      console.log(`Uploaded ${fileName} -> file_id: ${uploaded.id}`);
      uploadedFileIds.push(uploaded.id);
    } catch (error) {
      console.error(`Failed to upload ${fileName}:`, error instanceof Error ? error.message : error);
    }
  }

  if (uploadedFileIds.length > 0) {
    console.log(`Attaching ${uploadedFileIds.length} files to vector store ${targetVectorStoreId}...`);
    const batch = await vectorStores.fileBatches.create(targetVectorStoreId, {
      file_ids: uploadedFileIds
    });
    console.log(`File batch created: ${batch.id} (${batch.status})`);
  }

  console.log(`Ingestion complete for ${clientName} (${clientId})!`);
  console.log(`Vector Store ID: ${targetVectorStoreId}`);
}

main().catch((err) => {
  console.error("Ingestion failed:", err);
  process.exit(1);
});
