"use client";

import { FormEvent, Fragment, useState } from "react";
import { Loader2, Maximize2, MessageSquarePlus, Minimize2, Send, Sparkles } from "lucide-react";
import type { ChatMessage } from "./types";

export function ChatPanel({
  assistantName,
  expanded,
  messages,
  onExpandedChange,
  pending,
  onSubmit,
  onNewChat
}: {
  assistantName: string;
  expanded: boolean;
  messages: ChatMessage[];
  onExpandedChange: (expanded: boolean) => void;
  pending: boolean;
  onSubmit: (question: string) => void;
  onNewChat: () => void;
}) {
  const [question, setQuestion] = useState("");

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
    <section className={["flex min-h-0 min-w-0 flex-col border-b border-line bg-panel", expanded ? "h-full border-b-0" : "h-[58%]"].join(" ")}>
      <div className="flex items-center justify-between border-b border-line bg-panel/95 px-4 py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Sparkles className="h-4 w-4 text-bio" />
            {assistantName}
          </div>
          <div className="text-[11px] text-muted">Ask, search, and inspect source-backed memory</div>
        </div>
        <div className="flex items-center gap-2">
          <button
            aria-label={expanded ? "Collapse chat" : "Expand chat"}
            className="flex h-8 w-8 items-center justify-center rounded-md border border-line text-muted hover:border-amber/50 hover:text-mist"
            onClick={() => onExpandedChange(!expanded)}
            type="button"
          >
            {expanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
          <button
            className="flex h-8 items-center gap-2 rounded-md border border-line px-3 text-xs text-muted hover:text-mist"
            onClick={() => {
              setQuestion("");
              onNewChat();
            }}
            type="button"
          >
            <MessageSquarePlus className="h-4 w-4" />
            New
          </button>
        </div>
      </div>

      <div className="thin-scrollbar min-h-0 flex-1 space-y-5 overflow-auto bg-panel px-4 py-5">
        {messages.map((message) => (
          <MessageArticle key={message.id} assistantName={assistantName} message={message} />
        ))}
        {pending ? (
          <div className="rounded-2xl border border-line bg-white/[0.04] p-4 text-xs text-muted shadow-[0_0_34px_rgba(114,255,106,0.09)]">
            <div className="flex items-center gap-2 text-mist">
              <Loader2 className="h-4 w-4 animate-spin text-bio" />
              Searching source memories...
            </div>
            <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/[0.06]">
              <div className="h-full w-1/2 animate-[retrieval-scan_1.2s_ease-in-out_infinite] rounded-full bg-gradient-to-r from-cyan via-bio to-amber" />
            </div>
          </div>
        ) : null}
      </div>

      <form className="border-t border-line bg-panel p-3" onSubmit={submit}>
        <div className="flex min-h-12 gap-2 rounded-2xl border border-line bg-black/20 p-2 shadow-[0_16px_44px_rgba(0,0,0,0.12)] focus-within:border-cyan/60">
          <input
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            placeholder="Ask anything about your memory..."
            className="min-w-0 flex-1 bg-transparent px-2 text-sm text-mist outline-none"
            disabled={pending}
          />
          <button
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-bio text-black hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            aria-label="Send query"
            disabled={pending}
          >
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </button>
        </div>
      </form>
    </section>
  );
}

function MessageArticle({ assistantName, message }: { assistantName: string; message: ChatMessage }) {
  const assistant = message.role === "assistant";
  return (
    <article className={assistant ? "mx-auto flex w-full max-w-3xl gap-3 text-sm" : "mx-auto flex w-full max-w-3xl justify-end text-sm"}>
      {assistant ? (
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-bio/25 bg-bio/10 text-[11px] font-semibold text-bio">
          TG
        </div>
      ) : null}
      <div className={assistant ? "min-w-0 flex-1" : "max-w-[82%] rounded-2xl bg-white/[0.08] px-4 py-3"}>
        {assistant ? <div className="mb-1 text-[11px] font-medium uppercase tracking-[0.08em] text-muted">{assistantName}</div> : null}
        <FormattedMessage content={message.content} />
      {message.citations?.length ? (
        <div className="mt-3 space-y-2 border-t border-line pt-3">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.08em] text-muted">
            <span>Retrieved sources</span>
            <span>{message.citations.length.toLocaleString()} memories</span>
          </div>
          {message.citations.slice(0, 5).map((citation) => (
            <div key={`${citation.sourceName}-${citation.score}-${citation.excerpt.slice(0, 18)}`} className="rounded-xl border border-line bg-white/[0.035] p-3 text-xs text-muted">
              <div className="flex items-center justify-between gap-3 text-mist">
                <span className="truncate">{citation.title || citation.sourceName}</span>
                <span className="shrink-0 text-bio">{Math.round(citation.score * 100)}%</span>
              </div>
              <div className="mt-1 line-clamp-2">{citation.excerpt}</div>
            </div>
          ))}
        </div>
      ) : null}
      </div>
    </article>
  );
}

function FormattedMessage({ content }: { content: string }) {
  const lines = content.split(/\n+/).map((line) => line.trim()).filter(Boolean);
  return (
    <div className="space-y-2 leading-6 text-mist">
      {lines.map((line, index) => {
        if (line.startsWith("## ")) {
          return (
            <h3 key={`${line}-${index}`} className="pt-1 text-[13px] font-semibold text-bio">
              {renderInline(line.slice(3))}
            </h3>
          );
        }
        if (line.startsWith("# ")) {
          return (
            <h2 key={`${line}-${index}`} className="text-sm font-semibold text-mist">
              {renderInline(line.slice(2))}
            </h2>
          );
        }
        if (/^[-*]\s+/.test(line)) {
          return (
            <div key={`${line}-${index}`} className="grid grid-cols-[14px_1fr] gap-2 text-sm">
              <span className="pt-0.5 text-bio">•</span>
              <span>{renderInline(line.replace(/^[-*]\s+/, ""))}</span>
            </div>
          );
        }
        return (
          <p key={`${line}-${index}`} className="text-sm">
            {renderInline(line)}
          </p>
        );
      })}
    </div>
  );
}

function renderInline(text: string) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={`${part}-${index}`} className="font-semibold text-mist">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <Fragment key={`${part}-${index}`}>{part}</Fragment>;
  });
}
