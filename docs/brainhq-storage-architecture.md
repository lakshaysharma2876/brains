# BrainHQ Storage Architecture

BrainHQ should keep raw client data in object storage and send only indexable extracts to OpenAI vector stores.

## Why Raw Storage Still Matters

OpenAI vector stores are the retrieval index, not the only durable source of truth. BrainHQ still needs raw storage for:

- Re-indexing when models, chunking, OCR, or extraction logic improves.
- Auditability: clients can see what they uploaded or connected.
- Media handling: images, audio, video, archives, and webpages often need extraction before OpenAI can index useful text.
- Recovery: if a vector store is deleted or needs rebuilding, the raw archive remains available.

## Current Implementation

Client OS direct uploads now use a signed-upload flow:

1. Browser sends file metadata to `/api/client/uploads/sign`.
2. The server validates quota and returns one signed object-storage upload URL per file.
3. Browser uploads each file directly to Supabase Storage.
4. Browser calls `/api/client/uploads/complete`.
5. The server verifies the objects exist, records `training_jobs` and `brainhq_files`, and queues indexing.

This avoids pushing large media files through Vercel function request bodies.

## Supabase Storage Setup

Required server env vars:

```bash
CLIENT_SETTINGS_SUPABASE_URL=
CLIENT_SETTINGS_SUPABASE_SERVICE_ROLE_KEY=
BRAINHQ_STORAGE_BUCKET=brainhq-intake
BRAINHQ_STORAGE_FILE_SIZE_LIMIT_BYTES=10737418240
```

The app creates or updates the private bucket on demand. The default object limit is 10 GB per file. Keep this value aligned with the storage provider's current limits and the plan you sell to the client.

## S3 Setup For Non-Tong Clients

Non-Tong client uploads now default to S3 while Tong keeps using the existing Supabase storage path. Configure only these required env vars:

```bash
AWS_REGION=us-east-1
AWS_S3_BUCKET=brainhq-client-files
AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=
```

If you need a different AWS account or bucket policy, keep those values in the AWS account configuration rather than adding app-specific storage env vars.

### AWS S3 Bucket CORS Configuration

Because direct browser-to-S3 uploads use `PUT` requests with `Content-Type` headers, S3 requires a CORS policy on the bucket.

In the **AWS Console** -> **Amazon S3** -> Select bucket -> **Permissions** tab -> **Cross-origin resource sharing (CORS)**, configure:

```json
[
  {
    "AllowedHeaders": [
      "*"
    ],
    "AllowedMethods": [
      "PUT",
      "POST",
      "GET",
      "HEAD"
    ],
    "AllowedOrigins": [
      "*"
    ],
    "ExposeHeaders": [
      "ETag"
    ],
    "MaxAgeSeconds": 3600
  }
]
```

*(Replace `"*"` in `AllowedOrigins` with your specific production and local origins, e.g. `["http://localhost:3000", "https://your-domain.com"]`, if desired).*

## Scaling Beyond Supabase

For TB-scale archives, keep the upload API shape and swap the backend storage adapter when needed:

- Supabase Storage: easiest because BrainHQ already uses Supabase metadata, auth, and REST.
- S3-compatible storage: best long-term default for large client archives because multipart upload, lifecycle rules, object lock, and cold tiers are mature.
- Google Cloud Storage: good if most clients use Google Workspace and you want strong Google-native IAM and transfer tooling.
- Cloudflare R2: useful for S3-compatible storage where egress behavior is favorable for app reads, depending on current pricing and compliance needs.

The important separation is:

- Raw files: object storage.
- Extracted text and metadata: Supabase tables.
- Searchable semantic memory: OpenAI vector store.
- Chat history and personal assistant memory: Supabase tables plus selected summaries in the vector store.

## Large File And Media Pipeline

Large and media-heavy uploads should be handled in stages:

1. Store original object.
2. Create a training job.
3. Extract text:
   - PDFs/docs: text extraction.
   - Images: OCR and image captioning.
   - Audio/video: transcription.
   - Web links: fetch, sanitize, and snapshot readable content.
   - Archives: unpack server-side into child objects.
4. Upload extracted text files to OpenAI Files.
5. Attach those files to the client's OpenAI vector store.
6. Save visual graph metadata in Supabase.

Never treat "uploaded to object storage" as equivalent to "indexed into memory." The UI should keep showing queued/extracting/indexing/complete states.
