import { describe, expect, it } from "vitest";
import { applySkillPrompt, parseSkillsMarkdown } from "@/lib/core/skills";

describe("skills", () => {
  it("parses skills.md style sections into executable memory instructions", () => {
    const skills = parseSkillsMarkdown(`# Follow Up Tone

Use concise language and always include the next owner.

## Legal Review
- Extract contract obligations.
- Flag missing dates.
`);

    expect(skills).toHaveLength(2);
    expect(skills[0]).toMatchObject({
      name: "Follow Up Tone",
      instruction: "Use concise language and always include the next owner."
    });
    expect(skills[1].instruction).toContain("Extract contract obligations");
  });

  it("adds skill context to a prompt without destroying the user query", () => {
    const prompt = applySkillPrompt("Draft a response about the MSA.", [
      { id: "legal-review", name: "Legal Review", instruction: "Flag missing dates." }
    ]);

    expect(prompt).toContain("Legal Review");
    expect(prompt).toContain("Flag missing dates.");
    expect(prompt).toContain("Draft a response about the MSA.");
  });
});
