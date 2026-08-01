import { createHash, createHmac, randomUUID } from "node:crypto";
import { getAssistantFallbackName, getClientId, getClientName, TONG_CLIENT_ID } from "./client-os";

const GIB = 1024 ** 3;
const TIB = 1024 ** 4;
const FREE_STORAGE_BYTES = 100 * 1024 * 1024;
const DEFAULT_STORAGE_BUCKET = "brainhq-intake";
const TONG_DEPLOYMENT_URL = "https://tong.brainhq.zip";
const TONG_INITIAL_USED_BYTES = Math.round(30.5 * GIB);

type SupabaseConfig = {
  url: string;
  key: string;
  bucket: string;
};

type S3Config = {
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
};

type StorageAllocationRow = {
  id: string;
  client_id: string;
  storage_bucket: string;
  path_prefix: string;
  quota_bytes: number | string;
  used_bytes: number | string;
  status: "active" | "paused" | "over_quota";
};

type BrainHqClientRow = {
  id: string;
  name: string;
  assistant_name: string | null;
  plan_id: string | null;
  storage_quota_bytes: number | string | null;
  total_uploaded_bytes: number | string | null;
  deployment_url: string | null;
  status: string | null;
  metadata?: Record<string, unknown> | null;
};

type TrainingJobRow = {
  id: string;
  created_at: string;
  updated_at: string | null;
  status: string;
  client_id: string;
  client_name: string;
  package_id: string;
  package_name: string;
  total_bytes: number | string;
  file_count: number;
  notes: string | null;
  manifest: Record<string, unknown> | null;
};

type BrainHqTrainingProcessResult = {
  jobId?: string;
  status?: string;
  reason?: string;
};

type BrainHqTrainingProcessResponse = {
  results?: BrainHqTrainingProcessResult[];
  error?: string;
};

export type ClientStoragePlan = {
  planId: string;
  name: string;
  quotaBytes: number;
  monthlyPriceCents: number;
  currency: "usd";
  current: boolean;
};

export type ClientBillingStatus = {
  clientId: string;
  clientName: string;
  assistantName: string;
  deploymentUrl: string;
  status: string;
  planId: string;
  planName: string;
  monthlyPriceCents: number;
  currency: "usd";
  storageQuotaBytes: number;
  usedBytes: number;
  availableBytes: number;
  usagePercent: number;
  setupPaid: boolean;
  renewalLabel: string;
  upgradePlans: ClientStoragePlan[];
};

export type ClientTrainingFile = {
  name: string;
  size: number;
  type: string;
  path: string;
  storedName?: string;
  openaiFileId?: string;
  openaiFileBytes?: number;
  openaiFilePurpose?: string;
  vectorStoreFileStatus?: string;
  vectorStoreFileBatchId?: string;
};

export type ClientTrainingJob = {
  jobId: string;
  status: string;
  clientId: string;
  clientName: string;
  packageId: string;
  packageName: string;
  totalBytes: number;
  fileCount: number;
  notes: string;
  createdAt: string;
  updatedAt?: string | null;
  estimatedMinutes: number;
  estimatedCompletionAt: string;
  remainingSeconds: number;
  vectorStoreId?: string;
  files?: ClientTrainingFile[];
};

export type ClientUploadResult = ClientTrainingJob & {
  storage: ClientBillingStatus;
  uploadDirectory: string;
};

export type ClientSignedUploadFileInput = {
  name: string;
  size: number;
  type?: string;
  lastModified?: number;
};

export type ClientSignedUploadFile = {
  name: string;
  size: number;
  type: string;
  path: string;
  signedUrl: string;
};

export type ClientStoredUploadFile = {
  name: string;
  size: number;
  type: string;
  path: string;
};

export type ClientSignedUploadSession = {
  jobId: string;
  uploadDirectory: string;
  files: ClientSignedUploadFile[];
};

export type ClientSignedUpload = {
  jobId: string;
  storagePrefix: string;
  totalBytes: number;
  files: Array<ClientSignedUploadFile & { token: string }>;
  storage: ClientBillingStatus;
};

export async function getClientBillingStatus(): Promise<ClientBillingStatus> {
  if (!isTongClient()) {
    return (await loadControlPlaneBillingStatus()) ?? (await s3BillingStatus());
  }
  const config = getSupabaseConfig();
  if (!config) {
    return fallbackBillingStatus();
  }

  const { client, allocation } = await ensureTongClientStorage(config);
  const quotaBytes = Math.max(toNumber(allocation.quota_bytes), toNumber(client.storage_quota_bytes), currentTongPlan().quotaBytes);
  const usedBytes = Math.max(toNumber(allocation.used_bytes), toNumber(client.total_uploaded_bytes), initialUsedBytes());
  return billingFromRows(client, allocation, quotaBytes, usedBytes);
}

export async function listClientTrainingJobs(limit = 12, options: { processQueued?: boolean } = {}): Promise<ClientTrainingJob[]> {
  const config = getSupabaseConfig();
  if (!config) {
    return [];
  }
  if (options.processQueued) {
    await processQueuedClientTrainingUploads(config).catch(() => undefined);
  }
  const rows = await supabaseRequest<TrainingJobRow[]>(
    `/rest/v1/training_jobs?client_id=eq.${encodeURIComponent(getClientId())}&select=id,created_at,updated_at,status,client_id,client_name,package_id,package_name,total_bytes,file_count,notes,manifest&order=created_at.desc&limit=${limit}`,
    { method: "GET" },
    config
  );
  return rows.map(trainingJobFromRow);
}

export async function createClientTrainingUpload(input: { files: File[]; notes?: string }): Promise<ClientUploadResult> {
  if (!isTongClient()) {
    return createS3ClientTrainingUpload(input);
  }
  const config = getSupabaseConfig();
  if (!config) {
    throw new Error("Supabase storage is not configured for client uploads.");
  }
  const files = input.files.filter((file) => file.size > 0);
  if (files.length === 0) {
    throw new Error("Select at least one file to send for training.");
  }

  const totalBytes = files.reduce((sum, file) => sum + file.size, 0);
  const { allocation } = await assertStorageQuota(config, totalBytes);

  const clientId = getClientId();
  const jobId = createTrainingJobId(clientId);
  const storagePrefix = `${allocation.path_prefix}/client-uploads/${jobId}`;
  const savedFiles = [];

  for (const file of files) {
    const storagePath = `${storagePrefix}/${randomUUID()}-${safeFileName(file.name)}`;
    await uploadStorageObject(config, config.bucket, storagePath, file);
    savedFiles.push({
      name: file.name,
      size: file.size,
      type: file.type || "application/octet-stream",
      path: storagePath
    });
  }

  return queueClientTrainingUploadFromStoredFiles(config, {
    jobId,
    storagePrefix,
    files: savedFiles,
    notes: input.notes
  });
}

export async function createClientSignedUpload(input: { files: Array<{ name: string; size: number; type?: string }> }): Promise<ClientSignedUpload> {
  if (!isTongClient()) {
    return createS3ClientSignedUpload(input);
  }
  const config = getSupabaseConfig();
  if (!config) {
    throw new Error("Supabase storage is not configured for client uploads.");
  }
  const files = input.files
    .map((file) => ({
      name: String(file.name || "upload").trim(),
      size: numberFromUnknown(file.size),
      type: String(file.type || "application/octet-stream")
    }))
    .filter((file) => file.size > 0);
  if (files.length === 0) {
    throw new Error("Select at least one file to send for training.");
  }

  const totalBytes = files.reduce((sum, file) => sum + file.size, 0);
  const { allocation } = await assertStorageQuota(config, totalBytes);
  const jobId = createTrainingJobId(getClientId());
  const storagePrefix = `${allocation.path_prefix}/client-uploads/${jobId}`;
  const signedFiles: ClientSignedUpload["files"] = [];
  for (const file of files) {
    const storagePath = `${storagePrefix}/${randomUUID()}-${safeFileName(file.name)}`;
    const signedUrl = await createSignedStorageUpload(config, config.bucket, storagePath, file);
    const token = new URL(signedUrl).searchParams.get("token") ?? "";
    signedFiles.push({
      ...file,
      path: storagePath,
      signedUrl,
      token
    });
  }

  return {
    jobId,
    storagePrefix,
    totalBytes,
    files: signedFiles,
    storage: await getClientBillingStatus()
  };
}

