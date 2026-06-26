"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { ArrowRight, BrainCircuit, Check, Cloud, FileText, Mail, MessageSquare, Play, Send, ShieldCheck, Sparkles, Users, Zap } from "lucide-react";

const CONNECTORS = [
  { label: "Gmail", icon: <Mail className="h-5 w-5" /> },
  { label: "Outlook", icon: <Mail className="h-5 w-5" /> },
  { label: "Drive", icon: <Cloud className="h-5 w-5" /> },
  { label: "Slack", icon: <MessageSquare className="h-5 w-5" /> },
  { label: "Docs", icon: <FileText className="h-5 w-5" /> }
];

export function SecondBrainLanding() {
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setStatus("sending");
    setMessage("");
    const data = new FormData(form);
    const response = await fetch("/api/intake", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: String(data.get("name") ?? ""),
        email: String(data.get("email") ?? ""),
        dataSize: String(data.get("dataSize") ?? ""),
        sourceTypes: String(data.get("sourceTypes") ?? ""),
        notes: String(data.get("notes") ?? "")
      })
    });
    if (!response.ok) {
      setStatus("error");
      setMessage("Request failed. Email krishna@themisty.com and we will handle it manually.");
      return;
    }
    const json = (await response.json()) as { requestId: string };
    setStatus("sent");
    setMessage(`Request received. Reference ${json.requestId}.`);
    form.reset();
  }

  return (
    <main className="h-dvh overflow-y-auto bg-white text-neutral-950" style={{ colorScheme: "light" }}>
      <header className="sticky top-0 z-30 border-b border-neutral-200 bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4">
          <Link className="flex items-center gap-3 font-semibold" href="/">
            <BrainCircuit className="h-8 w-8" />
            <span className="text-xl">Second Brain</span>
          </Link>
          <nav className="hidden items-center gap-8 text-sm md:flex">
            <a href="#product">Product</a>
            <a href="#integrations">Integrations</a>
            <a href="#security">Security</a>
            <a href="#pricing">Pricing</a>
          </nav>
          <div className="flex items-center gap-2">
            <a className="hidden rounded-md border border-neutral-300 px-4 py-2 text-sm font-medium sm:block" href="/client/tong">
              Sign in
            </a>
            <a className="inline-flex items-center gap-2 rounded-md bg-black px-4 py-2 text-sm font-semibold text-white" href="#start">
              Get started
              <ArrowRight className="h-4 w-4" />
            </a>
          </div>
        </div>
      </header>

      <section className="mx-auto grid max-w-7xl items-center gap-10 px-5 py-12 sm:py-16 lg:grid-cols-[0.82fr_1.18fr]">
        <div>
          <h1 className="max-w-2xl text-[56px] font-black leading-[0.92] tracking-normal sm:text-7xl lg:text-8xl">
            Move faster.
            <br />
            Stay ahead.
          </h1>
          <p className="mt-7 max-w-xl text-xl leading-8 text-neutral-800">Your private AI memory system for work, decisions, and life.</p>
          <p className="mt-6 flex items-center gap-2 text-base">
            <Zap className="h-5 w-5 text-amber-700" />
            Get your edge <span className="font-semibold text-amber-800">before</span> everyone else does.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <a className="inline-flex h-12 items-center gap-2 rounded-md bg-black px-6 text-sm font-semibold text-white" href="#start">
              Get my Second Brain
              <ArrowRight className="h-4 w-4" />
            </a>
            <a className="inline-flex h-12 items-center gap-2 rounded-md border border-neutral-300 px-6 text-sm font-semibold" href="#product">
              <Play className="h-4 w-4" />
              See it work
            </a>
          </div>
          <div className="mt-8">
            <div className="mb-3 text-[11px] font-semibold uppercase tracking-[0.24em] text-neutral-500">Connects to what you already use</div>
            <div className="flex flex-wrap gap-3">
              {CONNECTORS.map((connector) => (
                <span key={connector.label} className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-neutral-200 bg-white shadow-sm">
                  {connector.icon}
                </span>
              ))}
              <span className="inline-flex h-12 items-center px-3 text-sm">+ more</span>
            </div>
          </div>
        </div>
        <HeroIllustration />
      </section>

      <section className="mx-auto grid max-w-7xl overflow-hidden rounded-2xl bg-black text-white md:grid-cols-[1.25fr_repeat(4,1fr)]">
        <h2 className="p-8 text-4xl font-black leading-none sm:text-5xl">One system. Your unfair advantage.</h2>
        {[
          [<Users key="i" className="h-7 w-7" />, "For leaders", "Walk into every meeting with context."],
          [<Zap key="i" className="h-7 w-7" />, "For founders", "Remember every customer, deal, and decision."],
          [<Sparkles key="i" className="h-7 w-7" />, "For operators", "Turn scattered history into action."],
          [<ShieldCheck key="i" className="h-7 w-7" />, "For life", "Never lose what matters again."]
        ].map(([icon, title, copy]) => (
          <article key={String(title)} className="border-t border-white/15 p-8 md:border-l md:border-t-0">
            {icon}
            <h3 className="mt-6 font-semibold">{title}</h3>
            <p className="mt-2 text-sm leading-6 text-white/70">{copy}</p>
          </article>
        ))}
      </section>

      <section className="mx-auto max-w-7xl px-5 py-16" id="product">
        <div className="text-[11px] font-semibold uppercase tracking-[0.24em] text-neutral-500">How it works</div>
        <div className="mt-5 grid gap-6 md:grid-cols-4">
          {[
            ["1", "Import", "Emails, drives, docs, chats."],
            ["2", "Structure", "We organize your digital history."],
            ["3", "Train", "OpenAI embeddings build your memory layer."],
            ["4", "Use", "Ask anything. Get answers fast."]
          ].map(([step, title, copy]) => (
            <article key={step} className="rounded-xl border border-neutral-200 bg-white p-4 shadow-sm">
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-black text-sm font-semibold text-white">{step}</div>
              <div className="mt-5 h-32 rounded-lg border border-neutral-200 bg-[radial-gradient(circle_at_50%_50%,rgba(178,128,63,0.18),transparent_35%)]" />
              <h3 className="mt-5 font-bold">{title}</h3>
              <p className="mt-1 text-sm text-neutral-600">{copy}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-8 px-5 py-12 lg:grid-cols-[0.8fr_1fr]" id="start">
        <div>
          <h2 className="text-5xl font-black leading-none">Work with an <span className="font-serif italic text-amber-800">edge.</span></h2>
          <p className="mt-5 max-w-lg text-lg leading-8 text-neutral-700">
            Create an account request, connect or send the data sources, choose package size, and Misty trains and deploys your private Second Brain.
          </p>
          <ul className="mt-6 space-y-3 text-sm text-neutral-700">
            {["Private by design", "Ready after managed ingestion and testing", "Built for web and phone", "Source-backed memory"].map((item) => (
              <li key={item} className="flex items-center gap-2">
                <Check className="h-4 w-4" />
                {item}
              </li>
            ))}
          </ul>
        </div>
        <form className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xl shadow-neutral-200/70" onSubmit={(event) => void submit(event)}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" name="name" required />
            <Field label="Email" name="email" required type="email" />
            <label className="grid gap-2 text-sm font-semibold">
              Storage plan
              <select className="h-11 rounded-lg border border-neutral-200 bg-white px-3 text-neutral-950" name="dataSize">
                <option>1 GB - $10/mo</option>
                <option>10 GB - $39/mo</option>
                <option>50 GB - $149/mo</option>
                <option>250 GB - $499/mo</option>
                <option>1 TB+ - Custom</option>
              </select>
            </label>
            <Field label="Data sources" name="sourceTypes" placeholder="Gmail, Drive, Slack..." />
          </div>
          <label className="mt-4 grid gap-2 text-sm font-semibold">
            What should the brain learn?
            <textarea className="min-h-32 rounded-lg border border-neutral-200 bg-white px-3 py-3 text-neutral-950 placeholder:text-neutral-400" name="notes" placeholder="Personality, email voice, client memory, project history, decisions..." />
          </label>
          {message ? <div className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">{message}</div> : null}
          <button className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-black text-sm font-semibold text-white" disabled={status === "sending"}>
            {status === "sending" ? "Sending..." : "Start onboarding"}
            <Send className="h-4 w-4" />
          </button>
        </form>
      </section>

      <footer className="border-t border-neutral-200 px-5 py-6 text-center text-sm text-neutral-600">
        Second Brain by Misty Interactive Studios Inc. <a className="font-semibold text-neutral-950 underline" href="mailto:krishna@themisty.com">krishna@themisty.com</a>
      </footer>
    </main>
  );
}

function HeroIllustration() {
  return (
    <div className="relative min-h-[460px] overflow-hidden rounded-3xl bg-[#fbf8f2] lg:min-h-[620px]">
      <div className="absolute left-1/2 top-1/2 grid h-24 w-24 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-3xl bg-black text-white shadow-2xl shadow-amber-900/20">
        <BrainCircuit className="h-12 w-12" />
      </div>
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 780 600" aria-hidden="true">
        <path d="M130 125 C260 180 310 238 390 300" stroke="#b27d42" strokeWidth="3" fill="none" />
        <path d="M190 470 C260 380 312 334 390 300" stroke="#b27d42" strokeWidth="3" fill="none" />
        <path d="M650 135 C545 210 470 250 390 300" stroke="#b27d42" strokeWidth="3" fill="none" />
        <path d="M650 454 C545 384 460 334 390 300" stroke="#b27d42" strokeWidth="3" fill="none" />
        <circle cx="390" cy="300" r="120" stroke="#c9a97d" strokeWidth="1" fill="none" />
        <circle cx="390" cy="300" r="170" stroke="#dec8a7" strokeWidth="1" fill="none" />
      </svg>
      <div className="absolute left-[8%] top-[15%] h-36 w-28 rounded-t-full bg-neutral-900 opacity-85" />
      <div className="absolute bottom-[12%] left-[18%] h-40 w-32 rounded-t-full bg-neutral-900 opacity-80" />
      <div className="absolute right-[10%] top-[16%] h-36 w-28 rounded-t-full bg-neutral-900 opacity-80" />
      <div className="absolute right-[12%] bottom-[17%] h-36 w-28 rounded-t-full bg-neutral-900 opacity-75" />
      {[
        ["Client call", "May 8 priorities", "left-[18%] top-[25%]"],
        ["Project Atlas", "Strategy doc updated", "left-[33%] bottom-[22%]"],
        ["Customer chat", "Feature request", "right-[8%] top-[38%]"],
        ["Recall", "Instantly find anything", "right-[2%] top-[18%]"]
      ].map(([title, copy, position]) => (
        <div key={title} className={`absolute ${position} rounded-xl border border-neutral-200 bg-white/90 p-3 text-xs shadow-lg`}>
          <div className="font-bold">{title}</div>
          <div className="mt-1 text-neutral-500">{copy}</div>
        </div>
      ))}
    </div>
  );
}

function Field({ label, name, required, type = "text", placeholder }: { label: string; name: string; required?: boolean; type?: string; placeholder?: string }) {
  return (
    <label className="grid gap-2 text-sm font-semibold">
      {label}
      <input className="h-11 rounded-lg border border-neutral-200 bg-white px-3 text-neutral-950 placeholder:text-neutral-400" name={name} placeholder={placeholder} required={required} type={type} />
    </label>
  );
}
