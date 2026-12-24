import type {
  ArmFormState,
  ArmRequestType,
  BrmFormState,
  BrmMaintenanceType,
} from '../types/sapLogs';

export interface ArmExtensionImportPayload {
  requestType?: ArmRequestType;
  fields: Partial<ArmFormState>;
  source?: string;
}

export interface BrmExtensionImportPayload {
  tipo?: BrmMaintenanceType;
  fields: Partial<BrmFormState>;
  source?: string;
}

const VALID_BRM_TYPES = new Set<BrmMaintenanceType>([
  'Modificar função Mestre',
  'Modificar função derivada',
  'Remediação CI',
  'Remediação Keyuser',
]);

const ALLOWED_BRM_STRING_FIELD_LIMITS: Record<string, number> = {
  nomeSolicitante: 300,
  numeroChamado: 200,
  usuarioSap: 200,
  transacoesUtilizadas: 4000,
  transacoes: 8000,
  objetoNivelOrg: 12000,
  perfilMestre: 1000,
  perfilDerivado: 1000,
  ambiente: 300,
  detalhesServiceNow: 8000,
};

const VALID_ARM_REQUEST_TYPES = new Set<ArmRequestType>([
  'Criação de usuário',
  'Troca de perfil',
  'Delegação de aprovações',
  'Prorrogação de acesso',
  'Atribuição de perfil',
  'Remoção de perfil',
]);

const ALLOWED_STRING_FIELD_LIMITS: Record<string, number> = {
  abertoPor: 300,
  cargoSolicitante: 300,
  deptSolicitante: 300,
  chamado: 200,
  grcRequestNumber: 200,
  aprovador1: 300,
  aprovador2: 300,
  usuarioCopiaSap: 200,
  usuarioSap: 200,
  nomeCompleto: 300,
  cargo: 300,
  departamento: 300,
  perfil: 8000,
  dePerfil: 8000,
  paraPerfil: 8000,
  prorrogarPerfil: 8000,
  usuarioAtualAprovador: 200,
  usuarioNovoAprovador: 200,
  nomeAtualAprovadorCargo: 300,
  nomeNovoAprovadorCargo: 300,
  delegarPerfil: 8000,
  ambiente: 300,
  questionario: 8000,
  usuarioAd: 200,
  adDomain: 200,
  dataDe: 40,
  dataAte: 40,
  dias: 20,
};