export async function completeClientSignedUpload(input: { jobId: string; files: Array<{ name: string; size: number; type?: string; path: string }>; notes?: string }): Promise<ClientUploadResult> {
  if (!isTongClient()) {
    return completeS3ClientSignedUpload(input);
  }
  const config = getSupabaseConfig();
  if (!config) {
    throw new Error("Supabase storage is not configured for client uploads.");
  }
  const clientId = getClientId();
  const jobId = safeJobId(input.jobId);
  if (!jobId || !jobId.startsWith(`${clientId}-`)) {
    throw new Error("Upload session does not belong to this client.");
  }
  const storagePrefix = `clients/${clientId}/client-uploads/${jobId}`;
  const savedFiles = input.files
    .map((file) => ({
      name: String(file.name || "upload").trim() || "upload",
      size: numberFromUnknown(file.size),
      type: String(file.type || "application/octet-stream"),
      path: String(file.path || "").trim()
    }))
    .filter((file) => file.size > 0 && file.path.startsWith(`${storagePrefix}/`));
  if (savedFiles.length === 0) {
    throw new Error("No completed uploads were received for training.");
  }
  const totalBytes = savedFiles.reduce((sum, file) => sum + file.size, 0);
  await assertStorageQuota(config, totalBytes);

  return queueClientTrainingUploadFromStoredFiles(config, {
    jobId,
    storagePrefix,
    files: savedFiles,
    notes: input.notes
  });
}

async function queueClientTrainingUploadFromStoredFiles(
  config: SupabaseConfig,
  input: { jobId: string; storagePrefix: string; files: Array<{ name: string; size: number; type: string; path: string }>; notes?: string }
): Promise<ClientUploadResult> {
  const totalBytes = input.files.reduce((sum, file) => sum + file.size, 0);
  const { client, allocation, quotaBytes, usedBytes } = await assertStorageQuota(config, totalBytes);
  const clientId = getClientId();
  const clientName = getClientName();
  const createdAt = new Date().toISOString();
  const estimatedMinutes = estimateTrainingMinutes(totalBytes, input.files.length);
  const estimatedCompletionAt = new Date(Date.now() + estimatedMinutes * 60_000).toISOString();
  const plan = currentTongPlan();
  const manifest = {
    jobId: input.jobId,
    status: "queued",
    clientId,
    clientName,
    packageId: plan.planId,
    packageName: plan.name,
    existingClient: true,
    reuseDeploymentUrl: client.deployment_url ?? defaultDeploymentUrl(),
    totalBytes,
    fileCount: input.files.length,
    notes: input.notes?.trim() ?? "",
    createdAt,
    estimatedMinutes,
    estimatedCompletionAt,
    files: input.files
  };

  await supabaseRequest(
    "/rest/v1/training_jobs",
    {
      method: "POST",
      body: JSON.stringify([
        {
          id: input.jobId,
          status: "queued",
          client_id: clientId,
          client_name: clientName,
          package_id: plan.planId,
          package_name: plan.name,
          total_bytes: totalBytes,
          file_count: input.files.length,
          notes: input.notes?.trim() ?? "",
          triggered_by: "manual_upload",
          scheduled_for: createdAt,
          manifest
        }
      ])
    },
    config
  );

  await supabaseRequest(
    "/rest/v1/brainhq_files",
    {
      method: "POST",
      body: JSON.stringify(
        input.files.map((file) => ({
          job_id: input.jobId,
          file_name: file.name,
          byte_size: file.size,
          mime_type: file.type,
          storage_bucket: config.bucket,
          storage_path: file.path,
          metadata: {
            clientId,
            source: "client_os_upload"
          }
        }))
      )
    },
    config
  );

  const nextUsedBytes = usedBytes + totalBytes;
  await Promise.all([
    supabaseRequest(
      `/rest/v1/brainhq_client_storage_allocations?id=eq.${encodeURIComponent(allocation.id)}`,
      {
        method: "PATCH",
        body: JSON.stringify({
          used_bytes: nextUsedBytes,
          status: nextUsedBytes > quotaBytes ? "over_quota" : "active",
          updated_at: new Date().toISOString()
        })
      },
      config
    ),
    supabaseRequest(
      `/rest/v1/brainhq_clients?id=eq.${encodeURIComponent(clientId)}`,
      {
        method: "PATCH",
        body: JSON.stringify({
          total_uploaded_bytes: nextUsedBytes,
          storage_quota_bytes: quotaBytes,
          status: "training",
          updated_at: new Date().toISOString()
        })
      },
      config
    )
  ]);

  const processing = await triggerBrainHqTrainingProcessing(input.jobId, clientId);
  if (processing?.reason) {
    await recordTrainingProcessorNotice(config, input.jobId, processing.reason);
  }

  const refreshedJob = await loadClientTrainingJobRow(config, input.jobId);
  const billing = await getClientBillingStatus();
  return {
    ...trainingJobFromRow(
      refreshedJob ?? {
        id: input.jobId,
        created_at: createdAt,
        updated_at: createdAt,
        status: processing?.status ?? "queued",
        client_id: clientId,
        client_name: clientName,
        package_id: plan.planId,
        package_name: plan.name,
        total_bytes: totalBytes,
        file_count: input.files.length,
        notes: input.notes?.trim() ?? "",
        manifest
      }
    ),
    storage: billing,
    uploadDirectory: `supabase://${config.bucket}/${input.storagePrefix}`
  };
}

export async function createClientSignedTrainingUpload(input: { files: ClientSignedUploadFileInput[] }): Promise<ClientSignedUploadSession> {
  if (!isTongClient()) {
    return createS3ClientSignedTrainingUpload(input);
  }
  const config = getSupabaseConfig();
  if (!config) {
    throw new Error("Supabase storage is not configured for client uploads.");
  }
  const files = input.files.filter((file) => file.size > 0 && file.name.trim());
  if (files.length === 0) {
    throw new Error("Select at least one file to send for training.");
  }

  await ensureStorageBucket(config);
  const totalBytes = files.reduce((sum, file) => sum + file.size, 0);
  const { client, allocation } = await ensureTongClientStorage(config);
  const quotaBytes = Math.max(toNumber(allocation.quota_bytes), currentTongPlan().quotaBytes);
  const usedBytes = Math.max(toNumber(allocation.used_bytes), toNumber(client.total_uploaded_bytes), initialUsedBytes());
  if (usedBytes + totalBytes > quotaBytes) {
    throw new Error(`This upload is over the current storage plan. ${formatBytes(usedBytes)} used + ${formatBytes(totalBytes)} incoming exceeds ${formatBytes(quotaBytes)}.`);
  }

  const clientId = getClientId();
  const jobId = `${clientId}-${Date.now()}-${randomUUID().slice(0, 8)}`;
  const storagePrefix = `${allocation.path_prefix}/client-uploads/${jobId}`;
  const signedFiles: ClientSignedUploadFile[] = [];

  for (const file of files) {
    const storagePath = `${storagePrefix}/${randomUUID()}-${safeFileName(file.name)}`;
    const signedUrl = await createSignedStorageUpload(config, config.bucket, storagePath, file);
    signedFiles.push({
      name: file.name,
      size: file.size,
      type: file.type || "application/octet-stream",
      path: storagePath,
      signedUrl
    });
  }

  return {
    jobId,
    uploadDirectory: `supabase://${config.bucket}/${storagePrefix}`,
    files: signedFiles
  };
}

