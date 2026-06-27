import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const TONG_CLIENT_ID = "tong";
export const DEFAULT_ASSISTANT_NAME = "Tony G";

export type ClientConnectorId = "gmail" | "google-drive" | "outlook" | "onedrive" | "teams" | "slack" | "monday" | "files";
export type ConnectorStatus = "connected" | "pending" | "error";
export type ConnectorSyncStatus = "idle" | "queued" | "syncing" | "error";

export interface ClientOsSettings {
  clientId: string;
  assistantName: string;
  dailySyncEnabled: boolean;
  updatedAt: string;
}

export interface ClientSourceConnection {
  clientId: string;
  provider: ClientConnectorId;
  providerAccountId: string;
  accountLabel: string;
  status: ConnectorStatus;
  syncStatus: ConnectorSyncStatus;
  connectedAt: string;
  lastSyncAt?: string | null;
  scope?: string | null;
  expiresAt?: string | null;
  rawMetadata?: Record<string, unknown> | null;
  accessTokenEncrypted?: string | null;
  refreshTokenEncrypted?: string | null;
}

export interface SourceConnectorDefinition {
  id: ClientConnectorId;
  label: string;
  description: string;
  category: "email" | "drive" | "chat" | "project" | "files";
  envPrefix?: "GOOGLE" | "MICROSOFT" | "SLACK" | "MONDAY";
  scopes: string[];
  authUrl?: string;
  tokenUrl?: string;
  oauthProvider?: "google" | "microsoft" | "slack" | "monday";
}

export interface PublicConnectorStatus {
  id: ClientConnectorId;
  label: string;
  description: string;
  category: SourceConnectorDefinition["category"];
  configured: boolean;
  oauth: boolean;
  connected: boolean;
  accountLabel?: string;
  status?: ConnectorStatus;
  syncStatus?: ConnectorSyncStatus;
  connectedAt?: string;
  lastSyncAt?: string | null;
}

export interface SourceSyncResult {
  provider?: ClientConnectorId;
  syncedConnections: number;
  ingestedMemories: number;
  uploadedFiles: string[];
  errors: Array<{ provider: ClientConnectorId; message: string }>;
  connections: ClientSourceConnection[];
}

interface SourceMemory {
  id: string;
  title: string;
  sourceName: string;
  createdAt: string;
  content: string;
  url?: string;
  metadata?: Record<string, unknown>;
}

interface LocalClientState {
  settings: ClientOsSettings;
  connections: ClientSourceConnection[];
}

interface TokenResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  id_token?: string;
  token_type?: string;
  ok?: boolean;
  error?: string;
  authed_user?: { id?: string; access_token?: string };
  team?: { id?: string; name?: string };
  account_id?: string | number;
  user_id?: string | number;
  [key: string]: unknown;
}

const CONNECTORS: SourceConnectorDefinition[] = [
  {
    id: "gmail",
    label: "Gmail",
    description: "New mail, sent mail, threads, contacts, and follow-ups.",
    category: "email",
    envPrefix: "GOOGLE",
    oauthProvider: "google",
    authUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    tokenUrl: "https://oauth2.googleapis.com/token",
    scopes: ["openid", "email", "profile", "https://www.googleapis.com/auth/gmail.readonly"]
  },
  {
    id: "google-drive",
    label: "Google Drive",
    description: "Docs, Sheets, Slides, PDFs, folders, and shared knowledge.",
    category: "drive",
    envPrefix: "GOOGLE",
    oauthProvider: "google",
    authUrl: "https://accounts.google.com/o/oauth2/v2/auth",
    tokenUrl: "https://oauth2.googleapis.com/token",
    scopes: ["openid", "email", "profile", "https://www.googleapis.com/auth/drive.readonly"]
  },
  {
    id: "outlook",
    label: "Outlook",
    description: "Microsoft email threads, calendars, contacts, and decisions.",
    category: "email",
    envPrefix: "MICROSOFT",
    oauthProvider: "microsoft",
    authUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
    tokenUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/token",
    scopes: ["offline_access", "openid", "email", "profile", "Mail.Read", "Calendars.Read"]
  },
  {
    id: "onedrive",
    label: "OneDrive",
    description: "Files, folders, documents, and team assets from Microsoft 365.",
    category: "drive",
    envPrefix: "MICROSOFT",
    oauthProvider: "microsoft",
    authUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
    tokenUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/token",
    scopes: ["offline_access", "openid", "email", "profile", "Files.Read.All", "Sites.Read.All"]
  },
  {
    id: "teams",
    label: "Microsoft Teams",
    description: "Channels, chats, meetings, and decisions from Teams.",
    category: "chat",
    envPrefix: "MICROSOFT",
    oauthProvider: "microsoft",
    authUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
    tokenUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/token",
    scopes: ["offline_access", "openid", "email", "profile", "ChannelMessage.Read.All", "Chat.Read"]
  },
  {
    id: "slack",
    label: "Slack",
    description: "Channels, messages, files, project discussions, and team memory.",
    category: "chat",
    envPrefix: "SLACK",
    oauthProvider: "slack",
    authUrl: "https://slack.com/oauth/v2/authorize",
    tokenUrl: "https://slack.com/api/oauth.v2.access",
    scopes: ["channels:history", "groups:history", "im:history", "mpim:history", "files:read", "users:read"]
  },
  {
    id: "monday",
    label: "Monday.com",
    description: "Boards, items, updates, timelines, and operational context.",
    category: "project",
    envPrefix: "MONDAY",
    oauthProvider: "monday",
    authUrl: "https://auth.monday.com/oauth2/authorize",
    tokenUrl: "https://auth.monday.com/oauth2/token",
    scopes: ["boards:read", "updates:read", "users:read"]
  },
  {
    id: "files",
    label: "Files",
    description: "Manual data drops handled by Misty for deeper training updates.",
    category: "files",
    scopes: []
  }
];

