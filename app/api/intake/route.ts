import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

interface IntakePayload {
  name?: string;
  email?: string;
  company?: string;
  dataSize?: string;
  sourceTypes?: string;
  connectors?: string;
  plan?: string;
  storage?: string;
  goals?: string;
  notes?: string;
}

export async function POST(request: NextRequest) {
  const payload = await readPayload(request);
  const requestId = `brain-${Date.now().toString(36)}`;
  const subject = encodeURIComponent(`Second Brain request ${requestId}`);
  const body = encodeURIComponent(
    [
      `Request ID: ${requestId}`,
      `Name: ${payload.name ?? ""}`,
      `Email: ${payload.email ?? ""}`,
      `Company: ${payload.company ?? ""}`,
      `Plan: ${payload.plan ?? ""}`,
      `Storage: ${payload.storage ?? payload.dataSize ?? ""}`,
      `Data sources: ${payload.connectors ?? payload.sourceTypes ?? ""}`,
      "",
      "What should the brain learn?",
      payload.goals ?? payload.notes ?? "",
      "",
      "Next steps: account, source auth, billing, training, vector store creation, and Vercel deployment."
    ].join("\n")
  );

  return NextResponse.json({
    requestId,
    mailto: `mailto:krishna@themisty.com?subject=${subject}&body=${body}`
  });
}

async function readPayload(request: NextRequest): Promise<IntakePayload> {
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("multipart/form-data") || contentType.includes("application/x-www-form-urlencoded")) {
    const form = await request.formData();
    return Object.fromEntries(Array.from(form.entries()).map(([key, value]) => [key, typeof value === "string" ? value : value.name])) as IntakePayload;
  }
  return (await request.json().catch(() => ({}))) as IntakePayload;
}
