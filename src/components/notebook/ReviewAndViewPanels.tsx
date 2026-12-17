import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Accessibility,
  AlertTriangle,
  ArrowRightLeft,
  BookOpen,
  BookOpenCheck,
  Captions,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  FileText,
  History,
  Languages,
  Link2,
  Loader2,
  Mic,
  MicOff,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  SpellCheck,
  Square,
  StickyNote,
  Trash2,
  UserSearch,
  Volume2,
  X,
} from 'lucide-react';
import type {
  LinkedNoteRef,
  NotebookItem,
  NotebookPage,
  PaperSizeOption,
  TrashedNotebookItem,
} from '../../types/notebook';
import { copyTextToClipboard } from '../../utils/clipboard';
import { getCombinedPageHtml, stripHtmlToPlainText } from '../../utils/notebookEditor';
import { sanitizeHttpUrl } from '../../utils/storageValidation';
import {
  formatPtBrPageTimestamp,
  generateNotebookId,
  getTrashDaysRemaining,
  TAB_COLOR_MAP,
} from '../../utils/notebookStorage';
import {
  auditPageAccessibility,
  checkSpellingWithFallback,
  fetchSynonymsWithFallback,
  filterPagesByRecentRange,
  findPagesByAuthor,
  PAPER_SIZE_OPTIONS,
  RECENT_EDIT_OPTIONS,
  scanTextForSpellIssues,
  SPELL_LANGUAGE_OPTIONS,
  translateTextWithFallback,
  type AccessibilityIssue,
  type RecentEditRange,
  type SpellIssue,
  type SpellLanguage,
} from '../../utils/notebookReviewAndView';

// ---------- 1. History Side Panel (Edições Recentes / Encontrar por Autor) ----------

interface HistorySidePanelProps {
  mode: 'recent' | 'author';
  notebook: NotebookItem;
  unlockedTabIds: Record<string, boolean>;
  recentRange: RecentEditRange;
  onChangeRecentRange: (range: RecentEditRange) => void;
  defaultAuthor: string;
  onSelectPage: (tabId: string, pageId: string) => void;
  onClose: () => void;
}

