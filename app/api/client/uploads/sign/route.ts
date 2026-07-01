import { NextResponse } from "next/server";
import { isTongClientAuthorized } from "@/lib/server/client-auth";
import { createClientSignedUpload } from "@/lib/server/client-platform";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  if (!isTongClientAuthorized(request)) {
    return NextResponse.json({ error: "Passphrase required." }, { status: 401 });
  }
  try {
    const body = (await request.json().catch(() => null)) as { files?: Array<{ name?: string; size?: number; type?: string }> } | null;
    const upload = await createClientSignedUpload({
      files: (body?.files ?? []).map((file) => ({
        name: file.name ?? "upload",
        size: Number(file.size ?? 0),
        type: file.type ?? "application/octet-stream"
      }))
    });
    return NextResponse.json({ upload, storage: upload.storage });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not prepare direct upload." }, { status: 500 });
  }
}
