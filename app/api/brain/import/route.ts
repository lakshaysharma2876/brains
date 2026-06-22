import { NextResponse } from "next/server";
import { isTongClientAuthorized } from "@/lib/server/client-auth";
import { getBrainStore, type ImportPayload } from "@/lib/server/store";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isTongClientAuthorized(request)) {
    return NextResponse.json({ error: "Passphrase required." }, { status: 401 });
  }
  const payload = await readPayload(request);
  if (!payload.name || !payload.content.trim()) {
    return NextResponse.json({ error: "Import requires a name and content." }, { status: 400 });
  }

  const store = await getBrainStore();
  return NextResponse.json(store.import(payload));
}

async function readPayload(request: Request): Promise<ImportPayload> {
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    const file = form.get("file");
    const explicitText = form.get("content");
    if (file instanceof File) {
      return {
        name: file.name,
        content: await file.text(),
        sourceType: inferSourceType(file.name)
      };
    }
    return {
      name: String(form.get("name") ?? "import.txt"),
      content: String(explicitText ?? ""),
      sourceType: inferSourceType(String(form.get("name") ?? "import.txt"))
    };
  }

  const json = (await request.json()) as ImportPayload;
  return {
    name: json.name,
    content: json.content,
    sourceType: json.sourceType ?? inferSourceType(json.name)
  };
}

function inferSourceType(name: string): ImportPayload["sourceType"] {
  const lower = name.toLowerCase();
  if (lower.endsWith(".mbox") || lower.includes("mail")) return "email";
  if (lower.endsWith(".pdf")) return "pdf";
  if (lower.endsWith(".doc") || lower.endsWith(".docx")) return "doc";
  if (/\.(png|jpg|jpeg|webp|gif)$/i.test(lower)) return "image";
  if (/\.(ts|tsx|js|py|mdx|css|html)$/i.test(lower)) return "code";
  return "text";
}
