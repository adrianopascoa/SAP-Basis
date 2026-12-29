import type { NotebookWorkspaceState } from '../types/notebook';
import { getSupabaseDiagnosticHost, isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  createDefaultWorkspaceState,
  loadStoredNotebookWorkspaceForUser,
  parseNotebookWorkspaceState,
  purgeExpiredTrashedNotebooks,
  saveNotebookWorkspaceForUser,
} from './notebookStorage';

export const BASISNOTE_CLOUD_TABLE = 'basisnote_workspaces';
export const LIVE_SYNC_POLL_CONNECTED_MS = 120_000;
export const LIVE_SYNC_POLL_FALLBACK_MS = 30_000;
const MIN_FOCUS_PULL_COOLDOWN_MS = 45_000;
const PENDING_SYNC_PREFIX = 'sap_basis_notebook_pending_v1:';
const LOCAL_BROADCAST_CHANNEL_NAME = 'basisnote_live_sync_v1';

export function getLiveSyncPollIntervalMs(isRealtimeSubscribed: boolean): number {
  return isRealtimeSubscribed ? LIVE_SYNC_POLL_CONNECTED_MS : LIVE_SYNC_POLL_FALLBACK_MS;
}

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
  | 'error'
  | 'table_missing'
  | 'unconfigured';

export type CloudSyncErrorKind =
  | 'network'
  | 'auth'
  | 'permission'
  | 'table_missing'
  | 'schema'
  | 'payload_too_large'
  | 'unknown';

export interface CloudWorkspaceHeavyItem {
  label: string;
  sizeLabel: string;
}

export interface CloudSyncDiagnostics {
  kind: CloudSyncErrorKind;
  code?: string;
  message: string;
  userActionHint: string;
  technicalDetail?: string;
  heavyItems?: CloudWorkspaceHeavyItem[];
}

export interface CloudLoadResult {
  workspace: NotebookWorkspaceState;
  status: CloudSyncStatus;
  source: 'cloud' | 'local' | 'default';
  error?: CloudSyncDiagnostics;
}

export interface CloudSaveResult {
  status: CloudSyncStatus;
  updatedAt?: string;
  error?: CloudSyncDiagnostics;
}

export const BASISNOTE_CLOUD_SETUP_SQL = `-- Execute no SQL Editor do seu projeto Supabase
create table if not exists public.basisnote_workspaces (
  user_id uuid primary key references auth.users(id) on delete cascade,
  user_email text,
  workspace_data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.basisnote_workspaces enable row level security;

drop policy if exists "basisnote_select_own" on public.basisnote_workspaces;
create policy "basisnote_select_own"
  on public.basisnote_workspaces for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "basisnote_insert_own" on public.basisnote_workspaces;
create policy "basisnote_insert_own"
  on public.basisnote_workspaces for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "basisnote_update_own" on public.basisnote_workspaces;
create policy "basisnote_update_own"
  on public.basisnote_workspaces for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "basisnote_delete_own" on public.basisnote_workspaces;
create policy "basisnote_delete_own"
  on public.basisnote_workspaces for delete
  to authenticated
  using (auth.uid() = user_id);`;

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

interface SupabaseErrorLike {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
  status?: number;
  name?: string;
}

let omitUserEmailColumn = false;
let avoidOnConflictUpsert = false;

function extractErrorLike(err: unknown): SupabaseErrorLike {
  if (!err || typeof err !== 'object') {
    return { message: typeof err === 'string' ? err : String(err ?? '') };
  }
  const obj = err as Record<string, unknown>;
  return {
    code: typeof obj.code === 'string' ? obj.code : undefined,
    message: typeof obj.message === 'string' ? obj.message : undefined,
    details: typeof obj.details === 'string' ? obj.details : undefined,
    hint: typeof obj.hint === 'string' ? obj.hint : undefined,
    status: typeof obj.status === 'number' ? obj.status : undefined,
    name: typeof obj.name === 'string' ? obj.name : undefined,
  };
}

function isMissingTableError(error: SupabaseErrorLike | null): boolean {
  if (!error) return false;
  const code = (error.code || '').toUpperCase();
  const msg = `${error.message || ''} ${error.details || ''}`.toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table') ||
    error.status === 404
  );
}

function isMissingUserEmailColumnError(error: SupabaseErrorLike | null): boolean {
  if (!error) return false;
  const code = (error.code || '').toUpperCase();
  const msg = `${error.message || ''} ${error.details || ''}`.toLowerCase();
  return (
    msg.includes('user_email') &&
    (code === 'PGRST204' ||
      code === '42703' ||
      msg.includes('column') ||
      msg.includes('schema cache') ||
      msg.includes('does not exist'))
  );
}

function isMissingConflictConstraintError(error: SupabaseErrorLike | null): boolean {
  if (!error) return false;
  const code = (error.code || '').toUpperCase();
  const msg = `${error.message || ''} ${error.details || ''}`.toLowerCase();
  return (
    code === '42P10' ||
    msg.includes('no unique or exclusion constraint') ||
    msg.includes('on conflict')
  );
}

