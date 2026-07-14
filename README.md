# Second Brain Platform..


Open-source vector database and visual knowledge-base platform created by Misty Interactive Studios Inc for the Tong Guan client corpus..

The app is a standalone Next.js web app designed for Vercel. It does not ship synthetic memories. A private offline ingestion job streams Tong Guan's Gmail export, chunks messages, creates embeddings, extracts sent-email training examples and style profile data, writes a private brain index, and the deployed app loads that index before answering memory questions.

## What Works

- Next.js App Router frontend and API routes
- Premium dark 3D graph canvas using Three.js and `@react-three/fiber`
- Gmail `.mbox` parsing, text ingestion, chunking, deterministic embeddings, vector search, semantic graph generation, and node detail inspection
- Query flow with citations, active graph nodes, and cost estimates
- `skills.md` style instruction editor
- RAG eval JSONL and fine-tuning JSONL export endpoints
- Private `BrainIndex` loader via `BRAIN_INDEX_PATH` or `BRAIN_INDEX_URL`
- Offline Tong Guan ingestion script with OpenAI embedding batches, style profile extraction, and sent-email training examples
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

The app can render without secrets, but it will not answer corpus questions until a real index is loaded. With `OPENAI_API_KEY`, retrieved memories are sent to the OpenAI Responses API for grounded answers in Tong's observed style. Without it, the route falls back to deterministic sourced synthesis for local testing.

```bash
cp .env.example .env.local
```

Runtime variables:

- `OPENAI_API_KEY`: server-side OpenAI key for grounded answer generation.
- `OPENAI_CHAT_MODEL`: model used by the Responses API, default `gpt-5.5`.
- `BRAIN_INDEX_PATH`: local/private JSON index path, default `data/private/brain-index.json`.
- `BRAIN_INDEX_URL`: HTTPS URL for the private index artifact in production.
- `OPENAI_VECTOR_STORE_ID`: OpenAI Vector Store containing the full Gmail corpus.
- `OPENAI_BRAIN_INDEX_FILE_ID`: private OpenAI file containing the visual/style brain index.

## Tong Guan Email Data

The supplied export path is:

```text
/Volumes/External 1/Second Brain Clients/Tong Dats/
```

The repo includes only a manifest for these private files. Raw emails and generated indexes are ignored by git. To ingest the full real corpus into OpenAI Vector Stores and build the private visual/style brain index:

```bash
OPENAI_API_KEY=... npm run ingest:tong-guan -- --vector-store
```

Useful options:

```bash
npm run ingest:tong-guan -- \
  --source "/Volumes/External 1/Second Brain Clients/Tong Dats" \
  --output data/private/brain-index.json \
  --vector-store \
  --graph-node-limit 3000 \
  --shard-max-messages 5000 \
  --shard-max-bytes 90000000 \
  --owner-email tong@example.com
```

Parser-only smoke test without spending OpenAI tokens:

```bash
npm run ingest:tong-guan -- \
  --source "/Volumes/External 1/Second Brain Clients/Tong Dats/set3.mbox" \
  --output data/private/smoke-brain-index.json \
  --max-messages 20 \
  --local-embeddings
```

After full ingestion, the script prints:

- `OPENAI_VECTOR_STORE_ID`: all Gmail memory shards indexed by OpenAI file search.
- `OPENAI_BRAIN_INDEX_FILE_ID`: private visual/style index loaded by the app.

Set both in Vercel production along with `OPENAI_API_KEY`. For local testing, use `BRAIN_INDEX_PATH=data/private/brain-index.json`. Do not commit raw private emails or generated index artifacts.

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
