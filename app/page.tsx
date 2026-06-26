"use client";

import { FormEvent, useMemo, useState } from "react";
import type { ReactNode } from "react";
import Image from "next/image";
import {
  ArrowRight,
  BrainCircuit,
  Check,
  CircleDollarSign,
  Cloud,
  FileArchive,
  FileText,
  FolderKanban,
  GitBranch,
  HardDrive,
  LockKeyhole,
  Mail,
  MessageSquare,
  MessageCircle,
  Network,
  Play,
  Search,
  ServerCog,
  Sparkles,
  Users,
  Zap
} from "lucide-react";

type Plan = {
  id: string;
  name: string;
  storage: string;
  price: string;
  build: string;
  description: string;
  included: string[];
};

type Connector = {
  id: string;
  name: string;
  type: string;
  status: "ready" | "oauth" | "upload" | "coming";
  icon: ReactNode;
};

const CONNECTORS: Connector[] = [
  { id: "gmail", name: "Gmail", type: "Email", status: "oauth", icon: <Mail className="h-5 w-5" /> },
  { id: "drive", name: "Google Drive", type: "Files", status: "oauth", icon: <Cloud className="h-5 w-5" /> },
  { id: "onedrive", name: "OneDrive", type: "Files", status: "oauth", icon: <Cloud className="h-5 w-5" /> },
  { id: "outlook", name: "Outlook", type: "Email", status: "oauth", icon: <Mail className="h-5 w-5" /> },
  { id: "monday", name: "Monday.com", type: "Projects", status: "oauth", icon: <FolderKanban className="h-5 w-5" /> },
  { id: "teams", name: "Teams", type: "Chats", status: "oauth", icon: <Users className="h-5 w-5" /> },
  { id: "slack", name: "Slack", type: "Chats", status: "ready", icon: <MessageCircle className="h-5 w-5" /> },
  { id: "dropbox", name: "Dropbox", type: "Files", status: "oauth", icon: <HardDrive className="h-5 w-5" /> },
  { id: "archives", name: "PDF / ZIP / MBOX", type: "Upload", status: "upload", icon: <FileArchive className="h-5 w-5" /> }
];

const PLANS: Plan[] = [
  {
    id: "starter",
    name: "Starter",
    storage: "1 GB",
    price: "$10/mo",
    build: "$99 setup",
    description: "For a lightweight personal memory or small pilot.",
    included: ["Hosted brain OS", "OpenAI embeddings", "Vector store", "Weekly refresh window"]
  },
  {
    id: "personal",
    name: "Personal",
    storage: "10 GB",
    price: "$39/mo",
    build: "$299 setup",
    description: "For founders, operators, and one-person archives.",
    included: ["Gmail or Outlook", "Drive documents", "Source citations", "Private client link"]
  },
  {
    id: "team",
    name: "Team",
    storage: "50 GB",
    price: "$149/mo",
    build: "$799 setup",
    description: "For teams that need shared memory across tools.",
    included: ["Multiple connectors", "Team chat brain", "Training QA", "Vercel deployment"]
  },
  {
    id: "scale",
    name: "Scale",
    storage: "250 GB",
    price: "$499/mo",
    build: "$2,500 setup",
    description: "For larger archives with managed ingestion and support.",
    included: ["Large vector store", "Priority pipeline", "Custom theme", "Retraining queue"]
  },
  {
    id: "enterprise",
    name: "Enterprise",
    storage: "1 TB+",
    price: "Custom",
    build: "Scoped build",
    description: "For private deployments, compliance review, and custom data workflows.",
    included: ["Dedicated architecture", "Security review", "Custom connectors", "SLA planning"]
  }
];

const PIPELINE = [
  ["Account", "Create workspace and verify identity.", <LockKeyhole key="account" className="h-5 w-5" />],
  ["Connect", "Authorize Gmail, Drive, OneDrive, Teams, Slack, Monday.com, or upload exports.", <Cloud key="connect" className="h-5 w-5" />],
  ["Pay", "Select storage. Pricing includes hosting, embeddings, vector store, training, and electricity.", <CircleDollarSign key="pay" className="h-5 w-5" />],
  ["Train", "Parse, label, embed, create memory graph, and test source-grounded answers.", <ServerCog key="train" className="h-5 w-5" />],
  ["Deploy", "Create repo or direct Vercel deployment, publish URL, and prepare the client OS.", <GitBranch key="deploy" className="h-5 w-5" />]
];

