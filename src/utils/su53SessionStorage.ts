import type { SavedExtractionSession } from '../components/extratorSu53/SessionHistoryModal';
import {
  BatchExtractionResult,
  ExtractedField,
  ExtractedObject,
  OutputViewMode,
} from '../types/su53';
import { createSafeUserValuesMap } from './su53Parser';

const LEGACY_HISTORY_STORAGE_KEY = 'sap_su53_local_sessions_v1';
const LEGACY_ACTIVE_WORKSPACE_KEY = 'sap_su53_active_workspace_v1';
const DB_NAME = 'su53_extractor_db';
const DB_VERSION = 1;
const STORE_NAME = 'kv';
const SESSIONS_KEY = 'sessions_v1';
const ACTIVE_WORKSPACE_KEY = 'active_workspace_v1';
export const MAX_SAVED_SESSIONS = 8;

export interface ActiveSu53Workspace {
  result: BatchExtractionResult;
  fileNames: string[];
  selectedUser: string;
  selectedObjects: string[];
  filterQuery: string;
  onlyCritical: boolean;
  viewMode: OutputViewMode;
  updatedAt?: string;
}

function isValidExtractedField(entry: unknown): entry is ExtractedField {
  if (!entry || typeof entry !== 'object') return false;
  const field = entry as Partial<ExtractedField>;
  if (
    typeof field.name !== 'string' ||
    !Array.isArray(field.values) ||
    !field.values.every((v) => typeof v === 'string')
  ) {
    return false;
  }
  if (field.valuesByUser !== undefined) {
    if (!field.valuesByUser || typeof field.valuesByUser !== 'object') {
      return false;
    }
  }
  return true;
}

function isValidExtractedObject(entry: unknown): entry is ExtractedObject {
  if (!entry || typeof entry !== 'object') return false;
  const obj = entry as Partial<ExtractedObject>;
  return (
    typeof obj.name === 'string' &&
    Array.isArray(obj.fields) &&
    obj.fields.every(isValidExtractedField) &&
    Array.isArray(obj.users) &&
    obj.users.every((u) => typeof u === 'string')
  );
}

function isValidBatchResult(entry: unknown): entry is BatchExtractionResult {
  if (!entry || typeof entry !== 'object') return false;
  const res = entry as Partial<BatchExtractionResult>;
  if (
    !Array.isArray(res.objects) ||
    !res.objects.every(isValidExtractedObject) ||
    !Array.isArray(res.detectedCriticals) ||
    !res.detectedCriticals.every((c) => typeof c === 'string') ||
    !res.metadata ||
    typeof res.metadata !== 'object'
  ) {
    return false;
  }
  const meta = res.metadata;
  return (
    typeof meta.user === 'string' &&
    Array.isArray(meta.users) &&
    meta.users.every((u) => typeof u === 'string') &&
    typeof meta.sys === 'string' &&
    typeof meta.rowLabel === 'string'
  );
}

function isValidSavedSession(entry: unknown): entry is SavedExtractionSession {
  if (!entry || typeof entry !== 'object') return false;
  const candidate = entry as Partial<SavedExtractionSession>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.createdAt === 'string' &&
    Array.isArray(candidate.fileNames) &&
    candidate.fileNames.every((f) => typeof f === 'string') &&
    isValidBatchResult(candidate.result)
  );
}

function isValidActiveWorkspace(entry: unknown): entry is ActiveSu53Workspace {
  if (!entry || typeof entry !== 'object') return false;
  const candidate = entry as Partial<ActiveSu53Workspace>;
  return (
    isValidBatchResult(candidate.result) &&
    Array.isArray(candidate.fileNames) &&
    candidate.fileNames.every((f) => typeof f === 'string') &&
    typeof candidate.selectedUser === 'string' &&
    Array.isArray(candidate.selectedObjects) &&
    candidate.selectedObjects.every((o) => typeof o === 'string') &&
    typeof candidate.filterQuery === 'string' &&
    typeof candidate.onlyCritical === 'boolean' &&
    (candidate.viewMode === 'console' || candidate.viewMode === 'table')
  );
}

function sanitizeBatchResult(result: BatchExtractionResult): BatchExtractionResult {
  return {
    ...result,
    objects: result.objects.map((obj) => ({
      ...obj,
      fields: obj.fields.map((f) => ({
        ...f,
        valuesByUser: f.valuesByUser
          ? createSafeUserValuesMap(f.valuesByUser)
          : undefined,
      })),
    })),
  };
}

function sanitizeSavedSession(session: SavedExtractionSession): SavedExtractionSession {
  return {
    ...session,
    result: sanitizeBatchResult(session.result),
  };
}

function sanitizeActiveWorkspace(workspace: ActiveSu53Workspace): ActiveSu53Workspace {
  return {
    ...workspace,
    fileNames: [...workspace.fileNames],
    selectedObjects: [...workspace.selectedObjects],
    result: sanitizeBatchResult(workspace.result),
  };
}

function parseAndSanitizeSessionArray(raw: unknown): SavedExtractionSession[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(isValidSavedSession)
    .slice(0, MAX_SAVED_SESSIONS)
    .map(sanitizeSavedSession);
}

function toCloneableBatchResult(result: BatchExtractionResult): BatchExtractionResult {
  return {
    ...result,
    objects: result.objects.map((obj) => ({
      ...obj,
      fields: obj.fields.map((f) => {
        if (!f.valuesByUser) return f;
        const plainMap: Record<string, string[]> = {};
        for (const key of Object.keys(f.valuesByUser)) {
          plainMap[key] = [...f.valuesByUser[key]];
        }
        return { ...f, valuesByUser: plainMap };
      }),
    })),
  };
}