export async function completeClientSignedTrainingUpload(input: { jobId: string; storedFiles: ClientStoredUploadFile[]; notes?: string }): Promise<ClientUploadResult> {
  if (!isTongClient()) {
    return completeS3ClientSignedTrainingUpload(input);
  }
  const config = getSupabaseConfig();
  if (!config) {
    throw new Error("Supabase storage is not configured for client uploads.");
  }
  const clientId = getClientId();
  const jobId = safeJobId(input.jobId);
  if (!jobId || !jobId.startsWith(`${clientId}-`)) {
    throw new Error("Upload session does not belong to this client.");
  }
  const storagePrefix = `clients/${clientId}/client-uploads/${jobId}`;
  const storedFiles = input.storedFiles
    .map((file) => ({
      name: String(file.name || "upload").trim() || "upload",
      size: numberFromUnknown(file.size),
      type: String(file.type || "application/octet-stream"),
      path: String(file.path || "").trim()
    }))
    .filter((file) => file.size > 0 && file.path.startsWith(`${storagePrefix}/`));
  if (storedFiles.length === 0) {
    throw new Error("No completed upload files were provided.");
  }

  for (const file of storedFiles) {
    await assertStorageObjectExists(config, config.bucket, file.path, file.name);
  }

  return queueClientTrainingUploadFromStoredFiles(config, {
    jobId,
    storagePrefix,
    files: storedFiles,
    notes: input.notes
  });
}

async function assertStorageQuota(
  config: SupabaseConfig,
  incomingBytes: number
): Promise<{ client: BrainHqClientRow; allocation: StorageAllocationRow; quotaBytes: number; usedBytes: number }> {
  const { client, allocation } = await ensureTongClientStorage(config);
  const quotaBytes = Math.max(toNumber(allocation.quota_bytes), currentTongPlan().quotaBytes);
  const usedBytes = Math.max(toNumber(allocation.used_bytes), toNumber(client.total_uploaded_bytes), initialUsedBytes());
  if (usedBytes + incomingBytes > quotaBytes) {
    throw new Error(`This upload is over the current storage plan. ${formatBytes(usedBytes)} used + ${formatBytes(incomingBytes)} incoming exceeds ${formatBytes(quotaBytes)}.`);
  }
  return { client, allocation, quotaBytes, usedBytes };
}

async function processQueuedClientTrainingUploads(config: SupabaseConfig, limit = 2): Promise<void> {
  const rows = await supabaseRequest<Array<{ id: string; client_id: string }>>(
    `/rest/v1/training_jobs?client_id=eq.${encodeURIComponent(getClientId())}&status=eq.queued&select=id,client_id&order=created_at.asc&limit=${limit}`,
    { method: "GET" },
    config
  );
  for (const row of rows) {
    const result = await triggerBrainHqTrainingProcessing(row.id, row.client_id);
    if (result?.reason) {
      await recordTrainingProcessorNotice(config, row.id, result.reason);
    }
  }
}

async function triggerBrainHqTrainingProcessing(jobId: string, clientId: string): Promise<BrainHqTrainingProcessResult | null> {
  const token = firstEnv("CLIENT_ADMIN_API_TOKEN", "BRAINHQ_CLIENT_SYNC_TOKEN");
  if (!token) {
    return {
      jobId,
      status: "queued",
      reason: "CLIENT_ADMIN_API_TOKEN is not configured, so BrainHQ could not start OpenAI processing."
    };
  }

  const baseUrl = brainHqParentUrl();
  try {
    const response = await fetch(`${baseUrl}/api/training-jobs/process`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json"
      },
      body: JSON.stringify({ jobId, clientId, limit: 1 }),
      cache: "no-store"
    });
    const json = (await response.json().catch(() => null)) as BrainHqTrainingProcessResponse | null;
    if (!response.ok) {
      return {
        jobId,
        status: "queued",
        reason: json?.error ?? `BrainHQ processor returned ${response.status}.`
      };
    }
    return json?.results?.find((result) => result.jobId === jobId) ?? { jobId, status: "queued" };
  } catch (error) {
    return {
      jobId,
      status: "queued",
      reason: error instanceof Error ? error.message : "BrainHQ processor request failed."
    };
  }
}

async function loadClientTrainingJobRow(config: SupabaseConfig, jobId: string): Promise<TrainingJobRow | null> {
  const rows = await supabaseRequest<TrainingJobRow[]>(
    `/rest/v1/training_jobs?id=eq.${encodeURIComponent(jobId)}&client_id=eq.${encodeURIComponent(getClientId())}&select=id,created_at,updated_at,status,client_id,client_name,package_id,package_name,total_bytes,file_count,notes,manifest&limit=1`,
    { method: "GET" },
    config
  );
  return rows[0] ?? null;
}

async function recordTrainingProcessorNotice(config: SupabaseConfig, jobId: string, reason: string): Promise<void> {
  try {
    const current = await loadClientTrainingJobRow(config, jobId);
    const manifest = {
      ...(current?.manifest ?? {}),
      trainingReason: reason,
      lastClientProcessorAttemptAt: new Date().toISOString()
    };
    await supabaseRequest(
      `/rest/v1/training_jobs?id=eq.${encodeURIComponent(jobId)}&client_id=eq.${encodeURIComponent(getClientId())}`,
      {
        method: "PATCH",
        body: JSON.stringify({
          manifest,
          updated_at: new Date().toISOString()
        })
      },
      config
    );
  } catch {
    // Do not fail the client upload after Supabase storage already accepted the file.
  }
}

