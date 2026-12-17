export const ARM_AMBIENTE_STORAGE_KEY = 'sap_basis_arm_ambiente_history_v1';

export const DEFAULT_ARM_AMBIENTE_PRESETS: readonly string[] = [
  'ECP/EQ1/ED1/ACP/ACQ/ACD',
  'ECP',
  'EQ1',
  'ED1',
  'ACP',
  'ACQ',
  'ACD',
];

const MAX_HISTORY_ITEMS = 20;

/**
 * Extracts candidate environments from existing local log history if no dedicated
 * ambiente history exists yet, ensuring seamless continuity with past sessions.
 */
function extractAmbientesFromLogHistory(): string[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = localStorage.getItem('sap_basis_log_history_v1');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const found: string[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object') continue;
      // 1. From snapshot if available
      if (entry.formSnapshot && typeof entry.formSnapshot === 'object') {
        const snap = entry.formSnapshot;
        if (snap.area === 'ARM' && snap.form && typeof snap.form.ambiente === 'string') {
          const env = snap.form.ambiente.trim();
          if (env) found.push(env);
        }
      }
      // 2. From content regex fallback
      if (typeof entry.content === 'string') {
        const match = entry.content.match(/ao ambiente SAP\s+([^\n,]+)/i);
        if (match && match[1]) {
          const env = match[1].trim();
          if (env && env !== '-') found.push(env);
        }
      }
    }
    return found;
  } catch {
    return [];
  }
}

/**
 * Loads the list of previously used and suggested SAP environments.
 */
export function loadAmbienteHistory(
  storageKey = ARM_AMBIENTE_STORAGE_KEY,
  presets = DEFAULT_ARM_AMBIENTE_PRESETS
): string[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return [...presets];
  }

  try {
    const raw = localStorage.getItem(storageKey);
    let storedItems: string[] = [];

    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        storedItems = parsed
          .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          .map((item) => item.trim());
      }
    } else {
      // Seed from existing log history if available
      storedItems = extractAmbientesFromLogHistory();
    }

    const seen = new Set<string>();
    const result: string[] = [];

    // Add stored/history items first (most recent)
    for (const item of storedItems) {
      const lower = item.toLowerCase();
      if (!seen.has(lower)) {
        seen.add(lower);
        result.push(item);
      }
    }

    // Append presets if not already in list
    for (const preset of presets) {
      const lower = preset.toLowerCase();
      if (!seen.has(lower)) {
        seen.add(lower);
        result.push(preset);
      }
    }

    return result.slice(0, MAX_HISTORY_ITEMS);
  } catch {
    return [...presets];
  }
}

/**
 * Saves a newly used or chosen environment to the top of the history list.
 */
export function saveAmbienteToHistory(
  value: string,
  storageKey = ARM_AMBIENTE_STORAGE_KEY,
  maxItems = MAX_HISTORY_ITEMS
): string[] {
  const trimmed = value.trim();
  if (!trimmed) {
    return loadAmbienteHistory(storageKey);
  }

  const current = loadAmbienteHistory(storageKey);
  const next = [
    trimmed,
    ...current.filter((item) => item.toLowerCase() !== trimmed.toLowerCase()),
  ].slice(0, maxItems);

  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  }

  return next;
}

/**
 * Removes a specific environment from history.
 */
export function removeAmbienteFromHistory(
  valueToRemove: string,
  storageKey = ARM_AMBIENTE_STORAGE_KEY
): string[] {
  const target = valueToRemove.trim().toLowerCase();
  const current = loadAmbienteHistory(storageKey);
  const next = current.filter((item) => item.toLowerCase() !== target);

  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }
  }

  return next;
}

/**
 * Clears saved environment history, returning defaults.
 */
export function clearAmbienteHistory(
  storageKey = ARM_AMBIENTE_STORAGE_KEY,
  presets = DEFAULT_ARM_AMBIENTE_PRESETS
): string[] {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // Ignore
    }
  }
  return [...presets];
}
