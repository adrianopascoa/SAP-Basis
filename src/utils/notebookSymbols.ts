import { escapeHtmlText } from './notebookEditor';

export const RECENT_SYMBOLS_STORAGE_KEY = 'basisnote_recent_symbols_v1';
export const MAX_RECENT_SYMBOLS = 19;

// 5 columns x 4 rows quick symbols matching the Insert -> Symbol dropdown
export const QUICK_INSERT_SYMBOLS: string[] = [
  '€',
  '£',
  '¥',
  '©',
  '®',
  '™',
  '±',
  '≠',
  '≤',
  '≥',
  '÷',
  '×',
  '∞',
  'μ',
  'α',
  'β',
  'π',
  'Ω',
  'Σ',
  '☺',
];

export const DEFAULT_RECENT_SYMBOLS: string[] = [
  '€',
  '£',
  '¥',
  '©',
  '®',
  '™',
  '±',
  '≠',
  '≤',
  '≥',
  '÷',
  '×',
  '∞',
  'μ',
  'α',
  'β',
  'π',
  'Ω',
  'Σ',
];

export interface SymbolSubset {
  id: string;
  label: string;
  symbols: string[];
}

function rangeChars(startCode: number, endCode: number): string[] {
  const out: string[] = [];
  for (let cp = startCode; cp <= endCode; cp += 1) {
    out.push(String.fromCodePoint(cp));
  }
  return out;
}

