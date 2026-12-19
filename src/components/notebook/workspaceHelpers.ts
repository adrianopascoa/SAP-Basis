import type { RuleLinesStyle } from '../../types/notebook';
import type { SpellLanguage } from '../../utils/notebookReviewAndView';
import type { CustomNotebookTag } from './NoteTagsMenu';

export const MAX_ATTACHMENT_BYTES = 3 * 1024 * 1024; // 3 MB per attachment
export const PANEL_WIDTH_MIN = 180;
export const PANEL_WIDTH_MAX = 560;
export const PANEL_WIDTH_STEP = 40;
export const PANEL_WIDTH_DEFAULT = 280;
export const PANEL_WIDTH_STORAGE_KEY = 'basisnote_pages_panel_width';
export const TAG_PREFS_STORAGE_KEY = 'basisnote_tag_prefs_v1';
export const VIEW_PREFS_STORAGE_KEY = 'basisnote_view_prefs_v1';

export interface NotebookViewPreferences {
  spellLanguage: SpellLanguage;
  customDictionary: string[];
  showAuthors: boolean;
  showUnreadHighlights: boolean;
  tabsLayout: 'horizontal' | 'vertical';
  alwaysCreateRuleLines: boolean;
  defaultRuleLines: RuleLinesStyle;
  defaultRuleLineColor: string;
}

export const DEFAULT_VIEW_PREFERENCES: NotebookViewPreferences = {
  spellLanguage: 'pt-BR',
  customDictionary: [],
  showAuthors: false,
  showUnreadHighlights: true,
  tabsLayout: 'horizontal',
  alwaysCreateRuleLines: false,
  defaultRuleLines: 'none',
  defaultRuleLineColor: 'azul_claro',
};

export function loadSavedViewPreferences(): NotebookViewPreferences {
  if (typeof window === 'undefined') return DEFAULT_VIEW_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(VIEW_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_VIEW_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<NotebookViewPreferences>;
    return {
      spellLanguage:
        parsed.spellLanguage === 'en-US' || parsed.spellLanguage === 'es-ES'
          ? parsed.spellLanguage
          : 'pt-BR',
      customDictionary: Array.isArray(parsed.customDictionary)
        ? parsed.customDictionary.filter((w): w is string => typeof w === 'string')
        : [],
      showAuthors: Boolean(parsed.showAuthors),
      showUnreadHighlights:
        typeof parsed.showUnreadHighlights === 'boolean' ? parsed.showUnreadHighlights : true,
      tabsLayout: parsed.tabsLayout === 'vertical' ? 'vertical' : 'horizontal',
      alwaysCreateRuleLines: Boolean(parsed.alwaysCreateRuleLines),
      defaultRuleLines:
        typeof parsed.defaultRuleLines === 'string'
          ? (parsed.defaultRuleLines as RuleLinesStyle)
          : 'none',
      defaultRuleLineColor:
        typeof parsed.defaultRuleLineColor === 'string' && parsed.defaultRuleLineColor
          ? parsed.defaultRuleLineColor
          : 'azul_claro',
    };
  } catch {
    return DEFAULT_VIEW_PREFERENCES;
  }
}

const SPELL_WORD_CHAR_RE = /[\p{L}\p{N}_]/u;

export function findSpellMatchIndex(text: string, target: string, fromIndex = 0): number {
  if (!target) return -1;
  const lowerText = text.toLowerCase();
  const lowerTarget = target.toLowerCase();
  const requireStartBoundary = SPELL_WORD_CHAR_RE.test(target[0]);
  const requireEndBoundary = SPELL_WORD_CHAR_RE.test(target[target.length - 1]);

  let cursor = fromIndex;
  while (cursor <= lowerText.length - lowerTarget.length) {
    const idx = lowerText.indexOf(lowerTarget, cursor);
    if (idx < 0) return -1;
    const beforeOk = !requireStartBoundary || idx === 0 || !SPELL_WORD_CHAR_RE.test(text[idx - 1]);
    const afterPos = idx + target.length;
    const afterOk =
      !requireEndBoundary || afterPos >= text.length || !SPELL_WORD_CHAR_RE.test(text[afterPos]);
    if (beforeOk && afterOk) {
      return idx;
    }
    cursor = idx + 1;
  }
  return -1;
}