function stripStackTraceFrames(text: string): string {
  return text
    .replace(/\bat\s+(?:async\s+)?[^\s]*https?:\/\/\S+/gi, '')
    .replace(/\bhttps?:\/\/\S+\/assets\/\S+/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeDiagnosticParts(parts: Array<string | undefined>): string {
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const part of parts) {
    if (!part) continue;
    const stripped = stripStackTraceFrames(part);
    if (!stripped) continue;
    const key = stripped.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push(stripped);
  }
  return cleaned.join(' — ');
}

function formatByteSizeLabel(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function estimateWorkspacePayloadBytes(workspace: NotebookWorkspaceState): number {
  try {
    const json = JSON.stringify(workspace);
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(json).length;
    }
    return json.length;
  } catch {
    return 0;
  }
}

export function classifySupabaseSyncError(
  err: unknown,
  isOnline: boolean = typeof navigator === 'undefined' ? true : navigator.onLine !== false
): CloudSyncDiagnostics {
  if (!isOnline) {
    return {
      kind: 'network',
      message: 'Navegador sem conexão com a internet.',
      userActionHint: 'Suas notas estão seguras no navegador e serão enviadas assim que a conexão voltar.',
    };
  }

  const parsed = extractErrorLike(err);
  const code = (parsed.code || '').toUpperCase();
  const rawMsg = sanitizeDiagnosticParts([parsed.message, parsed.details, parsed.hint]);
  const msg = rawMsg.toLowerCase();
  const supabaseHost = getSupabaseDiagnosticHost();
  const hostSuffix = supabaseHost ? ` (${supabaseHost})` : '';

  if (isMissingTableError(parsed)) {
    return {
      kind: 'table_missing',
      code: code || undefined,
      message: rawMsg || 'Tabela basisnote_workspaces não encontrada no Supabase.',
      userActionHint: 'Crie a tabela basisnote_workspaces no Supabase usando o script SQL abaixo.',
    };
  }

  if (
    parsed.status === 401 ||
    code === 'PGRST301' ||
    code === 'PGRST302' ||
    msg.includes('jwt') ||
    msg.includes('expired') ||
    msg.includes('unauthorized') ||
    msg.includes('invalid claim') ||
    msg.includes('auth session missing')
  ) {
    return {
      kind: 'auth',
      code: code || (parsed.status ? String(parsed.status) : undefined),
      message: rawMsg || 'Sessão de autenticação expirada ou inválida.',
      userActionHint: 'Clique em "Sincronizar agora" ou faça login novamente para renovar a sessão.',
    };
  }

  if (
    code === '42501' ||
    parsed.status === 403 ||
    msg.includes('row-level security') ||
    msg.includes('permission denied') ||
    msg.includes('insufficient_privilege')
  ) {
    return {
      kind: 'permission',
      code: code || (parsed.status ? String(parsed.status) : undefined),
      message: rawMsg || 'Permissão negada pelas políticas de segurança (RLS) no Supabase.',
      userActionHint: 'Verifique as políticas RLS da tabela basisnote_workspaces para usuários autenticados.',
    };
  }

  if (
    code === 'PGRST204' ||
    code === '42703' ||
    code === '42P10' ||
    code === '23503' ||
    msg.includes('schema cache') ||
    msg.includes('column') ||
    msg.includes('on conflict')
  ) {
    return {
      kind: 'schema',
      code: code || undefined,
      message: rawMsg || 'Estrutura da tabela basisnote_workspaces incompatível no Supabase.',
      userActionHint: 'Execute o SQL de configuração no Supabase para garantir colunas e chave primária corretas.',
    };
  }

  if (
    parsed.status === 413 ||
    code === '57014' ||
    code === '54000' ||
    msg.includes('payload too large') ||
    msg.includes('request entity too large') ||
    msg.includes('statement timeout') ||
    msg.includes('value too long')
  ) {
    return {
      kind: 'payload_too_large',
      code: code || (parsed.status ? String(parsed.status) : undefined),
      message: rawMsg || 'O caderno excedeu o tamanho ou tempo limite de envio para a nuvem.',
      userActionHint: 'Remova anexos ou imagens muito grandes e tente sincronizar novamente.',
    };
  }

  if (
    parsed.status === 540 ||
    parsed.status === 502 ||
    parsed.status === 503 ||
    parsed.status === 504 ||
    msg.includes('project is paused') ||
    parsed.name === 'TypeError' ||
    parsed.name === 'AbortError' ||
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('load failed') ||
    msg.includes('err_internet_disconnected') ||
    msg.includes('timeout') ||
    msg.includes('aborted') ||
    msg.includes('econnrefused') ||
    msg.includes('enotfound')
  ) {
    const isPaused = parsed.status === 540 || msg.includes('project is paused');
    const isTimeout =
      parsed.name === 'AbortError' || msg.includes('timeout') || msg.includes('aborted');
    const technicalDetail = isTimeout
      ? 'Tempo limite de conexão excedido (25s).'
      : parsed.status
        ? `HTTP ${parsed.status}${rawMsg ? ` — ${rawMsg.slice(0, 120)}` : ''}`
        : rawMsg
          ? rawMsg.slice(0, 140)
          : undefined;
    return {
      kind: 'network',
      code: code || (parsed.status ? String(parsed.status) : undefined),
      message: isPaused
        ? `O projeto Supabase${hostSuffix} está pausado ou temporariamente indisponível.`
        : `Não foi possível conectar ao servidor Supabase${hostSuffix}.`,
      userActionHint: isPaused
        ? 'Acesse o painel do Supabase e clique em "Restore project" para reativar a sincronização na nuvem.'
        : 'Verifique se a rede/VPN/firewall corporativo ou bloqueadores do navegador permitem conexões para *.supabase.co e clique em "Sincronizar agora".',
      technicalDetail,
    };
  }

  return {
    kind: 'unknown',
    code: code || (parsed.status ? String(parsed.status) : undefined),
    message: rawMsg || 'Erro inesperado ao sincronizar com o Supabase.',
    userActionHint: 'Tente sincronizar novamente em alguns instantes.',
  };
}

export function diagnosticsToCloudStatus(diagnostics: CloudSyncDiagnostics): CloudSyncStatus {
  if (diagnostics.kind === 'table_missing') return 'table_missing';
  if (diagnostics.kind === 'network') return 'offline';
  return 'error';
}

export function buildCloudWorkspacePayload(
  workspace: NotebookWorkspaceState,
  mode: 'full' | 'compact-versions' | 'no-versions'
): NotebookWorkspaceState {
  if (mode === 'full') return workspace;
  const trimPageVersions = <T extends { versions?: unknown[] }>(pg: T): T => {
    if (!pg.versions || pg.versions.length === 0) return pg;
    if (mode === 'no-versions') {
      return { ...pg, versions: undefined };
    }
    return pg.versions.length > 2 ? { ...pg, versions: pg.versions.slice(0, 2) } : pg;
  };
  return {
    ...workspace,
    notebooks: workspace.notebooks.map((nb) => ({
      ...nb,
      tabs: nb.tabs.map((tab) => ({
        ...tab,
        pages: tab.pages.map(trimPageVersions),
      })),
      trashedPages: nb.trashedPages?.map((tp) => ({
        ...tp,
        page: trimPageVersions(tp.page),
      })),
    })),
    trashedNotebooks: workspace.trashedNotebooks.map((tn) => ({
      ...tn,
      notebook: {
        ...tn.notebook,
        tabs: tn.notebook.tabs.map((tab) => ({
          ...tab,
          pages: tab.pages.map(trimPageVersions),
        })),
        trashedPages: tn.notebook.trashedPages?.map((tp) => ({
          ...tp,
          page: trimPageVersions(tp.page),
        })),
      },
    })),
  };
}

const EMBEDDED_DATA_IMAGE_RE =
  /data:image\/(?:png|jpeg|jpg|webp|bmp);base64,[A-Za-z0-9+/=]+/gi;
const CLOUD_IMAGE_CACHE_MAX = 80;
const cloudImageRecompressCache = new Map<string, string>();
let rejectedPayloadBytesThreshold: number | null = null;

function estimateStringUtf8Bytes(str: string): number {
  if (!str) return 0;
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str).length;
  }
  return str.length;
}

