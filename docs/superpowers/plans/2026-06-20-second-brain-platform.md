# Second Brain Platform Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a Vercel-ready Next.js app that ingests Gmail/document exports, creates a local vector knowledge graph, and presents a premium 3D second-brain chat interface.

**Architecture:** Next.js App Router provides the UI and API routes. Core domain modules implement deterministic embeddings, vector search, clustering, graph generation, chat retrieval, cost estimates, skills parsing, and dataset export; OpenAI calls are isolated behind a provider adapter and fall back to local behavior when no API key exists. A Three.js scene renders the dense active graph with HTML panels for controls, chat, details, and costs.

**Tech Stack:** Next.js, TypeScript, React, TailwindCSS, Three.js via `@react-three/fiber`, Vitest, Playwright, local JSON seed data, OpenAI-compatible pricing config.

---

### Task 1: Project Scaffold

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `next.config.mjs`
- Create: `postcss.config.mjs`
- Create: `tailwind.config.ts`
- Create: `vitest.config.ts`
- Create: `playwright.config.ts`
- Create: `.gitignore`
- Create: `app/layout.tsx`
- Create: `app/globals.css`

- [ ] **Step 1: Write scaffold files**
  Add Next.js, React, Three.js, Tailwind, Vitest, and Playwright scripts and configuration.

- [ ] **Step 2: Install dependencies**
  Run: `npm install`
  Expected: dependency tree installs without fatal errors.

- [ ] **Step 3: Verify baseline**
  Run: `npm run typecheck`
  Expected: TypeScript completes.

### Task 2: Domain Tests First

**Files:**
- Create: `tests/core/embedding.test.ts`
- Create: `tests/core/vector-index.test.ts`
- Create: `tests/core/graph.test.ts`
- Create: `tests/core/ingestion.test.ts`
- Create: `tests/core/chat.test.ts`
- Create: `tests/core/cost.test.ts`
- Create: `tests/core/skills.test.ts`

- [ ] **Step 1: Write failing behavior tests**
  Cover deterministic embeddings, cosine search ranking, cluster graph output, Gmail mbox parsing, chat retrieval citations, 30% cost markup, and `skills.md` parsing.

- [ ] **Step 2: Verify red**
  Run: `npm test -- --run`
  Expected: FAIL because `lib/core/*` modules do not exist yet.

### Task 3: Core Knowledge Engine

**Files:**
- Create: `lib/core/types.ts`
- Create: `lib/core/embedding.ts`
- Create: `lib/core/vector-index.ts`
- Create: `lib/core/graph.ts`
- Create: `lib/core/ingestion.ts`
- Create: `lib/core/chat.ts`
- Create: `lib/core/cost.ts`
- Create: `lib/core/skills.ts`
- Create: `lib/core/export.ts`
- Create: `data/seed-documents.ts`
- Create: `data/tong-dats-manifest.ts`

- [ ] **Step 1: Implement minimal core modules**
  Provide deterministic local embeddings, exact cosine vector search behind a vector-index abstraction, semantic cluster derivation, local parsing for text/JSON/mbox-like input, retrieval-grounded chat response generation, cost markup, skills parsing, and export helpers.

- [ ] **Step 2: Verify green**
  Run: `npm test -- --run`
  Expected: PASS for all core tests.

### Task 4: API Routes

**Files:**
- Create: `lib/server/store.ts`
- Create: `lib/server/openai-provider.ts`
- Create: `app/api/brain/state/route.ts`
- Create: `app/api/brain/import/route.ts`
- Create: `app/api/brain/query/route.ts`
- Create: `app/api/brain/node/[id]/route.ts`
- Create: `app/api/brain/export/route.ts`
- Create: `app/api/brain/skills/route.ts`
- Create: `tests/api/brain-api.test.ts`

- [ ] **Step 1: Write failing API tests**
  Use route handlers directly to verify state, import, query, node detail, export, and skills update behavior.

- [ ] **Step 2: Verify red**
  Run: `npm test -- --run tests/api/brain-api.test.ts`
  Expected: FAIL until routes and store exist.

- [ ] **Step 3: Implement API routes**
  Use a process-local store seeded from sample data, accept uploads/FormData, update graph state, and return cost/citation/query activation payloads.

- [ ] **Step 4: Verify green**
  Run: `npm test -- --run`
  Expected: PASS for core and API tests.

### Task 5: Premium App UI

**Files:**
- Create: `components/brain/BrainApp.tsx`
- Create: `components/brain/BrainGraph.tsx`
- Create: `components/brain/SourceRail.tsx`
- Create: `components/brain/ChatPanel.tsx`
- Create: `components/brain/Inspector.tsx`
- Create: `components/brain/StatusBar.tsx`
- Create: `components/brain/SkillManager.tsx`
- Create: `components/brain/types.ts`
- Create: `app/page.tsx`

- [ ] **Step 1: Build the app shell**
  Match the concept: top navigation, left source rail, central graph canvas, right chat/inspector, and bottom cost/status bar.

- [ ] **Step 2: Build the 3D graph**
  Render instanced points, semantic clusters, active query paths, hover/click picking, camera controls, and reduced-motion fallback text.

- [ ] **Step 3: Wire interactions**
  Import text/files, run queries, highlight matching nodes, inspect node details, update skills, export datasets, and update cost state.

- [ ] **Step 4: Verify static checks**
  Run: `npm run typecheck && npm run lint && npm test -- --run`
  Expected: all checks pass.

### Task 6: Documentation and Runtime Verification

**Files:**
- Create: `README.md`
- Create: `.env.example`
- Create: `scripts/sample-tong-dats.mjs`
- Create: `tests/e2e/brain.spec.ts`

- [ ] **Step 1: Document setup and architecture**
  Include local development, Vercel deployment, OpenAI key behavior, ingestion limits, cost markup, and dataset export instructions.

- [ ] **Step 2: Add browser smoke test**
  Verify app load, nonblank canvas, query highlighting, node inspector, and mobile layout.

- [ ] **Step 3: Run final verification**
  Run: `npm run build`, `npm run test:e2e`, and inspect desktop/mobile screenshots.
  Expected: production build succeeds and screenshots show a nonblank graph with usable app chrome.