let localState: LocalClientState | null = null;

export function getSourceConnectors(): SourceConnectorDefinition[] {
  return CONNECTORS;
}

export function getSourceConnector(id: string): SourceConnectorDefinition | null {
  return CONNECTORS.find((connector) => connector.id === id) ?? null;
}

export function isClientConnectorId(value: string): value is ClientConnectorId {
  return CONNECTORS.some((connector) => connector.id === value);
}

export async function getClientSettings(): Promise<ClientOsSettings> {
  const supabase = getSupabaseConfig();
  if (supabase) {
    const rows = await supabaseRequest<Array<{
      client_id: string;
      assistant_name: string | null;
      daily_sync_enabled: boolean | null;
      updated_at: string | null;
    }>>(
      `/rest/v1/client_os_settings?client_id=eq.${encodeURIComponent(TONG_CLIENT_ID)}&select=client_id,assistant_name,daily_sync_enabled,updated_at&limit=1`,
      { method: "GET" },
      supabase
    );
    const row = rows[0];
    if (row) {
      return {
        clientId: row.client_id,
        assistantName: normalizeAssistantName(row.assistant_name),
        dailySyncEnabled: row.daily_sync_enabled ?? true,
        updatedAt: row.updated_at ?? new Date().toISOString()
      };
    }
  }

  return readLocalState().then((state) => state.settings);
}

export async function saveClientSettings(input: { assistantName?: string; dailySyncEnabled?: boolean }): Promise<ClientOsSettings> {
  const current = await getClientSettings();
  const settings: ClientOsSettings = {
    clientId: TONG_CLIENT_ID,
    assistantName: normalizeAssistantName(input.assistantName ?? current.assistantName),
    dailySyncEnabled: input.dailySyncEnabled ?? current.dailySyncEnabled,
    updatedAt: new Date().toISOString()
  };

  const supabase = getSupabaseConfig();
  if (supabase) {
    await supabaseRequest(
      "/rest/v1/client_os_settings?on_conflict=client_id",
      {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates" },
        body: JSON.stringify([
          {
            client_id: settings.clientId,
            assistant_name: settings.assistantName,
            daily_sync_enabled: settings.dailySyncEnabled,
            updated_at: settings.updatedAt
          }
        ])
      },
      supabase
    );
    return settings;
  }

  const local = await readLocalState();
  local.settings = settings;
  await writeLocalState(local);
  return settings;
}

export async function listClientConnections(): Promise<ClientSourceConnection[]> {
  const supabase = getSupabaseConfig();
  if (supabase) {
    const rows = await supabaseRequest<Array<{
      client_id: string;
      provider: ClientConnectorId;
      provider_account_id: string | null;
      account_label: string | null;
      status: ConnectorStatus | null;
      sync_status: ConnectorSyncStatus | null;
      connected_at: string | null;
      last_sync_at: string | null;
      scope: string | null;
      expires_at: string | null;
      raw_metadata: Record<string, unknown> | null;
      access_token_encrypted: string | null;
      refresh_token_encrypted: string | null;
    }>>(
      `/rest/v1/client_source_connections?client_id=eq.${encodeURIComponent(TONG_CLIENT_ID)}&select=client_id,provider,provider_account_id,account_label,status,sync_status,connected_at,last_sync_at,scope,expires_at,raw_metadata,access_token_encrypted,refresh_token_encrypted`,
      { method: "GET" },
      supabase
    );
    return rows.map((row) => ({
      clientId: row.client_id,
      provider: row.provider,
      providerAccountId: row.provider_account_id ?? row.provider,
      accountLabel: row.account_label ?? getSourceConnector(row.provider)?.label ?? row.provider,
      status: row.status ?? "connected",
      syncStatus: row.sync_status ?? "idle",
      connectedAt: row.connected_at ?? new Date().toISOString(),
      lastSyncAt: row.last_sync_at,
      scope: row.scope,
      expiresAt: row.expires_at,
      rawMetadata: row.raw_metadata,
      accessTokenEncrypted: row.access_token_encrypted,
      refreshTokenEncrypted: row.refresh_token_encrypted
    }));
  }

  return readLocalState().then((state) => state.connections);
}

