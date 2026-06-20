import { estimateTokens } from "@/lib/core/embedding";
import type { ChatCitation } from "@/lib/core/chat";
import type { ChatModel } from "@/lib/core/cost";
import type { SkillDefinition, StyleProfile } from "@/lib/core/types";

export interface GroundedAnswerRequest {
  question: string;
  citations: ChatCitation[];
  styleProfile: StyleProfile | null;
  skills: SkillDefinition[];
  model: ChatModel;
}

export interface GroundedAnswer {
  answer: string;
  inputTokens: number;
  outputTokens: number;
}

export async function generateGroundedAnswer({
  question,
  citations,
  styleProfile,
  skills,
  model
}: GroundedAnswerRequest): Promise<GroundedAnswer | null> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey || citations.length === 0) {
    return null;
  }

  const modelName = process.env.OPENAI_CHAT_MODEL ?? model;
  const system = [
    "You are Tong Guan's private second brain for his team.",
    "Answer only from the retrieved source memories provided by the app.",
    "If the sources do not contain the answer, say that directly.",
    "When style profile data exists, write in Tong's observed concise email style, but do not invent facts.",
    "Include practical next actions when the sources support them."
  ].join(" ");
  const style = styleProfile
    ? [
        `Owner: ${styleProfile.ownerName}`,
        `Observed sent-email samples: ${styleProfile.sampleCount}`,
        `Average sentence length: ${styleProfile.averageSentenceLength}`,
        `Common signoffs: ${styleProfile.commonSignoffs.join(", ") || "none detected"}`,
        `Common phrases: ${styleProfile.commonPhrases.slice(0, 8).join(", ") || "none detected"}`,
        `Tone: ${styleProfile.toneSummary}`
      ].join("\n")
    : "No style profile is loaded yet.";
  const skillText = skills.map((skill) => `# ${skill.name}\n${skill.instruction}`).join("\n\n");
  const memoryText = citations
    .map(
      (citation, index) =>
        `[${index + 1}] ${citation.title}\nSource: ${citation.sourceName}\nScore: ${citation.score}\nExcerpt: ${citation.excerpt}`
    )
    .join("\n\n");
  const prompt = [
    `Question: ${question}`,
    "",
    "Style profile:",
    style,
    "",
    "Skills:",
    skillText || "No custom skills.",
    "",
    "Retrieved memories:",
    memoryText
  ].join("\n");

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json"
    },
    body: JSON.stringify({
      model: modelName,
      input: [
        { role: "system", content: system },
        { role: "user", content: prompt }
      ]
    })
  });
  const json = (await response.json()) as { output_text?: string; output?: Array<{ content?: Array<{ text?: string }> }>; error?: unknown };
  if (!response.ok) {
    console.warn("OpenAI grounded answer failed", response.status, json.error);
    return null;
  }

  const answer = extractText(json).trim();
  if (!answer) {
    return null;
  }

  return {
    answer,
    inputTokens: estimateTokens(`${system}\n${prompt}`),
    outputTokens: estimateTokens(answer)
  };
}

function extractText(json: { output_text?: string; output?: Array<{ content?: Array<{ text?: string }> }> }): string {
  if (json.output_text) {
    return json.output_text;
  }
  return json.output?.flatMap((item) => item.content ?? []).map((content) => content.text ?? "").join("\n") ?? "";
}