function brainHqParentUrl(): string {
  const value = firstEnv("BRAINHQ_PARENT_APP_URL", "NEXT_PUBLIC_BRAINHQ_PARENT_APP_URL", "BRAINHQ_APP_URL", "NEXT_PUBLIC_APP_URL") ?? "https://brainhq.zip";
  const trimmed = value.replace(/\/+$/, "");
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export async function recordStorageUpgradeRequest(planId: string): Promise<ClientStoragePlan> {
  const requestedPlan = tongPlans().find((plan) => plan.planId === planId);
  if (!requestedPlan) {
    throw new Error("Unknown storage plan.");
  }
  const controlPlanePlan = await requestControlPlaneStorageUpgrade(planId);
  if (controlPlanePlan) return controlPlanePlan;

  const config = getSupabaseConfig();
  if (!config) {
    throw new Error("BrainHQ could not connect to the billing service. Please try again shortly.");
  }
  // Public-client brains must never self-provision a paid/default storage
  // plan just because the owner opens the upgrade panel. Their allocation is
  // owned by the BrainHQ control plane until checkout succeeds.
  if (isTongClient()) {
    await ensureTongClientStorage(config);
  } else {
    await loadExistingClient(config);
  }
  await supabaseRequest(
    "/rest/v1/brainhq_payments",
    {
      method: "POST",
      body: JSON.stringify([
        {
          client_id: getClientId(),
          package_id: requestedPlan.planId,
          amount_total: requestedPlan.monthlyPriceCents,
          currency: requestedPlan.currency,
          status: "requested",
          metadata: {
            kind: "storage_plan_change",
            planName: requestedPlan.name,
            quotaBytes: requestedPlan.quotaBytes
          }
        }
      ])
    },
    config
  );
  return requestedPlan;
}

async function ensureTongClientStorage(config: SupabaseConfig): Promise<{ client: BrainHqClientRow; allocation: StorageAllocationRow }> {
  const plan = currentTongPlan();
  const clientId = getClientId();
  const clientName = getClientName();
  const initialBytes = initialUsedBytes();
  const now = new Date().toISOString();
  await seedTongPlans(config);
  const clientRows = await supabaseRequest<BrainHqClientRow[]>(
    "/rest/v1/brainhq_clients?on_conflict=id&select=id,name,assistant_name,plan_id,storage_quota_bytes,total_uploaded_bytes,deployment_url,status",
    {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=representation" },
      body: JSON.stringify([
        {
          id: clientId,
          name: clientName,
          slug: clientId,
          assistant_name: getAssistantFallbackName(),
          status: clientId === "tong" ? "live" : "intake",
          plan_id: plan.planId,
          storage_quota_bytes: plan.quotaBytes,
          deployment_url: defaultDeploymentUrl(),
          updated_at: now,
          metadata: {
            existingClient: clientId === "tong",
            monthlyPriceCents: plan.monthlyPriceCents,
            setupPaid: clientId === "tong"
          }
        }
      ])
    },
    config
  );
  const client = clientRows[0];
  if (!client) {
    throw new Error("Could not load client record.");
  }

  const allocationRows = await supabaseRequest<StorageAllocationRow[]>(
    `/rest/v1/brainhq_client_storage_allocations?client_id=eq.${encodeURIComponent(clientId)}&storage_bucket=eq.${encodeURIComponent(config.bucket)}&select=id,client_id,storage_bucket,path_prefix,quota_bytes,used_bytes,status&limit=1`,
    { method: "GET" },
    config
  );
  let allocation = allocationRows[0];
  if (!allocation) {
    const created = await supabaseRequest<StorageAllocationRow[]>(
      "/rest/v1/brainhq_client_storage_allocations?select=id,client_id,storage_bucket,path_prefix,quota_bytes,used_bytes,status",
      {
        method: "POST",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify([
          {
            client_id: clientId,
            provider: "supabase",
            storage_bucket: config.bucket,
            path_prefix: `clients/${clientId}`,
            quota_bytes: plan.quotaBytes,
            used_bytes: initialBytes,
            status: "active",
            metadata: {
              packageId: plan.planId,
              allocatedBy: "client-os"
            }
          }
        ])
      },
      config
    );
    allocation = created[0];
  }

  const allocationQuota = toNumber(allocation.quota_bytes);
  const allocationUsed = toNumber(allocation.used_bytes);
  if (allocationQuota < plan.quotaBytes || allocationUsed < initialBytes || allocation.path_prefix !== `clients/${clientId}`) {
    const updated = await supabaseRequest<StorageAllocationRow[]>(
      `/rest/v1/brainhq_client_storage_allocations?id=eq.${encodeURIComponent(allocation.id)}&select=id,client_id,storage_bucket,path_prefix,quota_bytes,used_bytes,status`,
      {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({
          quota_bytes: Math.max(allocationQuota, plan.quotaBytes),
          used_bytes: Math.max(allocationUsed, initialBytes),
          path_prefix: `clients/${clientId}`,
          updated_at: now
        })
      },
      config
    );
    allocation = updated[0] ?? allocation;
  }

  return { client, allocation };
}

async function seedTongPlans(config: SupabaseConfig): Promise<void> {
  await supabaseRequest(
    "/rest/v1/brainhq_plans?on_conflict=id",
    {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates" },
      body: JSON.stringify(
        tongPlans().map((plan) => ({
          id: plan.planId,
          name: plan.name,
          description: `${formatBytes(plan.quotaBytes)} private Second Brain storage`,
          storage_quota_bytes: plan.quotaBytes,
          monthly_price_cents: plan.monthlyPriceCents,
          currency: plan.currency,
          active: true,
          features: ["Private memory storage", "Daily source sync", "Client OS access"],
          metadata: {
            clientVisible: true
          }
        }))
      )
    },
    config
  );
}

const ONBOARDING_PLANS: Record<string, { name: string; monthlyPriceCents: number; quotaBytes: number }> = {
  free: { name: "Free Brain · 100 MB", monthlyPriceCents: 0, quotaBytes: 100 * 1024 * 1024 },
  starter: { name: "Starter Brain · 1 GB", monthlyPriceCents: 1000, quotaBytes: 1024 ** 3 },
  personal: { name: "Personal Brain · 10 GB", monthlyPriceCents: 2900, quotaBytes: 10 * 1024 ** 3 },
  pro: { name: "Pro Brain · 50 GB", monthlyPriceCents: 7900, quotaBytes: 50 * 1024 ** 3 },
  team: { name: "Team Brain · 250 GB", monthlyPriceCents: 19900, quotaBytes: 250 * 1024 ** 3 },
  command: { name: "Command Brain · 1 TB", monthlyPriceCents: 49900, quotaBytes: 1024 ** 4 }
};

function billingFromRows(client: BrainHqClientRow, allocation: StorageAllocationRow, quotaBytes: number, usedBytes: number): ClientBillingStatus {
  const current = currentTongPlan();
  const planId = String(client.plan_id || current.planId);
  const knownPlan = ONBOARDING_PLANS[planId];
  const planName = knownPlan?.name ?? (client.plan_id ? `${client.plan_id} Plan` : current.name);
  const monthlyPriceCents = knownPlan?.monthlyPriceCents ?? current.monthlyPriceCents;
  const usagePercent = quotaBytes > 0 ? Math.min(100, Math.round((usedBytes / quotaBytes) * 1000) / 10) : 0;
  return {
    clientId: getClientId(),
    clientName: client.name || getClientName(),
    assistantName: client.assistant_name || getAssistantFallbackName(),
    deploymentUrl: client.deployment_url ?? defaultDeploymentUrl(),
    status: allocation.status === "active" ? client.status ?? "live" : allocation.status,
    planId,
    planName,
    monthlyPriceCents,
    currency: current.currency,
    storageQuotaBytes: quotaBytes,
    usedBytes,
    availableBytes: Math.max(0, quotaBytes - usedBytes),
    usagePercent,
    setupPaid: true,
    renewalLabel: "Monthly",
    upgradePlans: tongPlans().map((plan) => ({ ...plan, current: plan.planId === planId }))
  };
}

function fallbackBillingStatus(): ClientBillingStatus {
  const isFree = !isTongClient();
  const plan = isFree
    ? { planId: "free", name: "Free Brain · 100 MB", quotaBytes: FREE_STORAGE_BYTES, monthlyPriceCents: 0, currency: "usd" as const, current: true }
    : currentTongPlan();
  const usedBytes = initialUsedBytes();
  return {
    clientId: getClientId(),
    clientName: getClientName(),
    assistantName: getAssistantFallbackName(),
    deploymentUrl: defaultDeploymentUrl(),
    status: getClientId() === "tong" ? "live" : "intake",
    planId: plan.planId,
    planName: plan.name,
    monthlyPriceCents: plan.monthlyPriceCents,
    currency: plan.currency,
    storageQuotaBytes: plan.quotaBytes,
    usedBytes,
    availableBytes: plan.quotaBytes - usedBytes,
    usagePercent: Math.round((usedBytes / plan.quotaBytes) * 1000) / 10,
    setupPaid: !isFree,
    renewalLabel: isFree ? "Upgrade when you need more storage" : "Monthly",
    upgradePlans: tongPlans()
  };
}

async function loadControlPlaneBillingStatus(): Promise<ClientBillingStatus | null> {
  const token = firstEnv("CLIENT_ADMIN_API_TOKEN", "BRAINHQ_CLIENT_SYNC_TOKEN");
  if (!token) return null;
  try {
    const response = await fetch(`${brainHqParentUrl()}/api/client-os/billing?clientId=${encodeURIComponent(getClientId())}`, {
      headers: { authorization: `Bearer ${token}` },
      cache: "no-store"
    });
    if (!response.ok) return null;
    const payload = (await response.json().catch(() => null)) as { billing?: ClientBillingStatus } | null;
    return payload?.billing && typeof payload.billing.storageQuotaBytes === "number" ? payload.billing : null;
  } catch {
    return null;
  }
}

async function requestControlPlaneStorageUpgrade(planId: string): Promise<ClientStoragePlan | null> {
  const token = firstEnv("CLIENT_ADMIN_API_TOKEN", "BRAINHQ_CLIENT_SYNC_TOKEN");
  if (!token) return null;
  try {
    const response = await fetch(`${brainHqParentUrl()}/api/client-os/billing`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ clientId: getClientId(), planId }),
      cache: "no-store"
    });
    if (!response.ok) return null;
    const payload = (await response.json().catch(() => null)) as { requestedPlan?: ClientStoragePlan } | null;
    return payload?.requestedPlan ?? null;
  } catch {
    return null;
  }
}

