# Misty Second Brain - Owner Operations

This is the owner-side workflow for Krishna / Misty Interactive Studios.

## Current client

- Client: Tong Guan
- Client route: `/client/tong`
- Admin route: `/admin`
- Sales route: `/buy`
- Client guide route: `/client/tong/guide`

## Tong training summary

- Messages processed: 359,933
- Indexed documents/chunks: 358,050
- Training examples captured from sent mail: 2,000
- OpenAI vector store files: 73
- Vector store ID: `vs_6a3700e6b644819198d1c3543b5aa9be`
- Ingestion model shown in the app: `openai-vector-store`
- 3D visual sample: 3,000 graph nodes from the real corpus

The Tong pipeline used OpenAI Vector Store `file_search`. It did not run the full corpus through the direct embeddings endpoint. The local visual graph sample uses local graph embeddings for display.

## Owner cost notes

Using the OpenAI vector-store usage lookup on June 21, 2026:

- Vector-store status: `completed`
- Vector-store usage: 2.6011 GiB
- OpenAI file search storage rate: $0.10 / GiB-day after the first free GiB
- Estimated current storage: about $0.16011 / day
- File search tool call rate: $2.50 / 1,000 calls, or $0.0025 per tool call

Chat responses also include normal model input/output token costs.

Pricing source: https://developers.openai.com/api/docs/pricing

## Production admin security

Set this in Vercel before sharing the admin route:

```text
ADMIN_PORTAL_KEY=your-private-owner-password
```

The `/admin` API is open only in local development. In production it requires `ADMIN_PORTAL_KEY`.

## Starting a training run

1. Save the client export on the owner machine or storage mount.
2. Open `/admin`.
3. Enter the client name, owner email aliases, and source path.
4. Press **Start pipeline**.

By default the button prepares the exact command but does not run a long local job.

To let the button start ingestion on the owner machine, run the app locally with:

```text
ADMIN_ENABLE_LOCAL_PIPELINE=1
OPENAI_API_KEY=your-openai-key
```

Then press **Start pipeline** in `/admin`.

The command uses:

```text
npm run ingest:tong-guan -- --source "<source path>" --output data/private/brain-index.json --client-name "<client name>" --source-label "<client name> email export" --graph-node-limit 3000 --vector-store
```

After ingestion finishes, add the returned OpenAI IDs to Vercel:

```text
OPENAI_VECTOR_STORE_ID=...
OPENAI_BRAIN_INDEX_FILE_ID=...
```

Push or merge the code branch. Vercel will deploy the client site automatically.
