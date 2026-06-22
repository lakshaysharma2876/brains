import { ArrowLeft, BrainCircuit, CheckCircle2, Mail, MousePointer2, Network, Search, Send } from "lucide-react";
import Image from "next/image";
import { ClientAuthGate } from "@/components/brain/ClientAuthGate";

export default function TongGuidePage() {
  return (
    <ClientAuthGate>
      <main className="h-dvh overflow-y-auto bg-void text-mist">
      <header className="sticky top-0 z-20 border-b border-line bg-black/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-3">
          <a className="flex items-center gap-2 text-sm text-muted hover:text-mist" href="/client/tong">
            <ArrowLeft className="h-4 w-4" />
            Back to Tong Guan AI
          </a>
          <div className="flex items-center gap-2 text-sm font-semibold">
            <BrainCircuit className="h-4 w-4 text-bio" />
            Client Guide
          </div>
        </div>
      </header>

      <article className="mx-auto max-w-5xl px-5 py-10">
        <h1 className="text-4xl font-semibold tracking-normal">How to use Tong Guan AI</h1>
        <p className="mt-3 max-w-2xl text-base leading-7 text-muted">
          Tong Guan AI is a private Second Brain trained on the indexed email archive. Use it to ask questions, inspect source memories, and explore
          the 3D knowledge graph.
        </p>

        <Image
          alt="Tong Guan AI graph, sources, chat, and memory inspector"
          className="mt-8 rounded-md border border-line shadow-glow"
          height={920}
          priority
          src="/assets/second-brain-client-current.png"
          width={1440}
        />

        <section className="mt-10 grid gap-3 md:grid-cols-2">
          <GuideStep icon={<Search className="h-5 w-5" />} title="Ask a question">
            Type a question in the chat box. Mention a name, company, project, or date when you know it.
          </GuideStep>
          <GuideStep icon={<Network className="h-5 w-5" />} title="Watch the graph glow">
            The app highlights memory bubbles and connection lines while it searches the archive.
          </GuideStep>
          <GuideStep icon={<MousePointer2 className="h-5 w-5" />} title="Click a bubble">
            Select a glowing bubble to inspect the memory, source, cluster, and nearest related memories.
          </GuideStep>
          <GuideStep icon={<Send className="h-5 w-5" />} title="Start fresh">
            Use New to clear the current chat thread. This does not delete or change the indexed memory.
          </GuideStep>
        </section>

        <section className="mt-10 rounded-md border border-line bg-panel/70 p-5">
          <h2 className="text-xl font-semibold">Good questions to try</h2>
          <div className="mt-4 grid gap-2 text-sm text-muted md:grid-cols-2">
            {[
              "What did I say about Do What U Luv?",
              "Summarize recent legal or finance conversations.",
              "Which people are connected to this project?",
              "What decisions were made around a specific client?"
            ].map((question) => (
              <div key={question} className="flex gap-2 rounded-md border border-line bg-black/30 p-3">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-bio" />
                {question}
              </div>
            ))}
          </div>
        </section>

        <section className="mt-10 rounded-md border border-bio/25 bg-bio/[0.08] p-5">
          <div className="flex items-center gap-2 text-lg font-semibold">
            <Mail className="h-5 w-5 text-bio" />
            Request new training
          </div>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
            Tong and team do not upload new data directly inside the client app. To add Gmail, Outlook, documents, PDFs, text, images, or team data,
            contact Misty and we will quote the update, retrain the brain, and redeploy it.
          </p>
          <a className="mt-4 inline-flex text-bio underline underline-offset-4" href="mailto:krishna@themisty.com">
            krishna@themisty.com
          </a>
        </section>
      </article>
      </main>
    </ClientAuthGate>
  );
}

function GuideStep({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-md border border-line bg-panel/70 p-4">
      <div className="text-bio">{icon}</div>
      <div className="mt-4 font-semibold">{title}</div>
      <p className="mt-2 text-sm leading-6 text-muted">{children}</p>
    </div>
  );
}