export function replaceTextInString(
  source: string,
  target: string,
  replacement: string,
  replaceAll: boolean
): { next: string; changed: boolean } {
  if (!source || !target) return { next: source, changed: false };
  const firstIdx = findSpellMatchIndex(source, target, 0);
  if (firstIdx < 0) return { next: source, changed: false };

  if (!replaceAll) {
    return {
      next: source.slice(0, firstIdx) + replacement + source.slice(firstIdx + target.length),
      changed: true,
    };
  }

  let nextVal = source;
  let cursor = firstIdx;
  while (cursor >= 0) {
    nextVal = nextVal.slice(0, cursor) + replacement + nextVal.slice(cursor + target.length);
    cursor = findSpellMatchIndex(nextVal, target, cursor + replacement.length);
  }
  return { next: nextVal, changed: true };
}

export function replaceTextInDom(
  root: HTMLElement,
  target: string,
  replacement: string,
  replaceAll: boolean
): boolean {
  if (!target) return false;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  let current = walker.nextNode();
  while (current) {
    textNodes.push(current as Text);
    current = walker.nextNode();
  }

  let changed = false;

  for (const node of textNodes) {
    const val = node.nodeValue || '';
    const res = replaceTextInString(val, target, replacement, replaceAll);
    if (!res.changed) continue;
    node.nodeValue = res.next;
    changed = true;
    if (!replaceAll) {
      return true;
    }
  }

  return changed;
}

export function collectSpellHighlightRanges(roots: HTMLElement[], targetWord: string): Range[] {
  const ranges: Range[] = [];
  if (!targetWord) return ranges;

  for (const root of roots) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let current = walker.nextNode();
    while (current) {
      const textNode = current as Text;
      const val = textNode.nodeValue || '';
      let cursor = findSpellMatchIndex(val, targetWord, 0);
      while (cursor >= 0) {
        try {
          const range = document.createRange();
          range.setStart(textNode, cursor);
          range.setEnd(textNode, cursor + targetWord.length);
          ranges.push(range);
        } catch {
          // Ignore stale node offset errors
        }
        cursor = findSpellMatchIndex(val, targetWord, cursor + targetWord.length);
      }
      current = walker.nextNode();
    }
  }

  return ranges;
}

export interface NoteTagPreferences {
  customTags: CustomNotebookTag[];
  personAName: string;
  personBName: string;
}

export const CUSTOM_TAG_COLOR_PRESETS = [
  { label: 'Azul', bg: '#E0F2FE', fg: '#0369A1' },
  { label: 'Âmbar', bg: '#FEF3C7', fg: '#B45309' },
  { label: 'Roxo', bg: '#F3E8FF', fg: '#7E22CE' },
  { label: 'Verde', bg: '#DCFCE7', fg: '#15803D' },
  { label: 'Vermelho', bg: '#FEE2E2', fg: '#B91C1C' },
  { label: 'Cinza', bg: '#F1F5F9', fg: '#334155' },
];

export function loadSavedTagPreferences(): NoteTagPreferences {
  if (typeof window === 'undefined') {
    return { customTags: [], personAName: '', personBName: '' };
  }
  try {
    const raw = window.localStorage.getItem(TAG_PREFS_STORAGE_KEY);
    if (!raw) return { customTags: [], personAName: '', personBName: '' };
    const parsed = JSON.parse(raw) as Partial<NoteTagPreferences>;
    return {
      customTags: Array.isArray(parsed.customTags) ? parsed.customTags : [],
      personAName: typeof parsed.personAName === 'string' ? parsed.personAName : '',
      personBName: typeof parsed.personBName === 'string' ? parsed.personBName : '',
    };
  } catch {
    return { customTags: [], personAName: '', personBName: '' };
  }
}

export function loadSavedPanelWidth(): number {
  if (typeof window === 'undefined') return PANEL_WIDTH_DEFAULT;
  try {
    const raw = window.localStorage.getItem(PANEL_WIDTH_STORAGE_KEY);
    if (!raw) return PANEL_WIDTH_DEFAULT;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return PANEL_WIDTH_DEFAULT;
    return Math.min(PANEL_WIDTH_MAX, Math.max(PANEL_WIDTH_MIN, Math.round(parsed)));
  } catch {
    return PANEL_WIDTH_DEFAULT;
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