function currentTongPlan(): ClientStoragePlan {
  const isTong = getClientId() === "tong";
  return {
    planId: process.env.BRAINHQ_STORAGE_PLAN_ID ?? process.env.TONG_STORAGE_PLAN_ID ?? (isTong ? "tong-2tb" : "starter"),
    name: process.env.BRAINHQ_STORAGE_PLAN_NAME ?? process.env.TONG_STORAGE_PLAN_NAME ?? (isTong ? "Tony G 2TB Memory" : "BrainHQ Memory"),
    quotaBytes: parseNumber(process.env.BRAINHQ_STORAGE_QUOTA_BYTES ?? process.env.TONG_STORAGE_QUOTA_BYTES, isTong ? 2 * TIB : 50 * GIB),
    monthlyPriceCents: parseNumber(process.env.BRAINHQ_MONTHLY_PRICE_CENTS ?? process.env.TONG_MONTHLY_PRICE_CENTS, isTong ? 20_000 : 0),
    currency: "usd",
    current: true
  };
}

function initialUsedBytes(): number {
  return getClientId() === "tong" ? TONG_INITIAL_USED_BYTES : 0;
}

function defaultDeploymentUrl(): string {
  return process.env.BRAINHQ_CLIENT_DEPLOYMENT_URL ?? process.env.TONG_CLIENT_DEPLOYMENT_URL ?? (getClientId() === "tong" ? TONG_DEPLOYMENT_URL : "");
}

function tongPlans(): ClientStoragePlan[] {
  const current = currentTongPlan();
  const plans: ClientStoragePlan[] = [
    {
      planId: "tong-1tb",
      name: "1TB Memory",
      quotaBytes: TIB,
      monthlyPriceCents: 15_000,
      currency: "usd",
      current: current.planId === "tong-1tb"
    },
    {
      planId: "tong-2tb",
      name: "2TB Memory",
      quotaBytes: 2 * TIB,
      monthlyPriceCents: 20_000,
      currency: "usd",
      current: current.planId === "tong-2tb"
    }
  ];
  return plans.map((plan) => (plan.planId === current.planId ? { ...plan, ...current, current: true } : plan));
}

function trainingJobFromRow(row: TrainingJobRow): ClientTrainingJob {
  const manifest = row.manifest ?? {};
  const estimatedMinutes = typeof manifest.estimatedMinutes === "number" ? manifest.estimatedMinutes : estimateTrainingMinutes(toNumber(row.total_bytes), row.file_count);
  const estimatedCompletionAt =
    typeof manifest.estimatedCompletionAt === "string" ? manifest.estimatedCompletionAt : new Date(new Date(row.created_at).getTime() + estimatedMinutes * 60_000).toISOString();
  const remainingSeconds = Math.max(0, Math.ceil((new Date(estimatedCompletionAt).getTime() - Date.now()) / 1000));
  return {
    jobId: row.id,
    status: row.status,
    clientId: row.client_id,
    clientName: row.client_name,
    packageId: row.package_id,
    packageName: row.package_name,
    totalBytes: toNumber(row.total_bytes),
    fileCount: row.file_count,
    notes: row.notes ?? "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    estimatedMinutes,
    estimatedCompletionAt,
    remainingSeconds,
    vectorStoreId: typeof manifest.openaiVectorStoreId === "string" ? manifest.openaiVectorStoreId : undefined,
    files: normalizeClientTrainingFiles(manifest)
  };
}

function normalizeClientTrainingFiles(manifest: Record<string, unknown>): ClientTrainingFile[] | undefined {
  const byKey = new Map<string, ClientTrainingFile>();
  const baseFiles = Array.isArray(manifest.files) ? manifest.files : [];
  for (const item of baseFiles) {
    if (!item || typeof item !== "object") {
      continue;
    }
    const record = item as Record<string, unknown>;
    const name = String(record.name ?? "").trim();
    const path = String(record.path ?? record.storagePath ?? "").trim();
    if (!name && !path) {
      continue;
    }
    const file: ClientTrainingFile = {
      name: name || path.split("/").pop() || "Uploaded memory",
      size: numberFromUnknown(record.size),
      type: String(record.type ?? "application/octet-stream"),
      path
    };
    byKey.set(file.path || file.name, file);
  }

  const openaiFiles = Array.isArray(manifest.openaiFiles) ? manifest.openaiFiles : [];
  for (const item of openaiFiles) {
    if (!item || typeof item !== "object") {
      continue;
    }
    const record = item as Record<string, unknown>;
    const storagePath = String(record.storagePath ?? record.path ?? "").trim();
    const name = String(record.name ?? record.storedName ?? "").trim();
    const key = storagePath || name;
    if (!key) {
      continue;
    }
    const existing = byKey.get(key) ?? {
      name: name || storagePath.split("/").pop() || "Indexed memory",
      size: numberFromUnknown(record.openaiFileBytes),
      type: "text/plain",
      path: storagePath
    };
    byKey.set(key, {
      ...existing,
      storedName: typeof record.storedName === "string" ? record.storedName : existing.storedName,
      openaiFileId: typeof record.openaiFileId === "string" ? record.openaiFileId : existing.openaiFileId,
      openaiFileBytes: numberFromUnknown(record.openaiFileBytes) || existing.openaiFileBytes,
      openaiFilePurpose: typeof record.openaiFilePurpose === "string" ? record.openaiFilePurpose : existing.openaiFilePurpose,
      vectorStoreFileStatus: typeof record.vectorStoreFileStatus === "string" ? record.vectorStoreFileStatus : existing.vectorStoreFileStatus,
      vectorStoreFileBatchId: typeof record.vectorStoreFileBatchId === "string" ? record.vectorStoreFileBatchId : existing.vectorStoreFileBatchId
    });
  }

  const files = Array.from(byKey.values());
  return files.length > 0 ? files : undefined;
}

function numberFromUnknown(value: unknown): number {
  if (typeof value === "number" || typeof value === "string") {
    return toNumber(value);
  }
  return 0;
}

function estimateTrainingMinutes(bytes: number, fileCount: number): number {
  const gb = bytes / GIB;
  return Math.max(12, Math.ceil(18 + gb * 9 + Math.min(fileCount, 250) * 0.4));
}

