  import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

  export const DEFAULT_CLIENT_ID = "client";
  export const TONG_CLIENT_ID = "tong";
  export const DEFAULT_ASSISTANT_NAME = "BrainHQ";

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
    id?: string;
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
    resourceSelectionMode?: "all" | "selected";
    selectedResourceIds?: string[];
    resourceSnapshot?: ConnectorResource[];
    rawMetadata?: Record<string, unknown> | null;
    accessTokenEncrypted?: string | null;
    refreshTokenEncrypted?: string | null;
  }

  export interface ConnectorResource {
    id: string;
    label: string;
    type: "all" | "folder" | "label" | "channel" | "team" | "board" | "file";
    description?: string;
    parentId?: string;
    count?: number;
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
    connectedCount: number;
    accountLabel?: string;
    status?: ConnectorStatus;
    syncStatus?: ConnectorSyncStatus;
    connectedAt?: string;
    lastSyncAt?: string | null;
    selectionMode?: "all" | "selected";
    selectedResourceCount?: number;
    accounts: Array<{
      id: string;
      provider: ClientConnectorId;
      accountLabel: string;
      status: ConnectorStatus;
      syncStatus: ConnectorSyncStatus;
      connectedAt: string;
      lastSyncAt?: string | null;
      selectionMode: "all" | "selected";
      selectedResourceCount: number;
    }>;
  }

  export interface SourceSyncResult {
    provider?: ClientConnectorId;
    syncedConnections: number;
    ingestedMemories: number;
    uploadedFiles: string[];
    errors: Array<{ provider: ClientConnectorId; message: string }>;
    connections: ClientSourceConnection[];
  }

  export interface ClientSourceOverview {
    clientId: string;
    assistantName: string;
    dailySyncEnabled: boolean;
    generatedAt: string;
    connectors: PublicConnectorStatus[];
    connections: Array<{
      id?: string;
      provider: ClientConnectorId;
      label: string;
      accountLabel: string;
      status: ConnectorStatus;
      syncStatus: ConnectorSyncStatus;
      connectedAt: string;
      lastSyncAt?: string | null;
      selectionMode: "all" | "selected";
      selectedResourceCount: number;
      selectedResources: ConnectorResource[];
      latestRefreshStartedAt?: string;
      latestRefreshCompletedAt?: string;
      latestRefreshError?: string;
      latestIngestedMemories?: number;
      latestOpenAIFileId?: string;
    }>;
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
      description: "Upload archives, documents, notes, and images directly into the training queue.",
      category: "files",
      scopes: []
    }
  ];

  let localState: LocalClientState | null = null;
  let runtimeOpenAIApiKey: string | null = null;

  export function getClientId(): string {
    return safeSegment(process.env.BRAINHQ_CLIENT_ID ?? process.env.NEXT_PUBLIC_BRAINHQ_CLIENT_ID ?? inferClientIdFromVercelHost() ?? DEFAULT_CLIENT_ID);
  }

