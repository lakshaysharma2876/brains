import { NextResponse } from "next/server";
import { isTongClientAuthorized } from "@/lib/server/client-auth";
import { completeClientSignedUpload } from "@/lib/server/client-platform";
import { resetBrainStore } from "@/lib/server/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  if (!isTongClientAuthorized(request)) {
    return NextResponse.json({ error: "Passphrase required." }, { status: 401 });
  }
  try {
    const body = (await request.json().catch(() => null)) as {
      jobId?: string;
      notes?: string;
      files?: Array<{ name?: string; size?: number; type?: string; path?: string }>;
    } | null;
    const job = await completeClientSignedUpload({
      jobId: body?.jobId ?? "",
      notes: typeof body?.notes === "string" ? body.notes : "",
      files: (body?.files ?? []).map((file) => ({
        name: file.name ?? "upload",
        size: Number(file.size ?? 0),
        type: file.type ?? "application/octet-stream",
        path: file.path ?? ""
      }))
    });
    resetBrainStore();
    return NextResponse.json({ job, storage: job.storage });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not queue direct upload." }, { status: 500 });
  }
}
