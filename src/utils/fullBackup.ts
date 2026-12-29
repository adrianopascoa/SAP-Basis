import type { ThemeMode } from '../hooks/useTheme';
import type { NotebookWorkspaceState } from '../types/notebook';
import type {
  CustomGeneralLogTemplate,
  ImportantLinkItem,
  LogHistoryEntry,
} from '../types/sapLogs';
import { parseNotebookWorkspaceState } from './notebookStorage';
import {
  parseStoredCustomTemplates,
  parseStoredHistory,
  parseStoredImportantLinks,
  parseStoredStringArray,
} from './storageValidation';
import { isValidThemeMode } from './userPreferencesCloudSync';

export const FULL_BACKUP_KIND = 'sap-basis-full-backup';
export const FULL_BACKUP_VERSION = 1;
const MAX_SIGNATURE_LENGTH = 4_000;
const MAX_BACKUP_FILE_BYTES = 25 * 1024 * 1024;

export interface FullBackupPayload {
  kind: typeof FULL_BACKUP_KIND;
  version: typeof FULL_BACKUP_VERSION;
  exportedAt: string;
  data: {
    notebookWorkspace: NotebookWorkspaceState | null;
    history: LogHistoryEntry[];
    customImportantLinks: ImportantLinkItem[];
    customGeneralTemplates: CustomGeneralLogTemplate[];
    favoriteGeneralIds: string[];
    signature: string;
    theme: ThemeMode;
  };
}

export interface FullBackupSummary {
  exportedAt: string;
  notebooksCount: number;
  pagesCount: number;
  historyCount: number;
  linksCount: number;
  templatesCount: number;
  favoritesCount: number;
  hasSignature: boolean;
  theme: ThemeMode;
}

export function summarizeFullBackup(payload: FullBackupPayload): FullBackupSummary {
  let notebooksCount = 0;
  let pagesCount = 0;
  if (payload.data.notebookWorkspace) {
    notebooksCount = payload.data.notebookWorkspace.notebooks.length;
    for (const nb of payload.data.notebookWorkspace.notebooks) {
      for (const tab of nb.tabs) {
        pagesCount += tab.pages.length;
      }
    }
  }

  return {
    exportedAt: payload.exportedAt,
    notebooksCount,
    pagesCount,
    historyCount: payload.data.history.length,
    linksCount: payload.data.customImportantLinks.length,
    templatesCount: payload.data.customGeneralTemplates.length,
    favoritesCount: payload.data.favoriteGeneralIds.length,
    hasSignature: Boolean(payload.data.signature.trim()),
    theme: payload.data.theme,
  };
}

export function buildFullBackupJson(input: {
  notebookWorkspace: NotebookWorkspaceState | null;
  history: LogHistoryEntry[];
  customImportantLinks: ImportantLinkItem[];
  customGeneralTemplates: CustomGeneralLogTemplate[];
  favoriteGeneralIds: string[];
  signature: string;
  theme: ThemeMode;
  exportedAt?: string;
}): string {
  const payload: FullBackupPayload = {
    kind: FULL_BACKUP_KIND,
    version: FULL_BACKUP_VERSION,
    exportedAt: input.exportedAt || new Date().toISOString(),
    data: {
      notebookWorkspace: input.notebookWorkspace,
      history: input.history,
      customImportantLinks: input.customImportantLinks,
      customGeneralTemplates: input.customGeneralTemplates,
      favoriteGeneralIds: input.favoriteGeneralIds,
      signature: input.signature.slice(0, MAX_SIGNATURE_LENGTH),
      theme: isValidThemeMode(input.theme) ? input.theme : 'light',
    },
  };
  return JSON.stringify(payload, null, 2);
}

export function parseFullBackupJson(rawJson: string): FullBackupPayload | null {
  if (!rawJson || rawJson.length > MAX_BACKUP_FILE_BYTES) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const root = parsed as Record<string, unknown>;
  if (root.kind !== FULL_BACKUP_KIND || root.version !== FULL_BACKUP_VERSION) {
    return null;
  }

  const rawData = root.data;
  if (!rawData || typeof rawData !== 'object' || Array.isArray(rawData)) {
    return null;
  }

  const dataObj = rawData as Record<string, unknown>;
  const exportedAt =
    typeof root.exportedAt === 'string' && root.exportedAt.trim()
      ? root.exportedAt
      : new Date().toISOString();

  const notebookWorkspace = dataObj.notebookWorkspace
    ? parseNotebookWorkspaceState(dataObj.notebookWorkspace)
    : null;
  const history = parseStoredHistory(JSON.stringify(dataObj.history ?? []));
  const customImportantLinks = parseStoredImportantLinks(
    JSON.stringify(dataObj.customImportantLinks ?? [])
  );
  const customGeneralTemplates = parseStoredCustomTemplates(
    JSON.stringify(dataObj.customGeneralTemplates ?? [])
  );
  const favoriteGeneralIds = parseStoredStringArray(
    JSON.stringify(dataObj.favoriteGeneralIds ?? [])
  );
  const signature =
    typeof dataObj.signature === 'string'
      ? dataObj.signature.slice(0, MAX_SIGNATURE_LENGTH)
      : '';
  const theme: ThemeMode = isValidThemeMode(dataObj.theme) ? dataObj.theme : 'light';

  return {
    kind: FULL_BACKUP_KIND,
    version: FULL_BACKUP_VERSION,
    exportedAt,
    data: {
      notebookWorkspace,
      history,
      customImportantLinks,
      customGeneralTemplates,
      favoriteGeneralIds,
      signature,
      theme,
    },
  };
}