export const HistorySidePanel: React.FC<HistorySidePanelProps> = ({
  mode,
  notebook,
  unlockedTabIds,
  recentRange,
  onChangeRecentRange,
  defaultAuthor,
  onSelectPage,
  onClose,
}) => {
  const [authorQuery, setAuthorQuery] = useState('');

  const allEntries = useMemo(
    () => findPagesByAuthor(notebook, unlockedTabIds, '', defaultAuthor),
    [notebook, unlockedTabIds, defaultAuthor]
  );

  const uniqueAuthors = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of allEntries) {
      map.set(e.editedBy, (map.get(e.editedBy) || 0) + 1);
    }
    return Array.from(map.entries());
  }, [allEntries]);

  const entries = useMemo(() => {
    if (mode === 'recent') {
      return filterPagesByRecentRange(notebook, unlockedTabIds, recentRange, defaultAuthor);
    }
    return findPagesByAuthor(notebook, unlockedTabIds, authorQuery, defaultAuthor);
  }, [mode, notebook, unlockedTabIds, recentRange, authorQuery, defaultAuthor]);

  return (
    <div className="shrink-0 p-3.5 border-b border-[#E0E4EC] dark:border-[#233046] bg-[#F8FAFC] dark:bg-[#141D2E] space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {mode === 'recent' ? (
            <History className="w-4 h-4 text-[#0F62FE]" />
          ) : (
            <UserSearch className="w-4 h-4 text-[#0F62FE]" />
          )}
          <h3 className="text-xs font-bold text-[#003865] dark:text-[#7CC4FF]">
            {mode === 'recent' ? 'Edições Recentes' : 'Encontrar por Autor'}
          </h3>
          <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
            ({entries.length})
          </span>
        </div>

        <div className="flex items-center gap-2">
          {mode === 'recent' ? (
            <select
              aria-label="Período das edições recentes"
              value={recentRange}
              onChange={(e) => onChangeRecentRange(e.target.value as RecentEditRange)}
              className="h-8 rounded border border-[#CBD5E1] dark:border-[#233046] bg-white dark:bg-[#111927] px-2 text-xs text-[#1E293B] dark:text-slate-100"
            >
              {RECENT_EDIT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          ) : (
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute left-2.5 top-2" />
              <input
                type="text"
                value={authorQuery}
                onChange={(e) => setAuthorQuery(e.target.value)}
                placeholder="Filtrar autor..."
                className="h-8 w-48 rounded border border-[#CBD5E1] dark:border-[#233046] bg-white dark:bg-[#111927] pl-8 pr-2.5 text-xs text-[#1E293B] dark:text-slate-100 focus:border-[#0F62FE] focus:outline-none"
              />
            </div>
          )}
          <button
            type="button"
            data-list-row-btn="true"
            onClick={onClose}
            className="px-2.5 h-8 text-xs font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-[#111927] border border-[#CBD5E1] dark:border-[#233046] rounded !opacity-100"
          >
            Fechar
          </button>
        </div>
      </div>

      {mode === 'author' && uniqueAuthors.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-list-row-btn="true"
            onClick={() => setAuthorQuery('')}
            className={`px-2 py-0.5 rounded text-[11px] font-semibold border !opacity-100 ${
              !authorQuery
                ? 'bg-[#0F62FE] text-white border-[#0F62FE]'
                : 'bg-white dark:bg-[#111927] text-slate-600 dark:text-slate-300 border-[#CBD5E1] dark:border-[#233046]'
            }`}
          >
            Todos ({allEntries.length})
          </button>
          {uniqueAuthors.map(([author, count]) => (
            <button
              key={author}
              type="button"
              data-list-row-btn="true"
              onClick={() => setAuthorQuery(author)}
              className={`px-2 py-0.5 rounded text-[11px] font-semibold border !opacity-100 ${
                authorQuery.toLowerCase() === author.toLowerCase()
                  ? 'bg-[#0F62FE] text-white border-[#0F62FE]'
                  : 'bg-white dark:bg-[#111927] text-slate-600 dark:text-slate-300 border-[#CBD5E1] dark:border-[#233046]'
              }`}
            >
              {author} ({count})
            </button>
          ))}
        </div>
      )}

      <div className="max-h-52 overflow-y-auto divide-y divide-[#E0E4EC] dark:divide-[#233046] bg-white dark:bg-[#111927] border border-[#CBD5E1] dark:border-[#233046] rounded">
        {entries.length === 0 ? (
          <p className="px-3 py-4 text-xs text-slate-500 text-center">
            Nenhuma página encontrada para o filtro selecionado.
          </p>
        ) : (
          entries.map((item) => {
            const ts = formatPtBrPageTimestamp(item.page.updatedAt || item.page.createdAt);
            const dot = TAB_COLOR_MAP[item.tabColor]?.dot || '#0067B8';
            return (
              <button
                key={`${item.tabId}-${item.page.id}`}
                type="button"
                data-list-row-btn="true"
                onClick={() => onSelectPage(item.tabId, item.page.id)}
                className="w-full text-left px-3 py-2 hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] flex items-center justify-between gap-3 !opacity-100"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: dot }}
                    />
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                      {item.tabName}
                    </span>
                    <span className="text-xs font-semibold text-[#003865] dark:text-[#7CC4FF] truncate">
                      {item.page.title || 'Página sem título'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 pl-4 mt-0.5 truncate">
                    Autor: <strong className="font-medium">{item.editedBy}</strong> · {ts.dateLabel}{' '}
                    às {ts.timeLabel}
                  </p>
                </div>
                <span className="text-[11px] font-semibold text-[#0F62FE] shrink-0">Abrir</span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};

// ---------- 2. Lixeira do Bloco de Anotações Modal ----------

interface NotebookTrashModalProps {
  notebook: NotebookItem;
  trashedNotebooks: TrashedNotebookItem[];
  onRestorePage: (trashedPageId: string) => void;
  onDeleteTrashedPage: (trashedPageId: string) => void;
  onEmptyPageTrash: () => void;
  onRestoreNotebook: (notebookId: string) => void;
  onPermanentDeleteNotebook: (notebookId: string) => void;
  onClose: () => void;
}

export const NotebookTrashModal: React.FC<NotebookTrashModalProps> = ({
  notebook,
  trashedNotebooks,
  onRestorePage,
  onDeleteTrashedPage,
  onEmptyPageTrash,
  onRestoreNotebook,
  onPermanentDeleteNotebook,
  onClose,
}) => {
  const trashedPages = notebook.trashedPages || [];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="nb-trash-modal-title"
      className="fixed inset-0 z-[60] bg-slate-950/55 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="bg-[#FFFFFF] dark:bg-[#161F30] border border-[#94A3B8] dark:border-[#334155] ring-1 ring-slate-900/10 dark:ring-white/10 rounded-xl shadow-[0_24px_48px_-12px_rgba(15,23,42,0.32)] dark:shadow-[0_24px_54px_-12px_rgba(0,0,0,0.78)] w-full max-w-2xl p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-[#E0E4EC] dark:border-[#233046] pb-3">
          <div className="flex items-center gap-2">
            <Trash2 className="w-4 h-4 text-[#0F62FE]" />
            <h3
              id="nb-trash-modal-title"
              className="text-sm font-bold text-[#003865] dark:text-[#7CC4FF]"
            >
              Lixeira do Bloco de Anotações: {notebook.title}
            </h3>
          </div>
          <div className="flex items-center gap-2">
            {trashedPages.length > 0 && (
              <button
                type="button"
                data-list-row-btn="true"
                onClick={onEmptyPageTrash}
                className="px-2.5 py-1 text-[11px] font-semibold text-rose-600 border border-rose-200 dark:border-rose-500/30 rounded hover:bg-rose-50 !opacity-100"
              >
                Esvaziar Lixeira
              </button>
            )}
            <button
              type="button"
              data-list-row-btn="true"
              onClick={onClose}
              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white !opacity-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="space-y-4 max-h-[60vh] overflow-y-auto text-xs">
          {/* Páginas excluídas neste bloco */}
          <div className="space-y-2">
            <p className="font-bold text-[#003865] dark:text-slate-200">
              Páginas excluídas ({trashedPages.length})
            </p>
            {trashedPages.length === 0 ? (
              <p className="text-slate-500 bg-[#F8FAFC] dark:bg-[#111927] border border-[#E0E4EC] dark:border-[#233046] rounded p-3 text-center">
                Nenhuma página excluída neste bloco nos últimos 30 dias.
              </p>
            ) : (
              <div className="space-y-1.5">
                {trashedPages.map((entry) => {
                  const daysLeft = getTrashDaysRemaining(entry.expiresAt);
                  return (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between gap-3 px-3 py-2 rounded border border-[#E0E4EC] dark:border-[#233046] bg-[#F8FAFC] dark:bg-[#111927]"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#1E293B] dark:text-slate-100 truncate">
                          {entry.page.title || 'Página sem título'}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Seção original: {entry.originalTabName} · Expira em {daysLeft}{' '}
                          {daysLeft === 1 ? 'dia' : 'dias'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          data-list-row-btn="true"
                          onClick={() => onRestorePage(entry.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#EFF5FF] text-[#0F62FE] hover:bg-[#DCE9FF] text-[11px] font-semibold !opacity-100"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Restaurar</span>
                        </button>
                        <button
                          type="button"
                          data-list-row-btn="true"
                          onClick={() => onDeleteTrashedPage(entry.id)}
                          aria-label="Excluir página definitivamente"
                          className="p-1 text-slate-400 hover:text-rose-600 !opacity-100"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Cadernos na lixeira */}
          {trashedNotebooks.length > 0 && (
            <div className="pt-3 border-t border-[#E0E4EC] dark:border-[#233046] space-y-2">
              <p className="font-bold text-[#003865] dark:text-slate-200">
                Cadernos na lixeira ({trashedNotebooks.length})
              </p>
              <div className="space-y-1.5">
                {trashedNotebooks.map((entry) => {
                  const daysLeft = getTrashDaysRemaining(entry.expiresAt);
                  return (
                    <div
                      key={entry.notebook.id}
                      className="flex items-center justify-between gap-3 px-3 py-2 rounded border border-[#E0E4EC] dark:border-[#233046] bg-[#F8FAFC] dark:bg-[#111927]"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#1E293B] dark:text-slate-100 truncate">
                          {entry.notebook.title}
                        </p>
                        <p className="text-[11px] text-amber-700 dark:text-amber-400">
                          Expira em {daysLeft} {daysLeft === 1 ? 'dia' : 'dias'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          data-list-row-btn="true"
                          onClick={() => onRestoreNotebook(entry.notebook.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#EFF5FF] text-[#0F62FE] hover:bg-[#DCE9FF] text-[11px] font-semibold !opacity-100"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Restaurar</span>
                        </button>
                        <button
                          type="button"
                          data-list-row-btn="true"
                          onClick={() => onPermanentDeleteNotebook(entry.notebook.id)}
                          aria-label="Excluir caderno definitivamente"
                          className="p-1 text-slate-400 hover:text-rose-600 !opacity-100"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-end pt-2 border-t border-[#E0E4EC] dark:border-[#233046]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-semibold text-white bg-[#0F62FE] hover:bg-[#0043CE] rounded"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};

// ---------- 3. Revisão Side / Top Drawer Panel ----------

export type ReviewPanelTab = 'spell' | 'thesaurus' | 'accessibility' | 'translate' | 'linked';

interface ReviewDrawerPanelProps {
  activeTabMode: ReviewPanelTab;
  onChangeMode: (mode: ReviewPanelTab) => void;
  notebook: NotebookItem;
  activeTabId: string;
  activePage: NotebookPage;
  spellLanguage: SpellLanguage;
  onChangeSpellLanguage: (lang: SpellLanguage) => void;
  customDictionary: string[];
  onAddToDictionary: (word: string) => void;
  onApplySpellReplacement: (wrong: string, right: string, replaceAll?: boolean) => void;
  onApplyAllSpellFixes: (issues: SpellIssue[]) => void;
  onSpellStateChange?: (issues: SpellIssue[], activeIssue: SpellIssue | null) => void;
  selectedTextSeed: string;
  translateScope: 'selection' | 'page';
  onReplaceSelectionOrInsert: (text: string, mode: 'replace' | 'insert') => void;
  onUpdateImageAlt: (imgIndex: number, altText: string) => void;
  onFixTableHeaders: (tableIndex: number) => void;
  onFocusPageTitle: () => void;
  onAddLinkedNote: (ref: LinkedNoteRef) => void;
  onRemoveLinkedNote: (refId: string) => void;
  onJumpToPage: (tabId: string, pageId: string) => void;
  onNotify?: (
    type: 'success' | 'warning' | 'error' | 'info',
    title: string,
    description?: string
  ) => void;
  onClose: () => void;
}

function speakSpellText(text: string, lang: SpellLanguage, spellOut = false): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text.trim()) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(
      spellOut ? text.trim().split('').join(', ') : text.trim()
    );
    utterance.lang = lang;
    utterance.rate = spellOut ? 0.78 : 0.95;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignore browser speech synthesis errors
  }
}

export const ReviewDrawerPanel: React.FC<ReviewDrawerPanelProps> = ({
  activeTabMode,
  onChangeMode,
  notebook,
  activeTabId,
  activePage,
  spellLanguage,
  onChangeSpellLanguage,
  customDictionary,
  onAddToDictionary,
  onApplySpellReplacement,
  onApplyAllSpellFixes,
  onSpellStateChange,
  selectedTextSeed,
  translateScope,
  onReplaceSelectionOrInsert,
  onUpdateImageAlt,
  onFixTableHeaders,
  onFocusPageTitle,
  onAddLinkedNote,
  onRemoveLinkedNote,
  onJumpToPage,
  onNotify,
  onClose,
}) => {
  const [ignoredSpellIds, setIgnoredSpellIds] = useState<Record<string, boolean>>({});
  const [ignoredSpellWords, setIgnoredSpellWords] = useState<Record<string, boolean>>({});
  const [rawSpellIssues, setRawSpellIssues] = useState<SpellIssue[]>([]);
  const [spellChecking, setSpellChecking] = useState(false);
  const [spellRecheckTick, setSpellRecheckTick] = useState(0);
  const [activeIssueIdx, setActiveIssueIdx] = useState(0);
  const [editedWordDraft, setEditedWordDraft] = useState('');
  const [openSuggestionMenuIdx, setOpenSuggestionMenuIdx] = useState<number | null>(null);
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const [langMenuOpen, setLangMenuOpen] = useState(false);

  const [synQuery, setSynQuery] = useState(selectedTextSeed);
  const [synResults, setSynResults] = useState<string[]>([]);
  const [synSource, setSynSource] = useState<'online' | 'offline'>('offline');
  const [synLoading, setSynLoading] = useState(false);

  const [altDrafts, setAltDrafts] = useState<Record<number, string>>({});

  const [transSourceLang, setTransSourceLang] = useState<SpellLanguage>(spellLanguage);
  const [transTargetLang, setTransTargetLang] = useState<SpellLanguage>(
    spellLanguage === 'en-US' ? 'pt-BR' : 'en-US'
  );
  const [transInput, setTransInput] = useState('');
  const [transOutput, setTransOutput] = useState('');
  const [transInfo, setTransInfo] = useState('');
  const [transLoading, setTransLoading] = useState(false);

  // Linked notes form
  const [linkMode, setLinkMode] = useState<'page' | 'url'>('page');
  const [linkTargetTabId, setLinkTargetTabId] = useState(activeTabId);
  const [linkTargetPageId, setLinkTargetPageId] = useState('');
  const [linkUrlTitle, setLinkUrlTitle] = useState('');
  const [linkUrlHref, setLinkUrlHref] = useState('');
  const [linkNoteComment, setLinkNoteComment] = useState('');

  const modeMenuRef = useRef<HTMLDivElement | null>(null);
  const langMenuRef = useRef<HTMLDivElement | null>(null);
  const suggestionsBoxRef = useRef<HTMLDivElement | null>(null);

  // Reset per-page ignore state when switching pages
  useEffect(() => {
    setIgnoredSpellIds({});
    setIgnoredSpellWords({});
    setActiveIssueIdx(0);
    setOpenSuggestionMenuIdx(null);
  }, [activePage.id]);

  // Close small dropdowns on outside click
  useEffect(() => {
    if (!modeMenuOpen && !langMenuOpen && openSuggestionMenuIdx === null) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (modeMenuOpen && modeMenuRef.current && !modeMenuRef.current.contains(target)) {
        setModeMenuOpen(false);
      }
      if (langMenuOpen && langMenuRef.current && !langMenuRef.current.contains(target)) {
        setLangMenuOpen(false);
      }
      if (
        openSuggestionMenuIdx !== null &&
        suggestionsBoxRef.current &&
        !suggestionsBoxRef.current.contains(target)
      ) {
        setOpenSuggestionMenuIdx(null);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [modeMenuOpen, langMenuOpen, openSuggestionMenuIdx]);

  useEffect(() => {
    if (selectedTextSeed) {
      setSynQuery(selectedTextSeed);
    }
  }, [selectedTextSeed]);

  const combinedActiveHtml = useMemo(
    () => getCombinedPageHtml(activePage),
    [activePage]
  );

  const pagePlainText = useMemo(
    () => `${activePage.title}\n${stripHtmlToPlainText(combinedActiveHtml)}`,
    [activePage.title, combinedActiveHtml]
  );

  // Instant offline scan + debounced LanguageTool online verification
  useEffect(() => {
    const instant = scanTextForSpellIssues(pagePlainText, spellLanguage, customDictionary);
    setRawSpellIssues(instant);

    if (!pagePlainText.trim()) {
      setSpellChecking(false);
      return;
    }

    const controller = new AbortController();
    let active = true;
    setSpellChecking(true);

    const timer = window.setTimeout(() => {
      void checkSpellingWithFallback(
        pagePlainText,
        spellLanguage,
        customDictionary,
        controller.signal
      )
        .then((res) => {
          if (!active || controller.signal.aborted) return;
          setRawSpellIssues(res.issues);
          setSpellChecking(false);
        })
        .catch(() => {
          if (!active || controller.signal.aborted) return;
          setSpellChecking(false);
        });
    }, 320);

    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [pagePlainText, spellLanguage, customDictionary, spellRecheckTick]);

  const spellIssues = useMemo(
    () =>
      rawSpellIssues.filter(
        (i) => !ignoredSpellIds[i.id] && !ignoredSpellWords[i.word.toLowerCase()]
      ),
    [rawSpellIssues, ignoredSpellIds, ignoredSpellWords]
  );

  const clampedIssueIdx =
    spellIssues.length === 0 ? 0 : Math.min(activeIssueIdx, spellIssues.length - 1);
  const currentIssue: SpellIssue | null = spellIssues[clampedIssueIdx] || null;

  useEffect(() => {
    if (clampedIssueIdx !== activeIssueIdx) {
      setActiveIssueIdx(clampedIssueIdx);
    }
  }, [clampedIssueIdx, activeIssueIdx]);

  useEffect(() => {
    setEditedWordDraft(currentIssue ? currentIssue.word : '');
    setOpenSuggestionMenuIdx(null);
  }, [currentIssue?.id, currentIssue?.word]);

  useEffect(() => {
    onSpellStateChange?.(spellIssues, activeTabMode === 'spell' ? currentIssue : null);
  }, [spellIssues, currentIssue, activeTabMode, onSpellStateChange]);

  useEffect(() => {
    return () => {
      onSpellStateChange?.([], null);
    };
  }, [onSpellStateChange]);

  const sameWordCount = useMemo(() => {
    if (!currentIssue) return 0;
    const lower = currentIssue.word.toLowerCase();
    return spellIssues.filter((i) => i.word.toLowerCase() === lower).length;
  }, [currentIssue, spellIssues]);

  useEffect(() => {
    if (activeTabMode !== 'translate') return;
    if (translateScope === 'selection' && selectedTextSeed.trim()) {
      setTransInput(selectedTextSeed.trim());
    } else {
      const plain = `${activePage.title ? activePage.title + '\n' : ''}${stripHtmlToPlainText(
        combinedActiveHtml
      )}`.trim();
      setTransInput(plain.slice(0, 1500));
    }
  }, [
    activeTabMode,
    translateScope,
    selectedTextSeed,
    activePage.id,
    activePage.title,
    combinedActiveHtml,
  ]);

  useEffect(() => {
    const tab = notebook.tabs.find((t) => t.id === linkTargetTabId) || notebook.tabs[0];
    if (tab && !tab.pages.some((p) => p.id === linkTargetPageId)) {
      setLinkTargetPageId(tab.pages[0]?.id || '');
    }
  }, [notebook.tabs, linkTargetTabId, linkTargetPageId]);

  const accessibilityIssues: AccessibilityIssue[] = useMemo(
    () => auditPageAccessibility(activePage.title, combinedActiveHtml),
    [activePage.title, combinedActiveHtml]
  );

  const runSynonymsSearch = async (wordToSearch: string) => {
    const clean = wordToSearch.trim();
    if (!clean) {
      setSynResults([]);
      return;
    }
    setSynLoading(true);
    const res = await fetchSynonymsWithFallback(clean, spellLanguage);
    setSynResults(res.synonyms);
    setSynSource(res.source);
    setSynLoading(false);
  };

  useEffect(() => {
    if (activeTabMode === 'thesaurus' && synQuery.trim()) {
      void runSynonymsSearch(synQuery);
    }
  }, [activeTabMode]);

  const handleRunTranslate = async () => {
    if (!transInput.trim()) return;
    setTransLoading(true);
    const res = await translateTextWithFallback(transInput, transSourceLang, transTargetLang);
    setTransOutput(res.translated);
    setTransInfo(
      res.source === 'online'
        ? 'Tradução obtida via serviço online'
        : res.source === 'same'
        ? 'Idioma de origem e destino idênticos'
        : 'Tradução offline por glossário (conecte-se à internet para frases completas)'
    );
    setTransLoading(false);
  };

  const handleCreateLinkedNote = (e: React.FormEvent) => {
    e.preventDefault();
    const nowIso = new Date().toISOString();
    if (linkMode === 'page') {
      const targetTab = notebook.tabs.find((t) => t.id === linkTargetTabId);
      const targetPage = targetTab?.pages.find((p) => p.id === linkTargetPageId);
      if (!targetTab || !targetPage) return;
      onAddLinkedNote({
        id: generateNotebookId('lnk'),
        title: `${targetTab.name}: ${targetPage.title || 'Página sem título'}`,
        targetType: 'page',
        targetTabId: targetTab.id,
        targetPageId: targetPage.id,
        note: linkNoteComment.trim() || undefined,
        createdAt: nowIso,
      });
      setLinkNoteComment('');
      onNotify?.('success', 'Anotação vinculada adicionada');
    } else {
      const safeUrl = sanitizeHttpUrl(linkUrlHref);
      if (!safeUrl) return;
      onAddLinkedNote({
        id: generateNotebookId('lnk'),
        title: linkUrlTitle.trim() || safeUrl,
        targetType: 'url',
        url: safeUrl,
        note: linkNoteComment.trim() || undefined,
        createdAt: nowIso,
      });
      setLinkUrlTitle('');
      setLinkUrlHref('');
      setLinkNoteComment('');
      onNotify?.('success', 'Referência vinculada adicionada');
    }
  };

  const linkedList = activePage.linkedNotes || [];
  const currentLangLabel =
    SPELL_LANGUAGE_OPTIONS.find((l) => l.id === spellLanguage)?.label || 'Português (Brasil)';

  const reviewModes = [
    { id: 'spell' as const, label: 'Ortografia', Icon: SpellCheck, badge: spellIssues.length },
    { id: 'thesaurus' as const, label: 'Dicionário de Sinônimos', Icon: BookOpen, badge: 0 },
    {
      id: 'accessibility' as const,
      label: 'Verificar Acessibilidade',
      Icon: Accessibility,
      badge: accessibilityIssues.length,
    },
    { id: 'translate' as const, label: 'Traduzir', Icon: Languages, badge: 0 },
    {
      id: 'linked' as const,
      label: 'Anotações Vinculadas',
      Icon: Link2,
      badge: linkedList.length,
    },
  ];

  const handleApplyInlineEdit = () => {
    if (!currentIssue) return;
    const trimmed = editedWordDraft.trim();
    if (!trimmed || trimmed === currentIssue.word) return;
    onApplySpellReplacement(currentIssue.word, trimmed, false);
  };

  return (
    <aside
      aria-label="Revisão de Texto"
      className="w-full lg:w-[320px] shrink-0 min-h-0 border-t lg:border-t-0 lg:border-l border-[#D8DDE6] dark:border-[#2E2E2E] bg-[#FAFAFA] dark:bg-[#191919] text-[#1E293B] dark:text-[#F3F4F6] flex flex-col max-h-[560px] lg:max-h-none min-w-0"
    >
      {/* Top OneNote Header: Revisão de Texto + mode chevron + X */}
      <div className="flex items-center justify-between px-4 pt-3.5 pb-2.5 shrink-0">
        <h2 className="text-[17px] font-semibold tracking-tight text-[#111827] dark:text-[#FFFFFF] truncate">
          Revisão de Texto
        </h2>
        <div className="flex items-center gap-0.5 shrink-0">
          <div ref={modeMenuRef} className="relative">
            <button
              type="button"
              data-list-row-btn="true"
              onClick={() => setModeMenuOpen((v) => !v)}
              aria-label="Alternar ferramenta de revisão"
              aria-expanded={modeMenuOpen}
              title="Alternar ferramenta de revisão"
              className="w-7 h-7 inline-flex items-center justify-center rounded text-[#475569] dark:text-[#D1D5DB] hover:bg-[#E5E7EB] dark:hover:bg-[#2C2C2C] !opacity-100"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
            {modeMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 top-8 z-50 w-56 rounded-md border border-[#CBD5E1] dark:border-[#3A3A3A] bg-[#FFFFFF] dark:bg-[#242424] shadow-xl py-1"
              >
                {reviewModes.map(({ id, label, Icon, badge }) => (
                  <button
                    key={id}
                    type="button"
                    role="menuitem"
                    data-list-row-btn="true"
                    onClick={() => {
                      onChangeMode(id);
                      setModeMenuOpen(false);
                    }}
                    className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 !opacity-100 ${
                      activeTabMode === id
                        ? 'bg-[#EFF5FF] dark:bg-[#2D3B52] text-[#0F62FE] dark:text-[#93C5FD] font-semibold'
                        : 'text-[#1E293B] dark:text-[#E5E7EB] hover:bg-[#F1F5F9] dark:hover:bg-[#323232]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0 truncate">
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{label}</span>
                    </span>
                    {badge > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold tabular-nums bg-[#E2E8F0] dark:bg-[#3A3A3A] text-[#334155] dark:text-[#E5E7EB]">
                        {badge}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button
            type="button"
            data-list-row-btn="true"
            onClick={onClose}
            aria-label="Fechar Revisão de Texto"
            title="Fechar"
            className="w-7 h-7 inline-flex items-center justify-center rounded text-[#475569] dark:text-[#D1D5DB] hover:bg-[#E5E7EB] dark:hover:bg-[#2C2C2C] !opacity-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main scrollable body */}
      <div className="flex-1 overflow-y-auto px-4 pb-4 flex flex-col min-h-0">
        {/* 1. Ortografia (Microsoft OneNote layout) */}
        {activeTabMode === 'spell' && (
          <div className="flex-1 flex flex-col min-h-0">
            <div className="flex items-center justify-between gap-2 mb-1">
              <h3 className="text-[18px] font-normal text-[#111827] dark:text-[#FFFFFF] leading-tight">
                Ortografia
              </h3>
              <div className="flex items-center gap-1">
                {spellChecking && (
                  <Loader2
                    className="w-3.5 h-3.5 animate-spin text-[#64748B] dark:text-[#9CA3AF]"
                    aria-label="Verificando ortografia"
                  />
                )}
                {spellIssues.length > 1 && (
                  <div className="inline-flex items-center gap-0.5 text-[11px] text-[#64748B] dark:text-[#9CA3AF] tabular-nums">
                    <button
                      type="button"
                      data-list-row-btn="true"
                      onClick={() =>
                        setActiveIssueIdx((i) => (i <= 0 ? spellIssues.length - 1 : i - 1))
                      }
                      aria-label="Erro anterior"
                      className="p-0.5 rounded hover:bg-[#E5E7EB] dark:hover:bg-[#2C2C2C] !opacity-100"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <span>
                      {clampedIssueIdx + 1} de {spellIssues.length}
                    </span>
                    <button
                      type="button"
                      data-list-row-btn="true"
                      onClick={() =>
                        setActiveIssueIdx((i) => (i >= spellIssues.length - 1 ? 0 : i + 1))
                      }
                      aria-label="Próximo erro"
                      className="p-0.5 rounded hover:bg-[#E5E7EB] dark:hover:bg-[#2C2C2C] !opacity-100"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {!currentIssue ? (
              <div className="my-6 rounded-md border border-[#D8DDE6] dark:border-[#343434] bg-[#FFFFFF] dark:bg-[#222222] p-4 text-center space-y-2.5">
                <CheckCircle2 className="w-6 h-6 text-[#15803D] dark:text-[#4ADE80] mx-auto" />
                <p className="text-[13px] font-medium text-[#111827] dark:text-[#F3F4F6]">
                  Verificação ortográfica concluída
                </p>
                <p className="text-xs text-[#64748B] dark:text-[#9CA3AF]">
                  Nenhum erro ortográfico encontrado nesta página.
                </p>
                <button
                  type="button"
                  data-list-row-btn="true"
                  onClick={() => {
                    setIgnoredSpellIds({});
                    setIgnoredSpellWords({});
                    setSpellRecheckTick((n) => n + 1);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-[#CBD5E1] dark:border-[#404040] bg-[#F8FAFC] dark:bg-[#2A2A2A] hover:bg-[#EFF5FF] dark:hover:bg-[#333333] text-xs font-medium text-[#1E293B] dark:text-[#F3F4F6] !opacity-100"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Verificar novamente</span>
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Reason subtitle (e.g. Não consta no Dicionário) */}
                <p className="text-[13px] text-[#4B5563] dark:text-[#D1D5DB]">
                  {currentIssue.reason}
                </p>

                {/* Misspelled Word Box with red wavy underline + Read Aloud icon */}
                <div className="rounded border border-[#BFC7D5] dark:border-[#525252] bg-[#FFFFFF] dark:bg-[#252525] px-3 py-2.5 min-h-[60px] flex items-center justify-between gap-2 focus-within:border-[#0F62FE] dark:focus-within:border-[#60A5FA]">
                  <div className="flex-1 min-w-0 flex flex-col gap-1">
                    <input
                      type="text"
                      aria-label="Palavra sinalizada"
                      value={editedWordDraft}
                      onChange={(e) => setEditedWordDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleApplyInlineEdit();
                        }
                      }}
                      className="w-full bg-transparent text-[14px] text-[#111827] dark:text-[#F9FAFB] underline decoration-wavy decoration-[#EF4444] decoration-[1.5px] underline-offset-[4px] focus:outline-none"
                    />
                    {editedWordDraft.trim() &&
                      editedWordDraft.trim() !== currentIssue.word && (
                        <button
                          type="button"
                          data-list-row-btn="true"
                          onClick={handleApplyInlineEdit}
                          className="self-start text-[11px] font-semibold text-[#0F62FE] dark:text-[#60A5FA] hover:underline !opacity-100"
                        >
                          Aplicar alteração
                        </button>
                      )}
                  </div>
                  <button
                    type="button"
                    data-list-row-btn="true"
                    onClick={() => speakSpellText(editedWordDraft || currentIssue.word, spellLanguage)}
                    aria-label="Ler palavra em voz alta"
                    title="Ler em Voz Alta"
                    className="p-1.5 rounded text-[#475569] dark:text-[#D1D5DB] hover:bg-[#F1F5F9] dark:hover:bg-[#333333] shrink-0 !opacity-100"
                  >
                    <Volume2 className="w-5 h-5" />
                  </button>
                </div>

                {/* Sugestões */}
                <div className="space-y-1.5" ref={suggestionsBoxRef}>
                  <p className="text-[13px] text-[#4B5563] dark:text-[#D1D5DB]">Sugestões</p>

                  {currentIssue.suggestions.length > 0 ? (
                    <div className="rounded border border-[#BFC7D5] dark:border-[#525252] bg-[#FFFFFF] dark:bg-[#222222] divide-y divide-[#E2E8F0] dark:divide-[#404040]">
                      {currentIssue.suggestions.map((item, idx) => {
                        const isMenuOpen = openSuggestionMenuIdx === idx;
                        return (
                          <div
                            key={`${item.word}-${idx}`}
                            className="relative flex items-center justify-between hover:bg-[#F1F5F9] dark:hover:bg-[#2E2E2E] transition-colors first:rounded-t last:rounded-b"
                          >
                            <button
                              type="button"
                              data-list-row-btn="true"
                              onClick={() =>
                                onApplySpellReplacement(currentIssue.word, item.word, false)
                              }
                              className="flex-1 min-w-0 text-left px-3.5 py-3 space-y-1 !opacity-100"
                            >
                              <div className="text-[14px] font-bold text-[#111827] dark:text-[#FFFFFF] leading-snug break-words">
                                {item.word}
                              </div>
                              {item.synonyms && item.synonyms.length > 0 && (
                                <div className="text-[13px] text-[#4B5563] dark:text-[#D1D5DB] leading-snug break-words">
                                  {item.synonyms.join(', ')}
                                </div>
                              )}
                            </button>

                            <button
                              type="button"
                              data-list-row-btn="true"
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenSuggestionMenuIdx((cur) => (cur === idx ? null : idx));
                              }}
                              aria-label={`Mais opções para ${item.word}`}
                              aria-expanded={isMenuOpen}
                              className="px-2.5 self-stretch inline-flex items-center justify-center text-[#64748B] dark:text-[#D1D5DB] hover:bg-[#E2E8F0]/70 dark:hover:bg-[#3A3A3A] !opacity-100"
                            >
                              <ChevronDown className="w-4 h-4" />
                            </button>

                            {isMenuOpen && (
                              <div
                                role="menu"
                                className="absolute right-2 top-[calc(100%-4px)] z-50 w-44 rounded-md border border-[#CBD5E1] dark:border-[#454545] bg-[#FFFFFF] dark:bg-[#262626] shadow-xl py-1 text-xs"
                              >
                                <button
                                  type="button"
                                  role="menuitem"
                                  data-list-row-btn="true"
                                  onClick={() => {
                                    speakSpellText(item.word, spellLanguage, false);
                                    setOpenSuggestionMenuIdx(null);
                                  }}
                                  className="w-full px-3 py-1.5 text-left text-[#1E293B] dark:text-[#F3F4F6] hover:bg-[#F1F5F9] dark:hover:bg-[#353535] !opacity-100"
                                >
                                  Ler em Voz Alta
                                </button>
                                <button
                                  type="button"
                                  role="menuitem"
                                  data-list-row-btn="true"
                                  onClick={() => {
                                    speakSpellText(item.word, spellLanguage, true);
                                    setOpenSuggestionMenuIdx(null);
                                  }}
                                  className="w-full px-3 py-1.5 text-left text-[#1E293B] dark:text-[#F3F4F6] hover:bg-[#F1F5F9] dark:hover:bg-[#353535] !opacity-100"
                                >
                                  Soletrar
                                </button>
                                <div className="my-1 border-t border-[#E2E8F0] dark:border-[#3A3A3A]" />
                                <button
                                  type="button"
                                  role="menuitem"
                                  data-list-row-btn="true"
                                  onClick={() => {
                                    setOpenSuggestionMenuIdx(null);
                                    onApplySpellReplacement(currentIssue.word, item.word, false);
                                  }}
                                  className="w-full px-3 py-1.5 text-left text-[#1E293B] dark:text-[#F3F4F6] hover:bg-[#F1F5F9] dark:hover:bg-[#353535] !opacity-100"
                                >
                                  Alterar
                                </button>
                                <button
                                  type="button"
                                  role="menuitem"
                                  data-list-row-btn="true"
                                  onClick={() => {
                                    setOpenSuggestionMenuIdx(null);
                                    onApplySpellReplacement(currentIssue.word, item.word, true);
                                  }}
                                  className="w-full px-3 py-1.5 text-left text-[#1E293B] dark:text-[#F3F4F6] hover:bg-[#F1F5F9] dark:hover:bg-[#353535] !opacity-100"
                                >
                                  Alterar Tudo
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="rounded border border-[#BFC7D5] dark:border-[#525252] bg-[#FFFFFF] dark:bg-[#222222] px-3.5 py-3 text-xs text-[#64748B] dark:text-[#9CA3AF]">
                      Nenhuma sugestão disponível. Edite a palavra acima e pressione Enter para corrigir.
                    </div>
                  )}
                </div>

                {/* Ignorar Uma Vez / Adicionar ao Dicionário */}
                <div className="flex flex-col items-start gap-2 pt-0.5 pl-1">
                  <button
                    type="button"
                    data-list-row-btn="true"
                    onClick={() =>
                      setIgnoredSpellIds((prev) => ({ ...prev, [currentIssue.id]: true }))
                    }
                    className="text-[13px] text-[#111827] dark:text-[#F3F4F6] hover:text-[#0F62FE] dark:hover:text-[#93C5FD] transition-colors !opacity-100"
                  >
                    <span className="underline underline-offset-2">I</span>gnorar Uma Vez
                  </button>

                  {sameWordCount > 1 && (
                    <button
                      type="button"
                      data-list-row-btn="true"
                      onClick={() =>
                        setIgnoredSpellWords((prev) => ({
                          ...prev,
                          [currentIssue.word.toLowerCase()]: true,
                        }))
                      }
                      className="text-[13px] text-[#111827] dark:text-[#F3F4F6] hover:text-[#0F62FE] dark:hover:text-[#93C5FD] transition-colors !opacity-100"
                    >
                      Ignorar Tudo ({sameWordCount})
                    </button>
                  )}

                  {currentIssue.kind === 'spelling' && (
                    <button
                      type="button"
                      data-list-row-btn="true"
                      onClick={() => onAddToDictionary(currentIssue.word)}
                      className="text-[13px] text-[#111827] dark:text-[#F3F4F6] hover:text-[#0F62FE] dark:hover:text-[#93C5FD] transition-colors !opacity-100"
                    >
                      <span className="underline underline-offset-2">A</span>dicionar ao Dicionário
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Bottom Language Footer matching OneNote */}
            <div className="mt-4 pt-3 border-t border-[#D8DDE6] dark:border-[#3A3A3A] flex items-center justify-between gap-2">
              <div ref={langMenuRef} className="relative">
                <button
                  type="button"
                  data-list-row-btn="true"
                  onClick={() => setLangMenuOpen((v) => !v)}
                  aria-label="Alterar idioma de revisão ortográfica"
                  aria-expanded={langMenuOpen}
                  className="text-[13px] text-[#111827] dark:text-[#F3F4F6] hover:text-[#0F62FE] dark:hover:text-[#93C5FD] pl-1 py-0.5 rounded !opacity-100"
                >
                  {currentLangLabel}
                </button>
                {langMenuOpen && (
                  <div
                    role="menu"
                    className="absolute left-0 bottom-8 z-50 w-48 rounded-md border border-[#CBD5E1] dark:border-[#454545] bg-[#FFFFFF] dark:bg-[#262626] shadow-xl py-1 text-xs"
                  >
                    {SPELL_LANGUAGE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        role="menuitem"
                        data-list-row-btn="true"
                        onClick={() => {
                          onChangeSpellLanguage(opt.id);
                          setLangMenuOpen(false);
                        }}
                        className={`w-full px-3 py-1.5 text-left flex items-center justify-between !opacity-100 ${
                          spellLanguage === opt.id
                            ? 'bg-[#EFF5FF] dark:bg-[#2D3B52] text-[#0F62FE] dark:text-[#93C5FD] font-semibold'
                            : 'text-[#1E293B] dark:text-[#E5E7EB] hover:bg-[#F1F5F9] dark:hover:bg-[#353535]'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {spellLanguage === opt.id && <Check className="w-3.5 h-3.5" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {spellIssues.length > 1 && (
                <button
                  type="button"
                  data-list-row-btn="true"
                  onClick={() => onApplyAllSpellFixes(spellIssues)}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-[#0F62FE] dark:text-[#93C5FD] hover:underline !opacity-100"
                >
                  <Check className="w-3 h-3" />
                  <span>Corrigir Tudo</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* 2. Dicionário de Sinônimos */}
        {activeTabMode === 'thesaurus' && (
          <div className="space-y-3">
            <h3 className="text-[16px] font-normal text-[#111827] dark:text-[#FFFFFF]">
              Dicionário de Sinônimos
            </h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runSynonymsSearch(synQuery);
              }}
              className="flex items-center gap-1.5"
            >
              <input
                type="text"
                value={synQuery}
                onChange={(e) => setSynQuery(e.target.value)}
                placeholder="Digite uma palavra..."
                className="flex-1 min-w-0 h-8 rounded border border-[#CBD5E1] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#252525] px-2.5 text-xs text-[#1E293B] dark:text-[#F3F4F6] focus:border-[#0F62FE] focus:outline-none"
              />
              <button
                type="submit"
                className="px-2.5 h-8 text-xs font-semibold text-white bg-[#0F62FE] hover:bg-[#0043CE] rounded shrink-0"
              >
                {synLoading ? '...' : 'Buscar'}
              </button>
            </form>

            {synResults.length > 0 ? (
              <div className="space-y-2">
                <div className="rounded border border-[#D8DDE6] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#222222] divide-y divide-[#E2E8F0] dark:divide-[#343434]">
                  {synResults.map((syn) => (
                    <div
                      key={syn}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-[#F8FAFC] dark:hover:bg-[#2C2C2C]"
                    >
                      <span className="font-semibold text-[#111827] dark:text-[#F3F4F6] truncate">
                        {syn}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          data-list-row-btn="true"
                          onClick={() => onReplaceSelectionOrInsert(syn, 'replace')}
                          title="Substituir seleção ou inserir no cursor"
                          className="text-[11px] font-semibold text-[#0F62FE] dark:text-[#93C5FD] hover:underline !opacity-100"
                        >
                          Aplicar
                        </button>
                        <button
                          type="button"
                          data-list-row-btn="true"
                          onClick={() => {
                            void copyTextToClipboard(syn);
                            onNotify?.('success', 'Sinônimo copiado', syn);
                          }}
                          title="Copiar sinônimo"
                          className="text-slate-400 hover:text-slate-700 dark:hover:text-white !opacity-100"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-slate-400">
                  Fonte: {synSource === 'online' ? 'Dicionário online' : 'Dicionário editorial integrado'}
                </p>
              </div>
            ) : (
              <p className="text-xs text-[#64748B] dark:text-[#9CA3AF]">
                {synQuery.trim()
                  ? 'Nenhum sinônimo encontrado para este termo. Tente outra palavra ou radical.'
                  : 'Selecione uma palavra no editor ou pesquise acima para ver sinônimos.'}
              </p>
            )}
          </div>
        )}

        {/* 3. Verificar Acessibilidade */}
        {activeTabMode === 'accessibility' && (
          <div className="space-y-3">
            <h3 className="text-[16px] font-normal text-[#111827] dark:text-[#FFFFFF]">
              Verificar Acessibilidade
            </h3>
            {accessibilityIssues.length === 0 ? (
              <div className="rounded border border-[#D8DDE6] dark:border-[#3A3A3A] bg-[#FFFFFF] dark:bg-[#222222] p-4 text-center text-xs text-emerald-700 dark:text-emerald-400 flex flex-col items-center gap-2">
                <CheckCircle2 className="w-5 h-5" />
                <span>Nenhum problema de acessibilidade encontrado nesta página.</span>
              </div>
            ) : (
              <div className="rounded border border-[#D8DDE6] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#222222] divide-y divide-[#E2E8F0] dark:divide-[#343434]">
                {accessibilityIssues.map((issue) => (
                  <div key={issue.id} className="p-3 space-y-2 text-xs">
                    <div className="flex items-start gap-2 min-w-0">
                      <AlertTriangle
                        className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                          issue.severity === 'error' ? 'text-rose-600' : 'text-amber-500'
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-[#111827] dark:text-[#F3F4F6]">
                          {issue.message}
                        </p>
                        <p className="text-[11px] text-[#64748B] dark:text-[#9CA3AF] mt-0.5">
                          {issue.detail} — {issue.fixHint}
                        </p>
                      </div>
                    </div>

                    {issue.kind === 'missing-title' && (
                      <button
                        type="button"
                        data-list-row-btn="true"
                        onClick={onFocusPageTitle}
                        className="px-2.5 py-1 text-[11px] font-semibold bg-[#EFF5FF] dark:bg-[#2D3B52] text-[#0F62FE] dark:text-[#93C5FD] rounded !opacity-100"
                      >
                        Editar Título
                      </button>
                    )}

                    {issue.kind === 'table-header' && issue.elementIndex !== undefined && (
                      <button
                        type="button"
                        data-list-row-btn="true"
                        onClick={() => onFixTableHeaders(issue.elementIndex!)}
                        className="px-2.5 py-1 text-[11px] font-semibold bg-[#EFF5FF] dark:bg-[#2D3B52] text-[#0F62FE] dark:text-[#93C5FD] rounded !opacity-100"
                      >
                        Promover Cabeçalho
                      </button>
                    )}

                    {issue.kind === 'img-alt' && issue.elementIndex !== undefined && (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={altDrafts[issue.elementIndex] || ''}
                          onChange={(e) =>
                            setAltDrafts((prev) => ({
                              ...prev,
                              [issue.elementIndex!]: e.target.value,
                            }))
                          }
                          placeholder="Descreva a imagem (alt)..."
                          className="flex-1 min-w-0 h-7 rounded border border-[#CBD5E1] dark:border-[#404040] bg-[#FAFAFA] dark:bg-[#252525] px-2 text-xs text-[#1E293B] dark:text-[#F3F4F6]"
                        />
                        <button
                          type="button"
                          data-list-row-btn="true"
                          onClick={() => {
                            const val = (altDrafts[issue.elementIndex!] || '').trim();
                            if (!val) return;
                            onUpdateImageAlt(issue.elementIndex!, val);
                          }}
                          className="px-2 h-7 text-[11px] font-semibold text-white bg-[#0F62FE] rounded shrink-0 !opacity-100"
                        >
                          Aplicar
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 4. Traduzir */}
        {activeTabMode === 'translate' && (
          <div className="space-y-2.5 text-xs">
            <h3 className="text-[16px] font-normal text-[#111827] dark:text-[#FFFFFF]">
              Traduzir
            </h3>
            <div className="flex items-center gap-1.5">
              <select
                aria-label="Idioma de origem"
                value={transSourceLang}
                onChange={(e) => setTransSourceLang(e.target.value as SpellLanguage)}
                className="flex-1 min-w-0 h-8 rounded border border-[#CBD5E1] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#252525] px-2 text-xs text-[#1E293B] dark:text-[#F3F4F6]"
              >
                {SPELL_LANGUAGE_OPTIONS.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => {
                  setTransSourceLang(transTargetLang);
                  setTransTargetLang(transSourceLang);
                }}
                title="Inverter idiomas"
                className="p-1.5 rounded border border-[#CBD5E1] dark:border-[#404040] text-slate-600 dark:text-slate-300 shrink-0 !opacity-100"
              >
                <ArrowRightLeft className="w-3.5 h-3.5" />
              </button>
              <select
                aria-label="Idioma de destino"
                value={transTargetLang}
                onChange={(e) => setTransTargetLang(e.target.value as SpellLanguage)}
                className="flex-1 min-w-0 h-8 rounded border border-[#CBD5E1] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#252525] px-2 text-xs text-[#1E293B] dark:text-[#F3F4F6]"
              >
                {SPELL_LANGUAGE_OPTIONS.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>

            <textarea
              rows={4}
              value={transInput}
              onChange={(e) => setTransInput(e.target.value)}
              placeholder="Texto original para tradução..."
              className="w-full rounded border border-[#CBD5E1] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#252525] p-2 text-xs text-[#1E293B] dark:text-[#F3F4F6] focus:border-[#0F62FE] focus:outline-none"
            />

            <button
              type="button"
              onClick={() => void handleRunTranslate()}
              disabled={transLoading || !transInput.trim()}
              className="w-full h-8 font-semibold text-white bg-[#0F62FE] hover:bg-[#0043CE] disabled:bg-slate-400 rounded"
            >
              {transLoading ? 'Traduzindo...' : 'Traduzir'}
            </button>

            <textarea
              rows={4}
              readOnly
              value={transOutput}
              placeholder="Resultado traduzido aparecerá aqui..."
              className="w-full rounded border border-[#CBD5E1] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#222222] p-2 text-xs text-[#1E293B] dark:text-[#F3F4F6] focus:outline-none"
            />

            {transOutput && (
              <div className="space-y-1.5">
                <p className="text-[10px] text-slate-400">{transInfo}</p>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    data-list-row-btn="true"
                    onClick={() => onReplaceSelectionOrInsert(transOutput, 'replace')}
                    className="px-2 py-1 text-[11px] font-semibold bg-[#EFF5FF] dark:bg-[#2D3B52] text-[#0F62FE] dark:text-[#93C5FD] rounded !opacity-100"
                  >
                    Substituir
                  </button>
                  <button
                    type="button"
                    data-list-row-btn="true"
                    onClick={() => onReplaceSelectionOrInsert(transOutput, 'insert')}
                    className="px-2 py-1 text-[11px] font-semibold border border-[#CBD5E1] dark:border-[#404040] rounded text-[#1E293B] dark:text-[#E5E7EB] !opacity-100"
                  >
                    Inserir
                  </button>
                  <button
                    type="button"
                    data-list-row-btn="true"
                    onClick={() => {
                      void copyTextToClipboard(transOutput);
                      onNotify?.('success', 'Tradução copiada');
                    }}
                    className="px-2 py-1 text-[11px] border border-[#CBD5E1] dark:border-[#404040] rounded text-[#475569] dark:text-[#D1D5DB] !opacity-100"
                  >
                    Copiar
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 5. Anotações Vinculadas */}
        {activeTabMode === 'linked' && (
          <div className="space-y-3 text-xs">
            <h3 className="text-[16px] font-normal text-[#111827] dark:text-[#FFFFFF]">
              Anotações Vinculadas
            </h3>
            <form onSubmit={handleCreateLinkedNote} className="space-y-2">
              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-1">Tipo</label>
                <select
                  value={linkMode}
                  onChange={(e) => setLinkMode(e.target.value as 'page' | 'url')}
                  className="w-full h-8 rounded border border-[#CBD5E1] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#252525] px-2 text-xs text-[#1E293B] dark:text-[#F3F4F6]"
                >
                  <option value="page">Outra Página</option>
                  <option value="url">Link / Chamado</option>
                </select>
              </div>

              {linkMode === 'page' ? (
                <>
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                      Seção
                    </label>
                    <select
                      value={linkTargetTabId}
                      onChange={(e) => setLinkTargetTabId(e.target.value)}
                      className="w-full h-8 rounded border border-[#CBD5E1] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#252525] px-2 text-xs text-[#1E293B] dark:text-[#F3F4F6]"
                    >
                      {notebook.tabs.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                      Página
                    </label>
                    <select
                      value={linkTargetPageId}
                      onChange={(e) => setLinkTargetPageId(e.target.value)}
                      className="w-full h-8 rounded border border-[#CBD5E1] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#252525] px-2 text-xs text-[#1E293B] dark:text-[#F3F4F6]"
                    >
                      {(notebook.tabs.find((t) => t.id === linkTargetTabId)?.pages || []).map(
                        (p) => (
                          <option key={p.id} value={p.id}>
                            {p.title || 'Página sem título'}
                          </option>
                        )
                      )}
                    </select>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                      Título
                    </label>
                    <input
                      type="text"
                      value={linkUrlTitle}
                      onChange={(e) => setLinkUrlTitle(e.target.value)}
                      placeholder="Ex.: Ticket #40212"
                      className="w-full h-8 rounded border border-[#CBD5E1] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#252525] px-2 text-xs text-[#1E293B] dark:text-[#F3F4F6]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                      URL
                    </label>
                    <input
                      type="url"
                      required
                      value={linkUrlHref}
                      onChange={(e) => setLinkUrlHref(e.target.value)}
                      placeholder="https://..."
                      className="w-full h-8 rounded border border-[#CBD5E1] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#252525] px-2 text-xs font-mono text-[#1E293B] dark:text-[#F3F4F6]"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                  Observação
                </label>
                <input
                  type="text"
                  value={linkNoteComment}
                  onChange={(e) => setLinkNoteComment(e.target.value)}
                  placeholder="Contexto..."
                  className="w-full h-8 rounded border border-[#CBD5E1] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#252525] px-2 text-xs text-[#1E293B] dark:text-[#F3F4F6]"
                />
              </div>

              <button
                type="submit"
                className="w-full h-8 inline-flex items-center justify-center gap-1 font-semibold text-white bg-[#0F62FE] hover:bg-[#0043CE] rounded"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Vincular</span>
              </button>
            </form>

            {linkedList.length === 0 ? (
              <p className="text-slate-500 py-2 text-center">
                Nenhuma anotação vinculada a esta página ainda.
              </p>
            ) : (
              <div className="space-y-1.5">
                {linkedList.map((ref) => (
                  <div
                    key={ref.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded border border-[#D8DDE6] dark:border-[#404040] bg-[#FFFFFF] dark:bg-[#222222]"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[#003865] dark:text-[#93C5FD] truncate">
                        {ref.title}
                      </p>
                      {ref.note && (
                        <p className="text-[11px] text-[#64748B] dark:text-[#9CA3AF] truncate">
                          {ref.note}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {ref.targetType === 'page' && ref.targetTabId && ref.targetPageId ? (
                        <button
                          type="button"
                          data-list-row-btn="true"
                          onClick={() => onJumpToPage(ref.targetTabId!, ref.targetPageId!)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#EFF5FF] dark:bg-[#2D3B52] text-[#0F62FE] dark:text-[#93C5FD] text-[11px] font-semibold !opacity-100"
                        >
                          <FileText className="w-3 h-3" />
                          <span>Abrir</span>
                        </button>
                      ) : (() => {
                          const safeRefUrl = ref.url ? sanitizeHttpUrl(ref.url) : null;
                          return safeRefUrl ? (
                            <a
                              href={safeRefUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#EFF5FF] dark:bg-[#2D3B52] text-[#0F62FE] dark:text-[#93C5FD] text-[11px] font-semibold"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>Visitar</span>
                            </a>
                          ) : null;
                        })()}
                      <button
                        type="button"
                        data-list-row-btn="true"
                        onClick={() => onRemoveLinkedNote(ref.id)}
                        aria-label="Remover vínculo"
                        className="p-1 text-slate-400 hover:text-rose-600 !opacity-100"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};

// ---------- 4. Leitura Avançada (Immersive Reader Modal) ----------

interface ImmersiveReaderModalProps {
  page: NotebookPage;
  language: SpellLanguage;
  onClose: () => void;
}

export const ImmersiveReaderModal: React.FC<ImmersiveReaderModalProps> = ({
  page,
  language,
  onClose,
}) => {
  const [readerTheme, setReaderTheme] = useState<'light' | 'sepia' | 'dark'>('sepia');
  const [fontSizePx, setFontSizePx] = useState<number>(19);
  const [wideSpacing, setWideSpacing] = useState(true);
  const [lineFocus, setLineFocus] = useState(false);
  const [focusedParagraphIdx, setFocusedParagraphIdx] = useState(0);
  const [speechStatus, setSpeechStatus] = useState<'idle' | 'playing' | 'paused'>('idle');
  const [speechRate, setSpeechRate] = useState(1);

  const paragraphs = useMemo(() => {
    const plain = stripHtmlToPlainText(getCombinedPageHtml(page));
    const lines = plain
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean);
    return lines.length > 0 ? lines : ['Esta página ainda não possui texto para leitura.'];
  }, [page]);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('keydown', handleEsc);
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [onClose]);

  const handlePlaySpeech = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (speechStatus === 'paused') {
      window.speechSynthesis.resume();
      setSpeechStatus('playing');
      return;
    }
    window.speechSynthesis.cancel();
    const fullText = `${page.title ? page.title + '. ' : ''}${paragraphs.join('. ')}`;
    const utter = new SpeechSynthesisUtterance(fullText);
    utter.lang = language;
    utter.rate = speechRate;
    utter.onend = () => setSpeechStatus('idle');
    utter.onerror = () => setSpeechStatus('idle');
    window.speechSynthesis.speak(utter);
    setSpeechStatus('playing');
  };

  const handlePauseSpeech = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.pause();
    setSpeechStatus('paused');
  };

  const handleStopSpeech = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    setSpeechStatus('idle');
  };

  const themeClasses =
    readerTheme === 'dark'
      ? 'bg-[#0B1326] text-[#F1F5F9]'
      : readerTheme === 'sepia'
      ? 'bg-[#FFF8F4] text-[#231C14]'
      : 'bg-white text-[#1E293B]';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Leitura Avançada"
      className={`fixed inset-0 z-[70] flex flex-col ${themeClasses}`}
    >
      {/* Top reader toolbar */}
      <div className="px-4 sm:px-8 h-14 border-b border-current/10 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2 font-bold text-sm">
          <BookOpenCheck className="w-4 h-4 text-[#0F62FE]" />
          <span>Leitura Avançada</span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {/* Font size */}
          <div className="inline-flex items-center gap-1 border border-current/15 rounded px-2 py-1">
            <span>Texto:</span>
            <button
              type="button"
              data-list-row-btn="true"
              onClick={() => setFontSizePx((s) => Math.max(14, s - 2))}
              className="px-1.5 font-bold !opacity-100"
            >
              A-
            </button>
            <span className="tabular-nums w-8 text-center">{fontSizePx}</span>
            <button
              type="button"
              data-list-row-btn="true"
              onClick={() => setFontSizePx((s) => Math.min(30, s + 2))}
              className="px-1.5 font-bold !opacity-100"
            >
              A+
            </button>
          </div>

          {/* Spacing */}
          <button
            type="button"
            data-list-row-btn="true"
            onClick={() => setWideSpacing((v) => !v)}
            className={`px-2.5 py-1 rounded border border-current/15 font-semibold !opacity-100 ${
              wideSpacing ? 'bg-[#0F62FE] text-white border-[#0F62FE]' : ''
            }`}
          >
            Espaçamento Amplo
          </button>

          {/* Line focus */}
          <button
            type="button"
            data-list-row-btn="true"
            onClick={() => setLineFocus((v) => !v)}
            className={`px-2.5 py-1 rounded border border-current/15 font-semibold !opacity-100 ${
              lineFocus ? 'bg-[#0F62FE] text-white border-[#0F62FE]' : ''
            }`}
          >
            Foco de Linha
          </button>

          {/* Theme */}
          <div className="inline-flex items-center gap-1 border border-current/15 rounded p-0.5">
            {(['light', 'sepia', 'dark'] as const).map((t) => (
              <button
                key={t}
                type="button"
                data-list-row-btn="true"
                onClick={() => setReaderTheme(t)}
                className={`px-2 py-0.5 rounded text-[11px] font-semibold !opacity-100 ${
                  readerTheme === t ? 'bg-[#0F62FE] text-white' : ''
                }`}
              >
                {t === 'light' ? 'Claro' : t === 'sepia' ? 'Sépia' : 'Escuro'}
              </button>
            ))}
          </div>

          {/* Read Aloud controls */}
          <div className="inline-flex items-center gap-1 border border-current/15 rounded px-2 py-1">
            <Volume2 className="w-3.5 h-3.5 text-[#0F62FE]" />
            {speechStatus === 'playing' ? (
              <button
                type="button"
                data-list-row-btn="true"
                onClick={handlePauseSpeech}
                title="Pausar leitura"
                className="p-0.5 !opacity-100"
              >
                <Pause className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                data-list-row-btn="true"
                onClick={handlePlaySpeech}
                title="Ler em voz alta"
                className="p-0.5 !opacity-100"
              >
                <Play className="w-3.5 h-3.5" />
              </button>
            )}
            {speechStatus !== 'idle' && (
              <button
                type="button"
                data-list-row-btn="true"
                onClick={handleStopSpeech}
                title="Parar leitura"
                className="p-0.5 !opacity-100"
              >
                <Square className="w-3 h-3" />
              </button>
            )}
            <select
              aria-label="Velocidade da leitura"
              value={speechRate}
              onChange={(e) => setSpeechRate(Number(e.target.value))}
              className="bg-transparent text-[11px] font-semibold focus:outline-none"
            >
              <option value={0.8}>0.8x</option>
              <option value={1}>1.0x</option>
              <option value={1.25}>1.25x</option>
              <option value={1.5}>1.5x</option>
            </select>
          </div>

          <button
            type="button"
            data-list-row-btn="true"
            onClick={onClose}
            className="inline-flex items-center gap-1 px-3 py-1 rounded bg-current/10 font-semibold !opacity-100"
          >
            <X className="w-3.5 h-3.5" />
            <span>Sair (Esc)</span>
          </button>
        </div>
      </div>

      {/* Reader Content */}
      <div className="flex-1 overflow-y-auto px-6 py-10">
        <article
          className="max-w-3xl mx-auto space-y-5"
          style={{
            fontSize: `${fontSizePx}px`,
            lineHeight: wideSpacing ? 1.85 : 1.5,
            letterSpacing: wideSpacing ? '0.015em' : 'normal',
            wordSpacing: wideSpacing ? '0.08em' : 'normal',
          }}
        >
          <h1 className="text-3xl font-bold border-b border-current/15 pb-3">
            {page.title || 'Página sem título'}
          </h1>
          <div className="space-y-4">
            {paragraphs.map((p, idx) => {
              const dimmed = lineFocus && idx !== focusedParagraphIdx;
              return (
                <p
                  key={idx}
                  onClick={() => setFocusedParagraphIdx(idx)}
                  className={`transition-opacity cursor-pointer rounded px-2 py-1 ${
                    dimmed ? 'opacity-25' : 'opacity-100'
                  } ${lineFocus && idx === focusedParagraphIdx ? 'bg-amber-400/15' : ''}`}
                >
                  {p}
                </p>
              );
            })}
          </div>
        </article>
      </div>
    </div>
  );
};

// ---------- 5. Legendas ao Vivo Strip ----------

interface LiveCaptionsStripProps {
  language: SpellLanguage;
  onInsertCaptionText: (text: string) => void;
  onClose: () => void;
}

export const LiveCaptionsStrip: React.FC<LiveCaptionsStripProps> = ({
  language,
  onInsertCaptionText,
  onClose,
}) => {
  const [captionLang, setCaptionLang] = useState<SpellLanguage>(language);
  const [isListening, setIsListening] = useState(false);
  const [finalText, setFinalText] = useState('');
  const [interimText, setInterimText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  const speechApiSupported =
    typeof window !== 'undefined' &&
    ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const toggleListening = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }
    if (!speechApiSupported) {
      setErrorMsg(
        'Reconhecimento de voz não suportado neste navegador. Use Chrome ou Edge com permissão de microfone.'
      );
      return;
    }

    setErrorMsg('');
    try {
      const win = window as unknown as {
        SpeechRecognition?: new () => {
          lang: string;
          continuous: boolean;
          interimResults: boolean;
          onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
          onerror: ((e: { error: string }) => void) | null;
          onend: (() => void) | null;
          start: () => void;
          stop: () => void;
        };
        webkitSpeechRecognition?: new () => {
          lang: string;
          continuous: boolean;
          interimResults: boolean;
          onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
          onerror: ((e: { error: string }) => void) | null;
          onend: (() => void) | null;
          start: () => void;
          stop: () => void;
        };
      };
      const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
      if (!SpeechCtor) return;
      const rec = new SpeechCtor();
      rec.lang = captionLang;
      rec.continuous = true;
      rec.interimResults = true;
      rec.onresult = (event) => {
        let interim = '';
        let committed = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const piece = event.results[i][0]?.transcript || '';
          if (event.results[i].isFinal) {
            committed += `${piece.trim()} `;
          } else {
            interim += piece;
          }
        }
        if (committed) {
          setFinalText((prev) => `${prev}${committed}`);
        }
        setInterimText(interim);
      };
      rec.onerror = (event) => {
        setErrorMsg(`Erro no microfone (${event.error}). Verifique as permissões do navegador.`);
        setIsListening(false);
      };
      rec.onend = () => {
        setIsListening(false);
      };
      rec.start();
      recognitionRef.current = rec;
      setIsListening(true);
    } catch {
      setErrorMsg('Não foi possível iniciar a captura de áudio.');
      setIsListening(false);
    }
  };

  const fullCaption = `${finalText}${interimText}`.trim();

  return (
    <div className="shrink-0 px-4 py-2.5 border-b border-[#E0E4EC] dark:border-[#233046] bg-[#0F172A] text-white flex flex-wrap items-center justify-between gap-3 text-xs">
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        <span className="inline-flex items-center gap-1.5 font-bold text-[#7CC4FF] shrink-0">
          <Captions className="w-4 h-4" />
          <span>Legendas ao Vivo</span>
        </span>
        <select
          aria-label="Idioma das legendas"
          value={captionLang}
          onChange={(e) => setCaptionLang(e.target.value as SpellLanguage)}
          className="h-7 rounded border border-slate-700 bg-slate-800 px-2 text-xs text-slate-100 shrink-0"
        >
          {SPELL_LANGUAGE_OPTIONS.map((l) => (
            <option key={l.id} value={l.id}>
              {l.short}
            </option>
          ))}
        </select>
        <p className="truncate text-slate-200 flex-1 min-w-0">
          {errorMsg ? (
            <span className="text-amber-300">{errorMsg}</span>
          ) : fullCaption ? (
            fullCaption
          ) : (
            <span className="text-slate-400">
              Clique em &ldquo;Iniciar Microfone&rdquo; para transcrever voz em tempo real...
            </span>
          )}
        </p>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          data-list-row-btn="true"
          onClick={toggleListening}
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold !opacity-100 ${
            isListening ? 'bg-rose-600 text-white' : 'bg-[#0F62FE] text-white'
          }`}
        >
          {isListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          <span>{isListening ? 'Pausar' : 'Iniciar Microfone'}</span>
        </button>
        {fullCaption && (
          <>
            <button
              type="button"
              data-list-row-btn="true"
              onClick={() => {
                onInsertCaptionText(fullCaption);
                setFinalText('');
                setInterimText('');
              }}
              className="px-2.5 py-1 rounded bg-emerald-600 text-white font-semibold !opacity-100"
            >
              Inserir na Página
            </button>
            <button
              type="button"
              data-list-row-btn="true"
              onClick={() => {
                setFinalText('');
                setInterimText('');
              }}
              className="px-2 py-1 rounded border border-slate-600 text-slate-300 !opacity-100"
            >
              Limpar
            </button>
          </>
        )}
        <button
          type="button"
          data-list-row-btn="true"
          onClick={() => {
            recognitionRef.current?.stop();
            onClose();
          }}
          className="p-1 text-slate-400 hover:text-white !opacity-100"
          aria-label="Fechar legendas"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

// ---------- 6. Tamanho do Papel Modal ----------

interface PaperSizeModalProps {
  currentSize: PaperSizeOption;
  onSelectSize: (size: PaperSizeOption) => void;
  onClose: () => void;
}

export const PaperSizeModal: React.FC<PaperSizeModalProps> = ({
  currentSize,
  onSelectSize,
  onClose,
}) => {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="paper-size-title"
      className="fixed inset-0 z-[60] bg-slate-950/55 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="bg-[#FFFFFF] dark:bg-[#161F30] border border-[#94A3B8] dark:border-[#334155] ring-1 ring-slate-900/10 dark:ring-white/10 rounded-xl shadow-[0_24px_48px_-12px_rgba(15,23,42,0.32)] dark:shadow-[0_24px_54px_-12px_rgba(0,0,0,0.78)] w-full max-w-md p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-[#E0E4EC] dark:border-[#233046] pb-3">
          <h3 id="paper-size-title" className="text-sm font-bold text-[#003865] dark:text-[#7CC4FF]">
            Tamanho do Papel
          </h3>
          <button
            type="button"
            data-list-row-btn="true"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white !opacity-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2 text-xs">
          {PAPER_SIZE_OPTIONS.map((opt) => {
            const active = currentSize === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                data-list-row-btn="true"
                onClick={() => {
                  onSelectSize(opt.id);
                  onClose();
                }}
                className={`w-full text-left p-3 rounded border transition-colors !opacity-100 ${
                  active
                    ? 'border-[#0F62FE] bg-[#EFF5FF] dark:bg-[#1E2E4A]'
                    : 'border-[#CBD5E1] dark:border-[#233046] hover:bg-slate-50 dark:hover:bg-[#1B263B]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <p className="font-bold text-[#003865] dark:text-slate-100">{opt.label}</p>
                  {active && <Check className="w-4 h-4 text-[#0F62FE]" />}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {opt.description}
                </p>
              </button>
            );
          })}
        </div>

        <div className="flex justify-end pt-2 border-t border-[#E0E4EC] dark:border-[#233046]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-semibold rounded border border-[#CBD5E1] dark:border-[#233046] text-slate-600 dark:text-slate-300"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};

// ---------- 7. Nova Anotação Rápida Floating Modal ----------

interface QuickStickyNoteModalProps {
  onSaveAsNewPage: (title: string, body: string) => void;
  onClose: () => void;
}

export const QuickStickyNoteModal: React.FC<QuickStickyNoteModalProps> = ({
  onSaveAsNewPage,
  onClose,
}) => {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Nova Anotação Rápida"
      className="fixed bottom-5 right-5 z-[60] w-[340px] max-w-[calc(100vw-24px)] rounded-lg border border-amber-300 dark:border-amber-500/40 bg-[#FEF9C3] dark:bg-[#231F12] shadow-2xl overflow-hidden"
    >
      <div className="px-3.5 py-2 bg-amber-200/80 dark:bg-amber-900/40 border-b border-amber-300/70 dark:border-amber-500/30 flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-950 dark:text-amber-200">
          <StickyNote className="w-3.5 h-3.5" />
          <span>Nova Anotação Rápida</span>
        </span>
        <button
          type="button"
          data-list-row-btn="true"
          onClick={onClose}
          className="p-0.5 text-amber-900 dark:text-amber-200 !opacity-100"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="p-3 space-y-2 text-xs">
        <input
          type="text"
          autoFocus
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Título rápido (opcional)..."
          className="w-full h-8 rounded border border-amber-300/80 dark:border-amber-500/30 bg-white/80 dark:bg-[#16140C] px-2.5 text-xs text-slate-900 dark:text-amber-50 focus:outline-none"
        />
        <textarea
          rows={5}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Anote rapidamente ideias, comandos ou chamados..."
          className="w-full rounded border border-amber-300/80 dark:border-amber-500/30 bg-white/80 dark:bg-[#16140C] p-2.5 text-xs text-slate-900 dark:text-amber-50 focus:outline-none"
        />
        <div className="flex justify-end gap-1.5">
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1 rounded border border-amber-400/60 text-amber-900 dark:text-amber-200 font-medium"
          >
            Fechar
          </button>
          <button
            type="button"
            disabled={!title.trim() && !body.trim()}
            onClick={() => {
              onSaveAsNewPage(title.trim() || 'Anotação Rápida', body.trim());
              onClose();
            }}
            className="px-3 py-1 rounded font-semibold bg-[#0F62FE] text-white disabled:bg-slate-400"
          >
            Salvar como Página
          </button>
        </div>
      </div>
    </div>
  );
};
