"use client";

import { FormEvent, useState } from "react";
import { Loader2, MessageSquarePlus, Send, Sparkles } from "lucide-react";
import type { ChatMessage } from "./types";

export function ChatPanel({ messages, pending, onSubmit }: { messages: ChatMessage[]; pending: boolean; onSubmit: (question: string) => void }) {
  const [question, setQuestion] = useState("What were the key decisions and action items from Alpha Project?");

  function submit(event: FormEvent) {
    event.preventDefault();
    const value = question.trim();
    if (!value) {
      return;
    }
    onSubmit(value);
    setQuestion("");
  }

  return (
    <section className="flex h-[58%] min-h-0 flex-col border-b border-line">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <div className="flex items-center gap-2 text-sm font-medium">
          <Sparkles className="h-4 w-4 text-bio" />
          Ask the brain
        </div>
        <button className="flex h-8 items-center gap-2 rounded-md border border-line px-3 text-xs text-muted hover:text-mist">
          <MessageSquarePlus className="h-4 w-4" />
          New
        </button>
      </div>

      <div className="thin-scrollbar min-h-0 flex-1 space-y-3 overflow-auto px-4 py-4">
        {messages.map((message) => (
          <article
            key={message.id}
            className={message.role === "user" ? "ml-8 rounded-md bg-white/[0.08] p-3 text-sm" : "rounded-md border border-line bg-black/25 p-3 text-sm"}
          >
            <p className="leading-6 text-mist">{message.content}</p>
            {message.citations?.length ? (
              <div className="mt-3 space-y-2 border-t border-line pt-3">
                {message.citations.slice(0, 3).map((citation) => (
                  <div key={`${citation.title}-${citation.score}`} className="text-xs text-muted">
                    <div className="flex items-center justify-between text-mist">
                      <span className="truncate">{citation.title}</span>
                      <span className="text-bio">{Math.round(citation.score * 100)}%</span>
                    </div>
                    <div className="mt-1 line-clamp-2">{citation.excerpt}</div>
                  </div>
                ))}
              </div>
            ) : null}
          </article>
        ))}
        {pending ? (
          <div className="flex items-center gap-2 text-xs text-muted">
            <Loader2 className="h-4 w-4 animate-spin text-bio" />
            Activating relevant memory clusters...
          </div>
        ) : null}
      </div>

      <form className="flex gap-2 border-t border-line p-3" onSubmit={submit}>
        <input
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="Ask a follow up..."
          className="min-w-0 flex-1 rounded-md border border-line bg-black/30 px-3 text-sm text-mist outline-none focus:border-cyan/60"
        />
        <button className="flex h-10 w-10 items-center justify-center rounded-md border border-line bg-bio/10 text-bio hover:bg-bio/20" aria-label="Send query">
          <Send className="h-4 w-4" />
        </button>
      </form>
    </section>
  );
}
