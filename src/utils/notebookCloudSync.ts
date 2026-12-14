import type { NotebookWorkspaceState } from '../types/notebook';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  createDefaultWorkspaceState,
  loadStoredNotebookWorkspaceForUser,
  parseNotebookWorkspaceState,
  saveNotebookWorkspaceForUser,
} from './notebookStorage';

export const BASISNOTE_CLOUD_TABLE = 'basisnote_workspaces';
const PENDING_SYNC_PREFIX = 'sap_basis_notebook_pending_v1:';
const LOCAL_BROADCAST_CHANNEL_NAME = 'basisnote_live_sync_v1';

let cachedClientId: string | null = null;

export function getNotebookSyncClientId(): string {
  if (cachedClientId) return cachedClientId;
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    cachedClientId = crypto.randomUUID();
  } else {
    cachedClientId = `client-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }
  return cachedClientId;
}

export function shouldAdoptRemoteWorkspace(
  localUpdatedAt: string | undefined,
  remoteUpdatedAt: string | undefined
): boolean {
  const remoteMs = Date.parse(remoteUpdatedAt || '');
  if (!Number.isFinite(remoteMs) || remoteMs <= 0) return false;
  const localMs = Date.parse(localUpdatedAt || '');
  if (!Number.isFinite(localMs) || localMs <= 0) return true;
  return remoteMs > localMs;
}

export function shouldAdoptCloudRevision(params: {
  localUpdatedAt?: string;
  lastCloudUpdatedAt?: string;
  remoteUpdatedAt?: string;
  hasPendingLocalChanges: boolean;
}): boolean {
  const { localUpdatedAt, lastCloudUpdatedAt, remoteUpdatedAt, hasPendingLocalChanges } = params;
  const remoteMs = Date.parse(remoteUpdatedAt || '');
  if (!Number.isFinite(remoteMs) || remoteMs <= 0) return false;

  if (hasPendingLocalChanges) {
    return shouldAdoptRemoteWorkspace(localUpdatedAt, remoteUpdatedAt);
  }

  if (lastCloudUpdatedAt) {
    if (remoteUpdatedAt === lastCloudUpdatedAt) return false;
    const lastCloudMs = Date.parse(lastCloudUpdatedAt);
    if (Number.isFinite(lastCloudMs) && remoteMs === lastCloudMs) return false;
    // No unsaved local edits and the cloud row moved to a different revision (even across slight clock skew)
    return true;
  }

  return shouldAdoptRemoteWorkspace(localUpdatedAt, remoteUpdatedAt);
}

export function mergeIncomingRemoteWorkspace(
  current: NotebookWorkspaceState,
  remote: NotebookWorkspaceState
): NotebookWorkspaceState {
  const currentNotebookById = new Map(current.notebooks.map((nb) => [nb.id, nb]));

  const mergedNotebooks = remote.notebooks.map((remoteNb) => {
    const currentNb = currentNotebookById.get(remoteNb.id);
    if (!currentNb) return remoteNb;

    const currentTabById = new Map(currentNb.tabs.map((tab) => [tab.id, tab]));
    const activeTabStillExists = remoteNb.tabs.some((tab) => tab.id === currentNb.activeTabId);

    const mergedTabs = remoteNb.tabs.map((remoteTab) => {
      const currentTab = currentTabById.get(remoteTab.id);
      if (!currentTab) return remoteTab;
      const activePageStillExists = remoteTab.pages.some(
        (page) => page.id === currentTab.activePageId
      );
      return {
        ...remoteTab,
        activePageId: activePageStillExists ? currentTab.activePageId : remoteTab.activePageId,
      };
    });

    return {
      ...remoteNb,
      activeTabId: activeTabStillExists ? currentNb.activeTabId : remoteNb.activeTabId,
      tabs: mergedTabs,
    };
  });

  const activeNotebookStillExists = mergedNotebooks.some(
    (nb) => nb.id === current.activeNotebookId
  );

  return {
    ...remote,
    activeNotebookId: activeNotebookStillExists
      ? current.activeNotebookId
      : remote.activeNotebookId,
    notebooks: mergedNotebooks,
  };
}

interface LocalBroadcastMessage {
  type: 'workspace-updated';
  userKey: string;
  clientId: string;
  updatedAt: string;
  workspace: NotebookWorkspaceState;
}

export function broadcastLocalWorkspaceUpdate(
  userKey: string,
  workspace: NotebookWorkspaceState
): void {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return;
  try {
    const channel = new BroadcastChannel(LOCAL_BROADCAST_CHANNEL_NAME);
    const message: LocalBroadcastMessage = {
      type: 'workspace-updated',
      userKey,
      clientId: getNotebookSyncClientId(),
      updatedAt: workspace.updatedAt || new Date().toISOString(),
      workspace,
    };
    channel.postMessage(message);
    channel.close();
  } catch {
    // Ignore BroadcastChannel errors in restricted contexts
  }
}

type RealtimeChannelLike = ReturnType<typeof supabase.channel>;

interface ActiveRealtimeEntry {
  channel: RealtimeChannelLike;
  isSubscribed: boolean;
}

const activeBroadcastChannels = new Map<string, ActiveRealtimeEntry>();
const lastCloudUpdatedAtByUser = new Map<string, string>();

function getLastCloudUpdatedAt(userId: string): string | undefined {
  return lastCloudUpdatedAtByUser.get(userId);
}

function setLastCloudUpdatedAt(userId: string, updatedAt: string | undefined): void {
  if (!userId || !updatedAt) return;
  lastCloudUpdatedAtByUser.set(userId, updatedAt);
}

function notifyCloudRealtimePeers(userId: string, updatedAt: string): void {
  const entry = activeBroadcastChannels.get(userId);
  if (!entry || !entry.isSubscribed) return;
  void entry.channel
    .send({
      type: 'broadcast',
      event: 'workspace-updated',
      payload: {
        clientId: getNotebookSyncClientId(),
        updatedAt,
      },
    })
    .catch(() => {
      // Best-effort real-time notification; database row + background sync remain source of truth
    });
}

export type CloudSyncStatus =
  | 'cloud'
  | 'syncing'
  | 'offline'
  | 'table_missing'
  | 'unconfigured';

export interface CloudLoadResult {
  workspace: NotebookWorkspaceState;
  status: CloudSyncStatus;
  source: 'cloud' | 'local' | 'default';
}

export interface CloudSaveResult {
  status: CloudSyncStatus;
  updatedAt?: string;
}

function getPendingKey(userKey: string): string {
  return `${PENDING_SYNC_PREFIX}${userKey}`;
}

export function hasPendingCloudSync(userKey: string): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    return window.localStorage.getItem(getPendingKey(userKey)) === '1';
  } catch {
    return false;
  }
}

export function setPendingCloudSync(userKey: string, pending: boolean): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    if (pending) {
      window.localStorage.setItem(getPendingKey(userKey), '1');
    } else {
      window.localStorage.removeItem(getPendingKey(userKey));
    }
  } catch {
    // Ignore storage quota errors
  }
}

function stripTagsQuick(html: string | undefined): string {
  if (!html) return '';
  return html.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim();
}

export function isDefaultEmptyWorkspace(ws: NotebookWorkspaceState): boolean {
  if (ws.trashedNotebooks.length > 0) return false;
  if (ws.notebooks.length !== 1) return false;
  const nb = ws.notebooks[0];
  if (nb.reminders.length > 0) return false;
  if ((nb.trashedPages?.length || 0) > 0) return false;
  if (nb.tabs.some((t) => Boolean(t.passwordHash))) return false;

  // Match untouched starter workspace created by createDefaultWorkspaceState()
  if (nb.title === 'Caderno SAP BASIS' && nb.tabs.length === 3) {
    const [t0, t1, t2] = nb.tabs;
    if (
      t0.name === 'Anotações gerais' &&
      t1.name === 'ARM' &&
      t2.name === 'BRM' &&
      t0.pages.length === 1 &&
      t1.pages.length === 1 &&
      t2.pages.length === 1
    ) {
      const p0 = t0.pages[0];
      const p1 = t1.pages[0];
      const p2 = t2.pages[0];
      const hasContainers =
        (p0.noteContainers?.length || 0) > 0 ||
        (p1.noteContainers?.length || 0) > 0 ||
        (p2.noteContainers?.length || 0) > 0;
      const hasAttachmentsOrVersions =
        p0.attachments.length > 0 ||
        p1.attachments.length > 0 ||
        p2.attachments.length > 0 ||
        (p0.versions?.length || 0) > 0 ||
        (p1.versions?.length || 0) > 0 ||
        (p2.versions?.length || 0) > 0;
      if (
        !hasContainers &&
        !hasAttachmentsOrVersions &&
        p0.title === 'Bem-vindo ao Bloco de Notas' &&
        (p0.htmlContent || '').startsWith(
          '<p>Use este espaço como seu caderno corporativo integrado ao <strong>SAP BASIS</strong>.'
        ) &&
        p1.title === 'Anotações ARM' &&
        stripTagsQuick(p1.htmlContent).length === 0 &&
        p2.title === 'Anotações BRM' &&
        stripTagsQuick(p2.htmlContent).length === 0
      ) {
        return true;
      }
    }
  }

  return false;
}

export interface SyncResolution {
  workspace: NotebookWorkspaceState;
  source: 'cloud' | 'local' | 'default';
  shouldPushToCloud: boolean;
  shouldSaveLocally: boolean;
}

export function resolveInitialWorkspaceSync(params: {
  local: NotebookWorkspaceState | null;
  cloud: { workspace: NotebookWorkspaceState; updatedAt?: string } | null;
  hasPendingLocalChanges: boolean;
}): SyncResolution {
  const { local, cloud, hasPendingLocalChanges } = params;

  if (!local && !cloud) {
    return {
      workspace: createDefaultWorkspaceState(),
      source: 'default',
      shouldPushToCloud: false,
      shouldSaveLocally: false,
    };
  }

  if (!local && cloud) {
    return {
      workspace: cloud.workspace,
      source: 'cloud',
      shouldPushToCloud: false,
      shouldSaveLocally: true,
    };
  }

  if (local && !cloud) {
    return {
      workspace: local,
      source: 'local',
      shouldPushToCloud: !isDefaultEmptyWorkspace(local),
      shouldSaveLocally: false,
    };
  }

  // Both local and cloud exist
  const localWs = local!;
  const cloudWs = cloud!.workspace;

  const localEmpty = isDefaultEmptyWorkspace(localWs);
  const cloudEmpty = isDefaultEmptyWorkspace(cloudWs);

  if (localEmpty && !cloudEmpty && !hasPendingLocalChanges) {
    return {
      workspace: cloudWs,
      source: 'cloud',
      shouldPushToCloud: false,
      shouldSaveLocally: true,
    };
  }

  if (!localEmpty && cloudEmpty) {
    return {
      workspace: localWs,
      source: 'local',
      shouldPushToCloud: true,
      shouldSaveLocally: false,
    };
  }

  const localMs = Date.parse(localWs.updatedAt || '') || 0;
  const cloudWsMs = Date.parse(cloudWs.updatedAt || '') || 0;
  const cloudRowMs = Date.parse(cloud!.updatedAt || '') || 0;
  const cloudMs = Math.max(cloudWsMs, cloudRowMs);

  if (hasPendingLocalChanges) {
    if (localMs >= cloudMs) {
      return {
        workspace: localWs,
        source: 'local',
        shouldPushToCloud: true,
        shouldSaveLocally: false,
      };
    }
    return {
      workspace: cloudWs,
      source: 'cloud',
      shouldPushToCloud: false,
      shouldSaveLocally: true,
    };
  }

  if (cloudMs >= localMs) {
    return {
      workspace: cloudWs,
      source: 'cloud',
      shouldPushToCloud: false,
      shouldSaveLocally: true,
    };
  }

  return {
    workspace: localWs,
    source: 'local',
    shouldPushToCloud: true,
    shouldSaveLocally: false,
  };
}

function isMissingTableError(error: { code?: string; message?: string; status?: number } | null): boolean {
  if (!error) return false;
  const code = (error.code || '').toUpperCase();
  const msg = (error.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table') ||
    error.status === 404
  );
}

export async function saveNotebookWorkspaceToCloud(
  userKey: string,
  workspace: NotebookWorkspaceState,
  userId?: string,
  userEmail?: string
): Promise<CloudSaveResult> {
  if (!isSupabaseConfigured || !userId) {
    return { status: 'unconfigured' };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    setPendingCloudSync(userKey, true);
    return { status: 'offline' };
  }

  const updatedAt = workspace.updatedAt || new Date().toISOString();

  try {
    const { data, error } = await supabase
      .from(BASISNOTE_CLOUD_TABLE)
      .upsert(
        {
          user_id: userId,
          user_email: userEmail || null,
          workspace_data: workspace,
          updated_at: updatedAt,
        },
        { onConflict: 'user_id' }
      )
      .select('updated_at')
      .maybeSingle();

    if (error) {
      if (isMissingTableError(error)) {
        setPendingCloudSync(userKey, true);
        return { status: 'table_missing' };
      }
      setPendingCloudSync(userKey, true);
      return { status: 'offline' };
    }

    const savedUpdatedAt =
      typeof data?.updated_at === 'string' && data.updated_at ? data.updated_at : updatedAt;

    setPendingCloudSync(userKey, false);
    setLastCloudUpdatedAt(userId, savedUpdatedAt);
    notifyCloudRealtimePeers(userId, savedUpdatedAt);
    return { status: 'cloud', updatedAt: savedUpdatedAt };
  } catch {
    setPendingCloudSync(userKey, true);
    return { status: 'offline' };
  }
}

export async function fetchLatestCloudWorkspaceIfNewer(params: {
  userKey: string;
  userId: string;
  knownUpdatedAt?: string;
  skipMetadataCheck?: boolean;
}): Promise<{ workspace: NotebookWorkspaceState; updatedAt: string } | null> {
  const { userKey, userId, knownUpdatedAt, skipMetadataCheck = false } = params;
  if (!isSupabaseConfigured || !userId) return null;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;

  const pendingLocal = hasPendingCloudSync(userKey);
  const lastCloudUpdatedAt = getLastCloudUpdatedAt(userId);

  try {
    if (!skipMetadataCheck) {
      const { data: meta, error: metaError } = await supabase
        .from(BASISNOTE_CLOUD_TABLE)
        .select('updated_at')
        .eq('user_id', userId)
        .maybeSingle();

      if (metaError || !meta?.updated_at) return null;
      if (
        !shouldAdoptCloudRevision({
          localUpdatedAt: knownUpdatedAt,
          lastCloudUpdatedAt,
          remoteUpdatedAt: meta.updated_at,
          hasPendingLocalChanges: pendingLocal,
        })
      ) {
        return null;
      }
    }

    const { data, error } = await supabase
      .from(BASISNOTE_CLOUD_TABLE)
      .select('workspace_data, updated_at')
      .eq('user_id', userId)
      .maybeSingle();

    if (error || !data?.workspace_data) return null;
    const parsed = parseNotebookWorkspaceState(data.workspace_data, Date.now());
    if (!parsed) return null;

    const rowUpdatedAt =
      typeof data.updated_at === 'string' && data.updated_at ? data.updated_at : parsed.updatedAt;
    const effectiveUpdatedAt =
      Date.parse(rowUpdatedAt) > (Date.parse(parsed.updatedAt || '') || 0)
        ? rowUpdatedAt
        : parsed.updatedAt || rowUpdatedAt;

    const shouldAdoptRow = shouldAdoptCloudRevision({
      localUpdatedAt: knownUpdatedAt,
      lastCloudUpdatedAt,
      remoteUpdatedAt: rowUpdatedAt,
      hasPendingLocalChanges: pendingLocal,
    });
    const shouldAdoptEffective = shouldAdoptCloudRevision({
      localUpdatedAt: knownUpdatedAt,
      lastCloudUpdatedAt,
      remoteUpdatedAt: effectiveUpdatedAt,
      hasPendingLocalChanges: pendingLocal,
    });

    if (!shouldAdoptRow && !shouldAdoptEffective) {
      return null;
    }

    const normalizedWorkspace: NotebookWorkspaceState = {
      ...parsed,
      updatedAt: effectiveUpdatedAt,
    };

    setLastCloudUpdatedAt(userId, rowUpdatedAt);
    await saveNotebookWorkspaceForUser(userKey, normalizedWorkspace);
    setPendingCloudSync(userKey, false);
    return {
      workspace: normalizedWorkspace,
      updatedAt: effectiveUpdatedAt,
    };
  } catch {
    return null;
  }
}

export interface LiveSyncSubscriptionOptions {
  userKey: string;
  userId?: string;
  getCurrentUpdatedAt: () => string | undefined;
  shouldSkipCloudPull?: () => boolean;
  onRemoteWorkspace: (
    workspace: NotebookWorkspaceState,
    source: 'tab' | 'cloud'
  ) => void;
}

export function subscribeNotebookLiveSync(
  options: LiveSyncSubscriptionOptions
): () => void {
  const {
    userKey,
    userId,
    getCurrentUpdatedAt,
    shouldSkipCloudPull,
    onRemoteWorkspace,
  } = options;
  const selfClientId = getNotebookSyncClientId();
  const cleanups: Array<() => void> = [];
  let isDisposed = false;
  let isFetchingCloud = false;
  let queuedCloudFetch = false;
  let broadcastEntry: ActiveRealtimeEntry | null = null;

  const pullCloudIfNewer = async (skipMetadataCheck = false) => {
    if (isDisposed || !userId || !isSupabaseConfigured) return;
    if (shouldSkipCloudPull?.()) return;
    if (isFetchingCloud) {
      queuedCloudFetch = true;
      return;
    }
    isFetchingCloud = true;
    try {
      const latest = await fetchLatestCloudWorkspaceIfNewer({
        userKey,
        userId,
        knownUpdatedAt: getCurrentUpdatedAt(),
        skipMetadataCheck,
      });
      if (!isDisposed && latest && !shouldSkipCloudPull?.()) {
        onRemoteWorkspace(latest.workspace, 'cloud');
      }
    } finally {
      isFetchingCloud = false;
      if (queuedCloudFetch && !isDisposed) {
        queuedCloudFetch = false;
        void pullCloudIfNewer(false);
      }
    }
  };

  // 1. Same-browser multi-tab instant sync via BroadcastChannel
  if (typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined') {
    try {
      const bc = new BroadcastChannel(LOCAL_BROADCAST_CHANNEL_NAME);
      bc.onmessage = (event: MessageEvent<LocalBroadcastMessage>) => {
        if (isDisposed) return;
        const msg = event.data;
        if (
          !msg ||
          msg.type !== 'workspace-updated' ||
          msg.userKey !== userKey ||
          msg.clientId === selfClientId
        ) {
          return;
        }
        if (!shouldAdoptRemoteWorkspace(getCurrentUpdatedAt(), msg.updatedAt)) {
          return;
        }
        const parsed = parseNotebookWorkspaceState(msg.workspace, Date.now());
        if (parsed) {
          onRemoteWorkspace(parsed, 'tab');
        }
      };
      cleanups.push(() => {
        try {
          bc.close();
        } catch {
          // Ignore close errors
        }
      });
    } catch {
      // Ignore BroadcastChannel errors
    }
  }

  // 2. Fallback same-browser cross-tab sync via localStorage 'storage' event
  if (typeof window !== 'undefined') {
    const lsKey = `sap_basis_notebook_v1:${userKey}`;
    const handleStorage = (event: StorageEvent) => {
      if (isDisposed || event.key !== lsKey || !event.newValue) return;
      try {
        const parsed = parseNotebookWorkspaceState(JSON.parse(event.newValue), Date.now());
        if (parsed && shouldAdoptRemoteWorkspace(getCurrentUpdatedAt(), parsed.updatedAt)) {
          onRemoteWorkspace(parsed, 'tab');
        }
      } catch {
        // Ignore parse errors
      }
    };
    window.addEventListener('storage', handleStorage);
    cleanups.push(() => window.removeEventListener('storage', handleStorage));
  }

  // 3A. Cross-browser / cross-device real-time sync via dedicated Supabase Broadcast channel
  // Kept strictly separate from postgres_changes so missing DB publication never breaks Broadcast.
  if (isSupabaseConfigured && userId && typeof supabase.channel === 'function') {
    let reconnectTimer: number | null = null;
    let activeChannel: RealtimeChannelLike | null = null;

    const teardownBroadcastChannel = () => {
      if (reconnectTimer !== null && typeof window !== 'undefined') {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      const ch = activeChannel;
      activeChannel = null;
      if (ch) {
        if (activeBroadcastChannels.get(userId)?.channel === ch) {
          activeBroadcastChannels.delete(userId);
        }
        if (broadcastEntry?.channel === ch) {
          broadcastEntry = null;
        }
        if (typeof supabase.removeChannel === 'function') {
          void supabase.removeChannel(ch);
        }
      }
    };

    const connectBroadcastChannel = () => {
      if (isDisposed) return;
      teardownBroadcastChannel();

      const channelName = `basisnote-broadcast:${userId}`;
      const channel = supabase.channel(channelName, {
        config: {
          broadcast: { self: false, ack: false },
        },
      });
      activeChannel = channel;

      const entry: ActiveRealtimeEntry = {
        channel,
        isSubscribed: false,
      };
      broadcastEntry = entry;
      activeBroadcastChannels.set(userId, entry);

      channel
        .on('broadcast', { event: 'workspace-updated' }, (message) => {
          if (isDisposed) return;
          const payload = message?.payload as
            | { clientId?: string; updatedAt?: string }
            | undefined;
          if (!payload || payload.clientId === selfClientId) return;
          void pullCloudIfNewer(true);
        })
        .subscribe((status) => {
          if (isDisposed || activeChannel !== channel) return;
          entry.isSubscribed = status === 'SUBSCRIBED';
          if (status === 'SUBSCRIBED') {
            if (reconnectTimer !== null && typeof window !== 'undefined') {
              window.clearTimeout(reconnectTimer);
              reconnectTimer = null;
            }
            // Reconcile state upon initial connect and after any WebSocket reconnect
            void pullCloudIfNewer(false);
          } else if (
            (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') &&
            typeof window !== 'undefined' &&
            reconnectTimer === null
          ) {
            reconnectTimer = window.setTimeout(() => {
              reconnectTimer = null;
              connectBroadcastChannel();
            }, 5000);
          }
        });
    };

    connectBroadcastChannel();
    cleanups.push(teardownBroadcastChannel);

    // 3B. Optional Postgres Changes channel (adds instant DB push when Realtime publication is enabled)
    const dbChannel = supabase.channel(`basisnote-db:${userId}`);
    dbChannel
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: BASISNOTE_CLOUD_TABLE,
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          if (isDisposed || shouldSkipCloudPull?.()) return;
          const record = payload.new as
            | { workspace_data?: unknown; updated_at?: string }
            | undefined;
          if (!record) return;
          const pendingLocal = hasPendingCloudSync(userKey);
          const lastCloudUpdatedAt = getLastCloudUpdatedAt(userId);
          if (
            record.updated_at &&
            !shouldAdoptCloudRevision({
              localUpdatedAt: getCurrentUpdatedAt(),
              lastCloudUpdatedAt,
              remoteUpdatedAt: record.updated_at,
              hasPendingLocalChanges: pendingLocal,
            })
          ) {
            return;
          }
          if (record.workspace_data) {
            const parsed = parseNotebookWorkspaceState(record.workspace_data, Date.now());
            if (parsed) {
              const rowUpdatedAt =
                typeof record.updated_at === 'string' && record.updated_at
                  ? record.updated_at
                  : parsed.updatedAt;
              const effectiveUpdatedAt =
                Date.parse(rowUpdatedAt) > (Date.parse(parsed.updatedAt || '') || 0)
                  ? rowUpdatedAt
                  : parsed.updatedAt || rowUpdatedAt;
              const normalized: NotebookWorkspaceState = {
                ...parsed,
                updatedAt: effectiveUpdatedAt,
              };
              setLastCloudUpdatedAt(userId, rowUpdatedAt);
              void saveNotebookWorkspaceForUser(userKey, normalized);
              setPendingCloudSync(userKey, false);
              onRemoteWorkspace(normalized, 'cloud');
              return;
            }
          }
          void pullCloudIfNewer(true);
        }
      )
      .subscribe();

    cleanups.push(() => {
      if (typeof supabase.removeChannel === 'function') {
        void supabase.removeChannel(dbChannel);
      }
    });
  }

  // 4. Reconcile on window focus, visibility restore, network reconnect, and lightweight background check
  // Ensures automatic cross-browser sync even when WebSockets are blocked by proxies or a window stays unfocused.
  if (typeof window !== 'undefined' && userId && isSupabaseConfigured) {
    let pollTimer: number | null = null;

    const scheduleNextPoll = () => {
      if (isDisposed) return;
      if (pollTimer !== null) {
        window.clearTimeout(pollTimer);
      }
      const intervalMs = broadcastEntry?.isSubscribed ? 4000 : 2500;
      pollTimer = window.setTimeout(() => {
        pollTimer = null;
        if (isDisposed) return;
        if (
          document.visibilityState === 'visible' &&
          navigator.onLine !== false &&
          !shouldSkipCloudPull?.()
        ) {
          void pullCloudIfNewer(false).finally(() => {
            scheduleNextPoll();
          });
        } else {
          scheduleNextPoll();
        }
      }, intervalMs);
    };

    scheduleNextPoll();

    const handleFocusOrOnline = () => {
      if (isDisposed) return;
      void pullCloudIfNewer(false);
    };
    const handleVisibilityChange = () => {
      if (!isDisposed && document.visibilityState === 'visible') {
        void pullCloudIfNewer(false);
      }
    };
    window.addEventListener('focus', handleFocusOrOnline);
    window.addEventListener('online', handleFocusOrOnline);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    cleanups.push(() => {
      if (pollTimer !== null) {
        window.clearTimeout(pollTimer);
        pollTimer = null;
      }
      window.removeEventListener('focus', handleFocusOrOnline);
      window.removeEventListener('online', handleFocusOrOnline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    });
  }

  return () => {
    isDisposed = true;
    for (const fn of cleanups) {
      fn();
    }
  };
}

export async function loadNotebookWorkspaceWithCloud(
  userKey: string,
  userId?: string,
  userEmail?: string
): Promise<CloudLoadResult> {
  const localStored = await loadStoredNotebookWorkspaceForUser(userKey);
  const pendingLocal = hasPendingCloudSync(userKey);

  if (!isSupabaseConfigured || !userId) {
    return {
      workspace: localStored || createDefaultWorkspaceState(),
      status: 'unconfigured',
      source: localStored ? 'local' : 'default',
    };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      workspace: localStored || createDefaultWorkspaceState(),
      status: 'offline',
      source: localStored ? 'local' : 'default',
    };
  }

  try {
    const { data, error } = await supabase
      .from(BASISNOTE_CLOUD_TABLE)
      .select('workspace_data, updated_at')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      const status: CloudSyncStatus = isMissingTableError(error) ? 'table_missing' : 'offline';
      return {
        workspace: localStored || createDefaultWorkspaceState(),
        status,
        source: localStored ? 'local' : 'default',
      };
    }

    const parsedCloud = data?.workspace_data
      ? parseNotebookWorkspaceState(data.workspace_data, Date.now())
      : null;

    const cloudRowUpdatedAt = typeof data?.updated_at === 'string' ? data.updated_at : undefined;

    const resolution = resolveInitialWorkspaceSync({
      local: localStored,
      cloud: parsedCloud
        ? {
            workspace: parsedCloud,
            updatedAt: cloudRowUpdatedAt,
          }
        : null,
      hasPendingLocalChanges: pendingLocal,
    });

    if (cloudRowUpdatedAt) {
      setLastCloudUpdatedAt(userId, cloudRowUpdatedAt);
    }

    const resolvedWorkspace: NotebookWorkspaceState =
      resolution.source === 'cloud' &&
      cloudRowUpdatedAt &&
      Date.parse(cloudRowUpdatedAt) > (Date.parse(resolution.workspace.updatedAt || '') || 0)
        ? { ...resolution.workspace, updatedAt: cloudRowUpdatedAt }
        : resolution.workspace;

    if (resolution.shouldSaveLocally) {
      await saveNotebookWorkspaceForUser(userKey, resolvedWorkspace);
      setPendingCloudSync(userKey, false);
    }

    let finalStatus: CloudSyncStatus = 'cloud';
    if (resolution.shouldPushToCloud) {
      const pushRes = await saveNotebookWorkspaceToCloud(
        userKey,
        resolvedWorkspace,
        userId,
        userEmail
      );
      finalStatus = pushRes.status;
    }

    return {
      workspace: resolvedWorkspace,
      status: finalStatus,
      source: resolution.source,
    };
  } catch {
    return {
      workspace: localStored || createDefaultWorkspaceState(),
      status: 'offline',
      source: localStored ? 'local' : 'default',
    };
  }
}