export async function upsertClientConnection(connection: ClientSourceConnection): Promise<ClientSourceConnection> {
  const normalized: ClientSourceConnection = {
    ...connection,
    clientId: TONG_CLIENT_ID,
    providerAccountId: connection.providerAccountId || connection.provider,
    accountLabel: connection.accountLabel || getSourceConnector(connection.provider)?.label || connection.provider,
    status: connection.status ?? "connected",
    syncStatus: connection.syncStatus ?? "idle",
    connectedAt: connection.connectedAt || new Date().toISOString()
  };

  const supabase = getSupabaseConfig();
  if (supabase) {
    await supabaseRequest(
      "/rest/v1/client_source_connections?on_conflict=client_id,provider",
      {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates" },
        body: JSON.stringify([
          {
            client_id: normalized.clientId,
            provider: normalized.provider,
            provider_account_id: normalized.providerAccountId,
            account_label: normalized.accountLabel,
            status: normalized.status,
            sync_status: normalized.syncStatus,
            connected_at: normalized.connectedAt,
            last_sync_at: normalized.lastSyncAt ?? null,
            scope: normalized.scope ?? null,
            expires_at: normalized.expiresAt ?? null,
            raw_metadata: normalized.rawMetadata ?? null,
            access_token_encrypted: normalized.accessTokenEncrypted ?? null,
            refresh_token_encrypted: normalized.refreshTokenEncrypted ?? null
          }
        ])
      },
      supabase
    );
    return normalized;
  }

  const state = await readLocalState();
  state.connections = [
    normalized,
    ...state.connections.filter((candidate) => candidate.clientId !== TONG_CLIENT_ID || candidate.provider !== normalized.provider)
  ];
  await writeLocalState(state);
  return normalized;
}

export async function markSourceSyncQueued(provider?: ClientConnectorId): Promise<ClientSourceConnection[]> {
  const connections = await listClientConnections();
  const selected = provider ? connections.filter((connection) => connection.provider === provider) : connections;
  const now = new Date().toISOString();
  const updated: ClientSourceConnection[] = [];
  for (const connection of selected) {
    updated.push(
      await upsertClientConnection({
        ...connection,
        syncStatus: "queued",
        lastSyncAt: now,
        rawMetadata: {
          ...(connection.rawMetadata ?? {}),
          latestRefreshRequestedAt: now
        }
      })
    );
  }
  return updated;
}

export async function syncClientSources(provider?: ClientConnectorId): Promise<SourceSyncResult> {
  const connections = await listClientConnections();
  const selected = provider ? connections.filter((connection) => connection.provider === provider) : connections;
  const result: SourceSyncResult = {
    provider,
    syncedConnections: 0,
    ingestedMemories: 0,
    uploadedFiles: [],
    errors: [],
    connections: []
  };

  for (const connection of selected) {
    const queuedAt = new Date().toISOString();
    await upsertClientConnection({
      ...connection,
      syncStatus: "syncing",
      lastSyncAt: queuedAt,
      rawMetadata: {
        ...(connection.rawMetadata ?? {}),
        latestRefreshStartedAt: queuedAt
      }
    });
    try {
      const memories = await fetchConnectionMemories(connection);
      const uploadedFileId = memories.length > 0 ? await uploadMemoriesToOpenAIVectorStore(connection, memories) : null;
      const completed = await upsertClientConnection({
        ...connection,
        syncStatus: "idle",
        lastSyncAt: new Date().toISOString(),
        rawMetadata: {
          ...(connection.rawMetadata ?? {}),
          latestRefreshStartedAt: queuedAt,
          latestRefreshCompletedAt: new Date().toISOString(),
          latestIngestedMemories: memories.length,
          latestOpenAIFileId: uploadedFileId
        }
      });
      result.syncedConnections += 1;
      result.ingestedMemories += memories.length;
      if (uploadedFileId) {
        result.uploadedFiles.push(uploadedFileId);
      }
      result.connections.push(completed);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown sync error.";
      result.errors.push({ provider: connection.provider, message });
      result.connections.push(
        await upsertClientConnection({
          ...connection,
          syncStatus: "error",
          lastSyncAt: new Date().toISOString(),
          rawMetadata: {
            ...(connection.rawMetadata ?? {}),
            latestRefreshStartedAt: queuedAt,
            latestRefreshError: message
          }
        })
      );
    }
  }

  return result;
}