const GOOGLE_DRIVE_RESOURCE_PAGE_SIZE = 1000;
const GOOGLE_DRIVE_SYNC_PAGE_SIZE = 100;
const GOOGLE_DRIVE_SYNC_MEMORY_LIMIT = 250;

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

  export function getAssistantFallbackName(): string {
    if (process.env.BRAINHQ_ASSISTANT_NAME ?? process.env.NEXT_PUBLIC_BRAINHQ_ASSISTANT_NAME ?? process.env.TONG_ASSISTANT_NAME) {
      return process.env.BRAINHQ_ASSISTANT_NAME ?? process.env.NEXT_PUBLIC_BRAINHQ_ASSISTANT_NAME ?? process.env.TONG_ASSISTANT_NAME ?? DEFAULT_ASSISTANT_NAME;
    }
    const clientId = getClientId();
    if (clientId === TONG_CLIENT_ID) {
      return "Tony G";
    }
    const firstName = titleFromSegment(clientId).split(/\s+/)[0];
    return firstName && firstName !== "Client" ? `${firstName} Brain` : DEFAULT_ASSISTANT_NAME;
  }

  export function getClientPath(): string {
    return process.env.BRAINHQ_CLIENT_PATH ?? "/";
  }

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
    const clientId = getClientId();
    const supabase = getSupabaseConfig();
    if (supabase) {
      const rows = await supabaseRequest<Array<{
        client_id: string;
        assistant_name: string | null;
        daily_sync_enabled: boolean | null;
        updated_at: string | null;
      }>>(
        `/rest/v1/client_os_settings?client_id=eq.${encodeURIComponent(clientId)}&select=client_id,assistant_name,daily_sync_enabled,updated_at&limit=1`,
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
    const clientId = getClientId();
    const settings: ClientOsSettings = {
      clientId,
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
    const clientId = getClientId();
    const supabase = getSupabaseConfig();
    if (supabase) {
      type ClientSourceConnectionRow = {
        id: string;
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
        resource_selection_mode: "all" | "selected" | null;
        selected_resource_ids: string[] | null;
        resource_snapshot: ConnectorResource[] | null;
        raw_metadata: Record<string, unknown> | null;
        access_token_encrypted: string | null;
        refresh_token_encrypted: string | null;
      };
      let rows: ClientSourceConnectionRow[];
      try {
        rows = await supabaseRequest<ClientSourceConnectionRow[]>(
          `/rest/v1/client_source_connections?client_id=eq.${encodeURIComponent(clientId)}&select=id,client_id,provider,provider_account_id,account_label,status,sync_status,connected_at,last_sync_at,scope,expires_at,resource_selection_mode,selected_resource_ids,resource_snapshot,raw_metadata,access_token_encrypted,refresh_token_encrypted&order=connected_at.asc`,
          { method: "GET" },
          supabase
        );
      } catch (error) {
        const message = error instanceof Error ? error.message : "";
        if (!message.includes("resource_selection_mode") && !message.includes("selected_resource_ids") && !message.includes("resource_snapshot")) {
          throw error;
        }
        rows = await supabaseRequest<ClientSourceConnectionRow[]>(
          `/rest/v1/client_source_connections?client_id=eq.${encodeURIComponent(clientId)}&select=id,client_id,provider,provider_account_id,account_label,status,sync_status,connected_at,last_sync_at,scope,expires_at,raw_metadata,access_token_encrypted,refresh_token_encrypted&order=connected_at.asc`,
          { method: "GET" },
          supabase
        );
      }
      return rows.map((row) => ({
        id: row.id,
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
        resourceSelectionMode: row.resource_selection_mode ?? "all",
        selectedResourceIds: row.selected_resource_ids ?? [],
        resourceSnapshot: row.resource_snapshot ?? [],
        rawMetadata: row.raw_metadata,
        accessTokenEncrypted: row.access_token_encrypted,
        refreshTokenEncrypted: row.refresh_token_encrypted
      }));
    }

    return readLocalState().then((state) => state.connections);
  }

  export async function upsertClientConnection(connection: ClientSourceConnection): Promise<ClientSourceConnection> {
    const clientId = getClientId();
    const normalized: ClientSourceConnection = {
      ...connection,
      clientId,
      providerAccountId: connection.providerAccountId || connection.provider,
      accountLabel: connection.accountLabel || getSourceConnector(connection.provider)?.label || connection.provider,
      status: connection.status ?? "connected",
      syncStatus: connection.syncStatus ?? "idle",
      connectedAt: connection.connectedAt || new Date().toISOString(),
      resourceSelectionMode: connection.resourceSelectionMode ?? "all",
      selectedResourceIds: connection.selectedResourceIds ?? [],
      resourceSnapshot: connection.resourceSnapshot ?? []
    };

    const supabase = getSupabaseConfig();
    if (supabase) {
      const row: Record<string, unknown> = {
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
        resource_selection_mode: normalized.resourceSelectionMode ?? "all",
        selected_resource_ids: normalized.selectedResourceIds ?? [],
        resource_snapshot: normalized.resourceSnapshot ?? [],
        raw_metadata: normalized.rawMetadata ?? null,
        access_token_encrypted: normalized.accessTokenEncrypted ?? null,
        refresh_token_encrypted: normalized.refreshTokenEncrypted ?? null
      };
      if (normalized.id) {
        row.id = normalized.id;
      }
      try {
        const saved = await upsertConnectionRow(row, supabase, "client_id,provider,provider_account_id");
        return { ...normalized, id: saved.id ?? normalized.id };
      } catch (error) {
        const message = error instanceof Error ? error.message : "";
        const missingResourceColumns =
          message.includes("resource_selection_mode") || message.includes("selected_resource_ids") || message.includes("resource_snapshot");
        const missingAccountConstraint = message.includes("no unique or exclusion constraint") || message.includes("client_source_connections_account_unique_idx");
        if (!missingResourceColumns && !missingAccountConstraint) {
          throw error;
        }
        const legacyRow = missingResourceColumns
          ? Object.fromEntries(Object.entries(row).filter(([key]) => !["resource_selection_mode", "selected_resource_ids", "resource_snapshot"].includes(key)))
          : row;
        const saved = await upsertConnectionRow(legacyRow, supabase, missingAccountConstraint ? "client_id,provider" : "client_id,provider,provider_account_id");
        return { ...normalized, id: saved.id ?? normalized.id };
      }
    }

    const state = await readLocalState();
    const connectionId = normalized.id ?? `${normalized.provider}:${normalized.providerAccountId}`;
    state.connections = [
      { ...normalized, id: connectionId },
      ...state.connections.filter(
        (candidate) =>
          candidate.clientId !== clientId ||
          candidate.provider !== normalized.provider ||
          candidate.providerAccountId !== normalized.providerAccountId
      )
    ];
    await writeLocalState(state);
    return { ...normalized, id: connectionId };
  }

  export async function markSourceSyncQueued(provider?: ClientConnectorId, connectionId?: string): Promise<ClientSourceConnection[]> {
    const connections = await listClientConnections();
    const selected = selectConnections(connections, provider, connectionId);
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

  export async function syncClientSources(provider?: ClientConnectorId, connectionId?: string): Promise<SourceSyncResult> {
    const connections = await listClientConnections();
    const selected = selectConnections(connections, provider, connectionId);
    const result: SourceSyncResult = {
      provider,
      syncedConnections: 0,
      ingestedMemories: 0,
      uploadedFiles: [],
      errors: [],
      connections: []
    };
    if (!provider) {
      const settings = await getClientSettings();
      if (!settings.dailySyncEnabled) {
        return {
          ...result,
          connections: selected
        };
      }
    }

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

  export async function listConnectorResources(provider: ClientConnectorId, connectionId?: string): Promise<ConnectorResource[]> {
    const connection = selectConnections(await listClientConnections(), provider, connectionId)[0];
    if (!connection) {
      throw new Error("Connect this source before choosing data.");
    }
    if (provider === "files") {
      return [
        {
          id: "managed-upload",
          label: "Managed file intake",
          type: "all",
          description: "Send new files to Misty for verified ingestion and memory updates."
        }
      ];
    }
    return withProviderAccessToken(connection, async (accessToken) => {
      switch (provider) {
        case "gmail":
          return listGmailResources(accessToken);
        case "google-drive":
          return listGoogleDriveResources(accessToken);
        case "outlook":
          return listOutlookResources(accessToken);
        case "onedrive":
          return listOneDriveResources(accessToken);
        case "teams":
          return listTeamsResources(accessToken);
        case "slack":
          return listSlackResources(accessToken);
        case "monday":
          return listMondayResources(accessToken);
        default:
          return [];
      }
    });
  }

  export async function saveConnectorSelection(
    provider: ClientConnectorId,
    input: { connectionId?: string; mode?: "all" | "selected"; resourceIds?: string[]; resourceSnapshot?: ConnectorResource[] }
  ): Promise<ClientSourceConnection> {
    const connection = selectConnections(await listClientConnections(), provider, input.connectionId)[0];
    if (!connection) {
      throw new Error("Connect this source before choosing data.");
    }
    const mode = input.mode === "selected" ? "selected" : "all";
    const resourceIds =
      mode === "selected" ? Array.from(new Set((input.resourceIds ?? []).filter((id) => id && id !== "all"))).slice(0, 200) : [];
    const snapshot = (input.resourceSnapshot ?? []).filter((resource) => resourceIds.includes(resource.id)).slice(0, 200);
    return upsertClientConnection({
      ...connection,
      resourceSelectionMode: mode,
      selectedResourceIds: resourceIds,
      resourceSnapshot: snapshot,
      rawMetadata: {
        ...(connection.rawMetadata ?? {}),
        latestResourceSelectionAt: new Date().toISOString()
      }
    });
  }

  export function publicConnectorStatuses(connections: ClientSourceConnection[]): PublicConnectorStatus[] {
    const byProvider = new Map<ClientConnectorId, ClientSourceConnection[]>();
    for (const connection of connections) {
      byProvider.set(connection.provider, [...(byProvider.get(connection.provider) ?? []), connection]);
    }
    return CONNECTORS.map((connector) => {
      const accounts = byProvider.get(connector.id) ?? [];
      const primary = accounts[0];
      return {
        id: connector.id,
        label: connector.label,
        description: connector.description,
        category: connector.category,
        configured: connector.id === "files" || isConnectorConfigured(connector),
        oauth: Boolean(connector.oauthProvider),
        connected: accounts.length > 0,
        connectedCount: accounts.length,
        accountLabel: accounts.length > 1 ? `${accounts.length} accounts connected` : primary?.accountLabel,
        status: primary?.status,
        syncStatus: accounts.some((account) => account.syncStatus === "syncing")
          ? "syncing"
          : accounts.some((account) => account.syncStatus === "queued")
            ? "queued"
            : accounts.some((account) => account.syncStatus === "error")
              ? "error"
              : primary?.syncStatus,
        connectedAt: primary?.connectedAt,
        lastSyncAt: newestDate(accounts.map((account) => account.lastSyncAt).filter(Boolean) as string[]),
        selectionMode: accounts.some((account) => account.resourceSelectionMode === "selected") ? "selected" : "all",
        selectedResourceCount: accounts.reduce((sum, account) => sum + (account.selectedResourceIds?.length ?? 0), 0),
        accounts: accounts.map((account) => ({
          id: connectionPublicId(account),
          provider: account.provider,
          accountLabel: account.accountLabel,
          status: account.status,
          syncStatus: account.syncStatus,
          connectedAt: account.connectedAt,
          lastSyncAt: account.lastSyncAt,
          selectionMode: account.resourceSelectionMode ?? "all",
          selectedResourceCount: account.selectedResourceIds?.length ?? 0
        }))
      };
    });
  }

  function selectConnections(connections: ClientSourceConnection[], provider?: ClientConnectorId, connectionId?: string): ClientSourceConnection[] {
    return connections.filter((connection) => {
      if (provider && connection.provider !== provider) {
        return false;
      }
      if (!connectionId) {
        return true;
      }
      return connectionPublicId(connection) === connectionId;
    });
  }

  function connectionPublicId(connection: ClientSourceConnection): string {
    return connection.id ?? `${connection.provider}:${connection.providerAccountId}`;
  }

  function newestDate(values: string[]): string | null {
    if (values.length === 0) {
      return null;
    }
    return values.reduce((latest, value) => (new Date(value).getTime() > new Date(latest).getTime() ? value : latest), values[0]);
  }

  export async function getClientSourceOverview(): Promise<ClientSourceOverview> {
    const [settings, connections] = await Promise.all([getClientSettings(), listClientConnections()]);
    const connectorLabels = new Map(CONNECTORS.map((connector) => [connector.id, connector.label]));
    return {
      clientId: settings.clientId,
      assistantName: settings.assistantName,
      dailySyncEnabled: settings.dailySyncEnabled,
      generatedAt: new Date().toISOString(),
      connectors: publicConnectorStatuses(connections),
      connections: connections.map((connection) => ({
        id: connection.id,
        provider: connection.provider,
        label: connectorLabels.get(connection.provider) ?? connection.provider,
        accountLabel: connection.accountLabel,
        status: connection.status,
        syncStatus: connection.syncStatus,
        connectedAt: connection.connectedAt,
        lastSyncAt: connection.lastSyncAt,
        selectionMode: connection.resourceSelectionMode ?? "all",
        selectedResourceCount: connection.selectedResourceIds?.length ?? 0,
        selectedResources: connection.resourceSnapshot ?? [],
        ...publicRefreshMetadata(connection.rawMetadata)
      }))
    };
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
    const existingConnection = (await listClientConnections()).find(
      (connection) => connection.provider === connector.id && connection.providerAccountId === profile.id
    );
    return {
      clientId: getClientId(),
      provider: connector.id,
      providerAccountId: profile.id,
      accountLabel: profile.label,
      status: "connected",
      syncStatus: "queued",
      connectedAt: new Date().toISOString(),
      lastSyncAt: null,
      scope: token.scope ?? connector.scopes.join(" "),
      expiresAt,
      resourceSelectionMode: "all",
      selectedResourceIds: [],
      resourceSnapshot: [],
      rawMetadata: { oauthProvider: connector.oauthProvider, profile },
      accessTokenEncrypted: encryptSecret(accessToken),
      refreshTokenEncrypted: token.refresh_token ? encryptSecret(token.refresh_token) : (existingConnection?.refreshTokenEncrypted ?? null)
    };
  }

  export function createConnectorState(
    connectorId: ClientConnectorId,
    returnTo = `${getClientPath()}?settings=connected`,
    clientCallbackBaseUrl?: string
  ): string {
    return signState({
      connectorId,
      nonce: randomBytes(12).toString("hex"),
      returnTo,
      clientCallbackBaseUrl: normalizeOptionalHttpsBaseUrl(clientCallbackBaseUrl),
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
      returnTo: payload.returnTo?.startsWith(getClientPath()) ? payload.returnTo : `${getClientPath()}?settings=connected`
    };
  }

  export function clientBaseUrl(request: Request): string {
    const requestUrl = new URL(request.url);
    const host = request.headers.get("x-forwarded-host") ?? requestUrl.host;
    const protocol = request.headers.get("x-forwarded-proto") ?? requestUrl.protocol.replace(":", "");
    return `${protocol}://${host}`;
  }

  export function clientOAuthRedirectUri(connectorId: ClientConnectorId): string {
    return `${clientOAuthBaseUrl()}/api/client/connectors/${connectorId}/callback`;
  }

  export function resolveConnectorRedirectUri(request: Request, connectorId: ClientConnectorId, override: string | null): string {
    const canonical = clientOAuthRedirectUri(connectorId);
    if (override && normalizeUrl(override) === canonical) {
      return canonical;
    }
    return `${clientBaseUrl(request)}/api/client/connectors/${connectorId}/callback`;
  }

  function clientOAuthBaseUrl(): string {
    return normalizeBaseUrl(
      firstEnv("CLIENT_OAUTH_BASE_URL", "BRAINHQ_PARENT_APP_URL", "NEXT_PUBLIC_BRAINHQ_PARENT_APP_URL", "BRAINHQ_APP_URL", "NEXT_PUBLIC_APP_URL") ??
        "https://brainhq.zip"
    );
  }

  function normalizeOptionalHttpsBaseUrl(value: string | undefined): string | undefined {
    if (!value) {
      return undefined;
    }
    return normalizeBaseUrl(value);
  }

  function normalizeBaseUrl(value: string): string {
    const trimmed = value.trim().replace(/\/+$/, "");
    const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    return normalizeUrl(withProtocol);
  }

  function normalizeUrl(value: string): string {
    const url = new URL(value);
    return `${url.protocol}//${url.host}${url.pathname.replace(/\/+$/, "")}${url.search}`;
  }

  function normalizeAssistantName(value: string | null | undefined): string {
    const trimmed = value?.trim();
    if (!trimmed) {
      return getAssistantFallbackName();
    }
    return trimmed.slice(0, 48);
  }

  function readClientId(connector: SourceConnectorDefinition): string | undefined {
    if (!connector.envPrefix) {
      return undefined;
    }
    for (const prefix of connectorEnvPrefixes(connector)) {
      const value = firstEnv(
        `${prefix}_OAUTH_CLIENT_ID`,
        `${prefix}_CLIENT_ID`,
        `${prefix}_APP_ID`,
        `NEXT_PUBLIC_${prefix}_OAUTH_CLIENT_ID`,
        `NEXT_PUBLIC_${prefix}_CLIENT_ID`,
        `NEXT_PUBLIC_${prefix}_APP_ID`
      );
      if (value) {
        return value;
      }
    }
    return undefined;
  }

  function readClientSecret(connector: SourceConnectorDefinition): string | undefined {
    if (!connector.envPrefix) {
      return undefined;
    }
    for (const prefix of connectorEnvPrefixes(connector)) {
      const value = firstEnv(
        `${prefix}_OAUTH_CLIENT_SECRET`,
        `${prefix}_CLIENT_SECRET`,
        `${prefix}_APP_SECRET`,
        `NEXT_PUBLIC_${prefix}_OAUTH_CLIENT_SECRET`,
        `NEXT_PUBLIC_${prefix}_CLIENT_SECRET`,
        `NEXT_PUBLIC_${prefix}_APP_SECRET`
      );
      if (value) {
        return value;
      }
    }
    return undefined;
  }

  function connectorEnvPrefixes(connector: SourceConnectorDefinition): string[] {
    if (!connector.envPrefix) {
      return [];
    }
    if (connector.envPrefix === "MICROSOFT") {
      return ["MICROSOFT", "AZURE", "MS"];
    }
    return [connector.envPrefix];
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

  async function withProviderAccessToken<T>(
    connection: ClientSourceConnection,
    action: (accessToken: string, connection: ClientSourceConnection) => Promise<T>
  ): Promise<T> {
    let active = await ensureFreshProviderAccessToken(connection);
    try {
      return await action(active.accessToken, active.connection);
    } catch (error) {
      if (!isInvalidProviderCredentialError(error) || !canRefreshProviderToken(active.connection)) {
        throw error;
      }
      active = await refreshProviderAccessToken(active.connection);
      return action(active.accessToken, active.connection);
    }
  }

  async function ensureFreshProviderAccessToken(
    connection: ClientSourceConnection
  ): Promise<{ accessToken: string; connection: ClientSourceConnection }> {
    const accessToken = decryptSecret(connection.accessTokenEncrypted);
    if (!accessToken) {
      throw new Error(`${connection.provider} does not have a usable access token.`);
    }
    const expiresAt = connection.expiresAt ? new Date(connection.expiresAt).getTime() : null;
    if (expiresAt && expiresAt <= Date.now() + 2 * 60 * 1000 && canRefreshProviderToken(connection)) {
      return refreshProviderAccessToken(connection);
    }
    return { accessToken, connection };
  }

  function canRefreshProviderToken(connection: ClientSourceConnection): boolean {
    const connector = getSourceConnector(connection.provider);
    return Boolean(connector?.tokenUrl && connector.oauthProvider !== "slack" && connector.oauthProvider !== "monday" && connection.refreshTokenEncrypted);
  }

  async function refreshProviderAccessToken(
    connection: ClientSourceConnection
  ): Promise<{ accessToken: string; connection: ClientSourceConnection }> {
    const connector = getSourceConnector(connection.provider);
    const refreshToken = decryptSecret(connection.refreshTokenEncrypted);
    const clientId = connector ? readClientId(connector) : undefined;
    const clientSecret = connector ? readClientSecret(connector) : undefined;
    if (!connector?.tokenUrl || !refreshToken || !clientId || !clientSecret) {
      throw new Error(`${connection.provider} needs to be reconnected before it can sync again.`);
    }

    const response = await fetch(connector.tokenUrl, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: "refresh_token"
      })
    });
    const token = (await response.json().catch(() => ({}))) as TokenResponse;
    const accessToken = token.access_token ?? token.authed_user?.access_token;
    if (!response.ok || token.ok === false || token.error || !accessToken) {
      throw new Error(`${connection.provider} needs to be reconnected. Token refresh failed.`);
    }

    const refreshedAt = new Date().toISOString();
    const expiresAt =
      typeof token.expires_in === "number" ? new Date(Date.now() + Math.max(token.expires_in - 60, 0) * 1000).toISOString() : connection.expiresAt;
    const refreshed = await upsertClientConnection({
      ...connection,
      accessTokenEncrypted: encryptSecret(accessToken),
      refreshTokenEncrypted: token.refresh_token ? encryptSecret(token.refresh_token) : connection.refreshTokenEncrypted,
      expiresAt,
      rawMetadata: {
        ...(connection.rawMetadata ?? {}),
        latestTokenRefreshAt: refreshedAt
      }
    });
    return { accessToken, connection: refreshed };
  }

  function isInvalidProviderCredentialError(error: unknown): boolean {
    const message = error instanceof Error ? error.message : String(error);
    return (
      message.includes("Provider request failed: 401") ||
      message.includes("Invalid Credentials") ||
      message.includes("invalid authentication credentials") ||
      message.includes("invalid_grant")
    );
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

  function allResource(label: string, description: string): ConnectorResource {
    return { id: "all", label, type: "all", description };
  }

  async function listGmailResources(accessToken: string): Promise<ConnectorResource[]> {
    const [json, recent] = await Promise.all([
      providerJson<{
        labels?: Array<{ id: string; name?: string; type?: string; messagesTotal?: number }>;
      }>("https://gmail.googleapis.com/gmail/v1/users/me/labels", accessToken),
      providerJson<{ messages?: Array<{ id: string; threadId?: string }> }>(
        "https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=30",
        accessToken
      ).catch(() => ({ messages: [] }))
    ]);
    const labels = (json.labels ?? [])
      .filter((label) => label.id && label.id !== "CHAT")
      .map((label) => ({
        id: label.id,
        label: label.name ?? label.id,
        type: "label" as const,
        description: label.type === "system" ? "Gmail system label" : "Custom Gmail label",
        count: label.messagesTotal
      }));
    const recentThreads = await Promise.all(
      (recent.messages ?? []).slice(0, 18).map(async (message) => {
        const detail = await providerJson<GmailMessage>(
          `https://gmail.googleapis.com/gmail/v1/users/me/messages/${message.id}?format=metadata&metadataHeaders=Subject&metadataHeaders=Date&metadataHeaders=From`,
          accessToken
        ).catch(() => null);
        const subject = detail ? gmailHeader(detail, "subject") : "";
        const from = detail ? gmailHeader(detail, "from") : "";
        return {
          id: `thread:${message.threadId ?? message.id}`,
          label: subject || detail?.snippet || "Recent Gmail thread",
          type: "file" as const,
          description: from ? `Gmail thread from ${from}` : "Recent Gmail thread"
        };
      })
    );
    return [allResource("All Gmail", "All readable Gmail messages and labels."), ...labels, ...recentThreads];
  }

  async function listGoogleDriveResources(accessToken: string): Promise<ConnectorResource[]> {
    const q = encodeURIComponent("trashed=false");
    const json = await providerJson<{ files?: GoogleDriveFile[] }>(
      `https://www.googleapis.com/drive/v3/files?pageSize=100&q=${q}&orderBy=folder,name&fields=files(id,name,mimeType,modifiedTime,webViewLink,size,parents)`,
      accessToken
    );
    const resources = (json.files ?? []).map((file) => ({
      id: file.id,
      label: file.name,
      type: isGoogleDriveFolder(file) ? ("folder" as const) : ("file" as const),
      description: isGoogleDriveFolder(file) ? "Google Drive folder" : driveMimeLabel(file.mimeType),
      parentId: file.parents?.[0],
      count: file.size ? Number(file.size) : undefined
    }));
    return [allResource("All Google Drive", "All recent readable Drive files."), ...resources];
  }

  async function listOutlookResources(accessToken: string): Promise<ConnectorResource[]> {
    const json = await providerJson<{
      value?: Array<{ id: string; displayName?: string; totalItemCount?: number; parentFolderId?: string }>;
    }>(
      "https://graph.microsoft.com/v1.0/me/mailFolders?$top=100&$select=id,displayName,totalItemCount,parentFolderId",
      accessToken
    );
    const folders = (json.value ?? []).map((folder) => ({
      id: folder.id,
      label: folder.displayName ?? folder.id,
      type: "folder" as const,
      description: "Outlook mail folder",
      parentId: folder.parentFolderId,
      count: folder.totalItemCount
    }));
    return [allResource("All Outlook", "All recent readable Outlook mail."), ...folders];
  }

  async function listOneDriveResources(accessToken: string): Promise<ConnectorResource[]> {
    const json = await providerJson<{ value?: OneDriveItem[] }>(
      "https://graph.microsoft.com/v1.0/me/drive/root/children?$top=100&$select=id,name,lastModifiedDateTime,webUrl,size,file,folder",
      accessToken
    );
    const folders = (json.value ?? [])
      .filter((item) => item.folder)
      .map((folder) => ({
        id: folder.id,
        label: folder.name,
        type: "folder" as const,
        description: "OneDrive folder",
        count: folder.folder?.childCount
      }));
    return [allResource("All OneDrive", "All recent readable OneDrive files."), ...folders];
  }

  async function listTeamsResources(accessToken: string): Promise<ConnectorResource[]> {
    const json = await providerJson<{ value?: Array<{ id: string; displayName?: string; description?: string }> }>(
      "https://graph.microsoft.com/v1.0/me/joinedTeams?$top=100",
      accessToken
    );
    const teams = (json.value ?? []).map((team) => ({
      id: team.id,
      label: team.displayName ?? team.id,
      type: "team" as const,
      description: team.description ?? "Microsoft Teams team"
    }));
    return [allResource("All Teams", "All readable joined Teams metadata and channels."), ...teams];
  }

  async function listSlackResources(accessToken: string): Promise<ConnectorResource[]> {
    const json = await providerJson<{ ok?: boolean; channels?: Array<{ id: string; name?: string; is_channel?: boolean; is_group?: boolean; is_im?: boolean }> }>(
      "https://slack.com/api/conversations.list?limit=100&types=public_channel,private_channel,mpim,im",
      accessToken
    );
    const channels = (json.channels ?? []).map((channel) => ({
      id: channel.id,
      label: channel.name ? `#${channel.name}` : channel.id,
      type: "channel" as const,
      description: channel.is_im ? "Slack direct message" : "Slack conversation"
    }));
    return [allResource("All Slack", "All readable Slack conversations."), ...channels];
  }

  async function listMondayResources(accessToken: string): Promise<ConnectorResource[]> {
    const response = await fetch("https://api.monday.com/v2", {
      method: "POST",
      headers: {
        authorization: accessToken,
        "content-type": "application/json"
      },
      body: JSON.stringify({ query: "{ boards(limit: 100) { id name description updated_at } }" })
    });
    const json = (await response.json()) as {
      data?: { boards?: Array<{ id: string; name: string; description?: string }> };
      errors?: unknown;
    };
    if (!response.ok || json.errors) {
      throw new Error(`Monday.com resources failed: ${JSON.stringify(json.errors ?? {}).slice(0, 300)}`);
    }
    const boards = (json.data?.boards ?? []).map((board) => ({
      id: board.id,
      label: board.name,
      type: "board" as const,
      description: board.description || "Monday.com board"
    }));
    return [allResource("All Monday.com", "All readable Monday.com boards."), ...boards];
  }

  async function fetchConnectionMemories(connection: ClientSourceConnection): Promise<SourceMemory[]> {
    if (connection.provider === "files") {
      return [];
    }
    return withProviderAccessToken(connection, async (accessToken) => {
      const resourceIds = selectedResourceIds(connection);
      if (resourceIds && resourceIds.length === 0) {
        return [];
      }
      switch (connection.provider) {
        case "gmail":
          return fetchGmailMemories(accessToken, resourceIds);
        case "google-drive":
          return fetchGoogleDriveMemories(accessToken, connection);
        case "outlook":
          return fetchOutlookMemories(accessToken, resourceIds);
        case "onedrive":
          return fetchOneDriveMemories(accessToken, resourceIds);
        case "teams":
          return fetchTeamsMemories(accessToken, resourceIds);
        case "slack":
          return fetchSlackMemories(accessToken, resourceIds);
        case "monday":
          return fetchMondayMemories(accessToken, resourceIds);
        default:
          return [];
      }
    });
  }

  function selectedResourceIds(connection: ClientSourceConnection): string[] | null {
    if (connection.resourceSelectionMode !== "selected") {
      return null;
    }
    return (connection.selectedResourceIds ?? []).filter((id) => id && id !== "all");
  }

  async function fetchGmailMemories(accessToken: string, resourceIds: string[] | null): Promise<SourceMemory[]> {
    const selectedThreadIds = (resourceIds ?? []).filter((id) => id.startsWith("thread:")).map((id) => id.slice("thread:".length));
    const labelIds = (resourceIds ?? []).filter((id) => !id.startsWith("thread:"));
    const memories: SourceMemory[] = [];
    if (selectedThreadIds.length > 0) {
      for (const threadId of selectedThreadIds.slice(0, 40)) {
        const thread = await providerJson<{ id: string; messages?: GmailMessage[] }>(
          `https://gmail.googleapis.com/gmail/v1/users/me/threads/${encodeURIComponent(threadId)}?format=full`,
          accessToken
        );
        const messages = thread.messages ?? [];
        const first = messages[0];
        const subject = first ? gmailHeader(first, "subject") || "Gmail thread" : "Gmail thread";
        const content = messages
          .map((message) => {
            const body = extractGmailText(message.payload) || message.snippet || "";
            return [
              `From: ${gmailHeader(message, "from")}`,
              `To: ${gmailHeader(message, "to")}`,
              `Date: ${parseProviderDate(gmailHeader(message, "date"))}`,
              "",
              stripHtml(body)
            ].join("\n");
          })
          .join("\n\n--- THREAD MESSAGE ---\n\n");
        memories.push({
          id: `gmail-thread-${thread.id}`,
          title: subject,
          sourceName: "Gmail",
          createdAt: first ? parseProviderDate(gmailHeader(first, "date")) : new Date().toISOString(),
          content,
          metadata: { threadId: thread.id }
        });
      }
      if (labelIds.length === 0) {
        return memories;
      }
    }

    const query = encodeURIComponent(resourceIds?.length ? "newer_than:90d" : "newer_than:30d");
    const lists = labelIds.length
      ? await Promise.all(
          labelIds.map((labelId) =>
            providerJson<{ messages?: Array<{ id: string }> }>(
              `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=30&q=${query}&labelIds=${encodeURIComponent(labelId)}`,
              accessToken
            )
          )
        )
      : [
          await providerJson<{ messages?: Array<{ id: string }> }>(
            `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=40&q=${query}`,
            accessToken
          )
        ];
    const messages = Array.from(new Map(lists.flatMap((list) => list.messages ?? []).map((message) => [message.id, message])).values()).slice(0, 30);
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

  async function fetchGoogleDriveMemories(accessToken: string, connection: ClientSourceConnection): Promise<SourceMemory[]> {
    const selected = selectedDriveResources(connection);
    const files = selected ? await resolveSelectedDriveFiles(accessToken, selected) : await listRecentDriveFiles(accessToken);
    const memories: SourceMemory[] = [];
    for (const file of files) {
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

  async function fetchOutlookMemories(accessToken: string, resourceIds: string[] | null): Promise<SourceMemory[]> {
    const urls = resourceIds?.length
      ? resourceIds.map(
          (folderId) =>
            `https://graph.microsoft.com/v1.0/me/mailFolders/${encodeURIComponent(folderId)}/messages?$top=20&$orderby=receivedDateTime%20desc&$select=id,subject,from,toRecipients,receivedDateTime,bodyPreview,body,webLink`
        )
      : [
          "https://graph.microsoft.com/v1.0/me/messages?$top=20&$orderby=receivedDateTime%20desc&$select=id,subject,from,toRecipients,receivedDateTime,bodyPreview,body,webLink"
        ];
    const lists = await Promise.all(urls.map((url) => providerJson<{ value?: MicrosoftMessage[] }>(url, accessToken)));
    const messages = Array.from(new Map(lists.flatMap((list) => list.value ?? []).map((message) => [message.id, message])).values()).slice(0, 40);
    return messages.map((message) => ({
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

  async function fetchOneDriveMemories(accessToken: string, resourceIds: string[] | null): Promise<SourceMemory[]> {
    const urls = resourceIds?.length
      ? resourceIds.map(
          (folderId) =>
            `https://graph.microsoft.com/v1.0/me/drive/items/${encodeURIComponent(folderId)}/children?$top=20&$select=id,name,lastModifiedDateTime,webUrl,size,file,folder`
        )
      : ["https://graph.microsoft.com/v1.0/me/drive/recent?$top=20&$select=id,name,lastModifiedDateTime,webUrl,size,file,folder"];
    const lists = await Promise.all(urls.map((url) => providerJson<{ value?: OneDriveItem[] }>(url, accessToken)));
    const items = Array.from(new Map(lists.flatMap((list) => list.value ?? []).map((item) => [item.id, item])).values()).slice(0, 40);
    const memories: SourceMemory[] = [];
    for (const item of items) {
      if (!item.file) {
        continue;
      }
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

  async function fetchTeamsMemories(accessToken: string, resourceIds: string[] | null): Promise<SourceMemory[]> {
    const json = await providerJson<{ value?: Array<{ id: string; displayName?: string; description?: string }> }>(
      "https://graph.microsoft.com/v1.0/me/joinedTeams?$top=20",
      accessToken
    );
    const teams = resourceIds?.length ? (json.value ?? []).filter((team) => resourceIds.includes(team.id)) : json.value ?? [];
    const memories: SourceMemory[] = [];
    for (const team of teams.slice(0, 12)) {
      try {
        const channels = await providerJson<{ value?: Array<{ id: string; displayName?: string; description?: string }> }>(
          `https://graph.microsoft.com/v1.0/teams/${encodeURIComponent(team.id)}/channels?$top=20`,
          accessToken
        );
        for (const channel of (channels.value ?? []).slice(0, 8)) {
          const messages = await providerJson<{ value?: TeamsMessage[] }>(
            `https://graph.microsoft.com/v1.0/teams/${encodeURIComponent(team.id)}/channels/${encodeURIComponent(channel.id)}/messages?$top=20`,
            accessToken
          );
          const content = (messages.value ?? [])
            .map((message) => {
              const author = message.from?.user?.displayName ?? message.from?.application?.displayName ?? "Teams user";
              return `[${message.createdDateTime ?? "unknown"}] ${author}: ${stripHtml(message.body?.content ?? "")}`;
            })
            .join("\n");
          memories.push({
            id: `teams-${team.id}-${channel.id}`,
            title: `${team.displayName ?? "Team"} / ${channel.displayName ?? "Channel"}`,
            sourceName: "Microsoft Teams",
            createdAt: new Date().toISOString(),
            content:
              content ||
              `Team: ${team.displayName ?? ""}\nChannel: ${channel.displayName ?? ""}\nDescription: ${channel.description ?? team.description ?? ""}`,
            metadata: { teamId: team.id, channelId: channel.id }
          });
        }
      } catch (error) {
        memories.push({
          id: `teams-${team.id}`,
          title: team.displayName ?? "Microsoft Teams team",
          sourceName: "Microsoft Teams",
          createdAt: new Date().toISOString(),
          content: [
            `Team: ${team.displayName ?? ""}`,
            `Description: ${team.description ?? ""}`,
            "",
            `Channel message import needs additional Microsoft Graph consent: ${error instanceof Error ? error.message : "unknown error"}`
          ].join("\n")
        });
      }
    }
    return memories;
  }

  async function fetchSlackMemories(accessToken: string, resourceIds: string[] | null): Promise<SourceMemory[]> {
    const channels = resourceIds?.length
      ? { channels: resourceIds.map((id) => ({ id, name: id })) }
      : await providerJson<{ ok?: boolean; channels?: Array<{ id: string; name?: string }> }>(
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

  async function fetchMondayMemories(accessToken: string, resourceIds: string[] | null): Promise<SourceMemory[]> {
    const boardsArgs = resourceIds?.length ? `(ids: [${resourceIds.map((id) => JSON.stringify(id)).join(", ")}])` : "(limit: 10)";
    const response = await fetch("https://api.monday.com/v2", {
      method: "POST",
      headers: {
        authorization: accessToken,
        "content-type": "application/json"
      },
      body: JSON.stringify({
        query: `{ boards${boardsArgs} { id name description updated_at items_page(limit: 10) { items { id name updated_at } } } }`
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
    form.set("file", new Blob([body], { type: "text/plain" }), `${getClientId()}-${connection.provider}-${Date.now()}.txt`);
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
    await recordConnectorSyncJobForVisualMap(connection, memories, uploadJson.id, vectorStoreId);
    return uploadJson.id;
  }

  async function recordConnectorSyncJobForVisualMap(
    connection: ClientSourceConnection,
    memories: SourceMemory[],
    openaiFileId: string,
    vectorStoreId: string
  ): Promise<void> {
    const config = getSupabaseConfig();
    if (memories.length === 0) {
      return;
    }
    if (!config) {
      throw new Error("Supabase is required to publish connector memories into the visual map.");
    }
    const now = new Date().toISOString();
    const jobId = `${getClientId()}-${connection.provider}-sync-${Date.now()}`;
    const files = memories.slice(0, 120).map((memory) => {
      const size = Buffer.byteLength(memory.content, "utf8");
      return {
        name: `${safeSyncFileName(memory.title)}.txt`,
        size,
        type: "text/plain",
        path: `source://${connection.provider}/${memory.id}`,
        storagePath: `source://${connection.provider}/${memory.id}`,
        sourceName: memory.sourceName,
        sourceUrl: memory.url ?? null
      };
    });
    const manifest = {
      jobId,
      status: "completed",
      source: "client_connector_sync",
      connectorProvider: connection.provider,
      connectorAccount: connection.accountLabel,
      clientId: getClientId(),
      clientName: getClientName(),
      packageId: "connector-sync",
      packageName: `${connection.provider} Sync`,
      triggeredBy: "connector_sync",
      openaiVectorStoreId: vectorStoreId,
      openaiFiles: [
        {
          name: `${getClientId()}-${connection.provider}-${Date.now()}.txt`,
          storedName: `${connection.provider}-sync.txt`,
          storagePath: `source://${connection.provider}/${jobId}`,
          openaiFileId,
          openaiFileBytes: Buffer.byteLength(memories.map((memory) => memory.content).join("\n"), "utf8"),
          openaiFilePurpose: "assistants",
          vectorStoreFileStatus: "completed"
        }
      ],
      totalBytes: files.reduce((sum, file) => sum + file.size, 0),
      fileCount: files.length,
      createdAt: now,
      trainingCompletedAt: now,
      files
    };
    try {
      await supabaseRequest(
        "/rest/v1/training_jobs",
        {
          method: "POST",
          body: JSON.stringify([
            {
              id: jobId,
              status: "completed",
              client_id: getClientId(),
              client_name: getClientName(),
              package_id: "connector-sync",
              package_name: `${connection.provider} Sync`,
              total_bytes: manifest.totalBytes,
              file_count: files.length,
              notes: `Synced from ${connection.accountLabel}`,
              triggered_by: "connected_source",
              scheduled_for: now,
              manifest
            }
          ])
        },
        config
      );
    } catch (error) {
      throw new Error(`Connector memories reached OpenAI, but visual map metadata could not be saved: ${error instanceof Error ? error.message : "unknown error"}`);
    }
  }

  function safeSyncFileName(value: string): string {
    return (value || "connector-memory").replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 100) || "connector-memory";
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

export async function saveConnectorSelection(
  provider: ClientConnectorId,
  input: { connectionId?: string; mode?: "all" | "selected"; resourceIds?: string[]; resourceSnapshot?: ConnectorResource[] }
): Promise<ClientSourceConnection> {
  const connection = selectConnections(await listClientConnections(), provider, input.connectionId)[0];
  if (!connection) {
    throw new Error("Connect this source before choosing data.");
  }
  const mode = input.mode === "selected" ? "selected" : "all";
  const resourceIds = mode === "selected" ? Array.from(new Set((input.resourceIds ?? []).filter((id) => id && id !== "all"))) : [];
  const snapshot = (input.resourceSnapshot ?? []).filter((resource) => resourceIds.includes(resource.id));
  return upsertClientConnection({
    ...connection,
    resourceSelectionMode: mode,
    selectedResourceIds: resourceIds,
    resourceSnapshot: snapshot,
    rawMetadata: {
      ...(connection.rawMetadata ?? {}),
      latestResourceSelectionAt: new Date().toISOString()
    }
  });
}

  async function listRecentDriveFiles(accessToken: string): Promise<GoogleDriveFile[]> {
    const json = await providerJson<{ files?: GoogleDriveFile[] }>(
      "https://www.googleapis.com/drive/v3/files?pageSize=50&q=trashed%3Dfalse&orderBy=modifiedTime%20desc&fields=files(id,name,mimeType,modifiedTime,webViewLink,size,parents)",
      accessToken
    );
    return (json.files ?? []).filter((file) => !isGoogleDriveFolder(file));
  }

  function selectedDriveResources(connection: ClientSourceConnection): ConnectorResource[] | null {
    if (connection.resourceSelectionMode !== "selected") {
      return null;
    }
    const ids = selectedResourceIds(connection) ?? [];
    if (ids.length === 0) {
      return [];
    }
    const byId = new Map((connection.resourceSnapshot ?? []).map((resource) => [resource.id, resource]));
    return ids.map((id) => byId.get(id) ?? ({ id, label: id, type: "file" as const, description: "Selected Drive item" }));
  }

  async function resolveSelectedDriveFiles(accessToken: string, resources: ConnectorResource[]): Promise<GoogleDriveFile[]> {
    const files: GoogleDriveFile[] = [];
    for (const resource of resources.slice(0, 100)) {
      if (resource.type === "folder") {
        const q = encodeURIComponent(`'${resource.id.replace(/'/g, "\\'")}' in parents and trashed=false`);
        const list = await providerJson<{ files?: GoogleDriveFile[] }>(
          `https://www.googleapis.com/drive/v3/files?pageSize=60&q=${q}&orderBy=modifiedTime%20desc&fields=files(id,name,mimeType,modifiedTime,webViewLink,size,parents)`,
          accessToken
        );
        files.push(...(list.files ?? []).filter((file) => !isGoogleDriveFolder(file)));
        continue;
      }
      const file = await providerJson<GoogleDriveFile>(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(resource.id)}?fields=id,name,mimeType,modifiedTime,webViewLink,size,parents`,
        accessToken
      ).catch(() => null);
      if (file && !isGoogleDriveFolder(file)) {
        files.push(file);
      }
    }
    return Array.from(new Map(files.map((file) => [file.id, file])).values()).slice(0, 120);
  }

  async function readGoogleDriveFileText(accessToken: string, file: GoogleDriveFile): Promise<string> {
    if (file.mimeType === "application/vnd.google-apps.document") {
      return providerText(`https://www.googleapis.com/drive/v3/files/${file.id}/export?mimeType=text/plain`, accessToken);
    }
    if (file.mimeType === "application/vnd.google-apps.spreadsheet") {
      return providerText(`https://www.googleapis.com/drive/v3/files/${file.id}/export?mimeType=text/csv`, accessToken);
    }
    if (file.mimeType === "application/vnd.google-apps.presentation") {
      return providerText(`https://www.googleapis.com/drive/v3/files/${file.id}/export?mimeType=text/plain`, accessToken);
    }
    if (file.mimeType?.startsWith("text/") || file.mimeType === "application/json") {
      return providerText(`https://www.googleapis.com/drive/v3/files/${file.id}?alt=media`, accessToken);
    }
    return "";
  }

  function isGoogleDriveFolder(file: GoogleDriveFile): boolean {
    return file.mimeType === "application/vnd.google-apps.folder";
  }

  function driveMimeLabel(mimeType?: string): string {
    if (!mimeType) {
      return "Google Drive file";
    }
    if (mimeType === "application/vnd.google-apps.document") {
      return "Google Docs document";
    }
    if (mimeType === "application/vnd.google-apps.spreadsheet") {
      return "Google Sheets spreadsheet";
    }
    if (mimeType === "application/vnd.google-apps.presentation") {
      return "Google Slides deck";
    }
    return mimeType;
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
  const [ivValue, tagValue, encryptedValue] = value.split(".");
  if (!ivValue || !tagValue || !encryptedValue) {
    return null;
  }
  const key = createHash("sha256").update(process.env.CLIENT_SOURCE_SECRET ?? process.env.TONG_AUTH_SECRET ?? "local-client-source-secret").digest();
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivValue, "base64url"));
  decipher.setAuthTag(Buffer.from(tagValue, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(encryptedValue, "base64url")), decipher.final()]).toString("utf8");
}

function allResource(label: string, description: string): ConnectorResource {
  return { id: "all", label, type: "all", description };
}

async function listGmailResources(accessToken: string): Promise<ConnectorResource[]> {
  const json = await providerJson<{
    labels?: Array<{ id: string; name?: string; type?: string; messagesTotal?: number }>;
  }>("https://gmail.googleapis.com/gmail/v1/users/me/labels", accessToken);
  const labels = (json.labels ?? [])
    .filter((label) => label.id && label.id !== "CHAT")
    .map((label) => ({
      id: label.id,
      label: label.name ?? label.id,
      type: "label" as const,
      description: label.type === "system" ? "Gmail system label" : "Custom Gmail label",
      count: label.messagesTotal
    }));
  return [allResource("All Gmail", "All readable Gmail messages and labels."), ...labels];
}

async function listGoogleDriveResources(accessToken: string): Promise<ConnectorResource[]> {
  const [folderFiles, recentFiles] = await Promise.all([
    listGoogleDriveFiles(accessToken, {
      query: "mimeType='application/vnd.google-apps.folder' and trashed=false",
      orderBy: "folder,name"
    }),
    listGoogleDriveFiles(accessToken, {
      query: "mimeType!='application/vnd.google-apps.folder' and trashed=false",
      orderBy: "modifiedTime desc",
      maxFiles: 1000
    })
  ]);
  const folders = folderFiles.map((folder) => ({
    id: folder.id,
    label: folder.name,
    type: "folder" as const,
    description: "Google Drive folder"
  }));
  const files = recentFiles.map((file) => ({
    id: file.id,
    label: file.name,
    type: "file" as const,
    description: file.modifiedTime ? `Recent Drive file · ${new Date(file.modifiedTime).toLocaleDateString("en-US")}` : "Recent Drive file"
  }));
  return [allResource("All Google Drive", "All recent readable Drive files."), ...folders, ...files];
}

async function listGoogleDriveFiles(
  accessToken: string,
  options: { query: string; orderBy?: string; maxFiles?: number }
): Promise<GoogleDriveFile[]> {
  const files: GoogleDriveFile[] = [];
  let pageToken: string | undefined;
  do {
    const params = new URLSearchParams({
      pageSize: String(Math.min(GOOGLE_DRIVE_RESOURCE_PAGE_SIZE, options.maxFiles ?? GOOGLE_DRIVE_RESOURCE_PAGE_SIZE)),
      q: options.query,
      fields: "nextPageToken,files(id,name,mimeType,modifiedTime,webViewLink,size,parents)"
    });
    if (options.orderBy) {
      params.set("orderBy", options.orderBy);
    }
    if (pageToken) {
      params.set("pageToken", pageToken);
    }
    const json = await providerJson<{ files?: GoogleDriveFile[]; nextPageToken?: string }>(
      `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
      accessToken
    );
    files.push(...(json.files ?? []));
    pageToken = json.nextPageToken;
  } while (pageToken && (!options.maxFiles || files.length < options.maxFiles));
  return options.maxFiles ? files.slice(0, options.maxFiles) : files;
}

async function listOutlookResources(accessToken: string): Promise<ConnectorResource[]> {
  const json = await providerJson<{
    value?: Array<{ id: string; displayName?: string; totalItemCount?: number; parentFolderId?: string }>;
  }>(
    "https://graph.microsoft.com/v1.0/me/mailFolders?$top=100&$select=id,displayName,totalItemCount,parentFolderId",
    accessToken
  );
  const folders = (json.value ?? []).map((folder) => ({
    id: folder.id,
    label: folder.displayName ?? folder.id,
    type: "folder" as const,
    description: "Outlook mail folder",
    parentId: folder.parentFolderId,
    count: folder.totalItemCount
  }));
  return [allResource("All Outlook", "All recent readable Outlook mail."), ...folders];
}

async function listOneDriveResources(accessToken: string): Promise<ConnectorResource[]> {
  const json = await providerJson<{ value?: OneDriveItem[] }>(
    "https://graph.microsoft.com/v1.0/me/drive/root/children?$top=100&$select=id,name,lastModifiedDateTime,webUrl,size,file,folder",
    accessToken
  );
  const folders = (json.value ?? [])
    .filter((item) => item.folder)
    .map((folder) => ({
      id: folder.id,
      label: folder.name,
      type: "folder" as const,
      description: "OneDrive folder",
      count: folder.folder?.childCount
    }));
  return [allResource("All OneDrive", "All recent readable OneDrive files."), ...folders];
}

  function publicRefreshMetadata(metadata: Record<string, unknown> | null | undefined) {
    const latestIngestedMemories = Number(metadata?.latestIngestedMemories);
    return {
      latestRefreshStartedAt: typeof metadata?.latestRefreshStartedAt === "string" ? metadata.latestRefreshStartedAt : undefined,
      latestRefreshCompletedAt: typeof metadata?.latestRefreshCompletedAt === "string" ? metadata.latestRefreshCompletedAt : undefined,
      latestRefreshError: typeof metadata?.latestRefreshError === "string" ? metadata.latestRefreshError : undefined,
      latestIngestedMemories: Number.isFinite(latestIngestedMemories) ? latestIngestedMemories : undefined,
      latestOpenAIFileId: typeof metadata?.latestOpenAIFileId === "string" ? metadata.latestOpenAIFileId : undefined
    };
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

async function fetchConnectionMemories(connection: ClientSourceConnection): Promise<SourceMemory[]> {
  if (connection.provider === "files") {
    return [];
  }
  const accessToken = decryptSecret(connection.accessTokenEncrypted);
  if (!accessToken) {
    throw new Error(`${connection.provider} does not have a usable access token.`);
  }
  const resourceIds = selectedResourceIds(connection);
  if (resourceIds && resourceIds.length === 0) {
    return [];
  }
  switch (connection.provider) {
    case "gmail":
      return fetchGmailMemories(accessToken, resourceIds);
    case "google-drive":
      return fetchGoogleDriveMemories(accessToken, resourceIds, connection.resourceSnapshot ?? []);
    case "outlook":
      return fetchOutlookMemories(accessToken, resourceIds);
    case "onedrive":
      return fetchOneDriveMemories(accessToken, resourceIds);
    case "teams":
      return fetchTeamsMemories(accessToken, resourceIds);
    case "slack":
      return fetchSlackMemories(accessToken, resourceIds);
    case "monday":
      return fetchMondayMemories(accessToken, resourceIds);
    default:
      return [];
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

async function fetchGoogleDriveMemories(accessToken: string, resourceIds: string[] | null, resourceSnapshot: ConnectorResource[]): Promise<SourceMemory[]> {
  const modifiedAfter = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
  const snapshotById = new Map(resourceSnapshot.map((resource) => [resource.id, resource]));
  const selectedFiles = resourceIds?.filter((id) => snapshotById.get(id)?.type === "file") ?? [];
  const selectedFolders = resourceIds?.filter((id) => snapshotById.get(id)?.type !== "file") ?? [];
  const filesById = new Map<string, GoogleDriveFile>();
  for (const fileId of selectedFiles) {
    const file = await providerJson<GoogleDriveFile>(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,name,mimeType,modifiedTime,webViewLink,size,parents`,
      accessToken
    );
    filesById.set(file.id, file);
  }
  const queries = selectedFolders.length
    ? selectedFolders.map((folderId) => `'${folderId.replace(/'/g, "\\'")}' in parents and trashed=false and modifiedTime > '${modifiedAfter}'`)
    : selectedFiles.length
      ? []
      : [`trashed=false and modifiedTime > '${modifiedAfter}'`];
  for (const folderQuery of queries) {
    if (filesById.size >= GOOGLE_DRIVE_SYNC_MEMORY_LIMIT) {
      break;
    }
    const files = await listGoogleDriveFiles(accessToken, {
      query: folderQuery,
      orderBy: "modifiedTime desc",
      maxFiles: Math.max(GOOGLE_DRIVE_SYNC_PAGE_SIZE, GOOGLE_DRIVE_SYNC_MEMORY_LIMIT - filesById.size)
    });
    for (const file of files) {
      filesById.set(file.id, file);
      if (filesById.size >= GOOGLE_DRIVE_SYNC_MEMORY_LIMIT) {
        break;
      }
    }
  }
  const files = Array.from(filesById.values()).slice(0, GOOGLE_DRIVE_SYNC_MEMORY_LIMIT);
  const memories: SourceMemory[] = [];
  for (const file of files) {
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

  interface OneDriveItem {
    id: string;
    name: string;
    lastModifiedDateTime?: string;
    webUrl?: string;
    size?: number;
    file?: { mimeType?: string };
    folder?: { childCount?: number };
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
        clientId: getClientId(),
        assistantName: getAssistantFallbackName(),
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

  function safeSegment(value: string): string {
    return value.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "") || DEFAULT_CLIENT_ID;
  }

  function inferClientIdFromVercelHost(): string | null {
    const rawHost = process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL ?? "";
    const host = rawHost.replace(/^https?:\/\//i, "").split("/")[0]?.replace(/\.vercel\.app$/i, "") ?? "";
    const candidate = host.replace(/^(brainhq|brains|second-brain)-/i, "");
    return candidate && candidate !== host ? safeSegment(candidate) : null;
  }

  function titleFromSegment(value: string): string {
    return value
      .split("-")
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ");
  }

  function getSupabaseConfig(): { url: string; key: string } | null {
    const url = firstEnv("CLIENT_SETTINGS_SUPABASE_URL", "SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL");
    const key = firstEnv(
      "CLIENT_SETTINGS_SUPABASE_SERVICE_ROLE_KEY",
      "SUPABASE_SERVICE_ROLE_KEY",
      "SUPABASE_SECRET_KEY",
      "SUPABASE_SERVICE_KEY",
      "SUPABASE_SERVICE_ROLE"
    );
    return url && key ? { url: url.replace(/\/$/, ""), key } : null;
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


  export async function getOpenAIApiKey(): Promise<string | null> {
  const clientId = getClientId();
  const supabase = getSupabaseConfig();

  if (supabase) {
    const rows = await supabaseRequest<
      Array<{
        encrypted_openai_api_key: string | null;
      }>
    >(
      `/rest/v1/brainhq_clients?id=eq.${encodeURIComponent(
        clientId
      )}&select=encrypted_openai_api_key&limit=1`,
      { method: "GET" },
      supabase
    );

    const encrypted = rows[0]?.encrypted_openai_api_key;

    if (encrypted) {
      return decryptSecret(encrypted);
    }
  }

  const runtimeKey = runtimeOpenAIApiKey?.trim() || process.env.OPENAI_API_KEY?.trim() || null;
  return runtimeKey || null;
}

interface GoogleDriveFile {
  id: string;
  name: string;
  mimeType?: string;
  modifiedTime?: string;
  webViewLink?: string;
  size?: string;
  parents?: string[];
}


export async function hasOpenAIApiKey(): Promise<boolean> {
  return (await getOpenAIApiKey()) !== null;
}



export async function saveOpenAIApiKey(apiKey: string): Promise<void> {
  const clientId = getClientId();
  const supabase = getSupabaseConfig();
  const normalizedKey = apiKey.trim();

  if (supabase) {
    await supabaseRequest(
      `/rest/v1/brainhq_clients?id=eq.${encodeURIComponent(clientId)}`,
      {
        method: "PATCH",
        body: JSON.stringify({
          encrypted_openai_api_key: encryptSecret(normalizedKey),
          updated_at: new Date().toISOString(),
        }),
      },
      supabase
    );
  }

  runtimeOpenAIApiKey = normalizedKey;
  process.env.OPENAI_API_KEY = normalizedKey;
}



export async function deleteOpenAIApiKey(): Promise<void> {
  const clientId = getClientId();
  const supabase = getSupabaseConfig();

  if (supabase) {
    await supabaseRequest(
      `/rest/v1/brainhq_clients?id=eq.${encodeURIComponent(clientId)}`,
      {
        method: "PATCH",
        body: JSON.stringify({
          encrypted_openai_api_key: null,
          updated_at: new Date().toISOString(),
        }),
      },
      supabase
    );
  }

  runtimeOpenAIApiKey = null;
  delete process.env.OPENAI_API_KEY;
}


  async function upsertConnectionRow(
    row: Record<string, unknown>,
    config: { url: string; key: string },
    onConflict: "client_id,provider" | "client_id,provider,provider_account_id"
  ): Promise<{ id?: string }> {
    const rows = await supabaseRequest<Array<{ id?: string }>>(
      `/rest/v1/client_source_connections?on_conflict=${encodeURIComponent(onConflict)}&select=id`,
      {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=representation" },
        body: JSON.stringify([row])
      },
      config
    );
    return rows[0] ?? {};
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
  return undefined;
}

async function upsertConnectionRow(
  row: Record<string, unknown>,
  config: { url: string; key: string },
  onConflict: "client_id,provider" | "client_id,provider,provider_account_id"
): Promise<{ id?: string }> {
  const rows = await supabaseRequest<Array<{ id?: string }>>(
    `/rest/v1/client_source_connections?on_conflict=${encodeURIComponent(onConflict)}&select=id`,
    {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=representation" },
      body: JSON.stringify([row])
    },
    config
  );
  return rows[0] ?? {};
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
  const text = await response.text();
  return text ? (JSON.parse(text) as T) : (undefined as T);
}