export function inspectHeavyWorkspaceItems(
  workspace: NotebookWorkspaceState,
  limit = 3
): CloudWorkspaceHeavyItem[] {
  const candidates: Array<{ label: string; bytes: number }> = [];

  const analyzePage = (
    contextPrefix: string,
    pg: NotebookWorkspaceState['notebooks'][number]['tabs'][number]['pages'][number]
  ) => {
    const htmlBytes =
      estimateStringUtf8Bytes(pg.htmlContent || '') +
      (pg.noteContainers || []).reduce(
        (sum, c) => sum + estimateStringUtf8Bytes(c.htmlContent || ''),
        0
      );
    let attBytes = 0;
    let heaviestAttName = '';
    let heaviestAttBytes = 0;
    for (const att of pg.attachments || []) {
      const b = estimateStringUtf8Bytes(att.dataUrl || '');
      attBytes += b;
      if (b > heaviestAttBytes) {
        heaviestAttBytes = b;
        heaviestAttName = att.name || 'anexo';
      }
    }
    const versionsBytes = (pg.versions || []).reduce(
      (sum, v) =>
        sum +
        estimateStringUtf8Bytes(v.htmlContent || '') +
        (v.noteContainers || []).reduce(
          (s, c) => s + estimateStringUtf8Bytes(c.htmlContent || ''),
          0
        ),
      0
    );
    const total = htmlBytes + attBytes + versionsBytes;
    if (total < 80_000) return;

    const pageName = (pg.title || 'Sem título').trim().slice(0, 42);
    let detail = '';
    if (heaviestAttBytes >= htmlBytes && heaviestAttName) {
      detail = ` — anexo: ${heaviestAttName.slice(0, 32)}`;
    } else if (htmlBytes > 120_000) {
      const imgCount =
        (pg.htmlContent?.match(/data:image\//gi)?.length || 0) +
        (pg.noteContainers || []).reduce(
          (n, c) => n + (c.htmlContent?.match(/data:image\//gi)?.length || 0),
          0
        );
      if (imgCount > 0) {
        detail = ` — ${imgCount} ${imgCount === 1 ? 'imagem' : 'imagens'}`;
      }
    }
    candidates.push({
      label: `${contextPrefix} / ${pageName}${detail}`,
      bytes: total,
    });
  };

  for (const nb of workspace.notebooks) {
    const nbName = (nb.title || 'Caderno').trim().slice(0, 24);
    for (const tab of nb.tabs) {
      const tabName = (tab.name || 'Aba').trim().slice(0, 20);
      for (const pg of tab.pages) {
        analyzePage(`${nbName} › ${tabName}`, pg);
      }
    }
    for (const tp of nb.trashedPages || []) {
      analyzePage(`Lixeira (${nbName})`, tp.page);
    }
  }

  for (const tn of workspace.trashedNotebooks) {
    const tnBytes = estimateStringUtf8Bytes(JSON.stringify(tn));
    if (tnBytes >= 80_000) {
      candidates.push({
        label: `Lixeira: ${(tn.notebook.title || 'Caderno excluído').trim().slice(0, 32)}`,
        bytes: tnBytes,
      });
    }
  }

  return candidates
    .sort((a, b) => b.bytes - a.bytes)
    .slice(0, Math.max(1, limit))
    .map((item) => ({
      label: item.label,
      sizeLabel: formatByteSizeLabel(item.bytes),
    }));
}

async function recompressDataImageUrlInBrowser(
  dataUrl: string,
  maxWidth: number,
  quality: number
): Promise<string> {
  if (typeof document === 'undefined' || dataUrl.length < 45_000) {
    return dataUrl;
  }
  const cacheKey = `${maxWidth}:${quality}:${dataUrl}`;
  const cached = cloudImageRecompressCache.get(cacheKey);
  if (cached) return cached;

  const compressed = await new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const webp = canvas.toDataURL('image/webp', quality);
        resolve(webp && webp.length < dataUrl.length * 0.92 ? webp : dataUrl);
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });

  if (cloudImageRecompressCache.size >= CLOUD_IMAGE_CACHE_MAX) {
    const oldestKey = cloudImageRecompressCache.keys().next().value;
    if (oldestKey) cloudImageRecompressCache.delete(oldestKey);
  }
  cloudImageRecompressCache.set(cacheKey, compressed);
  return compressed;
}

export async function optimizeWorkspaceImagesForCloud(
  workspace: NotebookWorkspaceState,
  options?: {
    maxWidth?: number;
    quality?: number;
    compressDataUrl?: (dataUrl: string) => Promise<string>;
  }
): Promise<NotebookWorkspaceState> {
  const maxWidth = options?.maxWidth ?? 1150;
  const quality = options?.quality ?? 0.74;
  const compressor =
    options?.compressDataUrl ??
    ((url: string) => recompressDataImageUrlInBrowser(url, maxWidth, quality));

  if (typeof document === 'undefined' && !options?.compressDataUrl) {
    return workspace;
  }

  const replacements = new Map<string, string>();
  const collectMatches = (text: string | undefined) => {
    if (!text) return;
    EMBEDDED_DATA_IMAGE_RE.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = EMBEDDED_DATA_IMAGE_RE.exec(text)) !== null) {
      const url = m[0];
      if (url.length >= 45_000 && !replacements.has(url)) {
        replacements.set(url, url);
      }
    }
  };

  for (const nb of workspace.notebooks) {
    for (const tab of nb.tabs) {
      for (const pg of tab.pages) {
        collectMatches(pg.htmlContent);
        for (const c of pg.noteContainers || []) {
          collectMatches(c.htmlContent);
        }
        for (const att of pg.attachments || []) {
          if (att.dataUrl && att.dataUrl.length >= 45_000) {
            collectMatches(att.dataUrl);
          }
        }
      }
    }
  }

  if (replacements.size === 0) return workspace;

  for (const original of Array.from(replacements.keys())) {
    const next = await compressor(original);
    if (next && next.length < original.length * 0.92) {
      replacements.set(original, next);
    }
  }

  const replaceInString = (text: string): string => {
    if (!text || !text.includes('data:image/')) return text;
    return text.replace(EMBEDDED_DATA_IMAGE_RE, (match) => replacements.get(match) || match);
  };

  return {
    ...workspace,
    notebooks: workspace.notebooks.map((nb) => ({
      ...nb,
      tabs: nb.tabs.map((tab) => ({
        ...tab,
        pages: tab.pages.map((pg) => ({
          ...pg,
          htmlContent: replaceInString(pg.htmlContent),
          noteContainers: pg.noteContainers?.map((c) => ({
            ...c,
            htmlContent: replaceInString(c.htmlContent),
          })),
          attachments: pg.attachments.map((att) => {
            const nextUrl = replaceInString(att.dataUrl);
            return nextUrl === att.dataUrl ? att : { ...att, dataUrl: nextUrl };
          }),
        })),
      })),
    })),
  };
}