async function uploadStorageObject(config: SupabaseConfig, bucket: string, path: string, file: File): Promise<void> {
  await ensureStorageBucket(config);
  const url = `${config.url}/storage/v1/object/${encodeURIComponent(bucket)}/${path.split("/").map(encodeURIComponent).join("/")}`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      apikey: config.key,
      authorization: `Bearer ${config.key}`,
      "content-type": file.type || "application/octet-stream",
      "x-upsert": "false"
    },
    body: Buffer.from(await file.arrayBuffer())
  });
  if (!response.ok) {
    const message = await response.text();
    throw new Error(`Supabase storage upload failed for ${file.name}: ${response.status} ${message.slice(0, 220)}`);
  }
}

async function createS3ClientTrainingUpload(input: { files: File[]; notes?: string }): Promise<ClientUploadResult> {
  const config = getS3Config();
  if (!config) {
    throw new Error("AWS S3 is not configured for client uploads.");
  }
  const files = input.files.filter((file) => file.size > 0);
  if (files.length === 0) {
    throw new Error("Select at least one file to send for training.");
  }
  const clientId = getClientId();
  const jobId = createTrainingJobId(clientId);
  const storagePrefix = `clients/${clientId}/client-uploads/${jobId}`;
  const savedFiles = [];
  for (const file of files) {
    const storagePath = `${storagePrefix}/${randomUUID()}-${safeFileName(file.name)}`;
    await uploadS3Object(config, storagePath, file.type || "application/octet-stream", Buffer.from(await file.arrayBuffer()));
    savedFiles.push({
      name: file.name,
      size: file.size,
      type: file.type || "application/octet-stream",
      path: storagePath
    });
  }
  return recordS3ClientTrainingUpload({
    jobId,
    storagePrefix,
    files: savedFiles,
    notes: input.notes
  });
}

async function createS3ClientSignedUpload(input: { files: Array<{ name: string; size: number; type?: string }> }): Promise<ClientSignedUpload> {
  const config = getS3Config();
  if (!config) {
    throw new Error("AWS S3 is not configured for client uploads.");
  }
  const files = input.files.filter((file) => file.size > 0 && String(file.name || "").trim());
  if (files.length === 0) {
    throw new Error("Select at least one file to send for training.");
  }
  const clientId = getClientId();
  const jobId = createTrainingJobId(clientId);
  const storagePrefix = `clients/${clientId}/client-uploads/${jobId}`;
  const signedFiles: ClientSignedUpload["files"] = [];
  for (const file of files) {
    const storagePath = `${storagePrefix}/${randomUUID()}-${safeFileName(file.name)}`;
    const signedUrl = createPresignedS3UploadUrl(config, storagePath, file.type || "application/octet-stream", 2 * 60 * 60);
    const token = new URL(signedUrl).searchParams.get("X-Amz-Signature") ?? "";
    signedFiles.push({
      name: file.name,
      size: file.size,
      type: file.type || "application/octet-stream",
      path: storagePath,
      signedUrl,
      token
    });
  }
  return {
    jobId,
    storagePrefix,
    totalBytes: files.reduce((sum, file) => sum + file.size, 0),
    files: signedFiles,
    storage: await getClientBillingStatus()
  };
}

async function completeS3ClientSignedUpload(input: { jobId: string; files: Array<{ name: string; size: number; type?: string; path: string }>; notes?: string }): Promise<ClientUploadResult> {
  const config = getS3Config();
  if (!config) {
    throw new Error("AWS S3 is not configured for client uploads.");
  }
  const clientId = getClientId();
  const jobId = safeJobId(input.jobId);
  if (!jobId || !jobId.startsWith(`${clientId}-`)) {
    throw new Error("Upload session does not belong to this client.");
  }
  const storagePrefix = `clients/${clientId}/client-uploads/${jobId}`;
  const savedFiles = input.files
    .map((file) => ({
      name: String(file.name || "upload").trim() || "upload",
      size: numberFromUnknown(file.size),
      type: String(file.type || "application/octet-stream"),
      path: String(file.path || "").trim()
    }))
    .filter((file) => file.size > 0 && file.path.startsWith(`${storagePrefix}/`));
  if (savedFiles.length === 0) {
    throw new Error("No completed uploads were received for training.");
  }
  for (const file of savedFiles) {
    await assertS3ObjectExists(config, file.path, file.name);
  }
  return recordS3ClientTrainingUpload({
    jobId,
    storagePrefix,
    files: savedFiles,
    notes: input.notes
  });
}

async function createS3ClientSignedTrainingUpload(input: { files: ClientSignedUploadFileInput[] }): Promise<ClientSignedUploadSession> {
  const config = getS3Config();
  if (!config) {
    throw new Error("AWS S3 is not configured for client uploads.");
  }
  const files = input.files.filter((file) => file.size > 0 && file.name.trim());
  if (files.length === 0) {
    throw new Error("Select at least one file to send for training.");
  }
  const clientId = getClientId();
  const jobId = `${clientId}-${Date.now()}-${randomUUID().slice(0, 8)}`;
  const storagePrefix = `clients/${clientId}/client-uploads/${jobId}`;
  const signedFiles: ClientSignedUploadFile[] = [];
  for (const file of files) {
    const storagePath = `${storagePrefix}/${randomUUID()}-${safeFileName(file.name)}`;
    const signedUrl = createPresignedS3UploadUrl(config, storagePath, file.type || "application/octet-stream", 2 * 60 * 60);
    signedFiles.push({
      name: file.name,
      size: file.size,
      type: file.type || "application/octet-stream",
      path: storagePath,
      signedUrl
    });
  }
  return {
    jobId,
    uploadDirectory: `s3://${config.bucket}/${storagePrefix}`,
    files: signedFiles
  };
}

async function completeS3ClientSignedTrainingUpload(input: { jobId: string; storedFiles: ClientStoredUploadFile[]; notes?: string }): Promise<ClientUploadResult> {
  const config = getS3Config();
  if (!config) {
    throw new Error("AWS S3 is not configured for client uploads.");
  }
  const clientId = getClientId();
  const jobId = safeJobId(input.jobId);
  if (!jobId || !jobId.startsWith(`${clientId}-`)) {
    throw new Error("Upload session does not belong to this client.");
  }
  const storagePrefix = `clients/${clientId}/client-uploads/${jobId}`;
  const storedFiles = input.storedFiles
    .map((file) => ({
      name: String(file.name || "upload").trim() || "upload",
      size: numberFromUnknown(file.size),
      type: String(file.type || "application/octet-stream"),
      path: String(file.path || "").trim()
    }))
    .filter((file) => file.size > 0 && file.path.startsWith(`${storagePrefix}/`));
  if (storedFiles.length === 0) {
    throw new Error("No completed upload files were provided.");
  }
  for (const file of storedFiles) {
    await assertS3ObjectExists(config, file.path, file.name);
  }
  return recordS3ClientTrainingUpload({
    jobId,
    storagePrefix,
    files: storedFiles,
    notes: input.notes
  });
}

