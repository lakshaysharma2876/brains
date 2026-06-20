import type { KnowledgeChunk, KnowledgeDocument } from "./types";

export function exportFineTuneJsonl(documents: KnowledgeDocument[]): string {
  return documents
    .map((document) =>
      JSON.stringify({
        messages: [
          { role: "system", content: "You are the user's second brain. Answer with sourced memory and concise next actions." },
          { role: "user", content: `What should I remember about ${document.title}?` },
          { role: "assistant", content: document.content.slice(0, 1200) }
        ]
      })
    )
    .join("\n");
}

export function exportRagEvalJsonl(chunks: KnowledgeChunk[]): string {
  return chunks
    .map((chunk) =>
      JSON.stringify({
        query: `Retrieve memories related to ${chunk.metadata?.title ?? chunk.documentId}`,
        expected_chunk_id: chunk.id,
        reference: chunk.text
      })
    )
    .join("\n");
}
