export const DRAFT_KEYS = {
  ARM_GRC: 'sap_basis_draft_arm_grc_v1',
  ARM_LEGADOS: 'sap_basis_draft_arm_legados_v1',
  ARM_MULTIPLO: 'sap_basis_draft_arm_multiplo_v1',
  BRM_MANUTENCAO: 'sap_basis_draft_brm_manutencao_v1',
  BRM_LEGADOS: 'sap_basis_draft_brm_legados_v1',
  ENCERRAMENTO_ARM: 'sap_basis_draft_encerramento_arm_v1',
  ENCERRAMENTO_BRM: 'sap_basis_draft_encerramento_brm_v1',
  LOGS_GERAIS: 'sap_basis_draft_logs_gerais_v1',
} as const;

export function loadDraft<T extends object>(
  key: string,
  fallback: T,
  storage: Pick<Storage, 'getItem'> | null = typeof window !== 'undefined'
    ? window.sessionStorage
    : null
): T {
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return fallback;
    }
    return { ...fallback, ...(parsed as Partial<T>) };
  } catch {
    return fallback;
  }
}

const pendingDraftTimers = new Map<string, number>();
const pendingDraftWrites = new Map<string, { data: unknown; storage: Pick<Storage, 'setItem'> }>();
let flushListenerAttached = false;

export function flushPendingDraftSaves(): void {
  if (typeof window !== 'undefined') {
    pendingDraftTimers.forEach((timerId) => {
      window.clearTimeout(timerId);
    });
  }
  pendingDraftTimers.clear();

  pendingDraftWrites.forEach(({ data, storage }, key) => {
    saveDraft(key, data, storage);
  });
  pendingDraftWrites.clear();
}

function ensureFlushListener(): void {
  if (flushListenerAttached || typeof window === 'undefined') return;
  flushListenerAttached = true;
  window.addEventListener('pagehide', flushPendingDraftSaves);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushPendingDraftSaves();
    }
  });
}

export function saveDraft<T>(
  key: string,
  data: T,
  storage: Pick<Storage, 'setItem'> | null = typeof window !== 'undefined'
    ? window.sessionStorage
    : null
): void {
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify(data));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function saveDraftDebounced<T>(
  key: string,
  data: T,
  delayMs = 250,
  storage: Pick<Storage, 'setItem'> | null = typeof window !== 'undefined'
    ? window.sessionStorage
    : null
): void {
  if (!storage) return;
  if (typeof window === 'undefined') {
    saveDraft(key, data, storage);
    return;
  }

  ensureFlushListener();
  const prevTimer = pendingDraftTimers.get(key);
  if (prevTimer !== undefined) {
    window.clearTimeout(prevTimer);
  }

  pendingDraftWrites.set(key, { data, storage });
  const timerId = window.setTimeout(() => {
    pendingDraftTimers.delete(key);
    const pending = pendingDraftWrites.get(key);
    if (pending) {
      pendingDraftWrites.delete(key);
      saveDraft(key, pending.data, pending.storage);
    }
  }, delayMs);
  pendingDraftTimers.set(key, timerId);
}

export function clearDraft(
  key: string,
  storage: Pick<Storage, 'removeItem'> | null = typeof window !== 'undefined'
    ? window.sessionStorage
    : null
): void {
  const prevTimer = pendingDraftTimers.get(key);
  if (prevTimer !== undefined && typeof window !== 'undefined') {
    window.clearTimeout(prevTimer);
  }
  pendingDraftTimers.delete(key);
  pendingDraftWrites.delete(key);

  if (!storage) return;
  try {
    storage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

export function clearAllDrafts(
  storage: Pick<Storage, 'removeItem'> | null = typeof window !== 'undefined'
    ? window.sessionStorage
    : null
): void {
  if (typeof window !== 'undefined') {
    pendingDraftTimers.forEach((timerId) => {
      window.clearTimeout(timerId);
    });
  }
  pendingDraftTimers.clear();
  pendingDraftWrites.clear();

  if (!storage) return;
  Object.values(DRAFT_KEYS).forEach((key) => {
    clearDraft(key, storage);
  });
}
