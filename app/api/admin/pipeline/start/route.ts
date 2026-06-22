import { mkdirSync, openSync } from "node:fs";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { NextRequest, NextResponse } from "next/server";
import { verifyAdminRequest } from "@/lib/admin/auth";
import { isOwnerPortalEnabled } from "@/lib/admin/owner-portal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface PipelineRequest {
  clientId?: string;
  clientName?: string;
  sourcePath?: string;
  ownerEmails?: string;
  outputPath?: string;
  graphNodeLimit?: number;
  vectorStore?: boolean;
}

export async function POST(request: NextRequest) {
  if (!isOwnerPortalEnabled()) {
    return NextResponse.json({ error: "Owner portal is disabled on this deployment." }, { status: 404 });
  }
  const auth = verifyAdminRequest(request);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.reason, authMode: auth.mode }, { status: 401 });
  }

  const body = (await request.json()) as PipelineRequest;
  const clientName = body.clientName?.trim() || "Tong Guan";
  const sourcePath = body.sourcePath?.trim() || "/Volumes/External 1/Second Brain Clients/Tong Dats";
  const outputPath = body.outputPath?.trim() || "data/private/brain-index.json";
  const jobId = `${slugify(clientName)}-${Date.now()}`;
  const args = buildIngestionArgs({
    clientName,
    sourcePath,
    outputPath,
    ownerEmails: body.ownerEmails ?? "",
    graphNodeLimit: body.graphNodeLimit ?? 3000,
    vectorStore: body.vectorStore ?? true
  });
  const command = `npm run ingest:tong-guan -- ${args.map(shellQuote).join(" ")}`;
  const canRunLocally = process.env.ADMIN_ENABLE_LOCAL_PIPELINE === "1" && process.env.VERCEL !== "1";

  if (!canRunLocally) {
    return NextResponse.json({
      jobId,
      status: "prepared",
      command,
      note: "Pipeline autorun is disabled. Set ADMIN_ENABLE_LOCAL_PIPELINE=1 on the local owner machine to let this button start the ingestion process."
    });
  }

  mkdirSync(join(process.cwd(), "data/admin/jobs"), { recursive: true });
  const logPath = join(process.cwd(), "data/admin/jobs", `${jobId}.log`);
  const out = openSync(logPath, "a");
  const child = spawn("npm", ["run", "ingest:tong-guan", "--", ...args], {
    cwd: process.cwd(),
    detached: true,
    env: process.env,
    stdio: ["ignore", out, out]
  });
  child.unref();

  return NextResponse.json({
    jobId,
    status: "started",
    command,
    logPath,
    pid: child.pid
  });
}

function buildIngestionArgs({
  clientName,
  sourcePath,
  outputPath,
  ownerEmails,
  graphNodeLimit,
  vectorStore
}: {
  clientName: string;
  sourcePath: string;
  outputPath: string;
  ownerEmails: string;
  graphNodeLimit: number;
  vectorStore: boolean;
}) {
  const args = [
    "--source",
    sourcePath,
    "--output",
    outputPath,
    "--client-name",
    clientName,
    "--source-label",
    `${clientName} email export`,
    "--graph-node-limit",
    String(graphNodeLimit)
  ];
  if (vectorStore) {
    args.push("--vector-store");
  }
  for (const email of ownerEmails
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean)) {
    args.push("--owner-email", email);
  }
  return args;
}

function shellQuote(value: string) {
  if (/^[a-zA-Z0-9_./:=@-]+$/.test(value)) {
    return value;
  }
  return `'${value.replace(/'/g, "'\\''")}'`;
}

function slugify(input: string) {
  return input.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "client";
}
