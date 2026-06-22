import { ArrowRight, BrainCircuit, Check, Database, LockKeyhole, Mail, Network, ServerCog } from "lucide-react";
import Image from "next/image";
import { notFound } from "next/navigation";
import { CLIENT_PACKAGES } from "@/lib/admin/client-registry";
import { TrainingRequestForm } from "@/components/marketing/TrainingRequestForm";

export default function BuyPage() {
  if (process.env.ENABLE_MISTY_OWNER_PORTAL !== "1") {
    notFound();
  }

  return (
    <main className="h-dvh overflow-y-auto bg-void text-mist">
      <header className="sticky top-0 z-20 border-b border-line bg-black/75 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-3">
          <a className="flex items-center gap-3" href="/buy">
            <span className="flex h-9 w-9 items-center justify-center rounded-md border border-bio/35 bg-bio/10">
              <BrainCircuit className="h-5 w-5 text-bio" />
            </span>
            <span>
              <span className="block text-sm font-semibold">Second Brain</span>
              <span className="hidden text-xs text-muted sm:block">Misty Interactive Studios</span>
            </span>
          </a>
          <nav className="hidden items-center gap-2 text-xs text-muted md:flex">
            <a className="rounded-md px-3 py-2 hover:text-mist" href="#packages">
              Packages
            </a>
            <a className="rounded-md px-3 py-2 hover:text-mist" href="#process">
              Process
            </a>
            <a className="rounded-md border border-bio/35 bg-bio/10 px-3 py-2 text-bio" href="#request">
              Request build
            </a>
          </nav>
        </div>
      </header>

      <section className="relative isolate overflow-hidden border-b border-line">
        <div className="absolute inset-0 -z-10 opacity-55">
          <Image alt="" className="object-cover" fill priority sizes="100vw" src="/assets/second-brain-client-current.png" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_60%_36%,rgba(114,255,106,0.08),transparent_28%),linear-gradient(90deg,#050607_0%,rgba(5,6,7,0.86)_38%,rgba(5,6,7,0.55)_100%)]" />
        </div>
        <div className="mx-auto flex min-h-[calc(100dvh-64px)] max-w-7xl items-center px-5 py-20">
          <div className="max-w-3xl">
            <h1 className="max-w-3xl text-5xl font-semibold leading-[1.02] tracking-normal text-mist md:text-7xl">
              Train a private AI brain on your email, files, and memory.
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-mist/80">
              Send us your Gmail, Outlook, documents, images, and team archives. Misty trains, tests, and deploys a private Vercel-hosted chatbot
              your team can use through a visual 3D knowledge graph.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a className="flex h-11 items-center gap-2 rounded-md bg-bio px-5 text-sm font-semibold text-black" href="#request">
                Order yours now
                <ArrowRight className="h-4 w-4" />
              </a>
              <a className="flex h-11 items-center gap-2 rounded-md border border-line bg-black/40 px-5 text-sm text-mist" href="mailto:krishna@themisty.com">
                <Mail className="h-4 w-4" />
                krishna@themisty.com
              </a>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-4 px-5 py-12 md:grid-cols-4">
        <Proof icon={<LockKeyhole className="h-5 w-5" />} title="Private deployment" copy="Each client receives a dedicated Vercel site and private indexed archive." />
        <Proof icon={<Database className="h-5 w-5" />} title="Real corpus" copy="No placeholders. Your exported email and documents become the source memory." />
        <Proof icon={<Network className="h-5 w-5" />} title="3D graph" copy="Clusters glow when the assistant retrieves memories for an answer." />
        <Proof icon={<ServerCog className="h-5 w-5" />} title="Managed training" copy="Misty handles ingestion, testing, deployment, and future retraining." />
      </section>

      <section className="border-y border-line bg-panel/55" id="packages">
        <div className="mx-auto max-w-7xl px-5 py-14">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-3xl font-semibold">Packages by data size</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
                Packages are selected after we review the size and shape of your source exports. Large private exports are transferred directly to
                Misty, not uploaded through the public website.
              </p>
            </div>
            <a className="text-sm text-bio underline underline-offset-4" href="#request">
              Start request
            </a>
          </div>
          <div className="grid gap-3 lg:grid-cols-4">
            {CLIENT_PACKAGES.map((pkg) => (
              <article key={pkg.id} className="rounded-md border border-line bg-black/35 p-4">
                <div className="text-lg font-semibold">{pkg.name}</div>
                <div className="mt-1 text-xs text-amber">{pkg.dataLimitGb ? `Up to ${pkg.dataLimitGb} GB` : "Custom data volume"}</div>
                <p className="mt-4 min-h-20 text-sm leading-6 text-muted">{pkg.description}</p>
                <div className="mt-4 border-t border-line pt-4 text-sm">
                  {pkg.setupUsd ? (
                    <>
                      <div className="font-semibold">{formatUsd(pkg.setupUsd)} build</div>
                      <div className="mt-1 text-muted">{formatUsd(pkg.monthlyUsd ?? 0)} / month management</div>
                    </>
                  ) : (
                    <div className="font-semibold">Quoted after review</div>
                  )}
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-14" id="process">
        <h2 className="text-3xl font-semibold">How delivery works</h2>
        <div className="mt-6 grid gap-3 md:grid-cols-4">
          {[
            ["1", "Request", "Tell us your data sources, size, and outcome."],
            ["2", "Transfer", "We send secure transfer instructions for Gmail, Outlook, docs, and media."],
            ["3", "Train", "Misty parses, labels, embeds, tests, and builds the 3D memory graph."],
            ["4", "Deploy", "Your private Second Brain goes live with a client link for your team."]
          ].map(([step, title, copy]) => (
            <div key={step} className="rounded-md border border-line bg-panel/65 p-4">
              <div className="flex h-8 w-8 items-center justify-center rounded-md bg-bio text-sm font-semibold text-black">{step}</div>
              <div className="mt-4 font-semibold">{title}</div>
              <p className="mt-2 text-sm leading-6 text-muted">{copy}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="border-t border-line bg-black/45" id="request">
        <div className="mx-auto grid max-w-7xl gap-6 px-5 py-14 lg:grid-cols-[0.8fr_1fr]">
          <div>
            <h2 className="text-3xl font-semibold">Order your private Second Brain</h2>
            <p className="mt-3 text-sm leading-6 text-muted">
              We will quote the build after reviewing your data size and source formats. For direct email, use{" "}
              <a className="text-bio underline underline-offset-4" href="mailto:krishna@themisty.com">
                krishna@themisty.com
              </a>
              .
            </p>
            <ul className="mt-5 space-y-3 text-sm text-muted">
              {["Gmail Takeout, Outlook PST/MBOX, PDFs, docs, text, images", "Private client chatbot with source-backed answers", "Future retraining handled by Misty on request"].map((item) => (
                <li key={item} className="flex gap-3">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-bio" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <TrainingRequestForm />
        </div>
      </section>
    </main>
  );
}

function Proof({ icon, title, copy }: { icon: React.ReactNode; title: string; copy: string }) {
  return (
    <div className="rounded-md border border-line bg-panel/65 p-4">
      <div className="text-bio">{icon}</div>
      <div className="mt-4 font-semibold">{title}</div>
      <p className="mt-2 text-sm leading-6 text-muted">{copy}</p>
    </div>
  );
}

function formatUsd(value: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(value);
}