function toCloneableSessions(
  sessions: SavedExtractionSession[]
): SavedExtractionSession[] {
  return sessions.slice(0, MAX_SAVED_SESSIONS).map((session) => ({
    ...session,
    result: toCloneableBatchResult(session.result),
  }));
}

function toCloneableActiveWorkspace(
  workspace: ActiveSu53Workspace
): ActiveSu53Workspace {
  return {
    ...workspace,
    fileNames: [...workspace.fileNames],
    selectedObjects: [...workspace.selectedObjects],
    result: toCloneableBatchResult(workspace.result),
    updatedAt: workspace.updatedAt || new Date().toISOString(),
  };
}

function readLegacyLocalStorageSessions(): SavedExtractionSession[] {
  try {
    const raw = window.localStorage.getItem(LEGACY_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    return parseAndSanitizeSessionArray(JSON.parse(raw));
  } catch {
    return [];
  }
}

function readLegacyLocalStorageActiveWorkspace(): ActiveSu53Workspace | null {
  try {
    const raw = window.localStorage.getItem(LEGACY_ACTIVE_WORKSPACE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isValidActiveWorkspace(parsed) ? sanitizeActiveWorkspace(parsed) : null;
  } catch {
    return null;
  }
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openSessionsDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (!dbPromise) {
    dbPromise = new Promise<IDBDatabase | null>((resolve) => {
      try {
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME);
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => resolve(null);
        request.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
  return dbPromise;
}

async function idbGetKey(db: IDBDatabase, key: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    } catch (err) {
      reject(err);
    }
  });
}

async function idbPutKey(db: IDBDatabase, key: string, value: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    } catch (err) {
      reject(err);
    }
  });
}

async function idbDeleteKey(db: IDBDatabase, key: string): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    } catch (err) {
      reject(err);
    }
  });
}

export async function loadSavedSessionsAsync(): Promise<SavedExtractionSession[]> {
  const db = await openSessionsDb();
  if (!db) {
    return readLegacyLocalStorageSessions();
  }

  try {
    const stored = await idbGetKey(db, SESSIONS_KEY);
    if (Array.isArray(stored)) {
      return parseAndSanitizeSessionArray(stored);
    }

    // Migração transparente de sessões antigas do localStorage para IndexedDB
    const legacy = readLegacyLocalStorageSessions();
    if (legacy.length > 0) {
      await idbPutKey(db, SESSIONS_KEY, toCloneableSessions(legacy));
      try {
        window.localStorage.removeItem(LEGACY_HISTORY_STORAGE_KEY);
      } catch {
        // Ignora caso localStorage esteja bloqueado
      }
    }
    return legacy;
  } catch {
    return readLegacyLocalStorageSessions();
  }
}

export async function saveSavedSessionsAsync(
  sessions: SavedExtractionSession[]
): Promise<void> {
  const limited = sessions.slice(0, MAX_SAVED_SESSIONS);
  const db = await openSessionsDb();
  if (db) {
    try {
      await idbPutKey(db, SESSIONS_KEY, toCloneableSessions(limited));
      return;
    } catch {
      // Fallback para localStorage se IndexedDB falhar em tempo de execução
    }
  }

  try {
    window.localStorage.setItem(
      LEGACY_HISTORY_STORAGE_KEY,
      JSON.stringify(toCloneableSessions(limited))
    );
  } catch {
    // Ignora erro caso armazenamento esteja bloqueado/cheio
  }
}

export async function loadActiveWorkspaceAsync(): Promise<ActiveSu53Workspace | null> {
  const db = await openSessionsDb();
  if (!db) {
    return readLegacyLocalStorageActiveWorkspace();
  }

  try {
    const stored = await idbGetKey(db, ACTIVE_WORKSPACE_KEY);
    if (isValidActiveWorkspace(stored)) {
      return sanitizeActiveWorkspace(stored);
    }

    const legacy = readLegacyLocalStorageActiveWorkspace();
    if (legacy) {
      await idbPutKey(db, ACTIVE_WORKSPACE_KEY, toCloneableActiveWorkspace(legacy));
      try {
        window.localStorage.removeItem(LEGACY_ACTIVE_WORKSPACE_KEY);
      } catch {
        // Ignora caso localStorage esteja bloqueado
      }
    }
    return legacy;
  } catch {
    return readLegacyLocalStorageActiveWorkspace();
  }
}

export async function saveActiveWorkspaceAsync(
  workspace: ActiveSu53Workspace
): Promise<void> {
  const cloneable = toCloneableActiveWorkspace(workspace);
  const db = await openSessionsDb();
  if (db) {
    try {
      await idbPutKey(db, ACTIVE_WORKSPACE_KEY, cloneable);
      return;
    } catch {
      // Fallback para localStorage se IndexedDB falhar em tempo de execução
    }
  }

  try {
    window.localStorage.setItem(LEGACY_ACTIVE_WORKSPACE_KEY, JSON.stringify(cloneable));
  } catch {
    // Ignora erro caso armazenamento esteja bloqueado/cheio
  }
}

export async function clearActiveWorkspaceAsync(): Promise<void> {
  const db = await openSessionsDb();
  if (db) {
    try {
      await idbDeleteKey(db, ACTIVE_WORKSPACE_KEY);
    } catch {
      // Ignora erro ao remover do IndexedDB
    }
  }

  try {
    window.localStorage.removeItem(LEGACY_ACTIVE_WORKSPACE_KEY);
  } catch {
    // Ignora erro caso localStorage esteja bloqueado
  }
}