export default function PlatformLandingPage() {
  const [selectedConnectors, setSelectedConnectors] = useState<string[]>(["gmail", "drive", "slack"]);
  const [selectedPlan, setSelectedPlan] = useState("personal");
  const [submitted, setSubmitted] = useState(false);
  const selectedPlanData = useMemo(() => PLANS.find((plan) => plan.id === selectedPlan) ?? PLANS[1], [selectedPlan]);
  const selectedConnectorNames = useMemo(
    () => CONNECTORS.filter((connector) => selectedConnectors.includes(connector.id)).map((connector) => connector.name),
    [selectedConnectors]
  );

  function toggleConnector(connectorId: string) {
    setSelectedConnectors((current) =>
      current.includes(connectorId) ? current.filter((id) => id !== connectorId) : [...current, connectorId]
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    form.set("plan", selectedPlanData.name);
    form.set("storage", selectedPlanData.storage);
    form.set("connectors", selectedConnectorNames.join(", "));
    await fetch("/api/intake", { method: "POST", body: form }).catch(() => undefined);
    setSubmitted(true);
  }

  return (
    <main className="platform-page h-dvh overflow-y-auto bg-[#fbfaf7] text-[#11100e]">
      <header className="platform-nav">
        <a className="platform-brand" href="#top">
          <BrainCircuit className="h-7 w-7" />
          <span>Second Brain</span>
        </a>
        <nav aria-label="Main navigation">
          <a href="#product">Product</a>
          <a href="#connectors">Integrations</a>
          <a href="#pricing">Pricing</a>
          <a href="#automation">Automation</a>
          <a href="/client/tong">Live demo</a>
        </nav>
        <div className="platform-nav-actions">
          <a className="ghost-button" href="#account">
            Sign in
          </a>
          <a className="black-button" href="#account">
            Get started
            <ArrowRight className="h-4 w-4" />
          </a>
        </div>
      </header>

      <section id="top" className="platform-hero">
        <div className="hero-copy">
          <h1>Move faster. Stay ahead.</h1>
          <p>Your private AI memory system for work, decisions, and life. Connect your tools, choose storage, and we train a source-grounded Second Brain OS for you.</p>
          <div className="hero-actions">
            <a className="black-button big" href="#account">
              Build my Second Brain
              <ArrowRight className="h-5 w-5" />
            </a>
            <a className="ghost-button big" href="#product">
              <Play className="h-5 w-5" />
              See it work
            </a>
          </div>
          <div className="connector-strip" aria-label="Supported sources">
            {CONNECTORS.slice(0, 7).map((connector) => (
              <span key={connector.id} title={connector.name}>
                {connector.icon}
              </span>
            ))}
            <small>+ more</small>
          </div>
        </div>
        <div className="hero-visual" aria-label="Second Brain platform visual">
          <Image
            src="/assets/second-brain-platform-console.png"
            alt="A luminous second brain data console with connected knowledge nodes"
            width={1536}
            height={1024}
            priority
            sizes="(max-width: 1180px) 100vw, 54vw"
          />
        </div>
      </section>

      <section className="black-band">
        <div>
          <h2>One system. Your unfair advantage.</h2>
        </div>
        {[
          ["For leaders", "Walk into every meeting with context."],
          ["For founders", "Remember every customer, deal, and decision."],
          ["For operators", "Turn scattered history into action."],
          ["For teams", "Give everyone a shared memory layer."]
        ].map(([title, copy]) => (
          <article key={title}>
            <Sparkles className="h-6 w-6" />
            <strong>{title}</strong>
            <span>{copy}</span>
          </article>
        ))}
      </section>

      <section id="product" className="platform-section split-section">
        <div>
          <h2>Search, chat, and see how your memory connects.</h2>
          <p>
            The client OS combines a clean ChatGPT-style assistant, source search, citations, and a living memory graph. The graph can expand for discovery or minimize when the user just wants a focused answer.
          </p>
          <div className="feature-list">
            {["Clean chat with source cards", "Search across connected data", "Minimizable 3D memory graph", "Every answer grounded in retrieved memories"].map((item) => (
              <span key={item}>
                <Check className="h-4 w-4" />
                {item}
              </span>
            ))}
          </div>
        </div>
        <DemoConsole />
      </section>

      <section id="connectors" className="platform-section">
        <div className="section-heading">
          <h2>Connect the tools where your memory already lives.</h2>
          <p>Users can authorize live sources or upload exports. Production connectors can be wired behind these same states as OAuth and storage backends are added.</p>
        </div>
        <div className="connector-grid">
          {CONNECTORS.map((connector) => {
            const active = selectedConnectors.includes(connector.id);
            return (
              <button key={connector.id} className={active ? "connector-card active" : "connector-card"} onClick={() => toggleConnector(connector.id)} type="button">
                <span>{connector.icon}</span>
                <strong>{connector.name}</strong>
                <small>{connector.type}</small>
                <em>{active ? "Selected" : connector.status === "upload" ? "Upload" : connector.status === "coming" ? "Soon" : "Connect"}</em>
              </button>
            );
          })}
        </div>
      </section>

      <section id="pricing" className="platform-section pricing-section">
        <div className="section-heading">
          <h2>Choose storage. Everything else is included.</h2>
          <p>Plans include storage, embeddings, vector store, training pipeline, hosting, electricity, and deployment operations. Larger or regulated archives are scoped.</p>
        </div>
        <div className="pricing-grid">
          {PLANS.map((plan) => (
            <button key={plan.id} className={selectedPlan === plan.id ? "plan-card active" : "plan-card"} onClick={() => setSelectedPlan(plan.id)} type="button">
              <span>{plan.storage}</span>
              <strong>{plan.name}</strong>
              <b>{plan.price}</b>
              <small>{plan.build}</small>
              <p>{plan.description}</p>
              <ul>
                {plan.included.map((item) => (
                  <li key={item}>
                    <Check className="h-4 w-4" />
                    {item}
                  </li>
                ))}
              </ul>
            </button>
          ))}
        </div>
      </section>

      <section id="automation" className="platform-section automation-section">
        <div className="section-heading">
          <h2>From account to deployed brain OS.</h2>
          <p>Once payment clears, the pipeline prepares ingestion, embeddings, vector store creation, graph generation, client branding, repo or direct Vercel deployment, and final URL delivery.</p>
        </div>
        <div className="pipeline-row">
          {PIPELINE.map(([title, copy, icon], index) => (
            <article key={title as string}>
              <span className="step-number">{String(index + 1).padStart(2, "0")}</span>
              <div className="step-icon">{icon}</div>
              <strong>{title}</strong>
              <p>{copy}</p>
            </article>
          ))}
        </div>
      </section>

      <section id="account" className="platform-section account-section">
        <div>
          <h2>Start your Second Brain build.</h2>
          <p>
            Create the request, select the sources and storage tier, then we can connect billing and automate training/deployment from this intake record.
          </p>
          <div className="selected-summary">
            <strong>{selectedPlanData.name}</strong>
            <span>{selectedPlanData.storage} / {selectedPlanData.price}</span>
            <small>{selectedConnectorNames.length ? selectedConnectorNames.join(", ") : "No connectors selected"}</small>
          </div>
        </div>
        <form className="account-form" onSubmit={(event) => void submit(event)}>
          <label>
            Work email
            <input name="email" required type="email" placeholder="you@company.com" />
          </label>
          <label>
            Company or workspace name
            <input name="company" required placeholder="Acme Brain" />
          </label>
          <label>
            What should your brain help with?
            <textarea name="goals" required placeholder="Meetings, clients, sales, operations, research, legal context, project memory..." />
          </label>
          <button className="black-button big" type="submit">
            {submitted ? "Request received" : "Create account request"}
            <ArrowRight className="h-5 w-5" />
          </button>
          {submitted ? <p className="form-success">We received the request. The next production step is connecting auth, billing, and source OAuth credentials.</p> : null}
        </form>
      </section>
    </main>
  );
}

function DemoConsole() {
  return (
    <div className="demo-console">
      <div className="demo-toolbar">
        <div className="demo-brand">
          <BrainCircuit className="h-5 w-5" />
          Second Brain OS
        </div>
        <div className="demo-search">
          <Search className="h-4 w-4" />
          <span>Search memories, people, projects...</span>
        </div>
        <button type="button">Minimize graph</button>
      </div>
      <div className="demo-body">
        <div className="demo-graph">
          {["People", "Projects", "Knowledge", "Finance", "Communication", "Notes"].map((label, index) => (
            <span key={label} style={{ "--i": index } as React.CSSProperties}>
              <Network className="h-5 w-5" />
              {label}
            </span>
          ))}
          <div className="graph-core">
            <BrainCircuit className="h-8 w-8" />
            <small>Core memory</small>
          </div>
        </div>
        <aside className="demo-chat">
          <header>
            <MessageSquare className="h-5 w-5" />
            Ask the brain
          </header>
          <div className="user-bubble">What did we decide about Q2 growth?</div>
          <div className="assistant-answer">
            <p>Your Q2 work centered on growth experiments, content, SEO, and partnerships.</p>
            <div>
              <FileText className="h-4 w-4" />
              Growth Experiments Q2
              <span>92%</span>
            </div>
            <div>
              <FileText className="h-4 w-4" />
              Partner Pipeline Update
              <span>84%</span>
            </div>
          </div>
          <div className="chat-input">
            Ask anything about your memory...
            <Zap className="h-4 w-4" />
          </div>
        </aside>
      </div>
    </div>
  );
}