function sanitizeStringValue(raw: unknown, maxLen: number): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .replace(/\r\n/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
  return cleaned || null;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(input: string): Uint8Array {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(padLen);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function encodeArmImportPayload(payload: ArmExtensionImportPayload): string {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  return bytesToBase64Url(bytes);
}

export function decodeArmImportPayload(encoded: string): ArmExtensionImportPayload | null {
  const trimmed = encoded.trim();
  if (!trimmed || trimmed.length > 64_000) return null;

  try {
    const bytes = base64UrlToBytes(trimmed);
    const json = new TextDecoder().decode(bytes);
    const parsed: unknown = JSON.parse(json);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }

    const record = parsed as Record<string, unknown>;
    const rawRequestType = record.requestType;
    const requestType =
      typeof rawRequestType === 'string' &&
      VALID_ARM_REQUEST_TYPES.has(rawRequestType as ArmRequestType)
        ? (rawRequestType as ArmRequestType)
        : undefined;

    const rawFields =
      record.fields && typeof record.fields === 'object' && !Array.isArray(record.fields)
        ? (record.fields as Record<string, unknown>)
        : record;

    const fields: Partial<ArmFormState> = {};
    for (const [key, maxLen] of Object.entries(ALLOWED_STRING_FIELD_LIMITS)) {
      const sanitized = sanitizeStringValue(rawFields[key], maxLen);
      if (sanitized !== null) {
        (fields as Record<string, string>)[key] = sanitized;
      }
    }

    const hasFields = Object.keys(fields).length > 0;
    if (!hasFields && !requestType) {
      return null;
    }

    return {
      requestType,
      fields,
      source: typeof record.source === 'string' ? record.source.slice(0, 60) : 'extensao',
    };
  } catch {
    return null;
  }
}

export const ARM_CLIPBOARD_PREFIX = 'SAPBASIS_ARM:';

export function parseArmClipboardText(rawText: string): ArmExtensionImportPayload | null {
  const trimmed = rawText.trim();
  if (!trimmed.startsWith(ARM_CLIPBOARD_PREFIX)) {
    return null;
  }
  const encoded = trimmed.slice(ARM_CLIPBOARD_PREFIX.length).trim();
  return decodeArmImportPayload(encoded);
}

export function extractArmImportFromLocation(
  location: Pick<Location, 'hash' | 'search'>
): ArmExtensionImportPayload | null {
  const rawHash = location.hash ? location.hash.replace(/^#/, '') : '';
  const hashQueryIdx = rawHash.indexOf('?');
  const hashParams =
    hashQueryIdx >= 0 ? new URLSearchParams(rawHash.slice(hashQueryIdx + 1)) : null;
  const searchParams = location.search ? new URLSearchParams(location.search) : null;

  const encoded = hashParams?.get('armImport') || searchParams?.get('armImport');
  if (encoded) {
    return decodeArmImportPayload(encoded);
  }

  // Fallback for direct query params (?chamado=...&abertoPor=...)
  const merged = new URLSearchParams();
  searchParams?.forEach((v, k) => merged.set(k, v));
  hashParams?.forEach((v, k) => merged.set(k, v));

  const fields: Partial<ArmFormState> = {};
  for (const [key, maxLen] of Object.entries(ALLOWED_STRING_FIELD_LIMITS)) {
    const val = sanitizeStringValue(merged.get(key), maxLen);
    if (val !== null) {
      (fields as Record<string, string>)[key] = val;
    }
  }
  const rawType = merged.get('requestType');
  const requestType =
    rawType && VALID_ARM_REQUEST_TYPES.has(rawType as ArmRequestType)
      ? (rawType as ArmRequestType)
      : undefined;

  if (Object.keys(fields).length === 0 && !requestType) {
    return null;
  }

  return { requestType, fields, source: 'url' };
}

export function stripArmImportQueryFromHash(rawHash: string): string {
  const qIdx = rawHash.indexOf('?');
  if (qIdx < 0) return rawHash;
  const base = rawHash.slice(0, qIdx);
  const params = new URLSearchParams(rawHash.slice(qIdx + 1));
  params.delete('armImport');
  params.delete('brmImport');
  params.delete('requestType');
  for (const key of Object.keys(ALLOWED_STRING_FIELD_LIMITS)) {
    params.delete(key);
  }
  const rest = params.toString();
  return rest ? `${base}?${rest}` : base;
}

export const BRM_CLIPBOARD_PREFIX = 'SAPBASIS_BRM:';

export function encodeBrmImportPayload(payload: BrmExtensionImportPayload): string {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  return bytesToBase64Url(bytes);
}

export function decodeBrmImportPayload(encoded: string): BrmExtensionImportPayload | null {
  const trimmed = encoded.trim();
  if (!trimmed || trimmed.length > 64_000) return null;

  try {
    const bytes = base64UrlToBytes(trimmed);
    const json = new TextDecoder().decode(bytes);
    const parsed: unknown = JSON.parse(json);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }

    const record = parsed as Record<string, unknown>;
    const rawTipo = record.tipo ?? record.requestType;
    const tipo =
      typeof rawTipo === 'string' && VALID_BRM_TYPES.has(rawTipo as BrmMaintenanceType)
        ? (rawTipo as BrmMaintenanceType)
        : undefined;

    const rawFields =
      record.fields && typeof record.fields === 'object' && !Array.isArray(record.fields)
        ? (record.fields as Record<string, unknown>)
        : record;

    const fields: Partial<BrmFormState> = {};
    for (const [key, maxLen] of Object.entries(ALLOWED_BRM_STRING_FIELD_LIMITS)) {
      const sanitized = sanitizeStringValue(rawFields[key], maxLen);
      if (sanitized !== null) {
        (fields as Record<string, string>)[key] = sanitized;
      }
    }

    if (Object.keys(fields).length === 0 && !tipo) {
      return null;
    }

    return {
      tipo,
      fields,
      source: typeof record.source === 'string' ? record.source.slice(0, 60) : 'bookmarklet',
    };
  } catch {
    return null;
  }
}

export function parseBrmClipboardText(rawText: string): BrmExtensionImportPayload | null {
  const trimmed = rawText.trim();
  if (!trimmed.startsWith(BRM_CLIPBOARD_PREFIX)) {
    return null;
  }
  return decodeBrmImportPayload(trimmed.slice(BRM_CLIPBOARD_PREFIX.length).trim());
}

export function extractBrmImportFromLocation(
  location: Pick<Location, 'hash' | 'search'>
): BrmExtensionImportPayload | null {
  const rawHash = location.hash ? location.hash.replace(/^#/, '') : '';
  const hashQueryIdx = rawHash.indexOf('?');
  const hashParams =
    hashQueryIdx >= 0 ? new URLSearchParams(rawHash.slice(hashQueryIdx + 1)) : null;
  const searchParams = location.search ? new URLSearchParams(location.search) : null;

  const encoded = hashParams?.get('brmImport') || searchParams?.get('brmImport');
  if (!encoded) return null;
  return decodeBrmImportPayload(encoded);
}
