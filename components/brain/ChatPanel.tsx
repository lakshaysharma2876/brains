"use client";

import { FormEvent, Fragment, useState } from "react";
import { History, Loader2, KeyRound, Maximize2, MessageSquarePlus, Minimize2, Send, Sparkles } from "lucide-react";
import type { ChatMessage } from "./types";

export function ChatPanel({
  assistantName,
  expanded,
  messages,
  onExpandedChange,
  pending,
  historyCount,
  learningNotice,
  onOpenHistory,
  onOpenApiKey,
  onSubmit,
  onNewChat,
}: {
  assistantName: string;
  expanded: boolean;
  messages: ChatMessage[];
  onExpandedChange: (expanded: boolean) => void;
  pending: boolean;
  historyCount: number;
  learningNotice: string;
  onOpenHistory: () => void;
  onOpenApiKey: () => void;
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
    <section className={["brain-chat flex min-h-0 min-w-0 flex-col border-b border-line", expanded ? "expanded h-full border-b-0" : "h-[58%]"].join(" ")}>
      <div className="brain-chat-header flex items-center justify-between border-b border-line px-4 py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Sparkles className="h-4 w-4 text-bio" />
            {assistantName}
          </div>
          <div className="text-[11px] text-muted">Private memory assistant</div>
        </div>
        <div className="flex items-start gap-2">
  <div className="flex flex-col gap-2">
    <button
      className="flex h-8 items-center justify-center gap-2 rounded-md border border-line px-3 text-xs text-muted hover:text-mist"
      onClick={onOpenHistory}
      type="button"
      aria-label="Open chat history"
    >
      <History className="h-4 w-4" />
      <span>Chats</span>
      {historyCount > 0 ? (
        <span className="rounded border border-line px-1.5 py-0.5 text-[10px]">
          {historyCount}
        </span>
      ) : null}
    </button>

    <button
  className="flex h-8 items-center gap-2 rounded-md border border-line px-3 text-xs text-muted hover:border-cyan/40 hover:bg-cyan/5 hover:text-cyan"
  type="button"
  onClick={onOpenApiKey}
>
  <KeyRound className="h-4 w-4" />
  API Key
</button>
  </div>

  <button
    aria-label={expanded ? "Collapse chat" : "Expand chat"}
    className="flex h-8 w-8 items-center justify-center rounded-md border border-line text-muted hover:border-bio/50 hover:text-mist"
    onClick={() => onExpandedChange(!expanded)}
    type="button"
  >
    {expanded ? (
      <Minimize2 className="h-4 w-4" />
    ) : (
      <Maximize2 className="h-4 w-4" />
    )}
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

      <div className="brain-chat-messages thin-scrollbar min-h-0 flex-1 space-y-4 overflow-auto px-4 py-4">
        {learningNotice ? (
          <div className="rounded-md border border-bio/30 bg-bio/[0.06] px-3 py-2 text-xs text-bio">
            {learningNotice}
          </div>
        ) : null}
        {messages.map((message) => (
          <MessageArticle key={message.id} assistantName={assistantName} message={message} />
        ))}
      {pending ? (
        <div className="rounded-md border border-bio/25 bg-bio/[0.04] p-3 text-xs text-muted shadow-[0_0_34px_rgba(114,255,106,0.09)]">
          <div className="flex items-center gap-2 text-mist">
            <Loader2 className="h-4 w-4 animate-spin text-bio" />
              {assistantName} is searching source memories...
          </div>
          <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/[0.06]">
              <div className="h-full w-1/2 animate-[retrieval-scan_1.2s_ease-in-out_infinite] rounded-full bg-gradient-to-r from-cyan via-bio to-amber" />
            </div>
          </div>
        ) : null}
      </div>

      <form className="brain-chat-composer flex gap-2 border-t border-line p-3" onSubmit={submit}>
        <input
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder={`Ask ${assistantName} about your indexed memory...`}
          className="min-w-0 flex-1 rounded-md border border-line bg-black/30 px-3 text-sm text-mist outline-none focus:border-bio/60"
          disabled={pending}
        />
        <button
          className="flex h-10 w-10 items-center justify-center rounded-md border border-line bg-bio/10 text-bio hover:bg-bio/20 disabled:cursor-not-allowed disabled:opacity-50"
          aria-label="Send query"
          disabled={pending}
        >
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        </button>
      </form>
    </section>
  );
}

function MessageArticle({ assistantName, message }: { assistantName: string; message: ChatMessage }) {
  const assistant = message.role === "assistant";
  return (
    <article className={assistant ? "brain-message assistant flex gap-3 rounded-md border border-line bg-black/25 p-3 text-sm" : "brain-message user ml-10 rounded-md bg-white/[0.08] p-3 text-sm"}>
      {assistant ? (
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-bio/25 bg-bio/10 text-[11px] font-semibold text-bio">
          {assistantInitials(assistantName)}
        </div>
      ) : null}
      <div className="min-w-0 flex-1">
        {assistant ? <div className="mb-1 text-[11px] font-medium uppercase tracking-[0.08em] text-muted">{assistantName}</div> : null}
        <FormattedMessage content={message.content} />
      {message.citations?.length ? (
        <div className="mt-3 space-y-2 border-t border-line pt-3">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.08em] text-muted">
            <span>Retrieved sources</span>
            <span>{message.citations.length.toLocaleString()} memories</span>
          </div>
          {message.citations.slice(0, 5).map((citation) => (
            <div key={`${citation.sourceName}-${citation.score}-${citation.excerpt.slice(0, 18)}`} className="rounded border border-line bg-white/[0.025] p-2 text-xs text-muted">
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

function assistantInitials(name: string): string {
  const initials = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
  return initials || "AI";
}