export function publicConnectorStatuses(connections: ClientSourceConnection[]): PublicConnectorStatus[] {
  const byProvider = new Map(connections.map((connection) => [connection.provider, connection]));
  return CONNECTORS.map((connector) => {
    const connection = byProvider.get(connector.id);
    return {
      id: connector.id,
      label: connector.label,
      description: connector.description,
      category: connector.category,
      configured: connector.id === "files" || isConnectorConfigured(connector),
      oauth: Boolean(connector.oauthProvider),
      connected: Boolean(connection),
      accountLabel: connection?.accountLabel,
      status: connection?.status,
      syncStatus: connection?.syncStatus,
      connectedAt: connection?.connectedAt,
      lastSyncAt: connection?.lastSyncAt
    };
  });
}

export function isConnectorConfigured(connector: SourceConnectorDefinition): boolean {
  if (!connector.envPrefix) {
    return true;
  }
  return Boolean(readClientId(connector) && readClientSecret(connector));
}

export function buildConnectorAuthorizationUrl(connector: SourceConnectorDefinition, redirectUri: string, state: string): URL {
  if (!connector.authUrl || !connector.oauthProvider) {
    throw new Error(`${connector.label} does not use OAuth.`);
  }
  const clientId = readClientId(connector);
  if (!clientId) {
    throw new Error(`${connector.label} OAuth client id is not configured.`);
  }

  const url = new URL(connector.authUrl);
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("state", state);
  url.searchParams.set("scope", connector.oauthProvider === "slack" ? connector.scopes.join(",") : connector.scopes.join(" "));
  if (connector.oauthProvider === "google") {
    url.searchParams.set("access_type", "offline");
    url.searchParams.set("prompt", "consent");
  }
  return url;
}

export async function exchangeConnectorCode(connector: SourceConnectorDefinition, code: string, redirectUri: string): Promise<ClientSourceConnection> {
  if (!connector.tokenUrl || !connector.oauthProvider) {
    throw new Error(`${connector.label} cannot exchange OAuth codes.`);
  }
  const clientId = readClientId(connector);
  const clientSecret = readClientSecret(connector);
  if (!clientId || !clientSecret) {
    throw new Error(`${connector.label} OAuth credentials are not configured.`);
  }

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    code,
    redirect_uri: redirectUri,
    grant_type: "authorization_code"
  });

  const response = await fetch(connector.tokenUrl, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body
  });
  const token = (await response.json()) as TokenResponse;
  if (!response.ok || token.ok === false || token.error) {
    throw new Error(typeof token.error === "string" ? token.error : `OAuth token exchange failed for ${connector.label}.`);
  }

  const profile = await readProviderProfile(connector, token);
  const expiresAt =
    typeof token.expires_in === "number" ? new Date(Date.now() + Math.max(token.expires_in - 60, 0) * 1000).toISOString() : null;
  const accessToken = token.access_token ?? token.authed_user?.access_token;
  return {
    clientId: TONG_CLIENT_ID,
    provider: connector.id,
    providerAccountId: profile.id,
    accountLabel: profile.label,
    status: "connected",
    syncStatus: "queued",
    connectedAt: new Date().toISOString(),
    lastSyncAt: null,
    scope: token.scope ?? connector.scopes.join(" "),
    expiresAt,
    rawMetadata: { oauthProvider: connector.oauthProvider, profile },
    accessTokenEncrypted: encryptSecret(accessToken),
    refreshTokenEncrypted: encryptSecret(token.refresh_token)
  };
}

export function createConnectorState(connectorId: ClientConnectorId, returnTo = "/client/tong?settings=connected"): string {
  return signState({
    connectorId,
    nonce: randomBytes(12).toString("hex"),
    returnTo,
    createdAt: Date.now()
  });
}

export function verifyConnectorState(value: string): { connectorId: ClientConnectorId; returnTo: string } {
  const parts = value.split(".");
  if (parts.length !== 2) {
    throw new Error("Invalid connector state.");
  }
  const [encoded, signature] = parts;
  const expected = createHmac("sha256", stateSecret()).update(encoded).digest("base64url");
  if (!safeEqual(signature, expected)) {
    throw new Error("Invalid connector state signature.");
  }
  const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as {
    connectorId?: string;
    returnTo?: string;
    createdAt?: number;
  };
  if (!payload.connectorId || !isClientConnectorId(payload.connectorId) || typeof payload.createdAt !== "number") {
    throw new Error("Invalid connector state payload.");
  }
  if (Date.now() - payload.createdAt > 15 * 60 * 1000) {
    throw new Error("Connector state expired.");
  }
  return {
    connectorId: payload.connectorId,
    returnTo: payload.returnTo?.startsWith("/client/tong") ? payload.returnTo : "/client/tong?settings=connected"
  };
}