export const SYMBOL_SUBSETS: SymbolSubset[] = [
  {
    id: 'currency',
    label: 'Símbolos de Moeda',
    symbols: [
      '₠', '₡', '₢', '₣', '₤', '₥', '₦', '₧', '₨', '₩', '₪', '₫', '€', '₭', '₮', '₯', '₰', '₱', '₲',
      '₳', '₴', '₵', '₶', '₷', '₸', '₹', '₺', '₻', '₼', '₽', '₾', '₿', '$', '¢', '£', '¤', '¥', 'ℓ',
      '№', '℗', '℠', '™', 'Ω', '℮', '⅓', '⅔', '⅕', '⅖', '⅗', '⅘', '⅙', '⅚', '⅛', '⅜', '⅝', '⅞',
      '←', '↑', '→', '↓', '↔', '↕', '↖', '↗', '↘', '↙', '↕', '∂', 'Δ', '∏',
      '∑', '−', '∕', '∙', '√', '∞', '∟', '∩', '∫', '≈', '≠', '≡', '≤', '≥', '⌂', '¬', '⌠', '⌡',
      ...rangeChars(0x2460, 0x2473), // ①..⑳
    ],
  },
  {
    id: 'latin_basic',
    label: 'Latim Básico',
    symbols: [
      ...rangeChars(0x0021, 0x007e),
    ],
  },
  {
    id: 'latin_supp',
    label: 'Latim-1 Suplementar',
    symbols: [
      '¡', '¢', '£', '¤', '¥', '¦', '§', '¨', '©', 'ª', '«', '¬', '®', '¯', '°', '±', '²', '³', '´',
      'µ', '¶', '·', '¸', '¹', 'º', '»', '¼', '½', '¾', '¿', '×', '÷',
      ...rangeChars(0x00c0, 0x00d6),
      ...rangeChars(0x00d8, 0x00f6),
      ...rangeChars(0x00f8, 0x00ff),
    ],
  },
  {
    id: 'greek',
    label: 'Grego e Copta',
    symbols: [
      ...rangeChars(0x0391, 0x03a1),
      ...rangeChars(0x03a3, 0x03a9),
      ...rangeChars(0x03b1, 0x03c9),
      'ϑ', 'ϒ', 'ϕ', 'ϖ',
    ],
  },
  {
    id: 'math',
    label: 'Operadores Matemáticos',
    symbols: [
      '∀', '∁', '∂', '∃', '∄', '∅', '∆', '∇', '∈', '∉', '∋', '∌', '∏', '∐', '∑', '−', '∓', '∔', '∕',
      '∖', '∗', '∘', '∙', '√', '∛', '∜', '∝', '∞', '∟', '∠', '∡', '∢', '∣', '∤', '∥', '∦', '∧', '∨',
      '∩', '∪', '∫', '∬', '∭', '∮', '∴', '∵', '∶', '∷', '∼', '≃', '≅', '≈', '≠', '≡', '≢', '≤', '≥',
      '≪', '≫', '⊂', '⊃', '⊄', '⊆', '⊇', '⊕', '⊖', '⊗', '⊘', '⊙', '⊥', '⋅', '⌈', '⌉', '⌊', '⌋',
    ],
  },
  {
    id: 'arrows',
    label: 'Setas',
    symbols: [
      '←', '↑', '→', '↓', '↔', '↕', '↖', '↗', '↘', '↙', '↚', '↛', '↠', '↣', '↦', '↩', '↪', '↺', '↻',
      '⇄', '⇅', '⇆', '⇇', '⇈', '⇉', '⇊', '⇐', '⇑', '⇒', '⇓', '⇔', '⇕', '➔', '➜', '➝', '➞', '➤', '➥',
    ],
  },
  {
    id: 'punctuation',
    label: 'Pontuação Geral',
    symbols: [
      '‐', '‑', '‒', '–', '—', '―', '‖', '‗', '‘', '’', '‚', '‛', '“', '”', '„', '‟', '†', '‡', '•',
      '‣', '․', '‥', '…', '‧', '‰', '‱', '′', '″', '‴', '‹', '›', '※', '‼', '‽', '‾', '⁄', '⁎', '⁑',
    ],
  },
  {
    id: 'geometric',
    label: 'Formas Geométricas',
    symbols: [
      '■', '□', '▢', '▣', '▤', '▥', '▦', '▧', '▨', '▩', '▪', '▫', '▬', '▭', '▲', '△', '▶', '▷', '▼',
      '▽', '◀', '◁', '◆', '◇', '◈', '◉', '◊', '○', '◌', '◍', '◎', '●', '◐', '◑', '◒', '◓', '★', '☆',
    ],
  },
  {
    id: 'misc',
    label: 'Símbolos Diversos',
    symbols: [
      '☀', '☁', '☂', '☃', '★', '☆', '☎', '☏', '☑', '☒', '☔', '☕', '☘', '☝', '☠', '☢', '☣', '☮', '☯',
      '☸', '☹', '☺', '☻', '♀', '♂', '♠', '♡', '♢', '♣', '♤', '♥', '♦', '♧', '♨', '♩', '♪', '♫', '♬',
      '♻', '⚠', '⚡', '✅', '✔', '✕', '✖', '✗', '✘', '❄', '❤', '➤',
    ],
  },
  {
    id: 'circled',
    label: 'Alfanuméricos Circulados',
    symbols: [
      ...rangeChars(0x2460, 0x2473), // ①..⑳
      ...rangeChars(0x24b6, 0x24cf), // Ⓐ..Ⓩ
      ...rangeChars(0x24d0, 0x24e9), // ⓐ..ⓩ
    ],
  },
];