async function ensureActiveSessionForSync(
  forceRefresh = false
): Promise<{ ok: boolean; error?: unknown }> {
  try {
    if (!forceRefresh && typeof supabase.auth?.getSession === 'function') {
      const { data, error } = await supabase.auth.getSession();
      if (error) return { ok: false, error };
      const session = data?.session;
      if (session) {
        const expiresAtMs = (session.expires_at ?? 0) * 1000;
        if (!expiresAtMs || expiresAtMs - Date.now() > 30_000) {
          return { ok: true };
        }
      }
    }

    if (typeof supabase.auth?.refreshSession === 'function') {
      const { data, error } = await supabase.auth.refreshSession();
      if (error || !data?.session) {
        return { ok: false, error: error || new Error('Auth session missing') };
      }
      return { ok: true };
    }

    return { ok: true };
  } catch (err) {
    return { ok: false, error: err };
  }
}

async function writeWorkspaceRow(params: {
  userId: string;
  userEmail?: string;
  workspace: NotebookWorkspaceState;
  updatedAt: string;
  includeEmail: boolean;
  useSelectUpdateFallback: boolean;
}): Promise<{ data: { updated_at?: string } | null; error: SupabaseErrorLike | null }> {
  const { userId, userEmail, workspace, updatedAt, includeEmail, useSelectUpdateFallback } = params;
  const rowPayload: Record<string, unknown> = {
    user_id: userId,
    workspace_data: workspace,
    updated_at: updatedAt,
  };
  if (includeEmail) {
    rowPayload.user_email = userEmail || null;
  }

  if (!useSelectUpdateFallback) {
    const res = await supabase
      .from(BASISNOTE_CLOUD_TABLE)
      .upsert(rowPayload, { onConflict: 'user_id' })
      .select('updated_at')
      .maybeSingle();
    return {
      data: (res.data as { updated_at?: string } | null) ?? null,
      error: (res.error as SupabaseErrorLike | null) ?? null,
    };
  }

  const existing = await supabase
    .from(BASISNOTE_CLOUD_TABLE)
    .select('user_id')
    .eq('user_id', userId)
    .maybeSingle();

  if (existing.error) {
    return { data: null, error: existing.error as SupabaseErrorLike };
  }

  if (existing.data) {
    const updatePayload: Record<string, unknown> = {
      workspace_data: workspace,
      updated_at: updatedAt,
    };
    if (includeEmail) {
      updatePayload.user_email = userEmail || null;
    }
    const res = await supabase
      .from(BASISNOTE_CLOUD_TABLE)
      .update(updatePayload)
      .eq('user_id', userId)
      .select('updated_at')
      .maybeSingle();
    return {
      data: (res.data as { updated_at?: string } | null) ?? null,
      error: (res.error as SupabaseErrorLike | null) ?? null,
    };
  }

  const res = await supabase
    .from(BASISNOTE_CLOUD_TABLE)
    .insert(rowPayload)
    .select('updated_at')
    .maybeSingle();
  return {
    data: (res.data as { updated_at?: string } | null) ?? null,
    error: (res.error as SupabaseErrorLike | null) ?? null,
  };
}

