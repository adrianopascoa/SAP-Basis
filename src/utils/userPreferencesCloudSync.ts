import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { CustomGeneralLogTemplate, ImportantLinkItem } from '../types/sapLogs';
import {
  parseStoredCustomTemplates,
  parseStoredImportantLinks,
  parseStoredStringArray,
} from './storageValidation';

const PREFS_METADATA_KEY = 'basis_prefs_v1';
const PREFS_UPDATED_AT_STORAGE_KEY = 'sap_basis_prefs_updated_at_v1';
const MAX_METADATA_JSON_BYTES = 28_000;

export interface SyncedUserPreferences {
  signature: string;
  favoriteGeneralIds: string[];
  customGeneralTemplates: CustomGeneralLogTemplate[];
  customImportantLinks: ImportantLinkItem[];
  updatedAt: string;
}

export function getLocalPreferencesUpdatedAt(): string {
  try {
    return window.localStorage.getItem(PREFS_UPDATED_AT_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function setLocalPreferencesUpdatedAt(iso: string): void {
  try {
    window.localStorage.setItem(PREFS_UPDATED_AT_STORAGE_KEY, iso);
  } catch {
    // Ignore storage quota errors
  }
}

function parseCloudPreferencesPayload(raw: unknown): SyncedUserPreferences | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const signature = typeof obj.signature === 'string' ? obj.signature : '';
  const updatedAt = typeof obj.updatedAt === 'string' ? obj.updatedAt : '';
  if (!updatedAt) return null;

  const favoriteGeneralIds = parseStoredStringArray(JSON.stringify(obj.favoriteGeneralIds ?? []));
  const customGeneralTemplates = parseStoredCustomTemplates(
    JSON.stringify(obj.customGeneralTemplates ?? [])
  );
  const customImportantLinks = parseStoredImportantLinks(
    JSON.stringify(obj.customImportantLinks ?? [])
  );

  return {
    signature,
    favoriteGeneralIds,
    customGeneralTemplates,
    customImportantLinks,
    updatedAt,
  };
}

export async function loadUserPreferencesFromCloud(
  fallbackMetadata?: Record<string, unknown> | null
): Promise<SyncedUserPreferences | null> {
  if (!isSupabaseConfigured) {
    return parseCloudPreferencesPayload(fallbackMetadata?.[PREFS_METADATA_KEY]);
  }

  try {
    const { data, error } = await supabase.auth.getUser();
    if (!error && data?.user?.user_metadata) {
      return parseCloudPreferencesPayload(data.user.user_metadata[PREFS_METADATA_KEY]);
    }
  } catch {
    // Fallback to session metadata when offline
  }

  return parseCloudPreferencesPayload(fallbackMetadata?.[PREFS_METADATA_KEY]);
}

export async function saveUserPreferencesToCloud(
  prefs: SyncedUserPreferences
): Promise<boolean> {
  const payload: SyncedUserPreferences = {
    signature: prefs.signature.slice(0, 4_000),
    favoriteGeneralIds: prefs.favoriteGeneralIds.slice(0, 100),
    customGeneralTemplates: prefs.customGeneralTemplates.slice(0, 50),
    customImportantLinks: prefs.customImportantLinks.slice(0, 100),
    updatedAt: prefs.updatedAt,
  };

  try {
    const serialized = JSON.stringify(payload);
    if (serialized.length > MAX_METADATA_JSON_BYTES) {
      return false;
    }
    const { error } = await supabase.auth.updateUser({
      data: {
        [PREFS_METADATA_KEY]: payload,
      },
    });
    return !error;
  } catch {
    return false;
  }
}

export function mergePreferencesWithCloud(
  local: SyncedUserPreferences,
  cloud: SyncedUserPreferences,
  defaultSignature: string
): { merged: SyncedUserPreferences; shouldPushToCloud: boolean; changedLocal: boolean } {
  const localTs = Date.parse(local.updatedAt || '');
  const cloudTs = Date.parse(cloud.updatedAt || '');

  const localHasData =
    local.signature !== defaultSignature ||
    local.favoriteGeneralIds.length > 0 ||
    local.customGeneralTemplates.length > 0 ||
    local.customImportantLinks.length > 0;

  if (Number.isFinite(cloudTs) && (!Number.isFinite(localTs) || cloudTs > localTs || !localHasData)) {
    const merged: SyncedUserPreferences = {
      signature: cloud.signature || local.signature || defaultSignature,
      favoriteGeneralIds: cloud.favoriteGeneralIds,
      customGeneralTemplates: cloud.customGeneralTemplates,
      customImportantLinks: cloud.customImportantLinks,
      updatedAt: cloud.updatedAt,
    };
    const changedLocal =
      merged.signature !== local.signature ||
      JSON.stringify(merged.favoriteGeneralIds) !== JSON.stringify(local.favoriteGeneralIds) ||
      JSON.stringify(merged.customGeneralTemplates) !== JSON.stringify(local.customGeneralTemplates) ||
      JSON.stringify(merged.customImportantLinks) !== JSON.stringify(local.customImportantLinks);
    return { merged, shouldPushToCloud: false, changedLocal };
  }

  return {
    merged: local,
    shouldPushToCloud: Number.isFinite(localTs) && (!Number.isFinite(cloudTs) || localTs > cloudTs),
    changedLocal: false,
  };
}
