import type { KnowledgeDocument } from "@/lib/core/types";

export const seedDocuments: KnowledgeDocument[] = [
  {
    id: "seed-alpha-kickoff",
    title: "Alpha Project Kickoff Meeting",
    content:
      "Alpha Project kickoff with client Acme. Approved revised scope for Phase 2. Chose Option B for payment structure. Agreed on weekly sync starting February 2024. Action item: Share updated timeline with Tong Dats. Legal team needs to review the MSA. Dev team should prepare demo for February 15.",
    sourceType: "email",
    sourceName: "Tong Dats / set3.mbox",
    createdAt: "2024-01-12T18:00:00.000Z",
    tags: ["project", "legal", "people"],
    metadata: {
      from: "Sarah Johnson <sarah@acme.com>",
      to: "Tong Dats <tong@dowhatuluv.ca>",
      account: "Acme"
    }
  },
  {
    id: "seed-misty-studio",
    title: "Misty Interactive Studios Build Note",
    content:
      "Misty Interactive Studios Inc and founder Krishna Gupta are creating the Second Brain platform. The visual direction is a full 3D semantic canvas with active clusters, glowing query paths, and graph interactions that feel like brain synapses.",
    sourceType: "text",
    sourceName: "Product brief",
    createdAt: "2026-06-20T12:00:00.000Z",
    tags: ["brand", "project"],
    metadata: {
      company: "Misty Interactive Studios Inc",
      website: "themisty.com"
    }
  },
  {
    id: "seed-legal-review",
    title: "MSA Legal Review",
    content:
      "Legal review needs contract obligations, privacy terms, renewal dates, liability caps, and missing signature blocks. Flag missing dates before a client-ready response.",
    sourceType: "email",
    sourceName: "Tong Dats / Set1.zip",
    createdAt: "2024-01-18T17:30:00.000Z",
    tags: ["legal", "operations"],
    metadata: {
      owner: "Legal Team"
    }
  },
  {
    id: "seed-finance",
    title: "Invoice and Budget Thread",
    content:
      "Finance discussed payment schedule, outstanding invoice status, revised budget, and cost approval. Follow up with client accounting after receiving final contract terms.",
    sourceType: "email",
    sourceName: "Tong Dats / set2.zip",
    createdAt: "2024-02-04T15:20:00.000Z",
    tags: ["finance", "legal"],
    metadata: {
      owner: "Accounting"
    }
  },
  {
    id: "seed-operations",
    title: "Weekly Operations Follow Up",
    content:
      "Operations process update: keep weekly sync notes concise, include owner, due date, status, and source citation. Escalate blockers when a thread has no reply for seven days.",
    sourceType: "email",
    sourceName: "Tong Dats / set4.zip",
    createdAt: "2024-02-12T19:10:00.000Z",
    tags: ["operations", "people"],
    metadata: {
      cadence: "weekly"
    }
  },
  {
    id: "seed-travel",
    title: "Vancouver Travel Booking",
    content:
      "Travel memory for Vancouver: flight booking, hotel confirmation, client dinner timing, and ground transport notes. Keep itinerary details separate from project action items.",
    sourceType: "email",
    sourceName: "Tong Dats / set5.zip",
    createdAt: "2024-03-02T21:15:00.000Z",
    tags: ["travel"],
    metadata: {
      city: "Vancouver"
    }
  }
];
