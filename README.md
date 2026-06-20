# Second Brain Platform

Open-source vector database and visual knowledge-base platform created by Misty Interactive Studios Inc for Tong Dats.

The app is a standalone Next.js web app designed for Vercel. It ingests Gmail exports and document-like content, chunks memories, creates local deterministic embeddings when no API key is present, stores vectors behind an adapter boundary, builds a semantic graph, and lets a user chat with the second brain while the relevant graph clusters light up.

## What Works

- Next.js App Router frontend and API routes
- Premium dark 3D graph canvas using Three.js and `@react-three/fiber`
- Gmail `.mbox` parsing, text ingestion, chunking, deterministic embeddings, vector search, semantic graph generation, and node detail inspection
- Query flow with citations, active graph nodes, and cost estimates
- `skills.md` style instruction editor
- RAG eval JSONL and fine-tuning JSONL export endpoints
- Seed data plus Tong Dats manifest for the supplied Gmail Takeout files
- Test coverage for core engine and API behavior

## Local Setup

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Verification

```bash
npm run typecheck
npm run lint
npm test -- --run
npm run build
npm run test:e2e
```

## OpenAI Pricing

The UI uses `gpt-5.5` as the premium default and applies a 30% customer markup to raw model cost.

Current pricing encoded in `lib/core/cost.ts`:

- `gpt-5.5`: $5.00 / 1M input tokens and $30.00 / 1M output tokens from OpenAI API pricing.
- `text-embedding-3-small`: $0.02 / 1M tokens from the official model page.

Links:

- https://openai.com/api/pricing/
- https://developers.openai.com/api/docs/guides/latest-model
- https://developers.openai.com/api/docs/models/text-embedding-3-small

## Environment

The current app works without `OPENAI_API_KEY` by using local deterministic embeddings and local retrieval synthesis. Add an OpenAI key when replacing `lib/server/openai-provider.ts` with live Responses API calls.

```bash
cp .env.example .env.local
```

## Tong Dats Data

The supplied export path is:

```text
/Volumes/External 1/Second Brain Clients/Tong Dats/
```

The raw export is too large to bundle into a Vercel app directly. Use the sampler to create a small local `.mbox` slice for import testing:

```bash
npm run sample:tong-dats
```

For production-scale ingestion, run parsing, embedding, and graph projection in a background worker against durable storage. The local API route is intentionally suitable for demo uploads and small source slices, not multi-GB uploads through Vercel serverless limits.

## API

- `GET /api/brain/state`
- `POST /api/brain/import`
- `POST /api/brain/query`
- `GET /api/brain/node/:id`
- `GET /api/brain/export?format=rag`
- `GET /api/brain/export?format=finetune`
- `GET /api/brain/skills`
- `POST /api/brain/skills`

## Vector Adapter Boundary

`lib/core/vector-index.ts` ships with an exact local cosine index and names the production adapters the app is designed for: pgvector, Qdrant, Milvus, Weaviate, LanceDB, FAISS, and HNSW. This keeps the demo runnable while preserving the correct storage boundary for a real open-source vector database.