export function clientBaseUrl(request: Request): string {
  const requestUrl = new URL(request.url);
  const host = request.headers.get("x-forwarded-host") ?? requestUrl.host;
  const protocol = request.headers.get("x-forwarded-proto") ?? requestUrl.protocol.replace(":", "");
  return `${protocol}://${host}`;
}

function normalizeAssistantName(value: string | null | undefined): string {
  const trimmed = value?.trim();
  if (!trimmed) {
    return process.env.TONG_ASSISTANT_NAME ?? DEFAULT_ASSISTANT_NAME;
  }
  return trimmed.slice(0, 48);
}

function readClientId(connector: SourceConnectorDefinition): string | undefined {
  if (!connector.envPrefix) {
    return undefined;
  }
  return process.env[`${connector.envPrefix}_OAUTH_CLIENT_ID`] ?? process.env[`${connector.envPrefix}_CLIENT_ID`];
}

function readClientSecret(connector: SourceConnectorDefinition): string | undefined {
  if (!connector.envPrefix) {
    return undefined;
  }
  return process.env[`${connector.envPrefix}_OAUTH_CLIENT_SECRET`] ?? process.env[`${connector.envPrefix}_CLIENT_SECRET`];
}

async function readProviderProfile(connector: SourceConnectorDefinition, token: TokenResponse): Promise<{ id: string; label: string }> {
  const accessToken = token.access_token ?? token.authed_user?.access_token;
  if (connector.oauthProvider === "slack") {
    const id = String(token.team?.id ?? token.authed_user?.id ?? "slack");
    return { id, label: token.team?.name ? `Slack: ${token.team.name}` : "Slack workspace" };
  }
  if (connector.oauthProvider === "monday") {
    const id = String(token.account_id ?? token.user_id ?? "monday");
    return { id, label: "Monday.com workspace" };
  }
  if (!accessToken) {
    return { id: connector.id, label: `${connector.label} account` };
  }

  const endpoint =
    connector.oauthProvider === "google" ? "https://openidconnect.googleapis.com/v1/userinfo" : "https://graph.microsoft.com/v1.0/me";
  const response = await fetch(endpoint, { headers: { authorization: `Bearer ${accessToken}` } });
  if (!response.ok) {
    return { id: connector.id, label: `${connector.label} account` };
  }
  const profile = (await response.json()) as {
    sub?: string;
    id?: string;
    email?: string;
    mail?: string;
    userPrincipalName?: string;
    name?: string;
    displayName?: string;
  };
  const id = profile.sub ?? profile.id ?? connector.id;
  const label = profile.email ?? profile.mail ?? profile.userPrincipalName ?? profile.name ?? profile.displayName ?? `${connector.label} account`;
  return { id, label };
}

function encryptSecret(value: string | undefined): string | null {
  if (!value) {
    return null;
  }
  const iv = randomBytes(12);
  const key = createHash("sha256").update(process.env.CLIENT_SOURCE_SECRET ?? process.env.TONG_AUTH_SECRET ?? "local-client-source-secret").digest();
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

function decryptSecret(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  const [ivValue, tagValue, encryptedValue] = value.split(".");
  if (!ivValue || !tagValue || !encryptedValue) {
    return null;
  }
  const key = createHash("sha256").update(process.env.CLIENT_SOURCE_SECRET ?? process.env.TONG_AUTH_SECRET ?? "local-client-source-secret").digest();
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivValue, "base64url"));
  decipher.setAuthTag(Buffer.from(tagValue, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(encryptedValue, "base64url")), decipher.final()]).toString("utf8");
}

async function fetchConnectionMemories(connection: ClientSourceConnection): Promise<SourceMemory[]> {
  if (connection.provider === "files") {
    return [];
  }
  const accessToken = decryptSecret(connection.accessTokenEncrypted);
  if (!accessToken) {
    throw new Error(`${connection.provider} does not have a usable access token.`);
  }
  switch (connection.provider) {
    case "gmail":
      return fetchGmailMemories(accessToken);
    case "google-drive":
      return fetchGoogleDriveMemories(accessToken);
    case "outlook":
      return fetchOutlookMemories(accessToken);
    case "onedrive":
      return fetchOneDriveMemories(accessToken);
    case "teams":
      return fetchTeamsMemories(accessToken);
    case "slack":
      return fetchSlackMemories(accessToken);
    case "monday":
      return fetchMondayMemories(accessToken);
    default:
      return [];
  }
}