async function recordS3ClientTrainingUpload(input: {
  jobId: string;
  storagePrefix: string;
  files: Array<{ name: string; size: number; type: string; path: string }>;
  notes?: string;
}): Promise<ClientUploadResult> {
  const config = getSupabaseConfig();
  if (!config) {
    throw new Error("Supabase is not configured for client training records.");
  }
  const clientId = getClientId();
  const clientName = getClientName();
  const createdAt = new Date().toISOString();
  const totalBytes = input.files.reduce((sum, file) => sum + file.size, 0);
  const estimatedMinutes = estimateTrainingMinutes(totalBytes, input.files.length);
  const estimatedCompletionAt = new Date(Date.now() + estimatedMinutes * 60_000).toISOString();
  const plan = currentTongPlan();
  const manifest = {
    jobId: input.jobId,
    status: "queued",
    clientId,
    clientName,
    packageId: plan.planId,
    packageName: plan.name,
    existingClient: true,
    reuseDeploymentUrl: defaultDeploymentUrl(),
    totalBytes,
    fileCount: input.files.length,
    notes: input.notes?.trim() ?? "",
    createdAt,
    estimatedMinutes,
    estimatedCompletionAt,
    files: input.files
  };

  await supabaseRequest(
    "/rest/v1/training_jobs",
    {
      method: "POST",
      body: JSON.stringify([
        {
          id: input.jobId,
          status: "queued",
          client_id: clientId,
          client_name: clientName,
          package_id: plan.planId,
          package_name: plan.name,
          total_bytes: totalBytes,
          file_count: input.files.length,
          notes: input.notes?.trim() ?? "",
          triggered_by: "manual_upload",
          scheduled_for: createdAt,
          manifest
        }
      ])
    },
    config
  );

  await supabaseRequest(
    "/rest/v1/brainhq_files",
    {
      method: "POST",
      body: JSON.stringify(
        input.files.map((file) => ({
          job_id: input.jobId,
          file_name: file.name,
          byte_size: file.size,
          mime_type: file.type,
          storage_bucket: getS3Config()?.bucket ?? "",
          storage_path: file.path,
          metadata: {
            clientId,
            source: "client_os_upload",
            provider: "s3"
          }
        }))
      )
    },
    config
  );

  const processing = await triggerBrainHqTrainingProcessing(input.jobId, clientId);
  if (processing?.reason) {
    await recordTrainingProcessorNotice(config, input.jobId, processing.reason);
  }

  const refreshedJob = await loadClientTrainingJobRow(config, input.jobId);
  return {
    ...trainingJobFromRow(
      refreshedJob ?? {
        id: input.jobId,
        created_at: createdAt,
        updated_at: createdAt,
        status: processing?.status ?? "queued",
        client_id: clientId,
        client_name: clientName,
        package_id: plan.planId,
        package_name: plan.name,
        total_bytes: totalBytes,
        file_count: input.files.length,
        notes: input.notes?.trim() ?? "",
        manifest
      }
    ),
    storage: await getClientBillingStatus(),
    uploadDirectory: `s3://${getS3Config()?.bucket ?? "unknown"}/${input.storagePrefix}`
  };
}

async function createSignedStorageUpload(config: SupabaseConfig, bucket: string, path: string, file: ClientSignedUploadFileInput): Promise<string> {
  const url = `${config.url}/storage/v1/object/upload/sign/${encodeURIComponent(bucket)}/${path.split("/").map(encodeURIComponent).join("/")}`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      apikey: config.key,
      authorization: `Bearer ${config.key}`,
      "content-type": "application/json",
      "x-upsert": "false"
    },
    body: JSON.stringify({ expiresIn: 60 * 60 * 2 })
  });
  const text = await response.text();
  const json = parseJsonObject(text);
  if (!response.ok) {
    throw new Error(`Supabase signed upload failed for ${file.name}: ${response.status} ${text.slice(0, 220)}`);
  }
  const signedPath = stringFromJson(json, "signedURL") ?? stringFromJson(json, "signedUrl") ?? stringFromJson(json, "url");
  if (!signedPath) {
    throw new Error(`Supabase did not return a signed upload URL for ${file.name}.`);
  }
  return signedPath.startsWith("http") ? signedPath : `${config.url}/storage/v1${signedPath.startsWith("/") ? "" : "/"}${signedPath}`;
}

async function assertStorageObjectExists(config: SupabaseConfig, bucket: string, path: string, fileName: string): Promise<void> {
  const url = `${config.url}/storage/v1/object/${encodeURIComponent(bucket)}/${path.split("/").map(encodeURIComponent).join("/")}`;
  const response = await fetch(url, {
    method: "HEAD",
    headers: {
      apikey: config.key,
      authorization: `Bearer ${config.key}`
    },
    cache: "no-store"
  });
  if (!response.ok) {
    throw new Error(`Uploaded file was not found in storage: ${fileName}.`);
  }
}

async function ensureStorageBucket(config: SupabaseConfig): Promise<void> {
  const limit = parseNumber(process.env.BRAINHQ_STORAGE_FILE_SIZE_LIMIT_BYTES ?? process.env.CLIENT_UPLOAD_FILE_SIZE_LIMIT_BYTES, 10 * GIB);
  const body = JSON.stringify({
    id: config.bucket,
    name: config.bucket,
    public: false,
    file_size_limit: limit
  });
  const headers = {
    apikey: config.key,
    authorization: `Bearer ${config.key}`,
    "content-type": "application/json"
  };

  const createResponse = await fetch(`${config.url}/storage/v1/bucket`, {
    method: "POST",
    headers,
    body,
    cache: "no-store"
  });
  if (!createResponse.ok && createResponse.status !== 400 && createResponse.status !== 409) {
    const message = await createResponse.text();
    throw new Error(`Supabase storage bucket could not be created: ${createResponse.status} ${message.slice(0, 220)}`);
  }

  const updateResponse = await fetch(`${config.url}/storage/v1/bucket/${encodeURIComponent(config.bucket)}`, {
    method: "PUT",
    headers,
    body: JSON.stringify({ public: false, file_size_limit: limit }),
    cache: "no-store"
  });
  if (!updateResponse.ok && updateResponse.status !== 404) {
    const message = await updateResponse.text();
    throw new Error(`Supabase storage bucket could not be configured: ${updateResponse.status} ${message.slice(0, 220)}`);
  }
}

function getSupabaseConfig(): SupabaseConfig | null {
  const url = firstEnv("CLIENT_SETTINGS_SUPABASE_URL", "SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL");
  const key = firstEnv(
    "CLIENT_SETTINGS_SUPABASE_SERVICE_ROLE_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
    "SUPABASE_SECRET_KEY",
    "SUPABASE_SERVICE_KEY",
    "SUPABASE_SERVICE_ROLE"
  );
  const bucket = process.env.BRAINHQ_STORAGE_BUCKET ?? DEFAULT_STORAGE_BUCKET;
  return url && key ? { url: url.replace(/\/$/, ""), key, bucket } : null;
}

function getS3Config(): S3Config | null {
  const region = firstEnv("AWS_REGION");
  const bucket = firstEnv("AWS_S3_BUCKET");
  const accessKeyId = firstEnv("AWS_ACCESS_KEY_ID");
  const secretAccessKey = firstEnv("AWS_SECRET_ACCESS_KEY");
  return region && bucket && accessKeyId && secretAccessKey ? { region, bucket, accessKeyId, secretAccessKey } : null;
}

function isTongClient(): boolean {
  return getClientId() === TONG_CLIENT_ID;
}

