import { describe, expect, it } from "vitest";
import { chunkDocuments, parseMbox } from "@/lib/core/ingestion";

const sampleMbox = `From sender@example.com Sat Jan 13 10:00:00 2024
Subject: Alpha Project Kickoff
From: Sarah Johnson <sarah@acme.com>
To: Tong Dats <tong@example.com>
Date: Sat, 13 Jan 2024 10:00:00 -0800

Approved revised scope for Phase 2.
Action item: legal reviews the MSA.
The team also documented budget risk, payment timing, follow up owners, stakeholder notes, client questions, delivery milestones, and unresolved approval dependencies.

From founder@example.com Sun Jan 14 12:00:00 2024
Subject: Brand Partnership
From: Krishna Gupta <krishna@themisty.com>
Date: Sun, 14 Jan 2024 12:00:00 -0800

Misty Interactive Studios will prepare the visual knowledge graph demo.
`;

describe("ingestion", () => {
  it("parses Gmail mbox messages into knowledge documents", () => {
    const documents = parseMbox(sampleMbox, "set3.mbox");

    expect(documents).toHaveLength(2);
    expect(documents[0]).toMatchObject({
      title: "Alpha Project Kickoff",
      sourceName: "set3.mbox",
      sourceType: "email"
    });
    expect(documents[0].metadata.from).toContain("Sarah Johnson");
    expect(documents[1].content).toContain("Misty Interactive Studios");
  });

  it("chunks documents with stable chunk ids and token counts", () => {
    const [document] = parseMbox(sampleMbox, "set3.mbox");
    const chunks = chunkDocuments([document], { maxTokens: 12 });

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks[0].id).toBe(`${document.id}:chunk-0`);
    expect(chunks[0].tokenCount).toBeLessThanOrEqual(12);
    expect(chunks.every((chunk) => chunk.documentId === document.id)).toBe(true);
  });
});