async function probeSupabaseConnectivity(userId: string): Promise<boolean> {
  try {
    const res = await supabase
      .from(BASISNOTE_CLOUD_TABLE)
      .select('updated_at')
      .eq('user_id', userId)
      .maybeSingle();
    if (!res.error) return true;
    return classifySupabaseSyncError(res.error).kind !== 'network';
  } catch {
    return false;
  }
}

const lastSyncedPayloadDigestByUser = new Map<string, string>();

function computeWorkspaceContentDigest(workspace: NotebookWorkspaceState): string {
  // Exclude volatile updatedAt so identical content skips redundant Supabase upserts
  const raw = JSON.stringify({
    notebooks: workspace.notebooks,
    trashedNotebooks: workspace.trashedNotebooks,
    activeNotebookId: workspace.activeNotebookId,
  });
  let hash = 0x811c9dc5;
  for (let i = 0; i < raw.length; i += 1) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `${raw.length}:${(hash >>> 0).toString(16)}`;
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
    return {
      status: 'offline',
      error: classifySupabaseSyncError(null, false),
    };
  }

  const prunedTrash = Array.isArray(workspace.trashedNotebooks)
    ? purgeExpiredTrashedNotebooks(workspace.trashedNotebooks)
    : undefined;
  const effectiveWorkspace: NotebookWorkspaceState =
    prunedTrash && prunedTrash.length !== workspace.trashedNotebooks?.length
      ? { ...workspace, trashedNotebooks: prunedTrash }
      : workspace;

  const contentDigest = computeWorkspaceContentDigest(effectiveWorkspace);
  if (lastSyncedPayloadDigestByUser.get(userId) === contentDigest) {
    setPendingCloudSync(userKey, false);
    return { status: 'cloud', updatedAt: effectiveWorkspace.updatedAt };
  }

  const updatedAt = effectiveWorkspace.updatedAt || new Date().toISOString();
  const payloadBytes = estimateWorkspacePayloadBytes(effectiveWorkspace);

  const attemptSave = async (
    payloadWorkspace: NotebookWorkspaceState,
    refreshedAuth = false
  ): Promise<{ savedUpdatedAt?: string; error?: unknown }> => {
    let res = await writeWorkspaceRow({
      userId,
      userEmail,
      workspace: payloadWorkspace,
      updatedAt,
      includeEmail: !omitUserEmailColumn,
      useSelectUpdateFallback: avoidOnConflictUpsert,
    });

    if (res.error && isMissingUserEmailColumnError(res.error)) {
      omitUserEmailColumn = true;
      res = await writeWorkspaceRow({
        userId,
        userEmail,
        workspace: payloadWorkspace,
        updatedAt,
        includeEmail: false,
        useSelectUpdateFallback: avoidOnConflictUpsert,
      });
    }

    if (res.error && isMissingConflictConstraintError(res.error) && !avoidOnConflictUpsert) {
      avoidOnConflictUpsert = true;
      res = await writeWorkspaceRow({
        userId,
        userEmail,
        workspace: payloadWorkspace,
        updatedAt,
        includeEmail: !omitUserEmailColumn,
        useSelectUpdateFallback: true,
      });
    }

    if (res.error) {
      const diag = classifySupabaseSyncError(res.error);
      if (diag.kind === 'auth' && !refreshedAuth) {
        const refreshed = await ensureActiveSessionForSync(true);
        if (refreshed.ok) {
          return attemptSave(payloadWorkspace, true);
        }
      }
      return { error: res.error };
    }

    const savedUpdatedAt =
      typeof res.data?.updated_at === 'string' && res.data.updated_at
        ? res.data.updated_at
        : updatedAt;
    return { savedUpdatedAt };
  };

  try {
    const sessionCheck = await ensureActiveSessionForSync(false);
    if (!sessionCheck.ok) {
      const diag = classifySupabaseSyncError(sessionCheck.error);
      if (diag.kind === 'auth') {
        setPendingCloudSync(userKey, true);
        console.warn('[BasisNote CloudSync] Sessão ausente ou expirada ao salvar:', diag.message);
        return { status: 'error', error: diag };
      }
    }

    let lastAttemptedPayload = effectiveWorkspace;
    let lastAttemptedBytes = payloadBytes;
    const shouldPreOptimize =
      (rejectedPayloadBytesThreshold !== null && payloadBytes >= rejectedPayloadBytesThreshold) ||
      payloadBytes > 300_000;

    let result: { savedUpdatedAt?: string; error?: unknown };

    if (shouldPreOptimize) {
      const compactWs = buildCloudWorkspacePayload(effectiveWorkspace, 'compact-versions');
      const optimizedWs = await optimizeWorkspaceImagesForCloud(compactWs, {
        maxWidth: 1150,
        quality: 0.74,
      });
      const optimizedBytes = estimateWorkspacePayloadBytes(optimizedWs);
      if (optimizedBytes <= Math.min(payloadBytes - 25_000, payloadBytes * 0.85)) {
        lastAttemptedPayload = optimizedWs;
        lastAttemptedBytes = optimizedBytes;
      }
      result = await attemptSave(lastAttemptedPayload);
    } else {
      result = await attemptSave(effectiveWorkspace);
    }

    if (result.error) {
      const firstDiag = classifySupabaseSyncError(result.error);
      const shouldTryCompact =
        firstDiag.kind === 'payload_too_large' ||
        (firstDiag.kind === 'network' && lastAttemptedBytes > 150_000);

      const isMeaningfullySmaller = (nextBytes: number, baseBytes: number) =>
        nextBytes <= Math.min(baseBytes - 25_000, baseBytes * 0.85);

      if (shouldTryCompact) {
        const noVersionsPayload = buildCloudWorkspacePayload(workspace, 'no-versions');
        const noVersionsBytes = estimateWorkspacePayloadBytes(noVersionsPayload);
        if (isMeaningfullySmaller(noVersionsBytes, lastAttemptedBytes)) {
          lastAttemptedPayload = noVersionsPayload;
          lastAttemptedBytes = noVersionsBytes;
          result = await attemptSave(noVersionsPayload);
        }

        if (result.error) {
          const nextKind = classifySupabaseSyncError(result.error).kind;
          if (nextKind === 'payload_too_large' || nextKind === 'network') {
            const optPass1 = await optimizeWorkspaceImagesForCloud(noVersionsPayload, {
              maxWidth: 1150,
              quality: 0.74,
            });
            const optPass1Bytes = estimateWorkspacePayloadBytes(optPass1);
            if (optPass1Bytes <= lastAttemptedBytes - 16_384) {
              lastAttemptedPayload = optPass1;
              lastAttemptedBytes = optPass1Bytes;
              result = await attemptSave(optPass1);
            }

            if (result.error && lastAttemptedBytes > 750_000) {
              const optPass2 = await optimizeWorkspaceImagesForCloud(noVersionsPayload, {
                maxWidth: 860,
                quality: 0.58,
              });
              const optPass2Bytes = estimateWorkspacePayloadBytes(optPass2);
              if (optPass2Bytes <= lastAttemptedBytes - 16_384) {
                lastAttemptedPayload = optPass2;
                lastAttemptedBytes = optPass2Bytes;
                result = await attemptSave(optPass2);
              }
            }
          }
        }
      }
    }

    if (result.error) {
      let diag = classifySupabaseSyncError(result.error);
      if (diag.kind === 'payload_too_large') {
        rejectedPayloadBytesThreshold = Math.min(
          rejectedPayloadBytesThreshold ?? Number.POSITIVE_INFINITY,
          lastAttemptedBytes
        );
        diag = {
          ...diag,
          heavyItems: inspectHeavyWorkspaceItems(workspace, 3),
        };
      } else if (diag.kind === 'network' && lastAttemptedBytes > 150_000) {
        const serverReachable = await probeSupabaseConnectivity(userId);
        if (serverReachable) {
          rejectedPayloadBytesThreshold = Math.min(
            rejectedPayloadBytesThreshold ?? Number.POSITIVE_INFINITY,
            lastAttemptedBytes
          );
          const sizeLabel = formatByteSizeLabel(lastAttemptedBytes);
          diag = {
            kind: 'payload_too_large',
            code: diag.code,
            message: `A conexão com a nuvem está ativa, mas o envio dos dados (${sizeLabel}) foi recusado pelo limite da rede ou do Supabase.`,
            userActionHint:
              'Remova ou reduza os itens mais pesados abaixo (incluindo anexos ou itens na Lixeira) e clique em "Sincronizar agora".',
            heavyItems: inspectHeavyWorkspaceItems(workspace, 3),
          };
        }
      }
      setPendingCloudSync(userKey, true);
      console.warn('[BasisNote CloudSync] Falha ao salvar na nuvem:', diag);
      return {
        status: diagnosticsToCloudStatus(diag),
        error: diag,
      };
    }

    if (
      rejectedPayloadBytesThreshold !== null &&
      lastAttemptedBytes >= rejectedPayloadBytesThreshold
    ) {
      rejectedPayloadBytesThreshold = null;
    }

    const savedUpdatedAt = result.savedUpdatedAt || updatedAt;
    lastSyncedPayloadDigestByUser.set(userId, contentDigest);
    setPendingCloudSync(userKey, false);
    setLastCloudUpdatedAt(userId, savedUpdatedAt);
    notifyCloudRealtimePeers(userId, savedUpdatedAt);
    return { status: 'cloud', updatedAt: savedUpdatedAt };
  } catch (err) {
    const diag = classifySupabaseSyncError(err);
    setPendingCloudSync(userKey, true);
    console.warn('[BasisNote CloudSync] Exceção ao salvar na nuvem:', diag);
    return {
      status: diagnosticsToCloudStatus(diag),
      error: diag,
    };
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
          if (
            payload.updatedAt &&
            !shouldAdoptCloudRevision({
              localUpdatedAt: getCurrentUpdatedAt(),
              lastCloudUpdatedAt: getLastCloudUpdatedAt(userId),
              remoteUpdatedAt: payload.updatedAt,
              hasPendingLocalChanges: hasPendingCloudSync(userKey),
            })
          ) {
            return;
          }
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
  }

  // 4. Reconcile on window focus, visibility restore, network reconnect, and low-frequency fallback poll
  // Keeps DB reads minimal while still syncing automatically if WebSockets are blocked by proxies.
  if (typeof window !== 'undefined' && userId && isSupabaseConfigured) {
    let pollTimer: number | null = null;
    let lastFocusPullAt = 0;

    const scheduleNextPoll = () => {
      if (isDisposed) return;
      if (pollTimer !== null) {
        window.clearTimeout(pollTimer);
      }
      const intervalMs = getLiveSyncPollIntervalMs(Boolean(broadcastEntry?.isSubscribed));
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

    const triggerThrottledPull = () => {
      if (isDisposed) return;
      const now = Date.now();
      if (now - lastFocusPullAt < MIN_FOCUS_PULL_COOLDOWN_MS) return;
      lastFocusPullAt = now;
      void pullCloudIfNewer(false);
    };

    const handleOnline = () => {
      if (isDisposed) return;
      lastFocusPullAt = Date.now();
      void pullCloudIfNewer(false);
    };
    const handleVisibilityChange = () => {
      if (!isDisposed && document.visibilityState === 'visible') {
        triggerThrottledPull();
      }
    };
    window.addEventListener('focus', triggerThrottledPull);
    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    cleanups.push(() => {
      if (pollTimer !== null) {
        window.clearTimeout(pollTimer);
        pollTimer = null;
      }
      window.removeEventListener('focus', triggerThrottledPull);
      window.removeEventListener('online', handleOnline);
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

export type MetadataFirstDecision =
  | 'use-local-up-to-date'
  | 'push-local'
  | 'fetch-cloud';

export function evaluateMetadataFirstSync(params: {
  localUpdatedAt?: string;
  localIsDefaultEmpty: boolean;
  cloudRowUpdatedAt?: string | null;
  hasPendingLocalChanges: boolean;
}): MetadataFirstDecision {
  const { localUpdatedAt, localIsDefaultEmpty, cloudRowUpdatedAt, hasPendingLocalChanges } = params;

  if (localIsDefaultEmpty) {
    return cloudRowUpdatedAt ? 'fetch-cloud' : 'use-local-up-to-date';
  }

  if (!cloudRowUpdatedAt) {
    return 'push-local';
  }

  const localMs = Date.parse(localUpdatedAt || '');
  const cloudMs = Date.parse(cloudRowUpdatedAt);

  if (!Number.isFinite(localMs) || !Number.isFinite(cloudMs)) {
    return 'fetch-cloud';
  }

  if (hasPendingLocalChanges) {
    return localMs >= cloudMs ? 'push-local' : 'fetch-cloud';
  }

  if (localMs === cloudMs) {
    return 'use-local-up-to-date';
  }

  if (localMs > cloudMs) {
    return 'push-local';
  }

  return 'fetch-cloud';
}

export function prefetchNotebookWorkspaceLocal(
  userKey: string
): Promise<NotebookWorkspaceState | null> {
  return loadStoredNotebookWorkspaceForUser(userKey).catch(() => null);
}

export async function loadNotebookWorkspaceWithCloud(
  userKey: string,
  userId?: string,
  userEmail?: string,
  options?: { localWorkspaceHint?: NotebookWorkspaceState | null }
): Promise<CloudLoadResult> {
  const localStored =
    options?.localWorkspaceHint !== undefined
      ? options.localWorkspaceHint
      : await loadStoredNotebookWorkspaceForUser(userKey);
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
      error: classifySupabaseSyncError(null, false),
    };
  }

  const preservePendingIfLocalHasContent = () => {
    if (localStored && !isDefaultEmptyWorkspace(localStored)) {
      setPendingCloudSync(userKey, true);
    }
  };

  try {
    const sessionCheck = await ensureActiveSessionForSync(false);
    if (!sessionCheck.ok) {
      const diag = classifySupabaseSyncError(sessionCheck.error);
      if (diag.kind === 'auth') {
        preservePendingIfLocalHasContent();
        console.warn('[BasisNote CloudSync] Sessão inválida ao carregar da nuvem:', diag.message);
        return {
          workspace: localStored || createDefaultWorkspaceState(),
          status: 'error',
          source: localStored ? 'local' : 'default',
          error: diag,
        };
      }
    }

    // Fast path: when a non-empty local cache exists, query only the tiny `updated_at` column
    // first so we skip downloading megabytes of `workspace_data` when already synchronized.
    const localIsDefaultEmpty = localStored ? isDefaultEmptyWorkspace(localStored) : true;
    if (localStored && !localIsDefaultEmpty) {
      let { data: meta, error: metaError } = await supabase
        .from(BASISNOTE_CLOUD_TABLE)
        .select('updated_at')
        .eq('user_id', userId)
        .maybeSingle();

      if (metaError && classifySupabaseSyncError(metaError).kind === 'auth') {
        const refreshed = await ensureActiveSessionForSync(true);
        if (refreshed.ok) {
          const retried = await supabase
            .from(BASISNOTE_CLOUD_TABLE)
            .select('updated_at')
            .eq('user_id', userId)
            .maybeSingle();
          meta = retried.data;
          metaError = retried.error;
        }
      }

      if (metaError) {
        const diag = classifySupabaseSyncError(metaError);
        preservePendingIfLocalHasContent();
        console.warn('[BasisNote CloudSync] Erro ao verificar versão na nuvem:', diag);
        return {
          workspace: localStored,
          status: diagnosticsToCloudStatus(diag),
          source: 'local',
          error: diag,
        };
      }

      const cloudMetaUpdatedAt = typeof meta?.updated_at === 'string' ? meta.updated_at : null;
      const decision = evaluateMetadataFirstSync({
        localUpdatedAt: localStored.updatedAt,
        localIsDefaultEmpty: false,
        cloudRowUpdatedAt: cloudMetaUpdatedAt,
        hasPendingLocalChanges: pendingLocal,
      });

      if (cloudMetaUpdatedAt) {
        setLastCloudUpdatedAt(userId, cloudMetaUpdatedAt);
      }

      if (decision === 'use-local-up-to-date') {
        setPendingCloudSync(userKey, false);
        return {
          workspace: localStored,
          status: 'cloud',
          source: 'local',
        };
      }

      if (decision === 'push-local') {
        const pushRes = await saveNotebookWorkspaceToCloud(
          userKey,
          localStored,
          userId,
          userEmail
        );
        return {
          workspace: localStored,
          status: pushRes.status,
          source: 'local',
          error: pushRes.error,
        };
      }
    }

    let { data, error } = await supabase
      .from(BASISNOTE_CLOUD_TABLE)
      .select('workspace_data, updated_at')
      .eq('user_id', userId)
      .maybeSingle();

    if (error && classifySupabaseSyncError(error).kind === 'auth') {
      const refreshed = await ensureActiveSessionForSync(true);
      if (refreshed.ok) {
        const retried = await supabase
          .from(BASISNOTE_CLOUD_TABLE)
          .select('workspace_data, updated_at')
          .eq('user_id', userId)
          .maybeSingle();
        data = retried.data;
        error = retried.error;
      }
    }

    if (error) {
      const diag = classifySupabaseSyncError(error);
      preservePendingIfLocalHasContent();
      console.warn('[BasisNote CloudSync] Erro ao carregar da nuvem:', diag);
      return {
        workspace: localStored || createDefaultWorkspaceState(),
        status: diagnosticsToCloudStatus(diag),
        source: localStored ? 'local' : 'default',
        error: diag,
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
    let finalError: CloudSyncDiagnostics | undefined;
    if (resolution.shouldPushToCloud) {
      const pushRes = await saveNotebookWorkspaceToCloud(
        userKey,
        resolvedWorkspace,
        userId,
        userEmail
      );
      finalStatus = pushRes.status;
      finalError = pushRes.error;
    }

    return {
      workspace: resolvedWorkspace,
      status: finalStatus,
      source: resolution.source,
      error: finalError,
    };
  } catch (err) {
    const diag = classifySupabaseSyncError(err);
    preservePendingIfLocalHasContent();
    console.warn('[BasisNote CloudSync] Exceção ao carregar da nuvem:', diag);
    return {
      workspace: localStored || createDefaultWorkspaceState(),
      status: diagnosticsToCloudStatus(diag),
      source: localStored ? 'local' : 'default',
      error: diag,
    };
  }
}