async function fetchGmailMemories(accessToken: string): Promise<SourceMemory[]> {
  const query = encodeURIComponent("newer_than:2d");
  const list = await providerJson<{ messages?: Array<{ id: string }> }>(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=20&q=${query}`,
    accessToken
  );
  const messages = list.messages ?? [];
  const memories: SourceMemory[] = [];
  for (const message of messages) {
    const detail = await providerJson<GmailMessage>(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages/${message.id}?format=full`,
      accessToken
    );
    const subject = gmailHeader(detail, "subject") || "Gmail message";
    const date = parseProviderDate(gmailHeader(detail, "date"));
    const content = extractGmailText(detail.payload) || detail.snippet || "";
    memories.push({
      id: `gmail-${detail.id}`,
      title: subject,
      sourceName: "Gmail",
      createdAt: date,
      content: [
        `From: ${gmailHeader(detail, "from")}`,
        `To: ${gmailHeader(detail, "to")}`,
        `Date: ${date}`,
        "",
        stripHtml(content)
      ].join("\n"),
      metadata: { threadId: detail.threadId }
    });
  }
  return memories;
}

async function fetchGoogleDriveMemories(accessToken: string): Promise<SourceMemory[]> {
  const modifiedAfter = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
  const q = encodeURIComponent(`trashed=false and modifiedTime > '${modifiedAfter}'`);
  const list = await providerJson<{ files?: GoogleDriveFile[] }>(
    `https://www.googleapis.com/drive/v3/files?pageSize=20&q=${q}&fields=files(id,name,mimeType,modifiedTime,webViewLink,size)`,
    accessToken
  );
  const memories: SourceMemory[] = [];
  for (const file of list.files ?? []) {
    const content = await readGoogleDriveFileText(accessToken, file);
    memories.push({
      id: `google-drive-${file.id}`,
      title: file.name,
      sourceName: "Google Drive",
      createdAt: file.modifiedTime ?? new Date().toISOString(),
      content: content || `Google Drive file: ${file.name}\nType: ${file.mimeType}\nURL: ${file.webViewLink ?? ""}`,
      url: file.webViewLink,
      metadata: { mimeType: file.mimeType, size: file.size }
    });
  }
  return memories;
}

async function fetchOutlookMemories(accessToken: string): Promise<SourceMemory[]> {
  const json = await providerJson<{ value?: MicrosoftMessage[] }>(
    "https://graph.microsoft.com/v1.0/me/messages?$top=20&$orderby=receivedDateTime%20desc&$select=id,subject,from,toRecipients,receivedDateTime,bodyPreview,body,webLink",
    accessToken
  );
  return (json.value ?? []).map((message) => ({
    id: `outlook-${message.id}`,
    title: message.subject || "Outlook message",
    sourceName: "Outlook",
    createdAt: message.receivedDateTime ?? new Date().toISOString(),
    content: [
      `From: ${message.from?.emailAddress?.name ?? ""} <${message.from?.emailAddress?.address ?? ""}>`,
      `To: ${(message.toRecipients ?? []).map((recipient) => recipient.emailAddress?.address).filter(Boolean).join(", ")}`,
      "",
      stripHtml(message.body?.content ?? message.bodyPreview ?? "")
    ].join("\n"),
    url: message.webLink
  }));
}

async function fetchOneDriveMemories(accessToken: string): Promise<SourceMemory[]> {
  const json = await providerJson<{ value?: OneDriveItem[] }>(
    "https://graph.microsoft.com/v1.0/me/drive/recent?$top=20&$select=id,name,lastModifiedDateTime,webUrl,size,file",
    accessToken
  );
  const memories: SourceMemory[] = [];
  for (const item of json.value ?? []) {
    const content = await readOneDriveItemText(accessToken, item);
    memories.push({
      id: `onedrive-${item.id}`,
      title: item.name,
      sourceName: "OneDrive",
      createdAt: item.lastModifiedDateTime ?? new Date().toISOString(),
      content: content || `OneDrive file: ${item.name}\nType: ${item.file?.mimeType ?? "unknown"}\nURL: ${item.webUrl ?? ""}`,
      url: item.webUrl,
      metadata: { mimeType: item.file?.mimeType, size: item.size }
    });
  }
  return memories;
}

async function fetchTeamsMemories(accessToken: string): Promise<SourceMemory[]> {
  const json = await providerJson<{ value?: Array<{ id: string; displayName?: string; description?: string }> }>(
    "https://graph.microsoft.com/v1.0/me/joinedTeams?$top=20",
    accessToken
  );
  return (json.value ?? []).map((team) => ({
    id: `teams-${team.id}`,
    title: team.displayName ?? "Microsoft Teams team",
    sourceName: "Microsoft Teams",
    createdAt: new Date().toISOString(),
    content: `Team: ${team.displayName ?? ""}\nDescription: ${team.description ?? ""}`
  }));
}