async function s3BillingStatus(): Promise<ClientBillingStatus> {
  const config = getSupabaseConfig();
  if (!config) return fallbackBillingStatus();

  try {
    const client = await loadExistingClient(config);
    const allocationRows = await supabaseRequest<StorageAllocationRow[]>(
      `/rest/v1/brainhq_client_storage_allocations?client_id=eq.${encodeURIComponent(getClientId())}&storage_bucket=eq.${encodeURIComponent(config.bucket)}&select=id,client_id,storage_bucket,path_prefix,quota_bytes,used_bytes,status&limit=1`,
      { method: "GET" },
      config
    );
    const allocation = allocationRows[0];
    const recordedQuotaBytes = Math.max(toNumber(allocation?.quota_bytes), toNumber(client.storage_quota_bytes));
    const isFree = (client.metadata?.accessTier === "free" || recordedQuotaBytes <= FREE_STORAGE_BYTES)
      && client.metadata?.setupPaid !== true
      && client.metadata?.gifted !== true;
    const quotaBytes = Math.max(0, recordedQuotaBytes || (isFree ? FREE_STORAGE_BYTES : 0));
    const usedBytes = Math.max(0, toNumber(allocation?.used_bytes), toNumber(client.total_uploaded_bytes));
    const currentPlan = currentTongPlan();
    const planName = isFree ? "Free Brain · 100 MB" : currentPlan.name;
    const monthlyPriceCents = isFree ? 0 : currentPlan.monthlyPriceCents;

    return {
      clientId: getClientId(),
      clientName: client.name || getClientName(),
      assistantName: client.assistant_name || getAssistantFallbackName(),
      deploymentUrl: client.deployment_url ?? defaultDeploymentUrl(),
      status: allocation?.status === "active" || !allocation ? client.status ?? "live" : allocation.status,
      planId: String(client.plan_id || (isFree ? "free" : currentPlan.planId)),
      planName,
      monthlyPriceCents,
      currency: "usd",
      storageQuotaBytes: quotaBytes,
      usedBytes,
      availableBytes: Math.max(0, quotaBytes - usedBytes),
      usagePercent: quotaBytes > 0 ? Math.min(100, Math.round((usedBytes / quotaBytes) * 1000) / 10) : 0,
      setupPaid: !isFree,
      renewalLabel: isFree ? "Upgrade when you need more storage" : "Monthly",
      upgradePlans: tongPlans().map((plan) => ({ ...plan, current: plan.planId === client.plan_id }))
    };
  } catch {
    return fallbackBillingStatus();
  }
}

async function loadExistingClient(config: SupabaseConfig): Promise<BrainHqClientRow> {
  const rows = await supabaseRequest<BrainHqClientRow[]>(
    `/rest/v1/brainhq_clients?id=eq.${encodeURIComponent(getClientId())}&select=id,name,assistant_name,plan_id,storage_quota_bytes,total_uploaded_bytes,deployment_url,status,metadata&limit=1`,
    { method: "GET" },
    config
  );
  const client = rows[0];
  if (!client) throw new Error("BrainHQ client record was not found.");
  return client;
}

function firstEnv(...keys: string[]): string | undefined {
  for (const key of keys) {
    const value = process.env[key]?.trim();
    if (value) {
      return value;
    }
  }
  return undefined;
}

async function uploadS3Object(config: S3Config, key: string, contentType: string, body: Buffer): Promise<void> {
  const signedUrl = createPresignedS3UploadUrl(config, key, contentType, 60 * 60);
  const response = await fetch(signedUrl, {
    method: "PUT",
    headers: { "content-type": contentType },
    body: new Uint8Array(body),
    cache: "no-store"
  });
  if (!response.ok) {
    const message = await response.text();
    throw new Error(`S3 upload failed: ${response.status} ${message.slice(0, 220)}`);
  }
}

async function assertS3ObjectExists(config: S3Config, key: string, fileName: string): Promise<void> {
  const signedUrl = createPresignedS3UploadUrl(config, key, "application/octet-stream", 10 * 60, "HEAD");
  const response = await fetch(signedUrl, { method: "HEAD", cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Uploaded file was not found in storage: ${fileName}.`);
  }
}

function createPresignedS3UploadUrl(
  config: S3Config,
  key: string,
  contentType: string,
  expiresSeconds: number,
  method: "PUT" | "HEAD" = "PUT"
): string {
  const now = new Date();
  const amzDate = toAmzDate(now);
  const dateStamp = amzDate.slice(0, 8);
  const host = `${config.bucket}.s3.${config.region}.amazonaws.com`;
  const credentialScope = `${dateStamp}/${config.region}/s3/aws4_request`;
  const canonicalUri = `/${encodeS3Key(key)}`;
  const signedHeaders = "host";
  const searchParams = new URLSearchParams({
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${config.accessKeyId}/${credentialScope}`,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": String(expiresSeconds),
    "X-Amz-SignedHeaders": signedHeaders
  });
  const canonicalQueryString = canonicalizeQuery(searchParams);
  const canonicalHeaders = `host:${host}\n`;
  const payloadHash = "UNSIGNED-PAYLOAD";
  const canonicalRequest = [method, canonicalUri, canonicalQueryString, canonicalHeaders, signedHeaders, payloadHash].join("\n");
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, credentialScope, sha256Hex(canonicalRequest)].join("\n");
  const signingKey = deriveS3SigningKey(config.secretAccessKey, dateStamp, config.region);
  const signature = hmacHex(signingKey, stringToSign);
  searchParams.set("X-Amz-Signature", signature);
  return `https://${host}${canonicalUri}?${searchParams.toString()}`;
}

function encodeS3Key(key: string): string {
  return key.split("/").map(encodeURIComponent).join("/");
}

function canonicalizeQuery(searchParams: URLSearchParams): string {
  return Array.from(searchParams.entries())
    .map(([key, value]) => [encodeURIComponent(key), encodeURIComponent(value)] as const)
    .sort(([leftKey, leftValue], [rightKey, rightValue]) => (leftKey === rightKey ? leftValue.localeCompare(rightValue) : leftKey.localeCompare(rightKey)))
    .map(([key, value]) => `${key}=${value}`)
    .join("&");
}

function toAmzDate(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
}

function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function hmacHex(key: Buffer | string, value: string): string {
  return createHmac("sha256", key).update(value).digest("hex");
}

function deriveS3SigningKey(secretAccessKey: string, dateStamp: string, region: string): Buffer {
  const kDate = createHmac("sha256", `AWS4${secretAccessKey}`).update(dateStamp).digest();
  const kRegion = createHmac("sha256", kDate).update(region).digest();
  const kService = createHmac("sha256", kRegion).update("s3").digest();
  return createHmac("sha256", kService).update("aws4_request").digest();
}

async function supabaseRequest<T>(path: string, init: RequestInit, config: SupabaseConfig): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("apikey", config.key);
  headers.set("authorization", `Bearer ${config.key}`);
  headers.set("content-type", headers.get("content-type") ?? "application/json");
  const response = await fetch(`${config.url}${path}`, { ...init, headers, cache: "no-store" });
  if (!response.ok) {
    const message = await response.text();
    throw new Error(`Supabase platform request failed: ${response.status} ${message.slice(0, 300)}`);
  }
  if (response.status === 204) {
    return undefined as T;
  }
  const text = await response.text();
  return text.trim() ? (JSON.parse(text) as T) : (undefined as T);
}

function parseJsonObject(text: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function stringFromJson(json: Record<string, unknown> | null, key: string): string | null {
  const value = json?.[key];
  return typeof value === "string" && value ? value : null;
}

function safeFileName(value: string): string {
  const dot = value.lastIndexOf(".");
  const name = dot >= 0 ? value.slice(0, dot) : value;
  const ext = dot >= 0 ? value.slice(dot) : "";
  const safeName = name.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "") || "upload";
  const safeExt = ext.replace(/[^a-zA-Z0-9.]+/g, "");
  return `${safeName}${safeExt}`.slice(0, 180);
}

function createTrainingJobId(clientId: string): string {
  return `${clientId}-${Date.now()}-${randomUUID().slice(0, 8)}`;
}

function safeJobId(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9-]+/g, "").slice(0, 220);
}

function parseNumber(value: string | undefined, fallback: number): number {
  const parsed = value ? Number(value) : Number.NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function toNumber(value: number | string | null | undefined): number {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0;
  }
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatBytes(bytes: number): string {
  if (bytes >= TIB) {
    return `${(bytes / TIB).toFixed(2)} TB`;
  }
  if (bytes >= GIB) {
    return `${(bytes / GIB).toFixed(1)} GB`;
  }
  if (bytes >= 1024 ** 2) {
    return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  }
  if (bytes >= 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${bytes} B`;
}
