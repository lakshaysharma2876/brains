"use client";

import Image from "next/image";
import { FormEvent, useEffect, useState } from "react";
import { LockKeyhole, Loader2 } from "lucide-react";

const CLIENT_NAME = process.env.NEXT_PUBLIC_BRAINHQ_CLIENT_NAME || "Tong Guan";
const ASSISTANT_NAME = process.env.NEXT_PUBLIC_BRAINHQ_ASSISTANT_NAME || "Tony G";

export function ClientAuthGate({ children }: { children: React.ReactNode }) {
  const [passphrase, setPassphrase] = useState("");
  const [status, setStatus] = useState<"checking" | "locked" | "authorized">("checking");
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    void fetch("/api/client-auth", { cache: "no-store" })
      .then((response) => response.json() as Promise<{ authenticated: boolean }>)
      .then((json) => {
        if (alive) {
          setStatus(json.authenticated ? "authorized" : "locked");
        }
      })
      .catch(() => {
        if (alive) {
          setStatus("locked");
        }
      });
    return () => {
      alive = false;
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const response = await fetch("/api/client-auth", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ passphrase })
    });
    if (!response.ok) {
      setError("That phrase did not unlock BrainHQ.");
      return;
    }
    setStatus("authorized");
  }

  if (status === "authorized") {
    return <>{children}</>;
  }

  return (
    <main className="relative grid h-dvh w-dvw place-items-center overflow-hidden bg-void px-5 text-mist">
      <div className="absolute inset-0 opacity-60">
        <div className="absolute left-1/2 top-1/2 h-[680px] w-[680px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-amber/10 shadow-[0_0_140px_rgba(181,106,50,0.16)]" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_44%,rgba(215,168,69,0.16),transparent_24%),radial-gradient(circle_at_70%_30%,rgba(47,179,166,0.12),transparent_24%),linear-gradient(180deg,#050607,#0b0907)]" />
      </div>
      <form className="relative w-full max-w-md rounded-md border border-amber/25 bg-panel/90 p-5 shadow-[0_0_60px_rgba(215,168,69,0.13)]" onSubmit={submit}>
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-md border border-amber/30 bg-black">
            <Image src="/assets/brainhq-logo.png" alt="BrainHQ logo" width={40} height={40} className="h-full w-full object-cover" priority />
          </div>
          <div>
            <h1 className="text-lg font-semibold">BrainHQ</h1>
            <p className="text-xs text-muted">
              {ASSISTANT_NAME} / {CLIENT_NAME}&apos;s second brain
            </p>
          </div>
        </div>
        <label className="mt-5 block">
          <span className="mb-2 flex items-center gap-2 text-xs font-medium text-muted">
            <LockKeyhole className="h-4 w-4 text-amber" />
            Enter passphrase
          </span>
          <input
            autoFocus
            className="h-11 w-full rounded-md border border-line bg-black/40 px-3 text-sm outline-none focus:border-amber/60"
            onChange={(event) => setPassphrase(event.target.value)}
            placeholder="Passphrase"
            type="password"
            value={passphrase}
          />
        </label>
        {error ? <div className="mt-3 rounded border border-red-400/30 bg-red-500/10 px-3 py-2 text-xs text-red-100">{error}</div> : null}
        <button className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-md bg-amber px-4 text-sm font-semibold text-black" disabled={status === "checking"}>
          {status === "checking" ? <Loader2 className="h-4 w-4 animate-spin" /> : <LockKeyhole className="h-4 w-4" />}
          {status === "checking" ? "Checking access..." : "Unlock"}
        </button>
      </form>
    </main>
  );
}
