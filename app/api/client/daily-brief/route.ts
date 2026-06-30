import { NextResponse } from "next/server";
import { isTongClientAuthorized } from "@/lib/server/client-auth";
import { getAssistantFallbackName, getClientName } from "@/lib/server/client-os";
import { getBrainStore } from "@/lib/server/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!isAuthorizedDailyBriefRequest(request)) {
    return NextResponse.json({ error: "Unauthorized daily brief request." }, { status: 401 });
  }
  const store = await getBrainStore();
  const prompt = dailyBriefPrompt();
  const result = await store.query(prompt, "gpt-5.5");
  return NextResponse.json({
    generatedAt: new Date().toISOString(),
    prompt,
    answer: result.answer,
    citations: result.citations,
    cost: result.cost
  });
}

export async function POST(request: Request) {
  if (!isTongClientAuthorized(request)) {
    return NextResponse.json({ error: "Passphrase required." }, { status: 401 });
  }
  const store = await getBrainStore();
  const prompt = dailyBriefPrompt();
  const result = await store.query(prompt, "gpt-5.5");
  return NextResponse.json({
    generatedAt: new Date().toISOString(),
    prompt,
    answer: result.answer,
    citations: result.citations,
    cost: result.cost
  });
}

function isAuthorizedDailyBriefRequest(request: Request): boolean {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret) {
    return request.headers.get("authorization") === `Bearer ${cronSecret}`;
  }
  return isTongClientAuthorized(request);
}

function dailyBriefPrompt(): string {
  return [
    `Prepare ${getClientName()}'s daily second brain brief from ${getAssistantFallbackName()}.`,
    "Use only retrieved memory.",
    "Include: current priorities, people or organizations to follow up with, open risks, recent decisions, and suggested next actions.",
    "If the source memory is not enough for a section, say so directly."
  ].join(" ");
}
