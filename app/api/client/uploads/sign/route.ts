import { NextResponse } from "next/server";
import { isTongClientAuthorized } from "@/lib/server/client-auth";
import { createClientSignedTrainingUpload, type ClientSignedUploadFileInput } from "@/lib/server/client-platform";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type SignUploadsPayload = {
  files?: Array<{
    name?: unknown;
    size?: unknown;
    type?: unknown;
    lastModified?: unknown;
  }>;
};

export async function POST(request: Request) {
  if (!isTongClientAuthorized(request)) {
    return NextResponse.json({ error: "Passphrase required." }, { status: 401 });
  }

  try {
    const payload = (await request.json().catch(() => null)) as SignUploadsPayload | null;
    const files = normalizeFiles(payload?.files ?? []);
    const session = await createClientSignedTrainingUpload({ files });
    return NextResponse.json({ session });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not prepare direct upload." }, { status: 500 });
  }
}

function normalizeFiles(files: NonNullable<SignUploadsPayload["files"]>): ClientSignedUploadFileInput[] {
  return files
    .map((file) => ({
      name: typeof file.name === "string" ? file.name : "",
      size: typeof file.size === "number" && Number.isFinite(file.size) ? file.size : 0,
      type: typeof file.type === "string" ? file.type : "application/octet-stream",
      lastModified: typeof file.lastModified === "number" && Number.isFinite(file.lastModified) ? file.lastModified : undefined
    }))
    .filter((file) => file.name.trim() && file.size > 0);
}
