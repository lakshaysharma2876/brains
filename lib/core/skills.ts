import { stableHash } from "./embedding";
import type { SkillDefinition } from "./types";

export function parseSkillsMarkdown(markdown: string): SkillDefinition[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const skills: SkillDefinition[] = [];
  let currentName = "";
  let currentBody: string[] = [];

  const flush = () => {
    const instruction = currentBody.join("\n").trim();
    if (!currentName || !instruction) {
      return;
    }
    skills.push({
      id: slugify(currentName) || `skill-${stableHash(currentName).toString(16)}`,
      name: currentName,
      instruction
    });
  };

  for (const line of lines) {
    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      flush();
      currentName = heading[2].trim();
      currentBody = [];
    } else {
      currentBody.push(line);
    }
  }
  flush();

  return skills;
}

export function applySkillPrompt(userPrompt: string, skills: SkillDefinition[]): string {
  if (skills.length === 0) {
    return userPrompt;
  }

  const skillBlock = skills.map((skill) => `- ${skill.name}: ${skill.instruction}`).join("\n");
  return `Active second-brain skills:\n${skillBlock}\n\nUser request:\n${userPrompt}`;
}

function slugify(input: string): string {
  return input.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}
