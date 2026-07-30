"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { KeyRound, Loader2, Mail, ShieldCheck } from "lucide-react";
import { BrainHQMark } from "./BrainHQBrand";

const CLIENT_NAME = process.env.NEXT_PUBLIC_BRAINHQ_CLIENT_NAME || "Client";
const ASSISTANT_NAME = process.env.NEXT_PUBLIC_BRAINHQ_ASSISTANT_NAME || "BrainHQ";
const CLIENT_EMAIL = process.env.NEXT_PUBLIC_BRAINHQ_CLIENT_EMAIL || "";

type Screen = "checking" | "email" | "setup" | "verify" | "passphrase" | "authorized" | "error";

export function ClientAuthGate({ children }: { children: React.ReactNode }) {
  const supabase = useMemo(() => browserSupabase(), []);
  const [screen, setScreen] = useState<Screen>("checking");
  const [factorId, setFactorId] = useState("");
  const [qrCode, setQrCode] = useState("");
  const [code, setCode] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const [message, setMessage] = useState("");
  const [working, setWorking] = useState(false);

  useEffect(() => {
    let alive = true;
    async function prepare() {
      const gate = await fetch("/api/client-auth", { cache: "no-store" }).then((response) => response.json() as Promise<{ authenticated: boolean; legacyPassphraseEnabled?: boolean }>).catch((): { authenticated: boolean; legacyPassphraseEnabled?: boolean } => ({ authenticated: false }));
      if (gate.authenticated) { if (alive) setScreen("authorized"); return; }
      if (!supabase) {
        if (alive) {
          if (gate.legacyPassphraseEnabled) setScreen("passphrase");
          else { setMessage("Secure brain access is not configured yet."); setScreen("error"); }
        }
        return;
      }
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { if (alive) setScreen("email"); return; }
      await prepareMfa(supabase, session.access_token, alive);
    }
    void prepare();
    return () => { alive = false; };
  }, [supabase]);

  async function prepareMfa(client: SupabaseClient, accessToken: string, alive = true) {
    try {
      const { data: factors, error: factorsError } = await client.auth.mfa.listFactors();
      if (factorsError) throw factorsError;
      const verified = factors.totp.find((factor) => factor.status === "verified");
      if (verified) { if (alive) { setFactorId(verified.id); setScreen("verify"); } return; }
      const { data, error } = await client.auth.mfa.enroll({ factorType: "totp", friendlyName: `${CLIENT_NAME} BrainHQ` });
      if (error) throw error;
      if (alive) { setFactorId(data.id); setQrCode(data.totp.qr_code); setScreen("setup"); }
    } catch (cause) {
      if (alive) { setMessage(cause instanceof Error ? cause.message : "Could not prepare your authenticator."); setScreen("error"); }
    }
  }

  async function sendLink(event: FormEvent) {
    event.preventDefault();
    if (!supabase || !CLIENT_EMAIL) return;
    setWorking(true); setMessage("");
    const { error } = await supabase.auth.signInWithOtp({ email: CLIENT_EMAIL, options: { emailRedirectTo: window.location.origin, shouldCreateUser: false } });
    setWorking(false);
    setMessage(error ? error.message : "Secure sign-in link sent. Open it in this browser to set up your authenticator.");
  }

  async function verify(event: FormEvent) {
    event.preventDefault();
    if (!supabase || !factorId || code.length < 6) return;
    setWorking(true); setMessage("");
    try {
      const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({ factorId });
      if (challengeError) throw challengeError;
      const { data: verified, error: verifyError } = await supabase.auth.mfa.verify({ factorId, challengeId: challenge.id, code });
      if (verifyError) throw verifyError;
      const response = await fetch("/api/client-auth", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ accessToken: verified.access_token }) });
      const payload = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) throw new Error(payload?.error || "Could not unlock this brain.");
      setScreen("authorized");
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "That code was not accepted.");
    } finally { setWorking(false); }
  }

  async function unlockLegacy(event: FormEvent) {
    event.preventDefault();
    if (!passphrase) return;
    setWorking(true); setMessage("");
    try {
      const response = await fetch("/api/client-auth", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ passphrase }) });
      const payload = await response.json().catch(() => null) as { error?: string } | null;
      if (!response.ok) throw new Error(payload?.error || "That access phrase was not accepted.");
      setScreen("authorized");
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "That access phrase was not accepted.");
    } finally { setWorking(false); }
  }

  if (screen === "authorized") return <>{children}</>;

  return <main className="relative grid h-dvh w-dvw place-items-center overflow-hidden bg-void px-5 text-mist"><div className="absolute inset-0 opacity-60"><div className="absolute left-1/2 top-1/2 h-[680px] w-[680px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-bio/15 shadow-[0_0_140px_rgba(215,255,69,0.12)]" /><div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_44%,rgba(215,255,69,0.12),transparent_24%),linear-gradient(180deg,#050607,#0b0907)]" /></div><form className="relative w-full max-w-md rounded-md border border-bio/25 bg-panel/90 p-5 shadow-[0_0_60px_rgba(215,255,69,0.1)]" onSubmit={screen === "email" ? sendLink : screen === "passphrase" ? unlockLegacy : verify}><div className="flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#d7ff45]"><BrainHQMark tone="ink" className="h-6 w-6 [&_i]:bg-black" /></div><div><h1 className="text-lg font-semibold">BrainHQ</h1><p className="text-xs text-muted">{ASSISTANT_NAME} / {CLIENT_NAME}&apos;s second brain</p></div></div>{screen === "checking" ? <Loading text="Checking secure access…" /> : null}{screen === "email" ? <><div className="mt-5 flex gap-2 text-sm text-muted"><Mail className="h-4 w-4 text-bio" /><span>Start with the private sign-in link sent to <strong className="text-mist">{CLIENT_EMAIL || "your approved email"}</strong>.</span></div><button className="mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-md bg-bio px-4 text-sm font-semibold text-black" disabled={working || !CLIENT_EMAIL}>{working ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}{working ? "Sending secure link…" : "Send secure sign-in link"}</button></> : null}{screen === "passphrase" ? <><p className="mt-5 text-sm text-muted">Enter your existing private access phrase to unlock this established brain.</p><label className="mt-4 block"><span className="mb-2 flex items-center gap-2 text-xs font-medium text-muted"><KeyRound className="h-4 w-4 text-amber" />Access phrase</span><input autoFocus autoComplete="current-password" className="h-11 w-full rounded-md border border-line bg-black/40 px-3 text-sm outline-none focus:border-amber/60" onChange={(event) => setPassphrase(event.target.value)} placeholder="Passphrase" type="password" value={passphrase} /></label><button className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-md bg-bio px-4 text-sm font-semibold text-black" disabled={working || !passphrase}>{working ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}{working ? "Unlocking…" : "Unlock"}</button></> : null}{screen === "setup" ? <><p className="mt-5 text-sm text-muted">Scan this QR code with your authenticator app. Then enter its six-digit code to secure your brain.</p>{qrCode ? <div className="mt-4 grid place-items-center rounded-md border border-line bg-white p-3"><img alt="Authenticator setup QR code" src={qrCode} /></div> : null}<CodeInput code={code} onChange={setCode} /></> : null}{screen === "verify" ? <><p className="mt-5 text-sm text-muted">Enter the six-digit code from your authenticator to unlock your private brain.</p><CodeInput code={code} onChange={setCode} /></> : null}{screen === "error" ? <p className="mt-5 rounded border border-red-400/30 bg-red-500/10 px-3 py-2 text-sm text-red-100">{message}</p> : null}{message && screen !== "error" ? <p className="mt-4 rounded border border-bio/25 bg-bio/10 px-3 py-2 text-xs text-muted">{message}</p> : null}{(screen === "setup" || screen === "verify") ? <button className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-md bg-bio px-4 text-sm font-semibold text-black" disabled={working || code.length < 6}>{working ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}{screen === "setup" ? "Enable secure access" : "Verify and unlock"}</button> : null}</form></main>;
}

function CodeInput({ code, onChange }: { code: string; onChange: (value: string) => void }) { return <label className="mt-4 block"><span className="mb-2 flex items-center gap-2 text-xs font-medium text-muted"><KeyRound className="h-4 w-4 text-amber" />Authenticator code</span><input autoFocus autoComplete="one-time-code" className="h-11 w-full rounded-md border border-line bg-black/40 px-3 text-sm outline-none focus:border-amber/60" inputMode="numeric" maxLength={8} onChange={(event) => onChange(event.target.value.replace(/\D/g, ""))} placeholder="000 000" value={code} /></label>; }
function Loading({ text }: { text: string }) { return <div className="mt-5 flex items-center gap-2 text-sm text-muted"><Loader2 className="h-4 w-4 animate-spin text-amber" />{text}</div>; }
function browserSupabase() { const url = process.env.NEXT_PUBLIC_SUPABASE_URL; const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY; return url && key ? createClient(url, key, { auth: { detectSessionInUrl: true, persistSession: true } }) : null; }
