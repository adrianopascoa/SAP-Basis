import {
  ArmFormState,
  ArmRequestType,
  BrmFormState,
  BrmMaintenanceType,
  CustomGeneralLogTemplate,
  GeneralLogValues,
  ImportantLinkItem,
  LogHistoryEntry,
  LogHistoryFormSnapshot,
} from '../types/sapLogs';

export const MAX_HISTORY_ENTRIES = 100;
const MAX_FAVORITE_IDS = 200;
const MAX_CUSTOM_TEMPLATES = 100;
const MAX_CUSTOM_LINKS = 100;
const VALID_AREAS = new Set(['ARM', 'BRM', 'GERAIS']);
const VALID_ARM_MODES = new Set(['log', 'anexo', 'servnow', 'encerramento', 'snc']);
const VALID_ARM_REQUEST_TYPES = new Set<ArmRequestType>([
  'Criação de usuário',
  'Troca de perfil',
  'Delegação de aprovações',
  'Prorrogação de acesso',
  'Atribuição de perfil',
  'Remoção de perfil',
]);
const VALID_BRM_MODES = new Set(['manutencao', 'legados']);
const VALID_BRM_ACTIONS = new Set(['tecnico', 'cobranca']);
const VALID_BRM_TYPES = new Set<BrmMaintenanceType>([
  'Modificar função Mestre',
  'Modificar função derivada',
  'Remediação CI',
  'Remediação Keyuser',
]);
const VALID_GREETING_MODES = new Set(['auto', 'Bom dia', 'Boa tarde', 'Boa noite']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readStr(obj: Record<string, unknown>, key: string, maxLen = 4000, fallback = ''): string {
  const val = obj[key];
  return typeof val === 'string' ? val.slice(0, maxLen) : fallback;
}

function readBool(obj: Record<string, unknown>, key: string, fallback = false): boolean {
  const val = obj[key];
  return typeof val === 'boolean' ? val : fallback;
}

function sanitizeArmFormSnapshot(raw: Record<string, unknown>): ArmFormState | null {
  const reqType = raw.requestType;
  if (typeof reqType !== 'string' || !VALID_ARM_REQUEST_TYPES.has(reqType as ArmRequestType)) {
    return null;
  }
  return {
    requestType: reqType as ArmRequestType,
    terceiro: readBool(raw, 'terceiro'),
    temporario: readBool(raw, 'temporario'),
    porData: readBool(raw, 'porData'),
    emDias: readBool(raw, 'emDias'),
    dataDe: readStr(raw, 'dataDe', 40),
    dataAte: readStr(raw, 'dataAte', 40),
    dias: readStr(raw, 'dias', 20),
    abertoPor: readStr(raw, 'abertoPor', 300),
    cargoSolicitante: readStr(raw, 'cargoSolicitante', 300),
    deptSolicitante: readStr(raw, 'deptSolicitante', 300),
    chamado: readStr(raw, 'chamado', 200),
    grcRequestNumber: readStr(raw, 'grcRequestNumber', 200),
    aprovador1: readStr(raw, 'aprovador1', 300),
    aprovador2: readStr(raw, 'aprovador2', 300),
    usuarioCopiaSap: readStr(raw, 'usuarioCopiaSap', 200),
    usuarioSap: readStr(raw, 'usuarioSap', 200),
    nomeCompleto: readStr(raw, 'nomeCompleto', 300),
    cargo: readStr(raw, 'cargo', 300),
    departamento: readStr(raw, 'departamento', 300),
    perfil: readStr(raw, 'perfil', 8000),
    dePerfil: readStr(raw, 'dePerfil', 8000),
    paraPerfil: readStr(raw, 'paraPerfil', 8000),
    prorrogarPerfil: readStr(raw, 'prorrogarPerfil', 8000),
    usuarioAtualAprovador: readStr(raw, 'usuarioAtualAprovador', 200),
    usuarioNovoAprovador: readStr(raw, 'usuarioNovoAprovador', 200),
    nomeAtualAprovadorCargo: readStr(raw, 'nomeAtualAprovadorCargo', 300),
    nomeNovoAprovadorCargo: readStr(raw, 'nomeNovoAprovadorCargo', 300),
    delegarPerfil: readStr(raw, 'delegarPerfil', 8000),
    ambiente: readStr(raw, 'ambiente', 300),
    questionario: readStr(raw, 'questionario', 8000),
    usuarioAd: readStr(raw, 'usuarioAd', 200),
    adDomain: readStr(raw, 'adDomain', 200),
    textoEmailEncerramento: readStr(raw, 'textoEmailEncerramento', 8000),
    reprovado: readBool(raw, 'reprovado'),
    expirado: readBool(raw, 'expirado'),
    portal: readBool(raw, 'portal'),
  };
}

function sanitizeBrmFormSnapshot(raw: Record<string, unknown>): BrmFormState | null {
  const tipoRaw = raw.tipo;
  const tipo: BrmMaintenanceType =
    typeof tipoRaw === 'string' && VALID_BRM_TYPES.has(tipoRaw as BrmMaintenanceType)
      ? (tipoRaw as BrmMaintenanceType)
      : 'Modificar função Mestre';

  return {
    nomeSolicitante: readStr(raw, 'nomeSolicitante', 300),
    numeroChamado: readStr(raw, 'numeroChamado', 200),
    usuarioSap: readStr(raw, 'usuarioSap', 200),
    tipo,
    transacoesUtilizadas: readStr(raw, 'transacoesUtilizadas', 4000),
    transacoes: readStr(raw, 'transacoes', 8000),
    alteracaoSomenteNivelOrg: readBool(raw, 'alteracaoSomenteNivelOrg'),
    objetoNivelOrg: readStr(raw, 'objetoNivelOrg', 12000),
    perfilMestre: readStr(raw, 'perfilMestre', 1000),
    perfilDerivado: readStr(raw, 'perfilDerivado', 1000),
    ambiente: readStr(raw, 'ambiente', 300),
    detalhesServiceNow: readStr(raw, 'detalhesServiceNow', 8000),
  };
}

function sanitizeGeneralValuesSnapshot(raw: Record<string, unknown>): GeneralLogValues {
  return {
    solicitante: readStr(raw, 'solicitante', 300),
    donoPerfil: readStr(raw, 'donoPerfil', 300),
    donosRisco: readStr(raw, 'donosRisco', 2000),
    perfil: readStr(raw, 'perfil', 2000),
    data: readStr(raw, 'data', 40),
    usuario: readStr(raw, 'usuario', 200),
    senha: readStr(raw, 'senha', 200),
    solicitacao: readStr(raw, 'solicitacao', 200),
    colaborador: readStr(raw, 'colaborador', 300),
    novoPerfil: readStr(raw, 'novoPerfil', 2000),
    perfilAprovador: readStr(raw, 'perfilAprovador', 2000),
    perfis: readStr(raw, 'perfis', 4000),
    donoAnterior: readStr(raw, 'donoAnterior', 300),
    aprovador1: readStr(raw, 'aprovador1', 300),
    aprovador2: readStr(raw, 'aprovador2', 1000),
    dataLimiteAprovacao: readStr(raw, 'dataLimiteAprovacao', 40),
  };
}

function sanitizeHistoryFormSnapshot(raw: unknown): LogHistoryFormSnapshot | undefined {
  if (!isRecord(raw) || typeof raw.area !== 'string') return undefined;

  if (raw.area === 'ARM') {
    if (
      typeof raw.mode !== 'string' ||
      !VALID_ARM_MODES.has(raw.mode) ||
      !isRecord(raw.form)
    ) {
      return undefined;
    }
    const form = sanitizeArmFormSnapshot(raw.form);
    if (!form) return undefined;
    return {
      area: 'ARM',
      mode: raw.mode as Extract<LogHistoryFormSnapshot, { area: 'ARM' }>['mode'],
      form,
    };
  }

  if (raw.area === 'BRM') {
    if (
      typeof raw.mode !== 'string' ||
      !VALID_BRM_MODES.has(raw.mode) ||
      typeof raw.action !== 'string' ||
      !VALID_BRM_ACTIONS.has(raw.action) ||
      !isRecord(raw.form)
    ) {
      return undefined;
    }
    const form = sanitizeBrmFormSnapshot(raw.form);
    if (!form) return undefined;
    return {
      area: 'BRM',
      mode: raw.mode as Extract<LogHistoryFormSnapshot, { area: 'BRM' }>['mode'],
      action: raw.action as Extract<LogHistoryFormSnapshot, { area: 'BRM' }>['action'],
      form,
    };
  }

  if (raw.area === 'GERAIS') {
    if (typeof raw.templateId !== 'string' || !raw.templateId.trim()) {
      return undefined;
    }
    const greetingMode =
      typeof raw.greetingMode === 'string' && VALID_GREETING_MODES.has(raw.greetingMode)
        ? (raw.greetingMode as Extract<LogHistoryFormSnapshot, { area: 'GERAIS' }>['greetingMode'])
        : 'auto';

    let customFieldValues: Record<string, string> | undefined;
    if (isRecord(raw.customFieldValues)) {
      const cleaned: Record<string, string> = Object.create(null);
      let count = 0;
      for (const [k, v] of Object.entries(raw.customFieldValues)) {
        if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
        if (typeof v === 'string') {
          cleaned[k.slice(0, 100)] = v.slice(0, 4000);
          count += 1;
          if (count >= 40) break;
        }
      }
      customFieldValues = { ...cleaned };
    }

    return {
      area: 'GERAIS',
      templateId: raw.templateId.slice(0, 120),
      greetingMode,
      values: isRecord(raw.values) ? sanitizeGeneralValuesSnapshot(raw.values) : undefined,
      customFieldValues,
    };
  }

  return undefined;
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

export function sanitizeHistoryEntry(item: unknown): LogHistoryEntry | null {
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

  const formSnapshot = sanitizeHistoryFormSnapshot(item.formSnapshot);

  return {
    id: item.id.slice(0, 128),
    createdAt: item.createdAt,
    area: item.area as LogHistoryEntry['area'],
    moduleLabel: item.moduleLabel.slice(0, 200),
    actionLabel: item.actionLabel.slice(0, 200),
    chamado: item.chamado.slice(0, 200),
    solicitante: item.solicitante.slice(0, 200),
    content: item.content.slice(0, 50000),
    ...(formSnapshot ? { formSnapshot } : {}),
  };
}

export function sanitizeHistoryEntries(items: unknown, limit = MAX_HISTORY_ENTRIES): LogHistoryEntry[] {
  if (!Array.isArray(items)) return [];
  const valid: LogHistoryEntry[] = [];
  const seenIds = new Set<string>();
  for (const item of items) {
    const sanitized = sanitizeHistoryEntry(item);
    if (!sanitized || seenIds.has(sanitized.id)) continue;
    seenIds.add(sanitized.id);
    valid.push(sanitized);
    if (valid.length >= limit) break;
  }
  return valid;
}

export function parseStoredHistory(raw: string | null): LogHistoryEntry[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return sanitizeHistoryEntries(parsed, MAX_HISTORY_ENTRIES);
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