async function fetchSlackMemories(accessToken: string): Promise<SourceMemory[]> {
  const channels = await providerJson<{ ok?: boolean; channels?: Array<{ id: string; name?: string }> }>(
    "https://slack.com/api/conversations.list?limit=8&types=public_channel,private_channel,mpim,im",
    accessToken
  );
  const memories: SourceMemory[] = [];
  for (const channel of channels.channels ?? []) {
    const history = await providerJson<{ ok?: boolean; messages?: Array<{ ts: string; text?: string; user?: string }> }>(
      `https://slack.com/api/conversations.history?channel=${encodeURIComponent(channel.id)}&limit=20`,
      accessToken
    );
    const text = (history.messages ?? []).map((message) => `[${message.ts}] ${message.user ?? "user"}: ${message.text ?? ""}`).join("\n");
    memories.push({
      id: `slack-${channel.id}-${Date.now()}`,
      title: `Slack: ${channel.name ?? channel.id}`,
      sourceName: "Slack",
      createdAt: new Date().toISOString(),
      content: text || `Slack channel connected: ${channel.name ?? channel.id}`,
      metadata: { channelId: channel.id }
    });
  }
  return memories;
}

async function fetchMondayMemories(accessToken: string): Promise<SourceMemory[]> {
  const response = await fetch("https://api.monday.com/v2", {
    method: "POST",
    headers: {
      authorization: accessToken,
      "content-type": "application/json"
    },
    body: JSON.stringify({
      query: "{ boards(limit: 10) { id name description updated_at items_page(limit: 10) { items { id name updated_at } } } }"
    })
  });
  const json = (await response.json()) as {
    data?: {
      boards?: Array<{
        id: string;
        name: string;
        description?: string;
        updated_at?: string;
        items_page?: { items?: Array<{ id: string; name: string; updated_at?: string }> };
      }>;
    };
    errors?: unknown;
  };
  if (!response.ok || json.errors) {
    throw new Error(`Monday.com sync failed: ${JSON.stringify(json.errors ?? {}).slice(0, 300)}`);
  }
  return (json.data?.boards ?? []).map((board) => ({
    id: `monday-${board.id}`,
    title: `Monday board: ${board.name}`,
    sourceName: "Monday.com",
    createdAt: board.updated_at ?? new Date().toISOString(),
    content: [
      `Board: ${board.name}`,
      board.description ?? "",
      "",
      ...(board.items_page?.items ?? []).map((item) => `Item: ${item.name} (${item.updated_at ?? "updated"})`)
    ].join("\n"),
    metadata: { boardId: board.id }
  }));
}

async function uploadMemoriesToOpenAIVectorStore(connection: ClientSourceConnection, memories: SourceMemory[]): Promise<string> {
  const apiKey = process.env.OPENAI_API_KEY;
  const vectorStoreId = process.env.OPENAI_VECTOR_STORE_ID;
  if (!apiKey || !vectorStoreId) {
    throw new Error("OPENAI_API_KEY and OPENAI_VECTOR_STORE_ID are required for source ingestion.");
  }
  const body = memories.map((memory) => formatSourceMemory(connection, memory)).join("\n");
  const form = new FormData();
  form.set("purpose", "assistants");
  form.set("file", new Blob([body], { type: "text/plain" }), `tong-${connection.provider}-${Date.now()}.txt`);
  const uploadResponse = await fetch("https://api.openai.com/v1/files", {
    method: "POST",
    headers: { authorization: `Bearer ${apiKey}` },
    body: form
  });
  const uploadJson = (await uploadResponse.json()) as { id?: string; error?: unknown };
  if (!uploadResponse.ok || !uploadJson.id) {
    throw new Error(`OpenAI file upload failed: ${JSON.stringify(uploadJson.error ?? uploadJson).slice(0, 400)}`);
  }
  const attachResponse = await fetch(`https://api.openai.com/v1/vector_stores/${vectorStoreId}/files`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json"
    },
    body: JSON.stringify({ file_id: uploadJson.id })
  });
  const attachJson = (await attachResponse.json()) as { error?: unknown };
  if (!attachResponse.ok) {
    throw new Error(`OpenAI vector store attach failed: ${JSON.stringify(attachJson.error ?? attachJson).slice(0, 400)}`);
  }
  return uploadJson.id;
}

function formatSourceMemory(connection: ClientSourceConnection, memory: SourceMemory): string {
  return [
    `Memory-ID: live-${connection.provider}-${memory.id}`,
    `Subject: ${memory.title}`,
    `Date: ${memory.createdAt}`,
    `Source: ${memory.sourceName}`,
    `Connected account: ${connection.accountLabel}`,
    `URL: ${memory.url ?? ""}`,
    "",
    memory.content,
    "",
    "--- END MEMORY ---",
    ""
  ].join("\n");
}

async function providerJson<T>(url: string, accessToken: string): Promise<T> {
  const response = await fetch(url, {
    headers: { authorization: `Bearer ${accessToken}` },
    cache: "no-store"
  });
  const json = (await response.json()) as T & { error?: unknown; ok?: boolean };
  if (!response.ok || json.ok === false) {
    throw new Error(`Provider request failed: ${response.status} ${JSON.stringify(json.error ?? json).slice(0, 300)}`);
  }
  return json;
}

