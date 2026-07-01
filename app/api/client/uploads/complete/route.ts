import { NextResponse } from "next/server";
import { isTongClientAuthorized } from "@/lib/server/client-auth";
import { completeClientSignedTrainingUpload, type ClientStoredUploadFile } from "@/lib/server/client-platform";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type CompleteUploadsPayload = {
  jobId?: unknown;
  notes?: unknown;
  files?: Array<{
    name?: unknown;
    size?: unknown;
    type?: unknown;
    path?: unknown;
  }>;
};

export async function POST(request: Request) {
  if (!isTongClientAuthorized(request)) {
    return NextResponse.json({ error: "Passphrase required." }, { status: 401 });
  }

  try {
    const payload = (await request.json().catch(() => null)) as CompleteUploadsPayload | null;
    const jobId = typeof payload?.jobId === "string" ? payload.jobId : "";
    const files = normalizeStoredFiles(payload?.files ?? []);
    const notes = typeof payload?.notes === "string" ? payload.notes : "";
    const job = await completeClientSignedTrainingUpload({ jobId, storedFiles: files, notes });
    return NextResponse.json({ job, storage: job.storage });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not queue direct upload for training." }, { status: 500 });
  }
}

function normalizeStoredFiles(files: NonNullable<CompleteUploadsPayload["files"]>): ClientStoredUploadFile[] {
  return files
    .map((file) => ({
      name: typeof file.name === "string" ? file.name : "",
      size: typeof file.size === "number" && Number.isFinite(file.size) ? file.size : 0,
      type: typeof file.type === "string" ? file.type : "application/octet-stream",
      path: typeof file.path === "string" ? file.path : ""
    }))
    .filter((file) => file.name.trim() && file.size > 0 && file.path.trim());
}
