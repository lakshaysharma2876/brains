"use client";

import { FormEvent, useMemo, useState } from "react";
import { X } from "lucide-react";
import type { SkillDefinition } from "@/lib/core/types";

export function SkillManager({ skills, onClose, onSave }: { skills: SkillDefinition[]; onClose: () => void; onSave: (markdown: string) => void }) {
  const initialMarkdown = useMemo(
    () => skills.map((skill) => `# ${skill.name}\n${skill.instruction}`).join("\n\n"),
    [skills]
  );
  const [markdown, setMarkdown] = useState(initialMarkdown);

  function submit(event: FormEvent) {
    event.preventDefault();
    onSave(markdown);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4 backdrop-blur-sm">
      <form className="flex h-[min(680px,90dvh)] w-[min(720px,94vw)] flex-col rounded-md border border-line bg-panel shadow-glow" onSubmit={submit}>
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <div>
            <div className="text-sm font-semibold text-mist">Skills.md</div>
            <div className="text-xs text-muted">Add instructions that shape retrieval, tone, labeling, and dataset preparation.</div>
          </div>
          <button type="button" className="rounded-md border border-line p-2 text-muted hover:text-mist" onClick={onClose} aria-label="Close skills manager">
            <X className="h-4 w-4" />
          </button>
        </div>
        <textarea
          value={markdown}
          onChange={(event) => setMarkdown(event.target.value)}
          spellCheck={false}
          className="thin-scrollbar min-h-0 flex-1 resize-none bg-black/30 p-4 font-mono text-sm leading-6 text-mist outline-none"
        />
        <div className="flex items-center justify-end gap-2 border-t border-line p-3">
          <button type="button" className="h-9 rounded-md border border-line px-3 text-xs text-muted hover:text-mist" onClick={onClose}>
            Cancel
          </button>
          <button className="h-9 rounded-md border border-bio/40 bg-bio/10 px-3 text-xs text-bio hover:bg-bio/20">Save skills</button>
        </div>
      </form>
    </div>
  );
}
