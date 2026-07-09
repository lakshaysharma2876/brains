import { NextResponse } from "next/server";
import { isTongClientAuthorized } from "@/lib/server/client-auth";
import { createClientTrainingUpload, listClientTrainingJobs } from "@/lib/server/client-platform";
import { resetBrainStore } from "@/lib/server/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  if (!isTongClientAuthorized(request)) {
    return NextResponse.json({ error: "Passphrase required." }, { status: 401 });
  }
  try {
    const url = new URL(request.url);
    return NextResponse.json({ jobs: await listClientTrainingJobs(12, { processQueued: url.searchParams.get("process") === "1" }) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not load training jobs." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!isTongClientAuthorized(request)) {
    return NextResponse.json({ error: "Passphrase required." }, { status: 401 });
  }
  try {
    const formData = await request.formData();
    const files = formData.getAll("files").filter((value): value is File => value instanceof File && value.size > 0);
    const notesValue = formData.get("notes");
    const notes = typeof notesValue === "string" ? notesValue : "";
    const job = await createClientTrainingUpload({ files, notes });
    resetBrainStore();
    return NextResponse.json({ job, storage: job.storage });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not create training upload." }, { status: 500 });
  }
}
