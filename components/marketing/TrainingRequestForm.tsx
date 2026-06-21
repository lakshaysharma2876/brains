"use client";

import { useState } from "react";
import { CheckCircle2, Send } from "lucide-react";

interface IntakeResponse {
  requestId: string;
  mailto: string;
}

export function TrainingRequestForm() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [dataSize, setDataSize] = useState("5-25 GB");
  const [sourceTypes, setSourceTypes] = useState("Gmail export");
  const [notes, setNotes] = useState("");
  const [response, setResponse] = useState<IntakeResponse | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    try {
      const result = await fetch("/api/intake", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, email, dataSize, sourceTypes, notes })
      });
      if (!result.ok) {
        throw new Error(`Request failed: ${result.status}`);
      }
      setResponse((await result.json()) as IntakeResponse);
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="rounded-md border border-line bg-panel/90 p-4 shadow-glow" onSubmit={(event) => void submit(event)}>
      <div className="mb-4">
        <h2 className="text-lg font-semibold">Request a Second Brain</h2>
        <p className="mt-1 text-sm leading-6 text-muted">
          Tell us what you want trained. We will reply with secure data transfer instructions and the package quote.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Your name" onChange={setName} required value={name} />
        <Field label="Email" onChange={setEmail} required type="email" value={email} />
        <label>
          <span className="mb-2 block text-xs text-muted">Estimated data size</span>
          <select
            className="h-10 w-full rounded-md border border-line bg-black/35 px-3 text-sm outline-none focus:border-bio/50"
            onChange={(event) => setDataSize(event.target.value)}
            value={dataSize}
          >
            <option>Under 5 GB</option>
            <option>5-25 GB</option>
            <option>25-75 GB</option>
            <option>75+ GB</option>
          </select>
        </label>
        <Field label="Data sources" onChange={setSourceTypes} value={sourceTypes} />
        <label className="sm:col-span-2">
          <span className="mb-2 block text-xs text-muted">What should the brain learn?</span>
          <textarea
            className="min-h-28 w-full rounded-md border border-line bg-black/35 px-3 py-3 text-sm outline-none focus:border-bio/50"
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Gmail, Outlook, PDFs, docs, images, team chats, client files..."
            value={notes}
          />
        </label>
      </div>
      <button className="mt-4 flex h-10 items-center gap-2 rounded-md bg-bio px-4 text-sm font-semibold text-black disabled:opacity-60" disabled={pending}>
        <Send className="h-4 w-4" />
        {pending ? "Sending..." : "Send request"}
      </button>
      {response ? (
        <div className="mt-4 rounded-md border border-bio/25 bg-bio/[0.08] p-3 text-sm leading-6">
          <div className="flex items-center gap-2 font-medium text-mist">
            <CheckCircle2 className="h-4 w-4 text-bio" />
            Request prepared
          </div>
          <p className="mt-1 text-muted">
            Reference {response.requestId}. Send the prepared email to Misty so we can review your data size and transfer method.
          </p>
          <a className="mt-2 inline-flex text-bio underline underline-offset-4" href={response.mailto}>
            Open email draft
          </a>
        </div>
      ) : null}
    </form>
  );
}

function Field({
  label,
  value,
  onChange,
  required,
  type = "text"
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  type?: string;
}) {
  return (
    <label>
      <span className="mb-2 block text-xs text-muted">{label}</span>
      <input
        className="h-10 w-full rounded-md border border-line bg-black/35 px-3 text-sm outline-none focus:border-bio/50"
        onChange={(event) => onChange(event.target.value)}
        required={required}
        type={type}
        value={value}
      />
    </label>
  );
}
