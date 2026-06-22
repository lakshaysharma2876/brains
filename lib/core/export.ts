import type { KnowledgeChunk, KnowledgeDocument, TrainingExample } from "./types";

export function exportFineTuneJsonl(documents: KnowledgeDocument[], trainingExamples: TrainingExample[] = []): string {
  if (trainingExamples.length > 0) {
    return trainingExamples
      .map((example) =>
        JSON.stringify({
          messages: [
            { role: "system", content: "You are Tony G, Tong Guan's second brain. Match Tong's writing style while staying grounded in memory." },
            { role: "user", content: example.prompt },
            { role: "assistant", content: example.completion }
          ]
        })
      )
      .join("\n");
  }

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
