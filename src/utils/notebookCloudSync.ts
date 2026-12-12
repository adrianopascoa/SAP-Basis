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

  try {
    const { error } = await supabase
      .from(BASISNOTE_CLOUD_TABLE)
      .upsert(
        {
          user_id: userId,
          user_email: userEmail || null,
          workspace_data: workspace,
          updated_at: workspace.updatedAt || new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );

    if (error) {
      if (isMissingTableError(error)) {
        setPendingCloudSync(userKey, true);
        return { status: 'table_missing' };
      }
      setPendingCloudSync(userKey, true);
      return { status: 'offline' };
    }

    setPendingCloudSync(userKey, false);
    return { status: 'cloud' };
  } catch {
    setPendingCloudSync(userKey, true);
    return { status: 'offline' };
  }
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

    const resolution = resolveInitialWorkspaceSync({
      local: localStored,
      cloud: parsedCloud
        ? {
            workspace: parsedCloud,
            updatedAt: typeof data?.updated_at === 'string' ? data.updated_at : undefined,
          }
        : null,
      hasPendingLocalChanges: pendingLocal,
    });

    if (resolution.shouldSaveLocally) {
      await saveNotebookWorkspaceForUser(userKey, resolution.workspace);
      setPendingCloudSync(userKey, false);
    }

    let finalStatus: CloudSyncStatus = 'cloud';
    if (resolution.shouldPushToCloud) {
      const pushRes = await saveNotebookWorkspaceToCloud(
        userKey,
        resolution.workspace,
        userId,
        userEmail
      );
      finalStatus = pushRes.status;
    }

    return {
      workspace: resolution.workspace,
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
