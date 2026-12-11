export const DEFAULT_CRITICAL_ITEMS: string[] = [
  'LSMW',
  '/IRM/GPPM',
  'ZFI136N',
  'ZFI264',
  'ZFI453',
  'ZMM006',
  'ZMM313',
  'ZMM407_004N',
  'ME28',
  'ME29N',
  'ME35K',
  'ME35L',
  'ME54',
  'ME54N',
  'ME55',
  'ML85',
  'ZMM007',
  'ZMM343',
  'SM01',
  'RZ11',
  'XD02',
  'SNOTE_DISPLAY',
  'SE80',
  'SE16',
  'SE16N',
  'M_EINK_FRG',
  'S_DEVELOP',
  'S_DBG',
  'Z_USERSTAT',
  'Z_APROVFRE',
  'ZTR_NIVEL',
];

const PREVIOUS_DEFAULT_CRITICAL_ITEMS = new Set<string>([
  'LSMW',
  '/IRM/GPPM',
  'ZFI136N',
  'ZFI264',
  'ZFI453',
  'ZMM006',
  'ZMM313',
  'ZMM407_004N',
  'ME28',
  'ME29N',
  'ME35K',
  'ME35L',
  'ME54',
  'ME54N',
  'ME55',
  'ML85',
  'ZMM007',
  'ZMM343',
  'SM01',
  'RZ11',
  'XD02',
  'SE16',
  'SE16N',
  'SE80',
  'M_EINK_FRG',
  'S_DEVELOP',
  'S_DBG',
  'Z_USERSTAT',
  'Z_APROVFRE',
  'ZTR_NIVEL',
  'SNOTE_DISPLAY',
]);

const LEGACY_CRITICAL_RULES_STORAGE_KEYS = [
  'sap_su53_critical_rules_v2',
  'sap_su53_critical_rules_v1',
];
const CRITICAL_RULES_STORAGE_KEY = 'sap_su53_critical_rules_v3';

export function normalizeCriticalToken(token: string): string {
  return token.trim().toUpperCase();
}

export function parseCriticalTokensInput(rawInput: string): string[] {
  return rawInput
    .split(/[\s,;|\n\r]+/)
    .map((item) => normalizeCriticalToken(item))
    .filter((item) => item.length >= 2);
}

function cleanStoredTokens(parsed: unknown): string[] | null {
  if (!Array.isArray(parsed)) return null;
  return Array.from(
    new Set(
      parsed
        .map((v) => (typeof v === 'string' ? normalizeCriticalToken(v) : ''))
        .filter(Boolean)
    )
  );
}

export function loadCriticalItems(): string[] {
  try {
    const raw = window.localStorage.getItem(CRITICAL_RULES_STORAGE_KEY);
    if (raw) {
      const cleaned = cleanStoredTokens(JSON.parse(raw));
      if (cleaned) return cleaned;
    }

    for (const legacyKey of LEGACY_CRITICAL_RULES_STORAGE_KEYS) {
      const legacyRaw = window.localStorage.getItem(legacyKey);
      if (!legacyRaw) continue;
      const legacyCleaned = cleanStoredTokens(JSON.parse(legacyRaw));
      if (legacyCleaned) {
        const migrated =
          legacyCleaned.length === 0
            ? []
            : Array.from(
                new Set([
                  ...legacyCleaned.filter(
                    (token) => !PREVIOUS_DEFAULT_CRITICAL_ITEMS.has(token)
                  ),
                  ...DEFAULT_CRITICAL_ITEMS,
                ])
              );
        saveCriticalItems(migrated);
        return migrated;
      }
    }

    return [...DEFAULT_CRITICAL_ITEMS];
  } catch {
    return [...DEFAULT_CRITICAL_ITEMS];
  }
}

export function saveCriticalItems(items: string[]): string[] {
  const normalized = Array.from(
    new Set(items.map((v) => normalizeCriticalToken(v)).filter(Boolean))
  );
  try {
    window.localStorage.setItem(CRITICAL_RULES_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // Ignora caso localStorage esteja indisponível
  }
  return normalized;
}

export const BRM_CRITICAL_ITEMS: string[] = DEFAULT_CRITICAL_ITEMS;

const BRM_CRITICAL_SET = new Set(BRM_CRITICAL_ITEMS);

export function detectBrmCriticalTokens(
  rawInput: string,
  criticalItems: readonly string[] = BRM_CRITICAL_ITEMS
): string[] {
  if (!rawInput.trim() || criticalItems.length === 0) return [];
  const criticalSet =
    criticalItems === BRM_CRITICAL_ITEMS
      ? BRM_CRITICAL_SET
      : new Set(criticalItems.map((item) => normalizeCriticalToken(item)).filter(Boolean));
  const rawTokens = rawInput.split(/[\s,;:()[\]{}"'|=<>]+/);
  const found: string[] = [];
  const seen = new Set<string>();

  const tryMatch = (candidate: string): boolean => {
    const cleaned = candidate
      .trim()
      .toUpperCase()
      .replace(/^[.-]+|[.,-]+$/g, '');
    if (!cleaned || !criticalSet.has(cleaned)) return false;
    if (!seen.has(cleaned)) {
      seen.add(cleaned);
      found.push(cleaned);
    }
    return true;
  };

  for (const rawToken of rawTokens) {
    if (!rawToken) continue;
    if (tryMatch(rawToken)) continue;
    const withoutTrailingSlash = rawToken.replace(/\/+$/, '');
    if (withoutTrailingSlash !== rawToken && tryMatch(withoutTrailingSlash)) {
      continue;
    }
    if (rawToken.includes('/')) {
      for (const part of rawToken.split('/')) {
        tryMatch(part);
      }
    }
  }

  return found;
}