async function readGoogleDriveFileText(accessToken: string, file: GoogleDriveFile): Promise<string> {
  if (file.mimeType === "application/vnd.google-apps.document") {
    return providerText(`https://www.googleapis.com/drive/v3/files/${file.id}/export?mimeType=text/plain`, accessToken);
  }
  if (file.mimeType?.startsWith("text/") || file.mimeType === "application/json") {
    return providerText(`https://www.googleapis.com/drive/v3/files/${file.id}?alt=media`, accessToken);
  }
  return "";
}

async function readOneDriveItemText(accessToken: string, item: OneDriveItem): Promise<string> {
  const mimeType = item.file?.mimeType ?? "";
  if ((!mimeType.startsWith("text/") && mimeType !== "application/json") || (item.size ?? 0) > 1_000_000) {
    return "";
  }
  return providerText(`https://graph.microsoft.com/v1.0/me/drive/items/${item.id}/content`, accessToken);
}

async function providerText(url: string, accessToken: string): Promise<string> {
  const response = await fetch(url, {
    headers: { authorization: `Bearer ${accessToken}` },
    cache: "no-store"
  });
  if (!response.ok) {
    return "";
  }
  return (await response.text()).slice(0, 120_000);
}

function gmailHeader(message: GmailMessage, name: string): string {
  const header = message.payload?.headers?.find((candidate) => candidate.name.toLowerCase() === name.toLowerCase());
  return header?.value ?? "";
}

function extractGmailText(part?: GmailPart): string {
  if (!part) {
    return "";
  }
  if (part.mimeType === "text/plain" && part.body?.data) {
    return decodeBase64Url(part.body.data);
  }
  const nested = (part.parts ?? []).map(extractGmailText).filter(Boolean);
  if (nested.length > 0) {
    return nested.join("\n");
  }
  if (part.body?.data) {
    return stripHtml(decodeBase64Url(part.body.data));
  }
  return "";
}

function decodeBase64Url(value: string): string {
  return Buffer.from(value.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
}

function stripHtml(value: string): string {
  return value
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseProviderDate(value: string | undefined): string {
  const timestamp = value ? Date.parse(value) : NaN;
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : new Date().toISOString();
}

interface GmailMessage {
  id: string;
  threadId?: string;
  snippet?: string;
  payload?: GmailPart;
}

interface GmailPart {
  mimeType?: string;
  headers?: Array<{ name: string; value: string }>;
  body?: { data?: string };
  parts?: GmailPart[];
}

interface GoogleDriveFile {
  id: string;
  name: string;
  mimeType?: string;
  modifiedTime?: string;
  webViewLink?: string;
  size?: string;
}

interface MicrosoftEmailAddress {
  emailAddress?: { name?: string; address?: string };
}

interface MicrosoftMessage {
  id: string;
  subject?: string;
  receivedDateTime?: string;
  from?: MicrosoftEmailAddress;
  toRecipients?: MicrosoftEmailAddress[];
  bodyPreview?: string;
  body?: { content?: string };
  webLink?: string;
}

interface OneDriveItem {
  id: string;
  name: string;
  lastModifiedDateTime?: string;
  webUrl?: string;
  size?: number;
  file?: { mimeType?: string };
}

function signState(payload: Record<string, unknown>): string {
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac("sha256", stateSecret()).update(encoded).digest("base64url");
  return `${encoded}.${signature}`;
}

function stateSecret(): string {
  return process.env.CLIENT_CONNECTOR_STATE_SECRET ?? process.env.TONG_AUTH_SECRET ?? process.env.TONG_CLIENT_PASSWORD ?? "local-connector-state-secret";
}

function safeEqual(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

async function readLocalState(): Promise<LocalClientState> {
  localState ??= {
    settings: {
      clientId: TONG_CLIENT_ID,
      assistantName: process.env.TONG_ASSISTANT_NAME ?? DEFAULT_ASSISTANT_NAME,
      dailySyncEnabled: true,
      updatedAt: new Date().toISOString()
    },
    connections: []
  };
  return localState;
}

async function writeLocalState(state: LocalClientState): Promise<void> {
  localState = state;
}

function getSupabaseConfig(): { url: string; key: string } | null {
  const url = process.env.CLIENT_SETTINGS_SUPABASE_URL ?? process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.CLIENT_SETTINGS_SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? { url: url.replace(/\/$/, ""), key } : null;
}

async function supabaseRequest<T>(path: string, init: RequestInit, config: { url: string; key: string }): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("apikey", config.key);
  headers.set("authorization", `Bearer ${config.key}`);
  headers.set("content-type", headers.get("content-type") ?? "application/json");
  const response = await fetch(`${config.url}${path}`, { ...init, headers, cache: "no-store" });
  if (!response.ok) {
    const message = await response.text();
    throw new Error(`Supabase request failed: ${response.status} ${message.slice(0, 300)}`);
  }
  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}
