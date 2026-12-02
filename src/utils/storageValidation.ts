import { CustomGeneralLogTemplate, ImportantLinkItem, LogHistoryEntry } from '../types/sapLogs';

export const MAX_HISTORY_ENTRIES = 500;
const MAX_FAVORITE_IDS = 200;
const MAX_CUSTOM_TEMPLATES = 100;
const MAX_CUSTOM_LINKS = 100;
const VALID_AREAS = new Set(['ARM', 'BRM', 'GERAIS']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function sanitizeHttpUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return null;

  const hasScheme = /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed);
  const candidate = hasScheme ? trimmed : `https://${trimmed}`;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (!parsed.hostname || parsed.username || parsed.password) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function sanitizeHistoryEntry(item: unknown): LogHistoryEntry | null {
  if (!isRecord(item)) return null;
  if (
    typeof item.id !== 'string' ||
    !item.id.trim() ||
    typeof item.createdAt !== 'string' ||
    Number.isNaN(Date.parse(item.createdAt)) ||
    typeof item.area !== 'string' ||
    !VALID_AREAS.has(item.area) ||
    typeof item.moduleLabel !== 'string' ||
    typeof item.actionLabel !== 'string' ||
    typeof item.chamado !== 'string' ||
    typeof item.solicitante !== 'string' ||
    typeof item.content !== 'string'
  ) {
    return null;
  }

  return {
    id: item.id.slice(0, 128),
    createdAt: item.createdAt,
    area: item.area as LogHistoryEntry['area'],
    moduleLabel: item.moduleLabel.slice(0, 200),
    actionLabel: item.actionLabel.slice(0, 200),
    chamado: item.chamado.slice(0, 200),
    solicitante: item.solicitante.slice(0, 200),
    content: item.content.slice(0, 50000),
  };
}

export function parseStoredHistory(raw: string | null): LogHistoryEntry[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const valid: LogHistoryEntry[] = [];
    for (const item of parsed) {
      const sanitized = sanitizeHistoryEntry(item);
      if (!sanitized) continue;
      valid.push(sanitized);
      if (valid.length >= MAX_HISTORY_ENTRIES) break;
    }

    return valid;
  } catch {
    return [];
  }
}

export interface HistoryBackupImportResult {
  entries: LogHistoryEntry[];
  skippedCount: number;
  error?: string;
}

export function parseImportedHistoryBackup(raw: string): HistoryBackupImportResult {
  if (!raw || !raw.trim()) {
    return { entries: [], skippedCount: 0, error: 'O arquivo selecionado está vazio.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      entries: [],
      skippedCount: 0,
      error: 'Arquivo JSON inválido. Selecione um backup exportado pelo Histórico.',
    };
  }

  let rawEntries: unknown[] | null = null;
  if (Array.isArray(parsed)) {
    rawEntries = parsed;
  } else if (isRecord(parsed) && Array.isArray(parsed.entries)) {
    rawEntries = parsed.entries;
  }

  if (!rawEntries) {
    return {
      entries: [],
      skippedCount: 0,
      error: 'Estrutura de backup inválida. Era esperada uma lista de registros em "entries".',
    };
  }

  const valid: LogHistoryEntry[] = [];
  const seenIds = new Set<string>();
  let skippedCount = 0;

  for (const item of rawEntries) {
    const sanitized = sanitizeHistoryEntry(item);
    if (!sanitized || seenIds.has(sanitized.id)) {
      skippedCount += 1;
      continue;
    }
    seenIds.add(sanitized.id);
    valid.push(sanitized);
    if (valid.length >= MAX_HISTORY_ENTRIES) {
      break;
    }
  }

  if (valid.length === 0) {
    return {
      entries: [],
      skippedCount,
      error: 'Nenhum registro válido de log foi encontrado no arquivo informado.',
    };
  }

  return { entries: valid, skippedCount };
}

export interface MergeHistoryResult {
  merged: LogHistoryEntry[];
  addedCount: number;
  duplicateCount: number;
  truncatedCount: number;
}

export function mergeHistoryEntries(
  existing: LogHistoryEntry[],
  imported: LogHistoryEntry[]
): MergeHistoryResult {
  const byId = new Map<string, LogHistoryEntry>();
  for (const entry of existing) {
    byId.set(entry.id, entry);
  }

  let addedCount = 0;
  let duplicateCount = 0;

  for (const entry of imported) {
    if (byId.has(entry.id)) {
      duplicateCount += 1;
      continue;
    }
    byId.set(entry.id, entry);
    addedCount += 1;
  }

  const sorted = Array.from(byId.values()).sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
  );
  const truncatedCount = Math.max(0, sorted.length - MAX_HISTORY_ENTRIES);

  return {
    merged: sorted.slice(0, MAX_HISTORY_ENTRIES),
    addedCount,
    duplicateCount,
    truncatedCount,
  };
}

export function parseStoredStringArray(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const seen = new Set<string>();
    const valid: string[] = [];
    for (const item of parsed) {
      if (typeof item !== 'string' || !item.trim() || seen.has(item)) continue;
      seen.add(item);
      valid.push(item);
      if (valid.length >= MAX_FAVORITE_IDS) break;
    }
    return valid;
  } catch {
    return [];
  }
}

export function parseStoredCustomTemplates(raw: string | null): CustomGeneralLogTemplate[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const valid: CustomGeneralLogTemplate[] = [];
    for (const item of parsed) {
      if (!isRecord(item)) continue;
      if (
        typeof item.id !== 'string' ||
        !item.id.trim() ||
        typeof item.title !== 'string' ||
        !item.title.trim() ||
        typeof item.bodyTemplate !== 'string'
      ) {
        continue;
      }

      valid.push({
        id: item.id,
        title: item.title,
        description: typeof item.description === 'string' ? item.description : '',
        hasGreeting: typeof item.hasGreeting === 'boolean' ? item.hasGreeting : true,
        bodyTemplate: item.bodyTemplate,
        updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : new Date().toISOString(),
      });

      if (valid.length >= MAX_CUSTOM_TEMPLATES) break;
    }

    return valid;
  } catch {
    return [];
  }
}

export function parseStoredImportantLinks(raw: string | null): ImportantLinkItem[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const valid: ImportantLinkItem[] = [];
    for (const item of parsed) {
      if (!isRecord(item)) continue;
      if (
        typeof item.id !== 'string' ||
        !item.id.trim() ||
        typeof item.label !== 'string' ||
        !item.label.trim() ||
        typeof item.url !== 'string'
      ) {
        continue;
      }

      const safeUrl = sanitizeHttpUrl(item.url);
      if (!safeUrl) continue;

      valid.push({
        id: item.id,
        label: item.label.trim(),
        url: safeUrl,
        isCustom: true,
      });

      if (valid.length >= MAX_CUSTOM_LINKS) break;
    }

    return valid;
  } catch {
    return [];
  }
}
