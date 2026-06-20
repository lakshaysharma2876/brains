import { describe, expect, it } from "vitest";
import { parseFileSearchCitations } from "@/lib/server/openai-chat";

describe("OpenAI vector store response parsing", () => {
  it("extracts citations from file_search results", () => {
    const citations = parseFileSearchCitations({
      output: [
        {
          type: "file_search_call",
          results: [
            {
              file_id: "file_123",
              filename: "tong-shard-0001.txt",
              score: 0.91,
              text: "Tong asked Krishna to prepare the follow up proposal."
            }
          ]
        }
      ]
    });

    expect(citations).toEqual([
      {
        documentId: "file_123",
        chunkId: "file_123:0",
        title: "tong-shard-0001.txt",
        sourceName: "tong-shard-0001.txt",
        score: 0.91,
        excerpt: "Tong asked Krishna to prepare the follow up proposal."
      }
    ]);
  });
});