const UNICODE_SYMBOL_NAMES: Record<string, string> = {
  '€': 'Euro Sign',
  '£': 'Pound Sign',
  '¥': 'Yen Sign',
  '$': 'Dollar Sign',
  '¢': 'Cent Sign',
  '¤': 'Currency Sign',
  '₹': 'Indian Rupee Sign',
  '₿': 'Bitcoin Sign',
  '₩': 'Won Sign',
  '₽': 'Ruble Sign',
  '₺': 'Turkish Lira Sign',
  '₴': 'Hryvnia Sign',
  '₱': 'Peso Sign',
  '₦': 'Naira Sign',
  '₡': 'Colon Sign',
  '₫': 'Dong Sign',
  '₪': 'New Sheqel Sign',
  '©': 'Copyright Sign',
  '®': 'Registered Sign',
  '™': 'Trade Mark Sign',
  '℠': 'Service Mark',
  '℗': 'Sound Recording Copyright',
  '№': 'Numero Sign',
  '±': 'Plus-Minus Sign',
  '≠': 'Not Equal To',
  '≤': 'Less-Than Or Equal To',
  '≥': 'Greater-Than Or Equal To',
  '≈': 'Almost Equal To',
  '≡': 'Identical To',
  '÷': 'Division Sign',
  '×': 'Multiplication Sign',
  '∞': 'Infinity',
  '√': 'Square Root',
  '∑': 'N-Ary Summation',
  '∏': 'N-Ary Product',
  '∫': 'Integral',
  '∂': 'Partial Differential',
  'Δ': 'Greek Capital Letter Delta',
  'Ω': 'Greek Capital Letter Omega',
  'α': 'Greek Small Letter Alpha',
  'β': 'Greek Small Letter Beta',
  'μ': 'Micro Sign / Mu',
  'π': 'Greek Small Letter Pi',
  '☺': 'White Smiling Face',
  '☻': 'Black Smiling Face',
  '←': 'Leftwards Arrow',
  '↑': 'Upwards Arrow',
  '→': 'Rightwards Arrow',
  '↓': 'Downwards Arrow',
  '↔': 'Left Right Arrow',
  '↕': 'Up Down Arrow',
  '•': 'Bullet',
  '…': 'Horizontal Ellipsis',
  '°': 'Degree Sign',
  '§': 'Section Sign',
  '¶': 'Pilcrow Sign',
  '✓': 'Check Mark',
  '✔': 'Heavy Check Mark',
  '✗': 'Ballot X',
  '★': 'Black Star',
  '☆': 'White Star',
  '⚠': 'Warning Sign',
};

export function getSymbolHexCode(symbol: string): string {
  const cp = symbol.codePointAt(0);
  if (typeof cp !== 'number') return '0000';
  return cp.toString(16).toUpperCase().padStart(4, '0');
}

export function getSymbolDecimalCode(symbol: string): string {
  const cp = symbol.codePointAt(0);
  if (typeof cp !== 'number') return '0';
  return String(cp);
}

export function getSymbolUnicodeName(symbol: string): string {
  if (!symbol) return '';
  if (UNICODE_SYMBOL_NAMES[symbol]) {
    return UNICODE_SYMBOL_NAMES[symbol];
  }
  return `Unicode Character U+${getSymbolHexCode(symbol)}`;
}

export function parseCharacterCodeInput(raw: string, mode: 'hex' | 'dec'): string | null {
  const clean = raw.trim().replace(/^U\+/i, '');
  if (!clean) return null;
  const parsed = mode === 'hex' ? Number.parseInt(clean, 16) : Number.parseInt(clean, 10);
  if (!Number.isFinite(parsed) || parsed < 0x20 || parsed > 0x10ffff) {
    return null;
  }
  try {
    return String.fromCodePoint(parsed);
  } catch {
    return null;
  }
}

export function buildSymbolInsertHtml(symbol: string, fontFamily?: string): string {
  const safeGlyph = escapeHtmlText(symbol);
  if (!fontFamily || fontFamily === '(texto normal)') {
    return safeGlyph;
  }
  const safeFont = escapeHtmlText(fontFamily);
  return `<span style="font-family:${safeFont};">${safeGlyph}</span>`;
}

export function loadRecentSymbols(): string[] {
  if (typeof window === 'undefined') return [...DEFAULT_RECENT_SYMBOLS];
  try {
    const raw = window.localStorage.getItem(RECENT_SYMBOLS_STORAGE_KEY);
    if (!raw) return [...DEFAULT_RECENT_SYMBOLS];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...DEFAULT_RECENT_SYMBOLS];
    const valid = parsed.filter((s): s is string => typeof s === 'string' && s.trim().length > 0);
    return valid.length > 0 ? valid.slice(0, MAX_RECENT_SYMBOLS) : [...DEFAULT_RECENT_SYMBOLS];
  } catch {
    return [...DEFAULT_RECENT_SYMBOLS];
  }
}

export function recordRecentSymbol(symbol: string, current: string[]): string[] {
  const clean = symbol.trim();
  if (!clean) return current;
  const next = [clean, ...current.filter((s) => s !== clean)].slice(0, MAX_RECENT_SYMBOLS);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(RECENT_SYMBOLS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}
