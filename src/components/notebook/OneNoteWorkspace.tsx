import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bell,
  BookOpen,
  Check,
  ChevronDown,
  Copy,
  Download,
  FileText,
  FolderInput,
  FolderKanban,
  History,
  Lock,
  Minimize2,
  MoreVertical,
  Paperclip,
  Pencil,
  Pin,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import type {
  LinkedNoteRef,
  NotebookAttachment,
  NotebookItem,
  NotebookPage,
  NotebookReminder,
  NotebookTab,
  NotebookTabColor,
  NotebookWorkspaceState,
  NoteContainer,
  PaperSizeOption,
  ReminderPriority,
  ReminderRepeat,
  RuleLinesStyle,
} from '../../types/notebook';
import {
  computeGroupDragDelta,
  materializePastedCanvasItems,
  normalizeMarqueeRect,
  rectsIntersect,
  type CanvasClipboardSnapshot,
  type MarqueeBox,
} from '../../utils/notebookCanvasSelection';
import {
  reorderByDropSlot,
  resolveDropSlotFromRects,
  type DropSlot,
  type ItemRectSnapshot,
} from '../../utils/notebookReorder';
import {
  AUTO_PAGE_VERSION_MIN_INTERVAL_MS,
  TAB_COLOR_MAP,
  TAB_COLOR_ORDER,
  addTrashedPageEntry,
  clearVersionsInNotebook,
  clearVersionsInTab,
  coerceSafeAttachmentDataUrl,
  computeNextReminderDueAt,
  countNotebookPageVersions,
  countTabPageVersions,
  createDefaultNotebookState,
  createDefaultWorkspaceState,
  createEmptyNotebookItem,
  createEmptyPage,
  createPageVersionSnapshot,
  createSectionPasswordHash,
  exportSectionBackupJson,
  exportWorkspaceBackupJson,
  formatPtBrPageTimestamp,
  formatPtBrCompactTimestamp,
  generateNotebookId,
  getTrashDaysRemaining,
  hasPageSnapshotContent,
  importBackupToWorkspace,
  isLegacySectionPasswordHash,
  isSafeAttachmentDataUrl,
  loadStoredNotebookWorkspaceForUser,
  loadStoredNotebookWorkspaceSync,
  moveNotebookToTrash,
  restoreNotebookFromTrash,
  restoreTrashedPageInNotebook,
  saveNotebookWorkspaceForUser,
  upsertAutoPageVersion,
  verifySectionPassword,
} from '../../utils/notebookStorage';
import { sanitizeHttpUrl } from '../../utils/storageValidation';
import { supabase } from '../../lib/supabase';
import {
  broadcastLocalWorkspaceUpdate,
  hasPendingCloudSync,
  loadNotebookWorkspaceWithCloud,
  mergeIncomingRemoteWorkspace,
  saveNotebookWorkspaceToCloud,
  setPendingCloudSync,
  shouldAdoptRemoteWorkspace,
  subscribeNotebookLiveSync,
  type CloudSyncDiagnostics,
  type CloudSyncStatus,
} from '../../utils/notebookCloudSync';
import {
  buildHtmlTableMarkup,
  compressImageFileToDataUrl,
  escapeHtmlText,
  getCombinedPageHtml,
  parseSpreadsheetFileToHtmlTable,
  readFileAsDataUrl,
  sanitizeRichNoteHtml,
  stripHtmlToPlainText,
  type NotebookPageTemplate,
  findActiveTableInElement,
  insertTableColumn,
  insertTableRow,
  deleteTableColumn,
  deleteTableRow,
  deleteActiveTable,
  setTableCellShading,
  toggleTableBorders,
  sortTableByColumn,
  toggleTableHeaderRow,
} from '../../utils/notebookEditor';
import { NoteContainerContextMenu, type NoteContextMenuCoords } from './NoteContainerContextMenu';
import {
  PAPER_SIZE_OPTIONS,
  checkSpellingWithFallback,
  countUnreadPages,
  findNextUnreadPage,
  getPageSurfaceColor,
  getRuleLinesBodyBackgroundStyle,
  getRuleLinesMarginBackgroundStyle,
  isRuledMarginLineActive,
  scanTextForSpellIssues,
  type RecentEditRange,
  type SpellIssue,
  type SpellLanguage,
} from '../../utils/notebookReviewAndView';
import {
  clonePageUndoSnapshot,
  recordPageHistoryTransition,
  stepPageRedo,
  stepPageUndo,
  type PageUndoHistoryBucket,
  type PageUndoSnapshot,
} from '../../utils/notebookUndo';
import { copyRichContentToClipboard, copyTextToClipboard } from '../../utils/clipboard';
import {
  computeNewBoxPlacementOnCanvas,
  computeResponsiveCanvasViewport,
  type ResponsiveCanvasViewportResult,
} from '../../utils/notebookCanvasLayout';
import { generateFilePrintout } from '../../utils/filePrintout';
import {
  SECTION_EXPORT_FORMAT_OPTIONS,
  buildCustomExportFilename,
  buildExportBlobForFormat,
  downloadBlob,
  extractZipEntryText,
  type ExportFormat,
} from '../../utils/notebookExport';
import { NotebookRibbon, type RibbonSection } from './NotebookRibbon';
import { type NoteStyleId } from './NoteStylesMenu';
import { type BulletStyleId, type NumberingStyleId } from './NoteListMenus';
import { CanvasAttachmentTile } from './CanvasAttachmentTile';
import {
  NOTEBOOK_TAGS,
  type CustomNotebookTag,
  type NotebookTagDefinition,
} from './NoteTagsMenu';
import { PageOptionsMenu, type PageMenuAnchor } from './PageOptionsMenu';
import { RemindersDrawer } from './RemindersDrawer';
import {
  emitReminderDismissed,
  emitRemindersSnapshot,
  subscribeReminderMutations,
  type ReminderNavigationRequest,
} from './GlobalReminderWatcher';
import {
  SelectionMiniToolbar,
  type SelectionToolbarRect,
} from './SelectionMiniToolbar';
import {
  applyFormatToEditorSelection,
  captureFormatFromEditor,
  type CopiedTextFormat,
} from '../../utils/formatPainter';
const FileBackstageView = React.lazy(() =>
  import('./FileBackstageView').then((m) => ({ default: m.FileBackstageView }))
);
import { TabOptionsMenu, type TabMenuAnchor } from './TabOptionsMenu';
import {
  HistorySidePanel,
  ImmersiveReaderModal,
  LiveCaptionsStrip,
  NotebookTrashModal,
  PaperSizeModal,
  QuickStickyNoteModal,
  ReviewDrawerPanel,
  type ReviewPanelTab,
} from './ReviewAndViewPanels';

interface OneNoteWorkspaceProps {
  userKey: string;
  userId?: string;
  userEmail?: string;
  isActive?: boolean;
  isDark?: boolean;
  onNotify?: (
    type: 'success' | 'warning' | 'error' | 'info',
    title: string,
    description?: string
  ) => void;
  pendingReminderNav?: ReminderNavigationRequest | null;
  onConsumePendingReminderNav?: () => void;
}

const MAX_ATTACHMENT_BYTES = 3 * 1024 * 1024; // 3 MB per attachment
const PANEL_WIDTH_MIN = 180;
const PANEL_WIDTH_MAX = 560;
const PANEL_WIDTH_STEP = 40;
const PANEL_WIDTH_DEFAULT = 280;
const PANEL_WIDTH_STORAGE_KEY = 'basisnote_pages_panel_width';
const TAG_PREFS_STORAGE_KEY = 'basisnote_tag_prefs_v1';
const VIEW_PREFS_STORAGE_KEY = 'basisnote_view_prefs_v1';

interface NotebookViewPreferences {
  spellLanguage: SpellLanguage;
  customDictionary: string[];
  showAuthors: boolean;
  showUnreadHighlights: boolean;
  tabsLayout: 'horizontal' | 'vertical';
  alwaysCreateRuleLines: boolean;
  defaultRuleLines: RuleLinesStyle;
  defaultRuleLineColor: string;
}

const DEFAULT_VIEW_PREFERENCES: NotebookViewPreferences = {
  spellLanguage: 'pt-BR',
  customDictionary: [],
  showAuthors: false,
  showUnreadHighlights: true,
  tabsLayout: 'horizontal',
  alwaysCreateRuleLines: false,
  defaultRuleLines: 'none',
  defaultRuleLineColor: 'azul_claro',
};

function loadSavedViewPreferences(): NotebookViewPreferences {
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

function findSpellMatchIndex(text: string, target: string, fromIndex = 0): number {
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

function replaceTextInString(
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

function replaceTextInDom(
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

function collectSpellHighlightRanges(roots: HTMLElement[], targetWord: string): Range[] {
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

interface NoteTagPreferences {
  customTags: CustomNotebookTag[];
  personAName: string;
  personBName: string;
}

const CUSTOM_TAG_COLOR_PRESETS = [
  { label: 'Azul', bg: '#E0F2FE', fg: '#0369A1' },
  { label: 'Âmbar', bg: '#FEF3C7', fg: '#B45309' },
  { label: 'Roxo', bg: '#F3E8FF', fg: '#7E22CE' },
  { label: 'Verde', bg: '#DCFCE7', fg: '#15803D' },
  { label: 'Vermelho', bg: '#FEE2E2', fg: '#B91C1C' },
  { label: 'Cinza', bg: '#F1F5F9', fg: '#334155' },
];

function loadSavedTagPreferences(): NoteTagPreferences {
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

function loadSavedPanelWidth(): number {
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

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function applyDeepLinkToWorkspace(loaded: NotebookWorkspaceState): NotebookWorkspaceState {
  if (typeof window === 'undefined') return loaded;

  const params = new URLSearchParams(window.location.search);
  const hashTabMatch = window.location.hash.match(/nb-tab=([^&]+)/);
  const hashPageMatch = window.location.hash.match(/nb-page=([^&]+)/);
  const linkedTabId =
    params.get('nbTab') || (hashTabMatch ? decodeURIComponent(hashTabMatch[1]) : null);
  const linkedPageId =
    params.get('nbPage') || (hashPageMatch ? decodeURIComponent(hashPageMatch[1]) : null);

  if (linkedTabId) {
    const matchingNotebook = loaded.notebooks.find((nb) =>
      nb.tabs.some((t) => t.id === linkedTabId)
    );
    if (matchingNotebook) {
      return {
        ...loaded,
        activeNotebookId: matchingNotebook.id,
        notebooks: loaded.notebooks.map((nb) =>
          nb.id === matchingNotebook.id
            ? {
                ...nb,
                activeTabId: linkedTabId,
                tabs: nb.tabs.map((t) => {
                  if (t.id !== linkedTabId || !linkedPageId) return t;
                  return t.pages.some((p) => p.id === linkedPageId)
                    ? { ...t, activePageId: linkedPageId }
                    : t;
                }),
              }
            : nb
        ),
      };
    }
  } else if (linkedPageId) {
    for (const nb of loaded.notebooks) {
      const matchingTab = nb.tabs.find((t) => t.pages.some((p) => p.id === linkedPageId));
      if (matchingTab) {
        return {
          ...loaded,
          activeNotebookId: nb.id,
          notebooks: loaded.notebooks.map((n) =>
            n.id === nb.id
              ? {
                  ...n,
                  activeTabId: matchingTab.id,
                  tabs: n.tabs.map((t) =>
                    t.id === matchingTab.id ? { ...t, activePageId: linkedPageId } : t
                  ),
                }
              : n
          ),
        };
      }
    }
  }

  return loaded;
}

export const OneNoteWorkspace: React.FC<OneNoteWorkspaceProps> = ({
  userKey,
  userId,
  userEmail,
  isActive = true,
  isDark,
  onNotify,
  pendingReminderNav,
  onConsumePendingReminderNav,
}) => {
  const initialBootRef = useRef<{
    userKey: string;
    workspace: NotebookWorkspaceState | null;
  } | null>(null);
  if (initialBootRef.current === null) {
    const syncSnapshot = loadStoredNotebookWorkspaceSync(userKey);
    initialBootRef.current = {
      userKey,
      workspace: syncSnapshot ? applyDeepLinkToWorkspace(syncSnapshot) : null,
    };
  }

  const [workspace, setWorkspace] = useState<NotebookWorkspaceState>(
    () => initialBootRef.current?.workspace ?? createDefaultWorkspaceState()
  );
  const [isLoaded, setIsLoaded] = useState<boolean>(() =>
    Boolean(initialBootRef.current?.workspace)
  );
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving'>('saved');
  const [cloudStatus, setCloudStatus] = useState<CloudSyncStatus>(() =>
    userId ? 'syncing' : 'unconfigured'
  );
  const [cloudError, setCloudError] = useState<CloudSyncDiagnostics | null>(null);
  const [lastCloudSyncedAt, setLastCloudSyncedAt] = useState<string | null>(null);
  const [emptyCreateTitle, setEmptyCreateTitle] = useState('');

  const [activeRibbon, setActiveRibbon] = useState<RibbonSection>('inicio');
  const [isRemindersOpen, setIsRemindersOpen] = useState(false);
  const [openCreateReminder, setOpenCreateReminder] = useState(false);
  const [isGlobalSearchOpen, setIsGlobalSearchOpen] = useState(false);
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');
  const [showPageDetails, setShowPageDetails] = useState(false);

  // Tab management states
  const [tabMenuAnchor, setTabMenuAnchor] = useState<TabMenuAnchor | null>(null);
  const [renamingTabId, setRenamingTabId] = useState<string | null>(null);
  const [tabNameDraft, setTabNameDraft] = useState('');
  const [sectionDialog, setSectionDialog] = useState<
    | null
    | { type: 'export'; tabId: string }
    | { type: 'moveCopy'; tabId: string }
    | { type: 'merge'; tabId: string }
    | { type: 'password'; tabId: string }
  >(null);
  const [sectionExportFormat, setSectionExportFormat] = useState<ExportFormat>('one');
  const [sectionExportFilename, setSectionExportFilename] = useState('');
  const [isExportingSection, setIsExportingSection] = useState(false);
  const [mergeTargetTabId, setMergeTargetTabId] = useState('');
  const [mergeRemoveSource, setMergeRemoveSource] = useState(true);
  const [currentPasswordDraft, setCurrentPasswordDraft] = useState('');
  const [passwordDraft, setPasswordDraft] = useState('');
  const [passwordConfirmDraft, setPasswordConfirmDraft] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [unlockedTabIds, setUnlockedTabIds] = useState<Record<string, boolean>>({});
  const [unlockInput, setUnlockInput] = useState('');
  const [unlockError, setUnlockError] = useState('');
  const [contextLinkModalOpen, setContextLinkModalOpen] = useState(false);
  const [contextLinkUrl, setContextLinkUrl] = useState('');
  const [contextLinkError, setContextLinkError] = useState('');

  // Page management states
  const [pageMenuAnchor, setPageMenuAnchor] = useState<PageMenuAnchor | null>(null);
  const [pagesAreaContextMenu, setPagesAreaContextMenu] = useState<{
    top: number;
    left: number;
  } | null>(null);
  const pagesAreaMenuRef = useRef<HTMLDivElement>(null);
  const [noteContextMenu, setNoteContextMenu] = useState<NoteContextMenuCoords | null>(null);
  const pendingContextMenuSpotRef = useRef<{ x: number; y: number } | null>(null);
  const [renamingPageId, setRenamingPageId] = useState<string | null>(null);
  const [pageNameDraft, setPageNameDraft] = useState('');
  const [confirmDeletePageId, setConfirmDeletePageId] = useState<string | null>(null);
  const [pagesPanelWidth, setPagesPanelWidth] = useState<number>(() => loadSavedPanelWidth());
  const [panelResizeDrag, setPanelResizeDrag] = useState<{
    startClientX: number;
    startWidth: number;
  } | null>(null);
  const [pageClipboard, setPageClipboard] = useState<{
    mode: 'cut' | 'copy';
    sourceNotebookId: string;
    sourceTabId: string;
    page: NotebookPage;
  } | null>(null);
  const [canvasClipboard, setCanvasClipboard] = useState<CanvasClipboardSnapshot | null>(null);
  const canvasClipboardRef = useRef<CanvasClipboardSnapshot | null>(null);
  canvasClipboardRef.current = canvasClipboard;
  const [pageDialog, setPageDialog] = useState<
    | null
    | { type: 'moveCopy'; pageId: string }
    | { type: 'versions'; pageId: string }
  >(null);
  const [movePageTargetNotebookId, setMovePageTargetNotebookId] = useState('');
  const [movePageTargetTabId, setMovePageTargetTabId] = useState('');
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null);
  const [selectionToolbarRect, setSelectionToolbarRect] =
    useState<SelectionToolbarRect | null>(null);
  const [formatPainter, setFormatPainter] = useState<{
    mode: 'single' | 'locked';
    format: CopiedTextFormat;
  } | null>(null);
  const formatPainterRef = useRef(formatPainter);
  formatPainterRef.current = formatPainter;
  const [tagPrefs, setTagPrefs] = useState<NoteTagPreferences>(() => loadSavedTagPreferences());
  const [isCustomizeTagsOpen, setIsCustomizeTagsOpen] = useState(false);
  const [newCustomTagLabel, setNewCustomTagLabel] = useState('');
  const [newCustomTagSymbol, setNewCustomTagSymbol] = useState('★');
  const [newCustomTagColorIdx, setNewCustomTagColorIdx] = useState(0);
  const [newCustomTagMode, setNewCustomTagMode] = useState<'badge' | 'task'>('badge');

  // Histórico, Revisão & Exibir states
  const [viewPrefs, setViewPrefs] = useState<NotebookViewPreferences>(() =>
    loadSavedViewPreferences()
  );
  const [historyPanel, setHistoryPanel] = useState<null | {
    mode: 'recent' | 'author';
    range: RecentEditRange;
  }>(null);
  const [isTrashModalOpen, setIsTrashModalOpen] = useState(false);
  const [reviewPanel, setReviewPanel] = useState<null | {
    mode: ReviewPanelTab;
    translateScope: 'selection' | 'page';
    seedText: string;
  }>(null);
  const [panelSpellState, setPanelSpellState] = useState<{
    issues: SpellIssue[];
    activeIssue: SpellIssue | null;
  } | null>(null);
  const [bgSpellIssues, setBgSpellIssues] = useState<SpellIssue[]>([]);
  const [isImmersiveReaderOpen, setIsImmersiveReaderOpen] = useState(false);
  const [isLiveCaptionsOpen, setIsLiveCaptionsOpen] = useState(false);
  const [isDockedMode, setIsDockedMode] = useState(false);
  const [isFullPageMode, setIsFullPageMode] = useState(false);
  const [zoomPercent, setZoomPercent] = useState(100);
  const [zoomPageWidth, setZoomPageWidth] = useState(false);
  const [canvasViewportWidth, setCanvasViewportWidth] = useState(0);
  const canvasViewportRef = useRef<ResponsiveCanvasViewportResult>({
    shiftX: 0,
    effectiveScale: 1,
    canvasMinWidth: undefined,
  });
  const frozenCanvasViewportRef = useRef<ResponsiveCanvasViewportResult | null>(null);
  const [isPaperSizeModalOpen, setIsPaperSizeModalOpen] = useState(false);
  const [isQuickStickyOpen, setIsQuickStickyOpen] = useState(false);
  const [keepAlwaysVisible, setKeepAlwaysVisible] = useState(false);

  // Editor refs
  const editorRef = useRef<HTMLDivElement>(null);
  const canvasScrollRef = useRef<HTMLDivElement>(null);
  const canvasAreaRef = useRef<HTMLDivElement>(null);
  const containerElsRef = useRef<Record<string, HTMLDivElement | null>>({});
  const containerWrapperRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const activeEditorTargetRef = useRef<{ type: 'main' } | { type: 'container'; id: string }>({
    type: 'main',
  });
  const [focusedContainerId, setFocusedContainerId] = useState<string | null>(null);
  const [selectedContainerIds, setSelectedContainerIds] = useState<string[]>([]);
  const [selectedAttachmentIds, setSelectedAttachmentIds] = useState<string[]>([]);
  const selectedContainerId = selectedContainerIds.length === 1 ? selectedContainerIds[0] : null;
  const selectedAttachmentId =
    selectedAttachmentIds.length === 1 ? selectedAttachmentIds[0] : null;
  const setSelectedContainerId = useCallback(
    (next: string | null | ((prev: string | null) => string | null)) => {
      setSelectedContainerIds((prevIds) => {
        const prevSingle = prevIds.length === 1 ? prevIds[0] : null;
        const resolved = typeof next === 'function' ? next(prevSingle) : next;
        return resolved ? [resolved] : [];
      });
    },
    []
  );
  const setSelectedAttachmentId = useCallback(
    (next: string | null | ((prev: string | null) => string | null)) => {
      setSelectedAttachmentIds((prevIds) => {
        const prevSingle = prevIds.length === 1 ? prevIds[0] : null;
        const resolved = typeof next === 'function' ? next(prevSingle) : next;
        return resolved ? [resolved] : [];
      });
    },
    []
  );
  const [marqueeBox, setMarqueeBox] = useState<MarqueeBox | null>(null);
  const suppressNextCanvasClickRef = useRef<boolean>(false);
  const [pendingFocusContainerId, setPendingFocusContainerId] = useState<string | null>(null);
  const lastCanvasCursorPosRef = useRef<{ x: number; y: number } | null>(null);
  const handledPasteEventsRef = useRef<WeakSet<Event>>(new WeakSet());
  const isAsyncPastingRef = useRef<boolean>(false);
  const [containerInteraction, setContainerInteraction] = useState<null | {
    kind: 'container' | 'attachment';
    mode: 'drag' | 'resize';
    containerId: string;
    startClientX: number;
    startClientY: number;
    startScrollLeft: number;
    startScrollTop: number;
    origX: number;
    origY: number;
    origWidth: number;
    x: number;
    y: number;
    width: number;
    dx: number;
    dy: number;
    groupItems?: Array<{
      kind: 'container' | 'attachment';
      id: string;
      origX: number;
      origY: number;
    }>;
  }>(null);
  const pageTitleInputRef = useRef<HTMLInputElement>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const tabsBarRef = useRef<HTMLDivElement>(null);
  const pagesListScrollRef = useRef<HTMLDivElement>(null);
  const tabItemElsRef = useRef<Record<string, HTMLDivElement | null>>({});
  const pageItemElsRef = useRef<Record<string, HTMLDivElement | null>>({});
  const suppressReorderClickRef = useRef<boolean>(false);
  const [reorderDrag, setReorderDrag] = useState<null | {
    kind: 'tab' | 'page';
    sourceId: string;
    label: string;
    accentColor?: string;
    axis: 'horizontal' | 'vertical';
    clientX: number;
    clientY: number;
    dropSlot: DropSlot | null;
  }>(null);
  const workspaceRef = useRef<NotebookWorkspaceState>(workspace);
  workspaceRef.current = workspace;
  const loadedUserKeyRef = useRef<string | null>(
    initialBootRef.current?.workspace ? initialBootRef.current.userKey : null
  );
  const skipNextAutoSaveRef = useRef<boolean>(Boolean(initialBootRef.current?.workspace));
  const skipNextCloudSaveRef = useRef<boolean>(false);
  const skipNextAutoVersionRef = useRef<boolean>(false);
  const containerInteractionActiveRef = useRef<boolean>(false);
  containerInteractionActiveRef.current = containerInteraction !== null || marqueeBox !== null;
  const pendingRemoteWorkspaceRef = useRef<{
    workspace: NotebookWorkspaceState;
    force: boolean;
  } | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const cloudSaveTimerRef = useRef<number | null>(null);
  const cloudSaveInFlightRef = useRef<boolean>(false);
  const initialCloudSyncedRef = useRef<boolean>(false);
  const externalSyncCounterRef = useRef(0);
  const [editorSyncKey, setEditorSyncKey] = useState('init');
  const previousRibbonRef = useRef<RibbonSection>('inicio');
  const pageUndoBucketsRef = useRef<Record<string, PageUndoHistoryBucket>>({});
  const lastRecordedPageHistoryRef = useRef<{
    pageId: string;
    snapshot: PageUndoSnapshot;
    kind: 'typing' | 'discrete';
    timestamp: number;
  } | null>(null);
  const isApplyingUndoRedoRef = useRef(false);
  const forceDiscreteUndoNextRef = useRef(false);

  const applyIncomingRemoteWorkspace = useCallback(
    (remoteWorkspace: NotebookWorkspaceState, options?: { force?: boolean }) => {
      const force = Boolean(options?.force);
      if (
        !force &&
        !shouldAdoptRemoteWorkspace(
          workspaceRef.current.updatedAt,
          remoteWorkspace.updatedAt
        )
      ) {
        return;
      }

      if (
        containerInteractionActiveRef.current ||
        saveTimerRef.current !== null ||
        cloudSaveTimerRef.current !== null ||
        cloudSaveInFlightRef.current
      ) {
        const queued = pendingRemoteWorkspaceRef.current;
        if (
          !queued ||
          force ||
          shouldAdoptRemoteWorkspace(queued.workspace.updatedAt, remoteWorkspace.updatedAt)
        ) {
          pendingRemoteWorkspaceRef.current = {
            workspace: remoteWorkspace,
            force: force || Boolean(queued?.force),
          };
        }
        return;
      }

      pendingRemoteWorkspaceRef.current = null;
      const merged = mergeIncomingRemoteWorkspace(workspaceRef.current, remoteWorkspace);
      skipNextAutoSaveRef.current = true;
      skipNextAutoVersionRef.current = true;
      setWorkspace(merged);
      setSaveStatus('saved');
      if (userId) {
        initialCloudSyncedRef.current = true;
        setCloudStatus('cloud');
        setCloudError(null);
        setLastCloudSyncedAt(remoteWorkspace.updatedAt || new Date().toISOString());
      }
      externalSyncCounterRef.current += 1;
      setEditorSyncKey(`remote-${externalSyncCounterRef.current}`);
    },
    [userId]
  );

  // Instant Stale-While-Revalidate load:
  // 1) Render immediately from synchronous memory/localStorage cache (0ms)
  // 2) Hydrate from cached IndexedDB (~2-5ms) if fresher or localStorage missed
  // 3) Reconcile with Supabase cloud in the background using metadata-first checks
  useEffect(() => {
    let cancelled = false;
    setCloudStatus(userId ? 'syncing' : 'unconfigured');
    setCloudError(null);
    initialCloudSyncedRef.current = false;

    let showingLocal = loadedUserKeyRef.current === userKey;
    let localBest: NotebookWorkspaceState | null = showingLocal ? workspaceRef.current : null;

    if (!showingLocal) {
      pageUndoBucketsRef.current = {};
      lastRecordedPageHistoryRef.current = null;
      const syncSnapshot = loadStoredNotebookWorkspaceSync(userKey);
      if (syncSnapshot) {
        const hydrated = applyDeepLinkToWorkspace(syncSnapshot);
        showingLocal = true;
        localBest = syncSnapshot;
        loadedUserKeyRef.current = userKey;
        skipNextAutoSaveRef.current = true;
        setWorkspace(hydrated);
        setUnlockedTabIds({});
        setTabMenuAnchor(null);
        setPageMenuAnchor(null);
        setIsLoaded(true);
        externalSyncCounterRef.current += 1;
        setEditorSyncKey(`load-sync-${userKey}-${externalSyncCounterRef.current}`);
      } else {
        loadedUserKeyRef.current = null;
        setIsLoaded(false);
      }
    }

    const loadSequence = async () => {
      // Fast local IndexedDB read (reuses cached DB connection)
      const idbWorkspace = await loadStoredNotebookWorkspaceForUser(userKey);
      if (cancelled) return;

      if (idbWorkspace) {
        const userAlreadyEditing =
          saveTimerRef.current !== null || cloudSaveTimerRef.current !== null;
        const shouldAdoptIdb =
          !showingLocal ||
          (!userAlreadyEditing &&
            idbWorkspace.updatedAt !== workspaceRef.current.updatedAt &&
            shouldAdoptRemoteWorkspace(workspaceRef.current.updatedAt, idbWorkspace.updatedAt));

        if (shouldAdoptIdb) {
          const hydrated = applyDeepLinkToWorkspace(idbWorkspace);
          showingLocal = true;
          localBest = idbWorkspace;
          loadedUserKeyRef.current = userKey;
          skipNextAutoSaveRef.current = true;
          setWorkspace(hydrated);
          setUnlockedTabIds({});
          setTabMenuAnchor(null);
          setPageMenuAnchor(null);
          setIsLoaded(true);
          externalSyncCounterRef.current += 1;
          setEditorSyncKey(`load-idb-${userKey}-${externalSyncCounterRef.current}`);
        } else if (!localBest) {
          localBest = idbWorkspace;
        }
      }

      // Background metadata-first cloud sync (never blocks local rendering)
      const result = await loadNotebookWorkspaceWithCloud(userKey, userId, userEmail, {
        localWorkspaceHint: localBest,
      });
      if (cancelled) return;

      const loaded = result.workspace;
      setCloudStatus(result.status);
      setCloudError(result.error ?? null);
      if (result.status === 'cloud') {
        initialCloudSyncedRef.current = true;
        setLastCloudSyncedAt(loaded.updatedAt || new Date().toISOString());
      }

      if (!showingLocal) {
        loadedUserKeyRef.current = userKey;
        skipNextAutoSaveRef.current = true;
        setWorkspace(applyDeepLinkToWorkspace(loaded));
        setUnlockedTabIds({});
        setTabMenuAnchor(null);
        setPageMenuAnchor(null);
        setIsLoaded(true);
        externalSyncCounterRef.current += 1;
        setEditorSyncKey(`load-cloud-${userKey}-${externalSyncCounterRef.current}`);
      } else if (
        result.source === 'cloud' &&
        loaded.updatedAt !== workspaceRef.current.updatedAt
      ) {
        applyIncomingRemoteWorkspace(loaded, { force: true });
      }
    };

    void loadSequence();

    return () => {
      cancelled = true;
    };
  }, [userKey, userId, userEmail, applyIncomingRemoteWorkspace]);

  // Persist pages sidebar width preference
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(PANEL_WIDTH_STORAGE_KEY, String(pagesPanelWidth));
    } catch {
      // Ignore storage quota errors
    }
  }, [pagesPanelWidth]);

  // Apply deferred remote update once drag/resize finishes
  useEffect(() => {
    if (containerInteraction !== null) return;
    const pending = pendingRemoteWorkspaceRef.current;
    if (pending) {
      applyIncomingRemoteWorkspace(pending.workspace, { force: pending.force });
    }
  }, [containerInteraction, applyIncomingRemoteWorkspace]);

  // Debounced auto-save to IndexedDB + localStorage + BroadcastChannel + Supabase Cloud per user
  useEffect(() => {
    if (!isLoaded || loadedUserKeyRef.current !== userKey) return;
    if (skipNextAutoSaveRef.current) {
      skipNextAutoSaveRef.current = false;
      setSaveStatus('saved');
      return;
    }

    // Pure local navigation (switching notebook/tab/page): persist locally without overwriting cloud
    if (skipNextCloudSaveRef.current) {
      skipNextCloudSaveRef.current = false;
      void saveNotebookWorkspaceForUser(userKey, workspaceRef.current);
      return;
    }

    setSaveStatus('saving');
    if (userId) {
      setPendingCloudSync(userKey, true);
    }

    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    if (cloudSaveTimerRef.current !== null) {
      window.clearTimeout(cloudSaveTimerRef.current);
    }

    saveTimerRef.current = window.setTimeout(() => {
      const snapshot = workspaceRef.current;
      saveTimerRef.current = null;
      void saveNotebookWorkspaceForUser(userKey, snapshot).then(() => {
        setSaveStatus('saved');
        broadcastLocalWorkspaceUpdate(userKey, snapshot);
        const pending = pendingRemoteWorkspaceRef.current;
        if (pending && cloudSaveTimerRef.current === null && !cloudSaveInFlightRef.current) {
          applyIncomingRemoteWorkspace(pending.workspace, { force: pending.force });
        }
      });
    }, 250);

    cloudSaveTimerRef.current = window.setTimeout(() => {
      cloudSaveTimerRef.current = null;
      if (userId) {
        setCloudStatus('syncing');
        cloudSaveInFlightRef.current = true;
        void saveNotebookWorkspaceToCloud(
          userKey,
          workspaceRef.current,
          userId,
          userEmail
        )
          .then((res) => {
            setCloudStatus(res.status);
            setCloudError(res.error ?? null);
            if (res.status === 'cloud') {
              initialCloudSyncedRef.current = true;
              setLastCloudSyncedAt(res.updatedAt || new Date().toISOString());
            }
          })
          .finally(() => {
            cloudSaveInFlightRef.current = false;
            const pending = pendingRemoteWorkspaceRef.current;
            if (pending) {
              applyIncomingRemoteWorkspace(pending.workspace, { force: pending.force });
            }
          });
      } else if (pendingRemoteWorkspaceRef.current) {
        const pending = pendingRemoteWorkspaceRef.current;
        applyIncomingRemoteWorkspace(pending.workspace, { force: pending.force });
      }
    }, 4000);

    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
        void saveNotebookWorkspaceForUser(userKey, workspaceRef.current);
      }
      if (cloudSaveTimerRef.current !== null) {
        window.clearTimeout(cloudSaveTimerRef.current);
        cloudSaveTimerRef.current = null;
      }
    };
  }, [isLoaded, workspace, userKey, userId, userEmail, applyIncomingRemoteWorkspace]);

  // Live real-time synchronization across multiple open tabs, browsers, and devices
  useEffect(() => {
    if (!isLoaded || loadedUserKeyRef.current !== userKey) return;
    return subscribeNotebookLiveSync({
      userKey,
      userId,
      getCurrentUpdatedAt: () => workspaceRef.current.updatedAt,
      shouldSkipCloudPull: () =>
        saveTimerRef.current !== null ||
        cloudSaveTimerRef.current !== null ||
        cloudSaveInFlightRef.current ||
        containerInteractionActiveRef.current,
      onRemoteWorkspace: (remoteWorkspace, source) => {
        applyIncomingRemoteWorkspace(remoteWorkspace, { force: source === 'cloud' });
      },
    });
  }, [isLoaded, userKey, userId, applyIncomingRemoteWorkspace]);

  const syncWithCloudNow = useCallback(
    async (opts?: { forcePush?: boolean; notifyOnResult?: boolean }) => {
      if (!isLoaded || !userId || cloudSaveInFlightRef.current) return;
      if (cloudSaveTimerRef.current !== null) {
        window.clearTimeout(cloudSaveTimerRef.current);
        cloudSaveTimerRef.current = null;
      }

      const pending = hasPendingCloudSync(userKey);
      const needsInitialReconcile = !initialCloudSyncedRef.current && !pending;
      if (!pending && !needsInitialReconcile && !opts?.forcePush) {
        return;
      }

      setCloudStatus('syncing');
      cloudSaveInFlightRef.current = true;

      try {
        if (needsInitialReconcile && !opts?.forcePush) {
          const loadRes = await loadNotebookWorkspaceWithCloud(userKey, userId, userEmail);
          setCloudStatus(loadRes.status);
          setCloudError(loadRes.error ?? null);
          if (loadRes.status === 'cloud') {
            initialCloudSyncedRef.current = true;
            setLastCloudSyncedAt(loadRes.workspace.updatedAt || new Date().toISOString());
            if (loadRes.source === 'cloud') {
              applyIncomingRemoteWorkspace(loadRes.workspace, { force: true });
            }
            if (opts?.notifyOnResult) {
              onNotify?.('success', 'Anotações sincronizadas na nuvem');
            }
          } else if (opts?.notifyOnResult) {
            onNotify?.(
              'warning',
              'Não foi possível sincronizar na nuvem',
              loadRes.error?.message || 'Suas anotações permanecem salvas localmente.'
            );
          }
          return;
        }

        const res = await saveNotebookWorkspaceToCloud(
          userKey,
          workspaceRef.current,
          userId,
          userEmail
        );
        setCloudStatus(res.status);
        setCloudError(res.error ?? null);
        if (res.status === 'cloud') {
          initialCloudSyncedRef.current = true;
          setLastCloudSyncedAt(res.updatedAt || new Date().toISOString());
          if (opts?.notifyOnResult) {
            onNotify?.('success', 'Anotações sincronizadas na nuvem');
          }
        } else if (opts?.notifyOnResult) {
          onNotify?.(
            'warning',
            'Não foi possível sincronizar na nuvem',
            res.error?.message || 'Suas anotações permanecem salvas localmente.'
          );
        }
      } finally {
        cloudSaveInFlightRef.current = false;
        const pendingRemote = pendingRemoteWorkspaceRef.current;
        if (pendingRemote) {
          applyIncomingRemoteWorkspace(pendingRemote.workspace, { force: pendingRemote.force });
        }
      }
    },
    [isLoaded, userKey, userId, userEmail, applyIncomingRemoteWorkspace, onNotify]
  );

  // Flush pending cloud edits on reconnect, focus, visibility change, auth refresh, periodic recovery, or unmount
  useEffect(() => {
    if (!isLoaded || !userId) return;

    const flushPendingCloud = () => {
      if (containerInteractionActiveRef.current) return;
      void syncWithCloudNow();
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        const snapshot = workspaceRef.current;
        void saveNotebookWorkspaceForUser(userKey, snapshot);
        broadcastLocalWorkspaceUpdate(userKey, snapshot);
        flushPendingCloud();
      } else if (document.visibilityState === 'visible') {
        flushPendingCloud();
      }
    };

    window.addEventListener('blur', flushPendingCloud);
    window.addEventListener('focus', flushPendingCloud);
    window.addEventListener('online', flushPendingCloud);
    window.addEventListener('pagehide', flushPendingCloud);
    document.addEventListener('visibilitychange', handleVisibility);

    const authSubscription =
      typeof supabase.auth?.onAuthStateChange === 'function'
        ? supabase.auth.onAuthStateChange((event) => {
            if (event === 'TOKEN_REFRESHED' || event === 'SIGNED_IN') {
              flushPendingCloud();
            }
          }).data?.subscription
        : undefined;

    const recoveryTimer = window.setInterval(() => {
      if (
        document.visibilityState === 'visible' &&
        navigator.onLine !== false &&
        saveTimerRef.current === null &&
        cloudSaveTimerRef.current === null &&
        !cloudSaveInFlightRef.current &&
        !containerInteractionActiveRef.current &&
        (hasPendingCloudSync(userKey) || !initialCloudSyncedRef.current)
      ) {
        void syncWithCloudNow();
      }
    }, 30000);

    return () => {
      window.clearInterval(recoveryTimer);
      authSubscription?.unsubscribe();
      window.removeEventListener('blur', flushPendingCloud);
      window.removeEventListener('focus', flushPendingCloud);
      window.removeEventListener('online', flushPendingCloud);
      window.removeEventListener('pagehide', flushPendingCloud);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (hasPendingCloudSync(userKey)) {
        void saveNotebookWorkspaceToCloud(
          userKey,
          workspaceRef.current,
          userId,
          userEmail
        );
      }
    };
  }, [isLoaded, userKey, userId, userEmail, syncWithCloudNow]);

  // Sync live reminder snapshot to GlobalReminderWatcher so alerts fire across all app menus
  useEffect(() => {
    if (!isLoaded) return;
    emitRemindersSnapshot(userKey, workspace.notebooks);
  }, [isLoaded, userKey, workspace.notebooks]);

  // Apply reminder mutations dispatched by GlobalReminderWatcher directly to live workspace state
  useEffect(() => {
    if (!isLoaded) return;
    return subscribeReminderMutations((detail) => {
      if (detail.type === 'mark-fired') {
        const dueIds = new Set(detail.reminderIds);
        const nowIso = detail.firedAt;
        detail.handled = true;
        setWorkspace((prev) => ({
          ...prev,
          notebooks: prev.notebooks.map((nb) => ({
            ...nb,
            reminders: nb.reminders.map((r) => (dueIds.has(r.id) ? { ...r, firedAt: nowIso } : r)),
            updatedAt: nowIso,
          })),
          updatedAt: nowIso,
        }));
        return;
      }

      if (detail.type === 'complete') {
        const nowIso = new Date().toISOString();
        detail.handled = true;
        setWorkspace((prev) => ({
          ...prev,
          notebooks: prev.notebooks.map((nb) => {
            if (nb.id !== detail.notebookId) return nb;
            const target = nb.reminders.find((r) => r.id === detail.reminderId);
            const nextReminders = nb.reminders.map((r) =>
              r.id === detail.reminderId ? { ...r, completed: true, completedAt: nowIso } : r
            );
            if (target && target.repeat !== 'none') {
              const nextDue = computeNextReminderDueAt(target.dueAt, target.repeat);
              if (nextDue) {
                nextReminders.push({
                  ...target,
                  id: generateNotebookId('rem'),
                  dueAt: nextDue,
                  completed: false,
                  completedAt: undefined,
                  firedAt: undefined,
                  createdAt: nowIso,
                });
              }
            }
            return { ...nb, reminders: nextReminders, updatedAt: nowIso };
          }),
          updatedAt: nowIso,
        }));
        return;
      }

      if (detail.type === 'snooze') {
        const nowIso = new Date().toISOString();
        detail.handled = true;
        setWorkspace((prev) => ({
          ...prev,
          notebooks: prev.notebooks.map((nb) => {
            if (nb.id !== detail.notebookId) return nb;
            return {
              ...nb,
              reminders: nb.reminders.map((r) => {
                if (r.id !== detail.reminderId) return r;
                const baseMs = Math.max(Date.now(), new Date(r.dueAt).getTime());
                return {
                  ...r,
                  dueAt: new Date(baseMs + detail.minutes * 60_000).toISOString(),
                  firedAt: undefined,
                };
              }),
              updatedAt: nowIso,
            };
          }),
          updatedAt: nowIso,
        }));
        onNotify?.('info', `Lembrete adiado em ${detail.minutes} minutos`);
        return;
      }

      if (detail.type === 'create') {
        const nowIso = detail.reminder.createdAt || new Date().toISOString();
        detail.handled = true;
        setWorkspace((prev) => {
          const targetNotebookId =
            detail.notebookId && prev.notebooks.some((n) => n.id === detail.notebookId)
              ? detail.notebookId
              : prev.activeNotebookId || prev.notebooks[0]?.id;
          if (!targetNotebookId) return prev;
          return {
            ...prev,
            notebooks: prev.notebooks.map((nb) => {
              if (nb.id !== targetNotebookId) return nb;
              return {
                ...nb,
                reminders: [
                  {
                    id: detail.reminder.id,
                    title: detail.reminder.title,
                    notes: detail.reminder.notes,
                    dueAt: detail.reminder.dueAt,
                    repeat: detail.reminder.repeat,
                    priority: detail.reminder.priority,
                    completed: false,
                    createdAt: nowIso,
                  },
                  ...nb.reminders,
                ],
                updatedAt: nowIso,
              };
            }),
            updatedAt: nowIso,
          };
        });
      }
    });
  }, [isLoaded, onNotify]);

  // Consume navigation requests triggered from the global reminder popup
  useEffect(() => {
    if (!isLoaded || !pendingReminderNav) return;
    if (pendingReminderNav.type === 'drawer') {
      setIsRemindersOpen(true);
      setOpenCreateReminder(false);
    } else if (pendingReminderNav.type === 'page') {
      const { notebookId, tabId, pageId } = pendingReminderNav;
      skipNextCloudSaveRef.current = true;
      setWorkspace((prev) => {
        const targetNb = prev.notebooks.find((n) => n.id === notebookId);
        if (!targetNb) return prev;
        return {
          ...prev,
          activeNotebookId: notebookId,
          notebooks: prev.notebooks.map((nb) =>
            nb.id === notebookId ? { ...nb, activeTabId: tabId, activePageId: pageId } : nb
          ),
        };
      });
    }
    onConsumePendingReminderNav?.();
  }, [isLoaded, pendingReminderNav, onConsumePendingReminderNav]);

  const activeNotebook = useMemo(
    () =>
      workspace.notebooks.find((n) => n.id === workspace.activeNotebookId) ||
      workspace.notebooks[0] ||
      null,
    [workspace.activeNotebookId, workspace.notebooks]
  );

  const activeTab = useMemo(() => {
    if (!activeNotebook) return null;
    return (
      activeNotebook.tabs.find((t) => t.id === activeNotebook.activeTabId) ||
      activeNotebook.tabs[0] ||
      null
    );
  }, [activeNotebook]);

  const activePage = useMemo(() => {
    if (!activeTab) return null;
    return (
      activeTab.pages.find((p) => p.id === activeTab.activePageId) || activeTab.pages[0] || null
    );
  }, [activeTab]);

  const isActiveTabLocked = Boolean(activeTab?.passwordHash && !unlockedTabIds[activeTab.id]);
  const authorDisplayName = userEmail || userKey || 'Você';

  // Automatic page version snapshots (debounced on edit + flushed on navigation/Historico)
  const autoVersionTimerRef = useRef<number | null>(null);
  const pendingAutoVersionPageIdRef = useRef<string | null>(null);
  const prevPageContentRef = useRef<{
    pageId: string;
    title: string;
    htmlContent: string;
    noteContainers: NoteContainer[] | undefined;
  } | null>(null);

  const flushPendingAutoPageVersion = useCallback(
    (minIntervalMs = 0) => {
      if (autoVersionTimerRef.current !== null) {
        window.clearTimeout(autoVersionTimerRef.current);
        autoVersionTimerRef.current = null;
      }
      const pendingPageId = pendingAutoVersionPageIdRef.current;
      if (!pendingPageId) return;
      pendingAutoVersionPageIdRef.current = null;

      const nowIso = new Date().toISOString();
      setWorkspace((prev) => {
        const nbIdx = prev.notebooks.findIndex((n) => n.id === prev.activeNotebookId);
        if (nbIdx < 0) return prev;
        const nb = prev.notebooks[nbIdx];
        if (nb.historyDisabled) return prev;
        const tabIdx = nb.tabs.findIndex((t) => t.id === nb.activeTabId);
        if (tabIdx < 0) return prev;
        const tab = nb.tabs[tabIdx];
        if (tab.passwordHash && !unlockedTabIds[tab.id]) return prev;
        const pgIdx = tab.pages.findIndex((p) => p.id === pendingPageId);
        if (pgIdx < 0) return prev;
        const pg = tab.pages[pgIdx];
        const nextVersions = upsertAutoPageVersion(pg, nowIso, authorDisplayName, minIntervalMs);
        if (nextVersions === pg.versions) return prev;

        const nextPages = [...tab.pages];
        nextPages[pgIdx] = { ...pg, versions: nextVersions };
        const nextTabs = [...nb.tabs];
        nextTabs[tabIdx] = { ...tab, pages: nextPages };
        const nextNotebooks = [...prev.notebooks];
        nextNotebooks[nbIdx] = { ...nb, tabs: nextTabs, updatedAt: nowIso };
        return { ...prev, notebooks: nextNotebooks, updatedAt: nowIso };
      });
    },
    [authorDisplayName, unlockedTabIds]
  );

  useEffect(() => {
    if (!isLoaded || !activeNotebook || !activeTab || !activePage || isActiveTabLocked) {
      prevPageContentRef.current = null;
      return;
    }

    const prevContent = prevPageContentRef.current;
    if (skipNextAutoVersionRef.current || !prevContent || prevContent.pageId !== activePage.id) {
      skipNextAutoVersionRef.current = false;
      prevPageContentRef.current = {
        pageId: activePage.id,
        title: activePage.title,
        htmlContent: activePage.htmlContent,
        noteContainers: activePage.noteContainers,
      };
      return;
    }

    const contentChanged =
      prevContent.title !== activePage.title ||
      prevContent.htmlContent !== activePage.htmlContent ||
      prevContent.noteContainers !== activePage.noteContainers;

    if (!contentChanged) return;

    prevPageContentRef.current = {
      pageId: activePage.id,
      title: activePage.title,
      htmlContent: activePage.htmlContent,
      noteContainers: activePage.noteContainers,
    };

    if (activeNotebook.historyDisabled || !hasPageSnapshotContent(activePage)) {
      return;
    }

    pendingAutoVersionPageIdRef.current = activePage.id;

    if (autoVersionTimerRef.current !== null) {
      window.clearTimeout(autoVersionTimerRef.current);
      autoVersionTimerRef.current = null;
    }

    const latestSavedAt = activePage.versions?.[0]?.savedAt;
    const elapsedMs = latestSavedAt ? Date.now() - Date.parse(latestSavedAt) : Infinity;
    const remainingMs =
      Number.isFinite(elapsedMs) && elapsedMs >= 0
        ? Math.max(0, AUTO_PAGE_VERSION_MIN_INTERVAL_MS - elapsedMs)
        : 0;
    const delayMs = Math.max(1500, remainingMs);

    autoVersionTimerRef.current = window.setTimeout(() => {
      autoVersionTimerRef.current = null;
      flushPendingAutoPageVersion(AUTO_PAGE_VERSION_MIN_INTERVAL_MS);
    }, delayMs);
  }, [
    isLoaded,
    activeNotebook?.id,
    activeNotebook?.historyDisabled,
    activeTab?.id,
    activePage?.id,
    activePage?.title,
    activePage?.htmlContent,
    activePage?.noteContainers,
    isActiveTabLocked,
    flushPendingAutoPageVersion,
  ]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flushPendingAutoPageVersion(0);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      if (autoVersionTimerRef.current !== null) {
        window.clearTimeout(autoVersionTimerRef.current);
        autoVersionTimerRef.current = null;
      }
    };
  }, [flushPendingAutoPageVersion]);

  // Sync contentEditable HTML ONLY when switching notebook/page/tab or external reload/template/unlock/undo/redo/remote
  useEffect(() => {
    if (!isLoaded || !activePage || !activeTab || isActiveTabLocked) return;
    const isUndoRedoSync =
      editorSyncKey.startsWith('undo-') || editorSyncKey.startsWith('redo-');
    const isRemoteSync = editorSyncKey.startsWith('remote-');
    if (editorRef.current) {
      const clean = sanitizeRichNoteHtml(activePage.htmlContent || '');
      if (editorRef.current.innerHTML !== clean) {
        editorRef.current.innerHTML = clean;
      }
    }
    for (const box of activePage.noteContainers || []) {
      const el = containerElsRef.current[box.id];
      if (!el || (!isUndoRedoSync && !isRemoteSync && document.activeElement === el)) continue;
      const cleanBox = sanitizeRichNoteHtml(box.htmlContent || '');
      if (el.innerHTML !== cleanBox) {
        el.innerHTML = cleanBox;
      }
    }
    savedRangeRef.current = null;
  }, [
    activeNotebook?.id,
    activePage?.id,
    activeTab?.id,
    editorSyncKey,
    isActiveTabLocked,
    isLoaded,
  ]);

  // Reset active container focus when switching page/tab/notebook
  useEffect(() => {
    setFocusedContainerId(null);
    setSelectedContainerIds([]);
    setSelectedAttachmentIds([]);
    setMarqueeBox(null);
    setPendingFocusContainerId(null);
    setContainerInteraction(null);
    lastCanvasCursorPosRef.current = null;
    activeEditorTargetRef.current = { type: 'main' };
  }, [activeNotebook?.id, activePage?.id, activeTab?.id]);

  // Auto-focus newly spawned Note Container at the exact clicked location
  useEffect(() => {
    if (!pendingFocusContainerId) return;
    const el = containerElsRef.current[pendingFocusContainerId];
    if (!el) return;
    activeEditorTargetRef.current = { type: 'container', id: pendingFocusContainerId };
    setFocusedContainerId(pendingFocusContainerId);
    el.focus();
    try {
      const sel = window.getSelection();
      if (sel) {
        const range = document.createRange();
        range.selectNodeContents(el);
        range.collapse(false);
        sel.removeAllRanges();
        sel.addRange(range);
        savedRangeRef.current = range.cloneRange();
      }
    } catch {
      // Ignore selection edge cases
    }
    setPendingFocusContainerId(null);
  }, [pendingFocusContainerId, activePage?.noteContainers]);

  const activeColor = TAB_COLOR_MAP[activeTab?.color || 'azul'] || TAB_COLOR_MAP.azul;
  const pageTimestamp = useMemo(
    () => (activePage ? formatPtBrPageTimestamp(activePage.createdAt) : { dateLabel: '', timeLabel: '' }),
    [activePage?.createdAt]
  );

  const updateActiveNotebook = useCallback(
    (updater: (notebook: NotebookItem) => NotebookItem) => {
      const nowIso = new Date().toISOString();
      setWorkspace((prev) => {
        const target =
          prev.notebooks.find((n) => n.id === prev.activeNotebookId) || prev.notebooks[0];
        if (!target) return prev;
        const nextNb = updater(target);
        if (nextNb === target) return prev;
        return {
          ...prev,
          notebooks: prev.notebooks.map((nb) =>
            nb.id === target.id ? { ...nextNb, updatedAt: nowIso } : nb
          ),
          updatedAt: nowIso,
        };
      });
    },
    []
  );

  const isDarkResolved =
    typeof isDark === 'boolean'
      ? isDark
      : typeof document !== 'undefined' && document.documentElement.classList.contains('dark');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(VIEW_PREFS_STORAGE_KEY, JSON.stringify(viewPrefs));
    } catch {
      // Ignore storage quota errors
    }
  }, [viewPrefs]);

  useEffect(() => {
    if (!isActive || !formatPainter) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setFormatPainter(null);
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [isActive, Boolean(formatPainter)]);

  useEffect(() => {
    if (!isActive || !isFullPageMode) return;
    const onEsc = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' &&
        !formatPainterRef.current &&
        !isImmersiveReaderOpen &&
        !isTrashModalOpen &&
        !isPaperSizeModalOpen &&
        !sectionDialog &&
        !pageDialog &&
        !showPageDetails &&
        !isCustomizeTagsOpen
      ) {
        setIsFullPageMode(false);
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [
    isActive,
    isCustomizeTagsOpen,
    isFullPageMode,
    isImmersiveReaderOpen,
    isPaperSizeModalOpen,
    isTrashModalOpen,
    pageDialog,
    sectionDialog,
    showPageDetails,
  ]);

  const updateActivePage = useCallback(
    (updater: (page: NotebookPage) => NotebookPage) => {
      const nowIso = new Date().toISOString();
      updateActiveNotebook((nb) => {
        let didChange = false;
        const nextTabs = nb.tabs.map((tab) => {
          if (tab.id !== nb.activeTabId) return tab;
          let tabChanged = false;
          const nextPages = tab.pages.map((pg) => {
            if (pg.id !== tab.activePageId) return pg;
            const nextPg = updater(pg);
            if (nextPg === pg) return pg;
            tabChanged = true;
            didChange = true;
            return {
              ...nextPg,
              lastEditedBy: nb.historyDisabled ? nextPg.lastEditedBy : authorDisplayName,
              updatedAt: nowIso,
            };
          });
          return tabChanged ? { ...tab, pages: nextPages } : tab;
        });
        return didChange ? { ...nb, tabs: nextTabs } : nb;
      });
    },
    [authorDisplayName, updateActiveNotebook]
  );

  // Multi-notebook management handlers
  const handleSelectNotebook = useCallback(
    (notebookId: string) => {
      const hadPendingAutoVersion = Boolean(pendingAutoVersionPageIdRef.current);
      flushPendingAutoPageVersion(0);
      setTabMenuAnchor(null);
      setConfirmDeletePageId(null);
      setSectionDialog(null);
      setUnlockInput('');
      setUnlockError('');
      setWorkspace((prev) => {
        if (prev.activeNotebookId === notebookId || !prev.notebooks.some((n) => n.id === notebookId)) {
          return prev;
        }
        if (!hadPendingAutoVersion && !hasPendingCloudSync(userKey)) {
          skipNextCloudSaveRef.current = true;
        }
        return { ...prev, activeNotebookId: notebookId };
      });
      externalSyncCounterRef.current += 1;
      setEditorSyncKey(`selnb-${externalSyncCounterRef.current}`);
    },
    [flushPendingAutoPageVersion, userKey]
  );

  const handleCreateNotebook = useCallback(
    (title: string, starterMode: 'blank' | 'basis' = 'blank') => {
      const cleanTitle = title.trim();
      if (!cleanTitle) return;
      const nowIso = new Date().toISOString();
      const created: NotebookItem =
        starterMode === 'basis'
          ? (() => {
              const starter = createDefaultNotebookState(nowIso);
              return {
                id: generateNotebookId('nbk'),
                title: cleanTitle,
                tabs: starter.tabs,
                activeTabId: starter.activeTabId,
                reminders: [],
                createdAt: nowIso,
                updatedAt: nowIso,
              };
            })()
          : createEmptyNotebookItem(cleanTitle, nowIso);
      setTabMenuAnchor(null);
      setConfirmDeletePageId(null);
      setSectionDialog(null);
      setWorkspace((prev) => ({
        ...prev,
        notebooks: [...prev.notebooks, created],
        activeNotebookId: created.id,
        updatedAt: nowIso,
      }));
      externalSyncCounterRef.current += 1;
      setEditorSyncKey(`createnb-${externalSyncCounterRef.current}`);
      onNotify?.('success', 'Caderno criado', created.title);
    },
    [onNotify]
  );

  const handleDuplicateNotebookCopy = useCallback(
    (newTitle: string) => {
      const source =
        workspaceRef.current.notebooks.find((n) => n.id === workspaceRef.current.activeNotebookId) ||
        workspaceRef.current.notebooks[0];
      if (!source) return;
      const nowIso = new Date().toISOString();
      const cleanTitle = newTitle.trim() || `${source.title} — Cópia`;

      const tabIdMap = new Map<string, string>();
      const pageIdMap = new Map<string, string>();

      const clonedTabs: NotebookTab[] = source.tabs.map((tab) => {
        const newTabId = generateNotebookId('tab');
        tabIdMap.set(tab.id, newTabId);
        const clonedPages: NotebookPage[] = tab.pages.map((pg) => {
          const newPageId = generateNotebookId('pg');
          pageIdMap.set(pg.id, newPageId);
          return {
            ...pg,
            id: newPageId,
            noteContainers: pg.noteContainers?.map((c) => ({
              ...c,
              id: generateNotebookId('nc'),
              createdAt: nowIso,
              updatedAt: nowIso,
            })),
            checklist: pg.checklist.map((c) => ({ ...c, id: generateNotebookId('chk') })),
            attachments: pg.attachments.map((a) => ({ ...a, id: generateNotebookId('att') })),
            createdAt: nowIso,
            updatedAt: nowIso,
          };
        });
        return {
          ...tab,
          id: newTabId,
          pages: clonedPages,
          activePageId: pageIdMap.get(tab.activePageId) || clonedPages[0]?.id || '',
          createdAt: nowIso,
        };
      });

      const clonedNotebook: NotebookItem = {
        id: generateNotebookId('nbk'),
        title: cleanTitle,
        tabs: clonedTabs,
        activeTabId: tabIdMap.get(source.activeTabId) || clonedTabs[0]?.id || '',
        reminders: source.reminders.map((r) => ({
          ...r,
          id: generateNotebookId('rem'),
          tabId: r.tabId ? tabIdMap.get(r.tabId) : undefined,
          pageId: r.pageId ? pageIdMap.get(r.pageId) : undefined,
          createdAt: nowIso,
        })),
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      setWorkspace((prev) => ({
        ...prev,
        notebooks: [...prev.notebooks, clonedNotebook],
        activeNotebookId: clonedNotebook.id,
        updatedAt: nowIso,
      }));
      externalSyncCounterRef.current += 1;
      setEditorSyncKey(`copynb-${externalSyncCounterRef.current}`);
      onNotify?.('success', 'Cópia do bloco salva', clonedNotebook.title);
    },
    [onNotify]
  );

  const handleRenameNotebook = useCallback((notebookId: string, nextTitle: string) => {
    const clean = nextTitle.trim();
    if (!clean) return;
    const nowIso = new Date().toISOString();
    setWorkspace((prev) => ({
      ...prev,
      notebooks: prev.notebooks.map((nb) =>
        nb.id === notebookId ? { ...nb, title: clean, updatedAt: nowIso } : nb
      ),
      updatedAt: nowIso,
    }));
  }, []);

  const handleDeleteNotebook = useCallback(
    (notebookId: string) => {
      const target = workspaceRef.current.notebooks.find((n) => n.id === notebookId);
      setTabMenuAnchor(null);
      setConfirmDeletePageId(null);
      setSectionDialog(null);
      setWorkspace((prev) => moveNotebookToTrash(prev, notebookId));
      externalSyncCounterRef.current += 1;
      setEditorSyncKey(`delnb-${externalSyncCounterRef.current}`);
      onNotify?.(
        'info',
        `Caderno "${target?.title || ''}" movido para a lixeira`,
        'Disponível para recuperação por 30 dias.'
      );
    },
    [onNotify]
  );

  const handleRestoreNotebook = useCallback(
    (notebookId: string) => {
      const entry = workspaceRef.current.trashedNotebooks.find((t) => t.notebook.id === notebookId);
      setTabMenuAnchor(null);
      setConfirmDeletePageId(null);
      setWorkspace((prev) => restoreNotebookFromTrash(prev, notebookId));
      externalSyncCounterRef.current += 1;
      setEditorSyncKey(`restnb-${externalSyncCounterRef.current}`);
      onNotify?.('success', 'Caderno restaurado', entry?.notebook.title);
    },
    [onNotify]
  );

  const handlePermanentDeleteNotebook = useCallback(
    (notebookId: string) => {
      setWorkspace((prev) => ({
        ...prev,
        trashedNotebooks: prev.trashedNotebooks.filter((t) => t.notebook.id !== notebookId),
        updatedAt: new Date().toISOString(),
      }));
      onNotify?.('info', 'Caderno excluído definitivamente da lixeira');
    },
    [onNotify]
  );

  const hasHtmlRenderableContent = useCallback((html: string): boolean => {
    if (!html) return false;
    if (stripHtmlToPlainText(html).length > 0) return true;
    return /<(img|table|hr|input)\b/i.test(html);
  }, []);

  const getAllMountedEditorsOrdered = useCallback((): HTMLDivElement[] => {
    const list: HTMLDivElement[] = [];
    if (editorRef.current && hasHtmlRenderableContent(editorRef.current.innerHTML)) {
      list.push(editorRef.current);
    }
    const containers = [...(activePage?.noteContainers || [])].sort((a, b) =>
      Math.abs(a.y - b.y) > 12 ? a.y - b.y : a.x - b.x
    );
    for (const box of containers) {
      const el = containerElsRef.current[box.id];
      if (el) list.push(el);
    }
    if (list.length === 0 && editorRef.current) {
      list.push(editorRef.current);
    }
    return list;
  }, [activePage?.noteContainers, hasHtmlRenderableContent]);

  const findEditorForNode = useCallback(
    (
      node: Node | null
    ): { type: 'main'; el: HTMLDivElement } | { type: 'container'; id: string; el: HTMLDivElement } | null => {
      if (!node) return null;
      if (editorRef.current && editorRef.current.contains(node)) {
        return { type: 'main', el: editorRef.current };
      }
      for (const [id, el] of Object.entries(containerElsRef.current)) {
        if (el && el.contains(node)) {
          return { type: 'container', id, el };
        }
      }
      return null;
    },
    []
  );

  const getActiveEditorEl = useCallback((): HTMLDivElement | null => {
    if (savedRangeRef.current) {
      const fromRange = findEditorForNode(savedRangeRef.current.commonAncestorContainer);
      if (fromRange) return fromRange.el;
    }
    if (activeEditorTargetRef.current.type === 'container') {
      const el = containerElsRef.current[activeEditorTargetRef.current.id];
      if (el) return el;
    }
    if (editorRef.current && hasHtmlRenderableContent(activePage?.htmlContent || '')) {
      return editorRef.current;
    }
    const firstBox = activePage?.noteContainers?.[0];
    if (firstBox && containerElsRef.current[firstBox.id]) {
      return containerElsRef.current[firstBox.id];
    }
    return editorRef.current;
  }, [activePage?.htmlContent, activePage?.noteContainers, findEditorForNode, hasHtmlRenderableContent]);

  // Global pointer drag & resize handler for Note Containers and Canvas Attachments
  useEffect(() => {
    if (!containerInteraction) return;
    const scale = canvasViewportRef.current.effectiveScale || 1;
    let lastClientX = containerInteraction.startClientX;
    let lastClientY = containerInteraction.startClientY;
    let rafId = 0;

    const updateFromPointer = (clientX: number, clientY: number) => {
      const scrollEl = canvasScrollRef.current;
      const scrollDx = scrollEl ? (scrollEl.scrollLeft - containerInteraction.startScrollLeft) / scale : 0;
      const scrollDy = scrollEl ? (scrollEl.scrollTop - containerInteraction.startScrollTop) / scale : 0;
      const dx = (clientX - containerInteraction.startClientX) / scale + scrollDx;
      const dy = (clientY - containerInteraction.startClientY) / scale + scrollDy;
      setContainerInteraction((prev) => {
        if (!prev) return null;
        if (prev.mode === 'drag') {
          if (prev.groupItems && prev.groupItems.length > 1) {
            const clamped = computeGroupDragDelta(prev.groupItems, dx, dy);
            return {
              ...prev,
              dx: clamped.dx,
              dy: clamped.dy,
              x: Math.max(0, prev.origX + clamped.dx),
              y: Math.max(0, prev.origY + clamped.dy),
            };
          }
          const nextX = Math.max(0, Math.round(prev.origX + dx));
          const nextY = Math.max(0, Math.round(prev.origY + dy));
          return {
            ...prev,
            x: nextX,
            y: nextY,
            dx: nextX - prev.origX,
            dy: nextY - prev.origY,
          };
        }
        const nextWidth = Math.max(140, Math.round(prev.origWidth + dx));
        return { ...prev, width: nextWidth };
      });
    };

    const tickAutoScroll = () => {
      const scrollEl = canvasScrollRef.current;
      if (scrollEl) {
        const rect = scrollEl.getBoundingClientRect();
        let scrolled = false;
        if (lastClientX > rect.right - 24) {
          const step = Math.min(24, Math.max(6, Math.round((lastClientX - (rect.right - 24)) * 0.35)));
          scrollEl.scrollLeft += step;
          scrolled = true;
        } else if (lastClientX < rect.left + 24 && scrollEl.scrollLeft > 0) {
          const step = Math.min(24, Math.max(6, Math.round((rect.left + 24 - lastClientX) * 0.35)));
          scrollEl.scrollLeft = Math.max(0, scrollEl.scrollLeft - step);
          scrolled = true;
        }
        if (lastClientY > rect.bottom - 24) {
          const step = Math.min(24, Math.max(6, Math.round((lastClientY - (rect.bottom - 24)) * 0.35)));
          scrollEl.scrollTop += step;
          scrolled = true;
        } else if (lastClientY < rect.top + 24 && scrollEl.scrollTop > 0) {
          const step = Math.min(24, Math.max(6, Math.round((rect.top + 24 - lastClientY) * 0.35)));
          scrollEl.scrollTop = Math.max(0, scrollEl.scrollTop - step);
          scrolled = true;
        }
        if (scrolled) {
          updateFromPointer(lastClientX, lastClientY);
        }
      }
      rafId = window.requestAnimationFrame(tickAutoScroll);
    };

    rafId = window.requestAnimationFrame(tickAutoScroll);

    const onPointerMove = (ev: PointerEvent) => {
      lastClientX = ev.clientX;
      lastClientY = ev.clientY;
      updateFromPointer(ev.clientX, ev.clientY);
    };
    const onPointerUp = () => {
      setContainerInteraction((current) => {
        if (current) {
          const hasMoved =
            current.mode === 'resize'
              ? current.width !== current.origWidth
              : current.dx !== 0 || current.dy !== 0;

          if (current.mode === 'drag' && current.groupItems && current.groupItems.length > 1) {
            if (hasMoved) {
              forceDiscreteUndoNextRef.current = true;
              const nowIso = new Date().toISOString();
              const containerOffsets = new Map<string, { x: number; y: number }>();
              const attachmentOffsets = new Map<string, { x: number; y: number }>();
              for (const item of current.groupItems) {
                const pos = {
                  x: Math.max(0, item.origX + current.dx),
                  y: Math.max(0, item.origY + current.dy),
                };
                if (item.kind === 'container') {
                  containerOffsets.set(item.id, pos);
                } else {
                  attachmentOffsets.set(item.id, pos);
                }
              }
              updateActivePage((pg) => ({
                ...pg,
                noteContainers:
                  containerOffsets.size > 0
                    ? (pg.noteContainers || []).map((c) => {
                        const nextPos = containerOffsets.get(c.id);
                        return nextPos
                          ? { ...c, x: nextPos.x, y: nextPos.y, updatedAt: nowIso }
                          : c;
                      })
                    : pg.noteContainers,
                attachments:
                  attachmentOffsets.size > 0
                    ? pg.attachments.map((att) => {
                        const nextPos = attachmentOffsets.get(att.id);
                        return nextPos ? { ...att, x: nextPos.x, y: nextPos.y } : att;
                      })
                    : pg.attachments,
              }));
            }
          } else if (current.kind === 'attachment') {
            if (hasMoved) {
              forceDiscreteUndoNextRef.current = true;
              updateActivePage((pg) => ({
                ...pg,
                attachments: pg.attachments.map((att) =>
                  att.id === current.containerId
                    ? { ...att, x: current.x, y: current.y, width: current.width }
                    : att
                ),
              }));
            }
          } else {
            if (hasMoved) {
              forceDiscreteUndoNextRef.current = true;
              const nowIso = new Date().toISOString();
              updateActivePage((pg) => ({
                ...pg,
                noteContainers: (pg.noteContainers || []).map((c) =>
                  c.id === current.containerId
                    ? { ...c, x: current.x, y: current.y, width: current.width, updatedAt: nowIso }
                    : c
                ),
              }));
            }
            setFocusedContainerId(current.containerId);
            activeEditorTargetRef.current = { type: 'container', id: current.containerId };
          }
        }
        return null;
      });
    };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [containerInteraction !== null, updateActivePage, zoomPageWidth, zoomPercent]);

  const syncSelectionToolbar = useCallback(() => {
    if (typeof window === 'undefined' || isActiveTabLocked) {
      setSelectionToolbarRect(null);
      return;
    }
    const activeEl = document.activeElement;
    if (
      activeEl instanceof HTMLElement &&
      activeEl.closest('[aria-label="Formatação rápida de texto selecionado"]')
    ) {
      return;
    }

    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
      setSelectionToolbarRect(null);
      return;
    }

    const range = sel.getRangeAt(0);
    const owner = findEditorForNode(range.commonAncestorContainer);
    if (!owner) {
      setSelectionToolbarRect(null);
      return;
    }

    if (!sel.toString().trim()) {
      setSelectionToolbarRect(null);
      return;
    }

    const rect = range.getBoundingClientRect();
    const fallbackRect = rect.width === 0 && rect.height === 0 ? range.getClientRects()[0] : rect;
    if (!fallbackRect || (fallbackRect.width === 0 && fallbackRect.height === 0)) {
      setSelectionToolbarRect(null);
      return;
    }

    savedRangeRef.current = range.cloneRange();
    activeEditorTargetRef.current =
      owner.type === 'container' ? { type: 'container', id: owner.id } : { type: 'main' };
    setSelectionToolbarRect({
      top: fallbackRect.top,
      left: fallbackRect.left,
      bottom: fallbackRect.bottom,
      width: fallbackRect.width,
    });
  }, [findEditorForNode, isActiveTabLocked]);

  useEffect(() => {
    if (!isLoaded || isActiveTabLocked) {
      setSelectionToolbarRect(null);
      return;
    }
    const onSelectionChange = () => {
      syncSelectionToolbar();
    };
    const onScrollOrResize = (e?: Event) => {
      if (
        e?.target instanceof Element &&
        e.target.closest('[aria-label="Formatação rápida de texto selecionado"]')
      ) {
        return;
      }
      setSelectionToolbarRect(null);
    };
    document.addEventListener('selectionchange', onSelectionChange);
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);
    return () => {
      document.removeEventListener('selectionchange', onSelectionChange);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [isActiveTabLocked, isLoaded, syncSelectionToolbar]);

  useEffect(() => {
    setSelectionToolbarRect(null);
    setFormatPainter(null);
    setSelectedContainerId(null);
  }, [activeNotebook?.id, activePage?.id, activeTab?.id]);

  const saveSelection = useCallback(() => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    const owner = findEditorForNode(range.commonAncestorContainer);
    if (owner) {
      savedRangeRef.current = range.cloneRange();
      activeEditorTargetRef.current =
        owner.type === 'container' ? { type: 'container', id: owner.id } : { type: 'main' };

      const canvasEl = canvasAreaRef.current;
      if (canvasEl) {
        const canvasRect = canvasEl.getBoundingClientRect();
        const { effectiveScale: scale, shiftX } = canvasViewportRef.current;
        let caretRect = range.getBoundingClientRect();
        if (caretRect.width === 0 && caretRect.height === 0 && caretRect.left === 0 && caretRect.top === 0) {
          const fallbackNode =
            range.startContainer instanceof HTMLElement
              ? range.startContainer
              : range.startContainer.parentElement;
          if (fallbackNode) {
            caretRect = fallbackNode.getBoundingClientRect();
          }
        }
        if (caretRect.left !== 0 || caretRect.top !== 0) {
          lastCanvasCursorPosRef.current = {
            x: Math.max(0, Math.round((caretRect.left - canvasRect.left) / scale + shiftX)),
            y: Math.max(0, Math.round((caretRect.top - canvasRect.top) / scale)),
          };
        }
      }
    }
  }, [findEditorForNode]);

  const restoreSelection = useCallback((): HTMLDivElement | null => {
    const targetEl = getActiveEditorEl();
    if (!targetEl) return null;
    targetEl.focus();
    const sel = window.getSelection();
    if (sel && savedRangeRef.current && targetEl.contains(savedRangeRef.current.commonAncestorContainer)) {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
    }
    return targetEl;
  }, [getActiveEditorEl]);

  const syncDomElementToState = useCallback(
    (el: HTMLDivElement | null) => {
      if (!el) return;
      if (el === editorRef.current) {
        const cleanHtml = sanitizeRichNoteHtml(el.innerHTML);
        updateActivePage((pg) =>
          (pg.htmlContent || '') === cleanHtml ? pg : { ...pg, htmlContent: cleanHtml }
        );
        return;
      }
      for (const [id, boxEl] of Object.entries(containerElsRef.current)) {
        if (boxEl === el) {
          const cleanHtml = sanitizeRichNoteHtml(el.innerHTML);
          const nowIso = new Date().toISOString();
          updateActivePage((pg) => {
            const existing = (pg.noteContainers || []).find((c) => c.id === id);
            if (!existing || (existing.htmlContent || '') === cleanHtml) return pg;
            return {
              ...pg,
              noteContainers: (pg.noteContainers || []).map((c) =>
                c.id === id ? { ...c, htmlContent: cleanHtml, updatedAt: nowIso } : c
              ),
            };
          });
          return;
        }
      }
    },
    [updateActivePage]
  );

  const syncEditorToState = useCallback(() => {
    syncDomElementToState(getActiveEditorEl());
  }, [getActiveEditorEl, syncDomElementToState]);

  // Track page-level undo/redo history across text, formatting, containers, images, attachments, and checklist
  useEffect(() => {
    if (!isLoaded || !activePage) {
      if (!isLoaded) {
        lastRecordedPageHistoryRef.current = null;
      }
      return;
    }

    const nextSnap = clonePageUndoSnapshot(activePage);
    const prevRecord = lastRecordedPageHistoryRef.current;

    if (!prevRecord || prevRecord.pageId !== activePage.id) {
      isApplyingUndoRedoRef.current = false;
      forceDiscreteUndoNextRef.current = false;
      lastRecordedPageHistoryRef.current = {
        pageId: activePage.id,
        snapshot: nextSnap,
        kind: 'discrete',
        timestamp: Date.now(),
      };
      return;
    }

    if (isApplyingUndoRedoRef.current) {
      isApplyingUndoRedoRef.current = false;
      forceDiscreteUndoNextRef.current = false;
      lastRecordedPageHistoryRef.current = {
        pageId: activePage.id,
        snapshot: nextSnap,
        kind: 'discrete',
        timestamp: Date.now(),
      };
      return;
    }

    const nowTs = Date.now();
    const forceDiscrete = forceDiscreteUndoNextRef.current;
    forceDiscreteUndoNextRef.current = false;

    const currentBucket = pageUndoBucketsRef.current[activePage.id] || {
      past: [],
      future: [],
    };
    const transition = recordPageHistoryTransition({
      bucket: currentBucket,
      previousSnapshot: prevRecord.snapshot,
      nextSnapshot: nextSnap,
      previousKind: prevRecord.kind,
      previousTimestamp: prevRecord.timestamp,
      nowTimestamp: nowTs,
      forceDiscrete,
    });

    if (transition.didRecord) {
      pageUndoBucketsRef.current[activePage.id] = transition.bucket;
      lastRecordedPageHistoryRef.current = {
        pageId: activePage.id,
        snapshot: nextSnap,
        kind: transition.recordedKind,
        timestamp: transition.recordedTimestamp,
      };
    }
  }, [
    isLoaded,
    activePage,
    activePage?.id,
    activePage?.title,
    activePage?.htmlContent,
    activePage?.noteContainers,
    activePage?.attachments,
    activePage?.checklist,
  ]);

  const applyUndoRedoSnapshot = useCallback(
    (restored: PageUndoSnapshot, mode: 'undo' | 'redo') => {
      isApplyingUndoRedoRef.current = true;
      forceDiscreteUndoNextRef.current = false;
      updateActivePage((pg) => ({
        ...pg,
        title: restored.title,
        htmlContent: restored.htmlContent,
        noteContainers:
          restored.noteContainers.length > 0
            ? restored.noteContainers.map((c) => ({ ...c }))
            : undefined,
        attachments: restored.attachments.map((a) => ({ ...a })),
        checklist: restored.checklist.map((c) => ({ ...c })),
      }));

      setSelectionToolbarRect(null);
      setNoteContextMenu(null);
      setSelectedAttachmentIds((prev) =>
        prev.filter((id) => restored.attachments.some((a) => a.id === id))
      );
      setSelectedContainerIds((prev) =>
        prev.filter((id) => restored.noteContainers.some((c) => c.id === id))
      );
      setFocusedContainerId((prev) => {
        if (prev && restored.noteContainers.some((c) => c.id === prev)) return prev;
        const currentTarget = activeEditorTargetRef.current;
        if (
          currentTarget.type === 'container' &&
          !restored.noteContainers.some((c) => c.id === currentTarget.id)
        ) {
          activeEditorTargetRef.current = { type: 'main' };
        }
        return null;
      });

      externalSyncCounterRef.current += 1;
      setEditorSyncKey(`${mode}-${externalSyncCounterRef.current}`);
    },
    [updateActivePage]
  );

  const performPageUndo = useCallback((): boolean => {
    if (!isLoaded || !activePage || isActiveTabLocked) return false;
    const bucket = pageUndoBucketsRef.current[activePage.id] || { past: [], future: [] };
    const currentSnap = clonePageUndoSnapshot(activePage);
    const { nextBucket, restored } = stepPageUndo(bucket, currentSnap);
    if (!restored) return false;
    pageUndoBucketsRef.current[activePage.id] = nextBucket;
    applyUndoRedoSnapshot(restored, 'undo');
    return true;
  }, [activePage, applyUndoRedoSnapshot, isActiveTabLocked, isLoaded]);

  const performPageRedo = useCallback((): boolean => {
    if (!isLoaded || !activePage || isActiveTabLocked) return false;
    const bucket = pageUndoBucketsRef.current[activePage.id] || { past: [], future: [] };
    const currentSnap = clonePageUndoSnapshot(activePage);
    const { nextBucket, restored } = stepPageRedo(bucket, currentSnap);
    if (!restored) return false;
    pageUndoBucketsRef.current[activePage.id] = nextBucket;
    applyUndoRedoSnapshot(restored, 'redo');
    return true;
  }, [activePage, applyUndoRedoSnapshot, isActiveTabLocked, isLoaded]);

  // Global Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z handler for the active BasisNote page
  useEffect(() => {
    if (!isActive || !isLoaded || !activePage || isActiveTabLocked || activeRibbon === 'arquivo') return;

    const handleGlobalUndoRedoKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const lowerKey = e.key.toLowerCase();
      const isUndo = lowerKey === 'z' && !e.shiftKey;
      const isRedo = lowerKey === 'y' || (lowerKey === 'z' && e.shiftKey);
      if (!isUndo && !isRedo) return;

      if (
        sectionDialog ||
        pageDialog ||
        isTrashModalOpen ||
        isPaperSizeModalOpen ||
        isQuickStickyOpen ||
        isCustomizeTagsOpen ||
        isImmersiveReaderOpen ||
        showPageDetails ||
        isGlobalSearchOpen
      ) {
        return;
      }

      const activeEl = document.activeElement as HTMLElement | null;
      if (activeEl) {
        if (activeEl.closest('[role="dialog"], [role="menu"]')) {
          return;
        }
        const tag = activeEl.tagName.toLowerCase();
        if (tag === 'textarea') {
          return;
        }
        if (tag === 'input' && activeEl !== pageTitleInputRef.current) {
          const inputType = ((activeEl as HTMLInputElement).type || 'text').toLowerCase();
          if (
            ['text', 'search', 'url', 'email', 'password', 'number', 'tel'].includes(inputType)
          ) {
            return;
          }
        }
      }

      e.preventDefault();
      e.stopPropagation();
      if (isUndo) {
        performPageUndo();
      } else {
        performPageRedo();
      }
    };

    window.addEventListener('keydown', handleGlobalUndoRedoKeyDown, true);
    return () => window.removeEventListener('keydown', handleGlobalUndoRedoKeyDown, true);
  }, [
    activePage,
    activeRibbon,
    isActive,
    isActiveTabLocked,
    isCustomizeTagsOpen,
    isGlobalSearchOpen,
    isImmersiveReaderOpen,
    isLoaded,
    isPaperSizeModalOpen,
    isQuickStickyOpen,
    isTrashModalOpen,
    pageDialog,
    performPageRedo,
    performPageUndo,
    sectionDialog,
    showPageDetails,
  ]);

  const captureCurrentSelectionFormat = useCallback((): CopiedTextFormat => {
    const emptyFormat: CopiedTextFormat = {
      bold: false,
      italic: false,
      underline: false,
      strikeThrough: false,
      fontFamily: '',
      fontSize: '',
      color: '',
      backgroundColor: '',
    };
    const targetEl = restoreSelection() || getActiveEditorEl();
    if (!targetEl) return emptyFormat;
    return captureFormatFromEditor(targetEl) || emptyFormat;
  }, [getActiveEditorEl, restoreSelection]);

  const handleActivateFormatPainter = useCallback(
    (locked: boolean) => {
      if (isActiveTabLocked) return;
      const current = formatPainterRef.current;
      if (locked) {
        if (current) {
          setFormatPainter({ mode: 'locked', format: current.format });
          return;
        }
        const captured = captureCurrentSelectionFormat();
        setFormatPainter({ mode: 'locked', format: captured });
        return;
      }
      if (current) {
        setFormatPainter(null);
        return;
      }
      const captured = captureCurrentSelectionFormat();
      setFormatPainter({ mode: 'single', format: captured });
    },
    [captureCurrentSelectionFormat, isActiveTabLocked]
  );

  const handleCopyFormatShortcut = useCallback(() => {
    if (isActiveTabLocked) return;
    const captured = captureCurrentSelectionFormat();
    setFormatPainter({ mode: 'single', format: captured });
  }, [captureCurrentSelectionFormat, isActiveTabLocked]);

  const handleApplyFormatPainterIfActive = useCallback(
    (explicitTargetEl?: HTMLDivElement | null): boolean => {
      const fp = formatPainterRef.current;
      if (!fp || isActiveTabLocked) return false;
      const sel = window.getSelection();
      const selOwner =
        sel && sel.rangeCount > 0 ? findEditorForNode(sel.getRangeAt(0).commonAncestorContainer) : null;
      const targetEl = explicitTargetEl || selOwner?.el || getActiveEditorEl();
      if (!targetEl) return false;
      const applied = applyFormatToEditorSelection(targetEl, fp.format);
      if (!applied) return false;
      forceDiscreteUndoNextRef.current = true;
      saveSelection();
      syncDomElementToState(targetEl);
      if (fp.mode === 'single') {
        setFormatPainter(null);
      }
      return true;
    },
    [findEditorForNode, getActiveEditorEl, isActiveTabLocked, saveSelection, syncDomElementToState]
  );

  const handleExecCommand = useCallback(
    (command: string, value?: string) => {
      if (command === 'undo') {
        performPageUndo();
        return;
      }
      if (command === 'redo') {
        performPageRedo();
        return;
      }
      forceDiscreteUndoNextRef.current = true;
      const targetEl = restoreSelection();
      try {
        document.execCommand('styleWithCSS', false, 'true');
      } catch {
        // Ignore if unsupported
      }
      try {
        if (command === 'foreColor' && (value === 'inherit' || value === 'automatic')) {
          document.execCommand('foreColor', false, 'inherit');
          const sel = window.getSelection();
          if (sel && sel.rangeCount > 0 && targetEl) {
            const range = sel.getRangeAt(0);
            const coloredEls = Array.from(
              targetEl.querySelectorAll('font[color], span[style*="color"]')
            ) as HTMLElement[];
            for (const el of coloredEls) {
              try {
                if (range.intersectsNode(el) && !el.closest('[data-note-tag], .nb-note-tag')) {
                  el.removeAttribute('color');
                  el.style.color = '';
                }
              } catch {
                // Ignore detached node
              }
            }
          }
        } else if (command === 'hiliteColor' && value === 'transparent') {
          document.execCommand('hiliteColor', false, 'transparent');
          const sel = window.getSelection();
          if (sel && sel.rangeCount > 0 && targetEl) {
            const range = sel.getRangeAt(0);
            const bgEls = Array.from(
              targetEl.querySelectorAll('span[style*="background"], font[style*="background"]')
            ) as HTMLElement[];
            for (const el of bgEls) {
              try {
                if (range.intersectsNode(el) && !el.closest('[data-note-tag], .nb-note-tag')) {
                  el.style.backgroundColor = '';
                  el.style.background = '';
                }
              } catch {
                // Ignore detached node
              }
            }
          }
        } else if (command === 'fontSize' && value && /^\d+(?:\.\d+)?pt$/i.test(value.trim())) {
          const ptValue = value.trim();
          const sel = window.getSelection();
          if (sel && sel.rangeCount > 0 && targetEl) {
            const range = sel.getRangeAt(0);
            if (range.collapsed) {
              const span = document.createElement('span');
              span.style.fontSize = ptValue;
              const zwsp = document.createTextNode('\u200B');
              span.appendChild(zwsp);
              range.insertNode(span);
              const nextRange = document.createRange();
              nextRange.setStart(zwsp, 1);
              nextRange.collapse(true);
              sel.removeAllRanges();
              sel.addRange(nextRange);
            } else {
              try {
                document.execCommand('styleWithCSS', false, 'false');
              } catch {
                // Ignore
              }
              document.execCommand('fontSize', false, '7');
              const sentinelFonts = Array.from(targetEl.querySelectorAll('font[size="7"]'));
              let lastSpan: HTMLSpanElement | null = null;
              for (const fontEl of sentinelFonts) {
                const span = document.createElement('span');
                span.style.fontSize = ptValue;
                while (fontEl.firstChild) {
                  span.appendChild(fontEl.firstChild);
                }
                fontEl.replaceWith(span);
                lastSpan = span;
              }
              if (lastSpan) {
                const nextRange = document.createRange();
                nextRange.selectNodeContents(lastSpan);
                sel.removeAllRanges();
                sel.addRange(nextRange);
              }
              try {
                document.execCommand('styleWithCSS', false, 'true');
              } catch {
                // Ignore
              }
            }
          }
        } else {
          document.execCommand(command, false, value);
        }
      } catch {
        // Fallback ignore unsupported command
      }
      saveSelection();
      syncDomElementToState(targetEl);
    },
    [performPageRedo, performPageUndo, restoreSelection, saveSelection, syncDomElementToState]
  );

  const handleApplyBulletStyle = useCallback(
    (styleId: BulletStyleId) => {
      forceDiscreteUndoNextRef.current = true;
      const targetEl = restoreSelection();
      if (!targetEl) return;

      const findClosestList = (tag: 'UL' | 'OL'): HTMLElement | null => {
        const sel = window.getSelection();
        if (!sel || sel.rangeCount === 0) return null;
        const range = sel.getRangeAt(0);
        for (const startNode of [range.startContainer, range.endContainer, sel.focusNode]) {
          let node: Node | null = startNode;
          while (node && node !== targetEl) {
            if (node instanceof HTMLElement && node.tagName === tag) {
              return node;
            }
            node = node.parentElement;
          }
        }
        const ancestorEl =
          range.commonAncestorContainer instanceof HTMLElement
            ? range.commonAncestorContainer
            : range.commonAncestorContainer.parentElement;
        if (ancestorEl && targetEl.contains(ancestorEl)) {
          const lists = Array.from(ancestorEl.querySelectorAll(tag));
          for (const candidate of lists) {
            if (candidate instanceof HTMLElement && range.intersectsNode(candidate)) {
              return candidate;
            }
          }
        }
        return null;
      };

      try {
        if (styleId === 'none') {
          if (findClosestList('UL')) {
            document.execCommand('insertUnorderedList');
          } else if (findClosestList('OL')) {
            document.execCommand('insertOrderedList');
          }
        } else {
          let ul = findClosestList('UL');
          if (!ul) {
            document.execCommand('insertUnorderedList');
            ul = findClosestList('UL');
          }
          if (ul) {
            ul.setAttribute('data-nb-bullet', styleId);
            ul.style.listStyleType = '';
          }
        }
      } catch {
        // Ignore unsupported command
      }

      saveSelection();
      syncDomElementToState(targetEl);
    },
    [restoreSelection, saveSelection, syncDomElementToState]
  );

  const handleApplyNumberingStyle = useCallback(
    (styleId: NumberingStyleId, startAt?: number) => {
      forceDiscreteUndoNextRef.current = true;
      const targetEl = restoreSelection();
      if (!targetEl) return;

      const findClosestList = (tag: 'UL' | 'OL'): HTMLElement | null => {
        const sel = window.getSelection();
        if (!sel || sel.rangeCount === 0) return null;
        const range = sel.getRangeAt(0);
        for (const startNode of [range.startContainer, range.endContainer, sel.focusNode]) {
          let node: Node | null = startNode;
          while (node && node !== targetEl) {
            if (node instanceof HTMLElement && node.tagName === tag) {
              return node;
            }
            node = node.parentElement;
          }
        }
        const ancestorEl =
          range.commonAncestorContainer instanceof HTMLElement
            ? range.commonAncestorContainer
            : range.commonAncestorContainer.parentElement;
        if (ancestorEl && targetEl.contains(ancestorEl)) {
          const lists = Array.from(ancestorEl.querySelectorAll(tag));
          for (const candidate of lists) {
            if (candidate instanceof HTMLElement && range.intersectsNode(candidate)) {
              return candidate;
            }
          }
        }
        return null;
      };

      try {
        if (styleId === 'none') {
          if (findClosestList('OL')) {
            document.execCommand('insertOrderedList');
          } else if (findClosestList('UL')) {
            document.execCommand('insertUnorderedList');
          }
        } else {
          let ol = findClosestList('OL');
          if (!ol) {
            document.execCommand('insertOrderedList');
            ol = findClosestList('OL');
          }
          if (ol) {
            ol.setAttribute('data-nb-numbering', styleId);
            ol.style.listStyleType = '';
            if (typeof startAt === 'number' && Number.isFinite(startAt) && startAt > 1) {
              ol.setAttribute('start', String(Math.floor(startAt)));
            } else {
              ol.removeAttribute('start');
            }
          }
        }
      } catch {
        // Ignore unsupported command
      }

      saveSelection();
      syncDomElementToState(targetEl);
    },
    [restoreSelection, saveSelection, syncDomElementToState]
  );

  const handleInsertHtml = useCallback(
    (html: string) => {
      forceDiscreteUndoNextRef.current = true;
      const safe = sanitizeRichNoteHtml(html);
      const hasMain = hasHtmlRenderableContent(activePage?.htmlContent || '');
      const hasContainers = Boolean(activePage?.noteContainers && activePage.noteContainers.length > 0);

      // If the page is completely blank and no container is active yet, create a container automatically
      if (
        !hasMain &&
        !hasContainers &&
        activeEditorTargetRef.current.type !== 'container'
      ) {
        const nowIso = new Date().toISOString();
        const newId = generateNotebookId('nc');
        const newBox: NoteContainer = {
          id: newId,
          x: 24,
          y: 16,
          width: 460,
          htmlContent: safe,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        updateActivePage((pg) => ({
          ...pg,
          noteContainers: [newBox],
        }));
        externalSyncCounterRef.current += 1;
        setEditorSyncKey(`insnc-${externalSyncCounterRef.current}`);
        setPendingFocusContainerId(newId);
        return;
      }

      const targetEl = restoreSelection();
      try {
        document.execCommand('insertHTML', false, safe);
      } catch {
        if (targetEl) {
          targetEl.innerHTML += safe;
        }
      }
      saveSelection();
      syncDomElementToState(targetEl);
    },
    [
      activePage?.htmlContent,
      activePage?.noteContainers,
      hasHtmlRenderableContent,
      restoreSelection,
      saveSelection,
      syncDomElementToState,
      updateActivePage,
    ]
  );

  const handleApplyStyleTag = useCallback(
    (styleId: NoteStyleId) => {
      forceDiscreteUndoNextRef.current = true;
      const editor = restoreSelection();
      const getCurrentBlock = (): HTMLElement | null => {
        if (!editor) return null;
        const sel = window.getSelection();
        if (!sel || sel.rangeCount === 0) return null;
        let node: Node | null = sel.getRangeAt(0).startContainer;
        if (node.nodeType === Node.TEXT_NODE) {
          node = node.parentElement;
        }
        while (node && node instanceof HTMLElement && node !== editor) {
          const tag = node.tagName.toLowerCase();
          if (['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'pre', 'p', 'div'].includes(tag)) {
            return node;
          }
          node = node.parentElement;
        }
        return null;
      };

      const clearCustomStyleClasses = (el: HTMLElement | null) => {
        if (!el) return;
        el.classList.remove('nb-style-page-title', 'nb-style-citation', 'nb-style-quote-italic');
      };

      try {
        if (styleId === 'clear') {
          document.execCommand('removeFormat', false);
          document.execCommand('formatBlock', false, '<p>');
          clearCustomStyleClasses(getCurrentBlock());
        } else if (styleId === 'page_title') {
          document.execCommand('formatBlock', false, '<h1>');
          const block = getCurrentBlock();
          if (block) {
            clearCustomStyleClasses(block);
            block.classList.add('nb-style-page-title');
          }
        } else if (styleId === 'citation') {
          document.execCommand('formatBlock', false, '<blockquote>');
          const block = getCurrentBlock();
          if (block) {
            clearCustomStyleClasses(block);
            block.classList.add('nb-style-citation');
          }
        } else if (styleId === 'quote_italic') {
          document.execCommand('formatBlock', false, '<blockquote>');
          const block = getCurrentBlock();
          if (block) {
            clearCustomStyleClasses(block);
            block.classList.add('nb-style-quote-italic');
          }
        } else {
          document.execCommand('formatBlock', false, `<${styleId}>`);
          clearCustomStyleClasses(getCurrentBlock());
        }
      } catch {
        // Ignore unsupported execCommand calls
      }
      saveSelection();
      syncDomElementToState(editor);
    },
    [restoreSelection, saveSelection, syncDomElementToState]
  );

  const handleInsertInlineTask = useCallback(() => {
    const id = generateNotebookId('chk');
    handleInsertHtml(
      `<div><label class="nb-inline-task"><input type="checkbox" data-inline-chk="${id}" /><span>&nbsp;Tarefa...</span></label></div>`
    );
  }, [handleInsertHtml]);

  const handleWrapOrInsertTask = useCallback(() => {
    restoreSelection();
    const sel = window.getSelection();
    const selectedText = sel && !sel.isCollapsed ? sel.toString().trim() : '';
    const id = generateNotebookId('chk');
    if (selectedText) {
      handleInsertHtml(
        `<label class="nb-inline-task"><input type="checkbox" data-inline-chk="${id}" /><span>&nbsp;${escapeHtmlText(selectedText)}</span></label>&nbsp;`
      );
    } else {
      handleInsertInlineTask();
    }
    setSelectionToolbarRect(null);
  }, [handleInsertHtml, handleInsertInlineTask, restoreSelection]);

  const handleDeleteSelectedEditorText = useCallback(() => {
    forceDiscreteUndoNextRef.current = true;
    const targetEl = restoreSelection();
    try {
      document.execCommand('delete', false);
    } catch {
      // Ignore
    }
    saveSelection();
    syncDomElementToState(targetEl);
    setSelectionToolbarRect(null);
  }, [restoreSelection, saveSelection, syncDomElementToState]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(TAG_PREFS_STORAGE_KEY, JSON.stringify(tagPrefs));
    } catch {
      // Ignore storage quota errors
    }
  }, [tagPrefs]);

  const handleApplyNoteTag = useCallback(
    (tag: NotebookTagDefinition | CustomNotebookTag) => {
      restoreSelection();
      const sel = window.getSelection();
      const selectedText = sel && !sel.isCollapsed ? sel.toString().trim() : '';
      const safeId = escapeHtmlText(tag.id);
      const safeBg = escapeHtmlText(tag.badgeBg);
      const safeFg = escapeHtmlText(tag.badgeFg);
      const safeLabel = escapeHtmlText(tag.label);
      const safeSymbol = escapeHtmlText(tag.symbol);

      if (tag.mode === 'highlight') {
        if (selectedText) {
          handleInsertHtml(
            `<span class="nb-note-tag" data-note-tag="${safeId}" style="background-color:${safeBg};color:${safeFg};padding:0 3px;border-radius:3px;">${escapeHtmlText(
              selectedText
            )}</span>`
          );
        } else {
          handleInsertHtml(
            `<span class="nb-note-tag" data-note-tag="${safeId}" style="background-color:${safeBg};color:${safeFg};padding:0 4px;border-radius:3px;">${safeLabel}</span>&nbsp;`
          );
        }
        return;
      }

      if (tag.mode === 'task') {
        const chkId = generateNotebookId('chk');
        if (tag.id === 'tarefas_pendentes') {
          handleInsertHtml(
            `<label class="nb-inline-task" data-note-tag="${safeId}"><input type="checkbox" data-inline-chk="${chkId}" /><span>&nbsp;${
              selectedText ? escapeHtmlText(selectedText) : 'Tarefa...'
            }</span></label>&nbsp;`
          );
        } else {
          handleInsertHtml(
            `<label class="nb-inline-task" data-note-tag="${safeId}"><input type="checkbox" data-inline-chk="${chkId}" /><span>&nbsp;<span class="nb-note-tag" data-note-tag="${safeId}" style="background-color:${safeBg};color:${safeFg};" contenteditable="false">${safeSymbol} ${safeLabel}</span>${
              selectedText ? ` ${escapeHtmlText(selectedText)}` : ''
            }</span></label>&nbsp;`
          );
        }
        return;
      }

      handleInsertHtml(
        `<span class="nb-note-tag" data-note-tag="${safeId}" style="background-color:${safeBg};color:${safeFg};" contenteditable="false">${safeSymbol} ${safeLabel}</span>&nbsp;${
          selectedText ? escapeHtmlText(selectedText) : ''
        }`
      );
    },
    [handleInsertHtml, restoreSelection]
  );

  const handleRemoveNoteTag = useCallback(() => {
    forceDiscreteUndoNextRef.current = true;
    const editor = restoreSelection();
    if (!editor) return;
    const sel = window.getSelection();
    let changed = false;

    const unwrapTaskElement = (taskEl: HTMLElement) => {
      const innerBadges = Array.from(taskEl.querySelectorAll('.nb-note-tag'));
      innerBadges.forEach((b) => b.remove());
      const remainingText = (taskEl.textContent || '').replace(/\u00A0/g, ' ').trim();
      if (remainingText) {
        taskEl.replaceWith(document.createTextNode(`${remainingText} `));
      } else {
        taskEl.remove();
      }
      changed = true;
    };

    const unwrapTagElement = (tagEl: HTMLElement) => {
      if (tagEl.getAttribute('contenteditable') === 'false') {
        tagEl.remove();
      } else {
        const text = tagEl.textContent || '';
        tagEl.replaceWith(document.createTextNode(text));
      }
      changed = true;
    };

    if (sel && sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      const startEl =
        range.startContainer.nodeType === Node.ELEMENT_NODE
          ? (range.startContainer as HTMLElement)
          : range.startContainer.parentElement;

      const ancestorTask = startEl?.closest('.nb-inline-task') as HTMLElement | null;
      if (ancestorTask && editor.contains(ancestorTask)) {
        unwrapTaskElement(ancestorTask);
      } else {
        const ancestorTag = startEl?.closest('[data-note-tag], .nb-note-tag') as HTMLElement | null;
        if (ancestorTag && editor.contains(ancestorTag)) {
          unwrapTagElement(ancestorTag);
        }
      }

      if (!sel.isCollapsed) {
        const tasksInEditor = Array.from(
          editor.querySelectorAll('.nb-inline-task')
        ) as HTMLElement[];
        for (const taskEl of tasksInEditor) {
          try {
            if (range.intersectsNode(taskEl) && editor.contains(taskEl)) {
              unwrapTaskElement(taskEl);
            }
          } catch {
            // Ignore detached nodes
          }
        }
        const tagsInEditor = Array.from(
          editor.querySelectorAll('[data-note-tag], .nb-note-tag')
        ) as HTMLElement[];
        for (const tagEl of tagsInEditor) {
          try {
            if (range.intersectsNode(tagEl) && editor.contains(tagEl)) {
              unwrapTagElement(tagEl);
            }
          } catch {
            // Ignore detached nodes
          }
        }
        try {
          document.execCommand('hiliteColor', false, 'transparent');
          changed = true;
        } catch {
          // Ignore unsupported command
        }
      }
    }

    if (changed) {
      saveSelection();
      syncDomElementToState(editor);
    }
  }, [restoreSelection, saveSelection, syncDomElementToState]);

  const resolveCanvasCursorPosition = useCallback(
    (preferredWidth: number): { x: number; y: number; width: number; existingEmptyContainerId?: string } => {
      const canvasEl = canvasAreaRef.current;
      const { effectiveScale: scale, shiftX } = canvasViewportRef.current;
      const clampedWidth = Math.max(140, Math.round(preferredWidth));

      // Check if an active empty noteContainer is currently focused at the clicked cursor spot
      const target = activeEditorTargetRef.current;
      if (target.type === 'container' && activePage?.noteContainers) {
        const box = activePage.noteContainers.find((c) => c.id === target.id);
        if (box) {
          const domEl = containerElsRef.current[box.id];
          const isEmpty = !hasHtmlRenderableContent(domEl ? domEl.innerHTML : box.htmlContent);
          if (isEmpty) {
            return {
              x: Math.max(0, box.x),
              y: Math.max(0, box.y),
              width: clampedWidth,
              existingEmptyContainerId: box.id,
            };
          }
        }
      }

      // Next: check active selection or savedRange caret coordinates relative to canvas
      if (canvasEl) {
        const sel = window.getSelection();
        const activeRange =
          sel && sel.rangeCount > 0 && findEditorForNode(sel.getRangeAt(0).commonAncestorContainer)
            ? sel.getRangeAt(0)
            : savedRangeRef.current &&
                findEditorForNode(savedRangeRef.current.commonAncestorContainer)
              ? savedRangeRef.current
              : null;
        if (activeRange) {
          const canvasRect = canvasEl.getBoundingClientRect();
          let caretRect = activeRange.getBoundingClientRect();
          if (
            caretRect.width === 0 &&
            caretRect.height === 0 &&
            caretRect.left === 0 &&
            caretRect.top === 0
          ) {
            const node =
              activeRange.startContainer instanceof HTMLElement
                ? activeRange.startContainer
                : activeRange.startContainer.parentElement;
            if (node) caretRect = node.getBoundingClientRect();
          }
          if (caretRect.left !== 0 || caretRect.top !== 0) {
            const rawX = Math.max(0, Math.round((caretRect.left - canvasRect.left) / scale + shiftX));
            const rawY = Math.max(0, Math.round((caretRect.top - canvasRect.top) / scale));
            return {
              x: rawX,
              y: rawY,
              width: clampedWidth,
            };
          }
        }
      }

      // Next: use last recorded canvas click/cursor position (survives OS file-picker blur)
      if (lastCanvasCursorPosRef.current) {
        return {
          x: Math.max(0, lastCanvasCursorPosRef.current.x),
          y: Math.max(0, lastCanvasCursorPosRef.current.y),
          width: clampedWidth,
        };
      }

      // Fallback: place neatly near top-left or below existing flow text
      const mainHeight =
        editorRef.current && hasHtmlRenderableContent(activePage?.htmlContent || '')
          ? editorRef.current.offsetHeight + 16
          : 20;
      return {
        x: 24,
        y: Math.max(20, Math.round(mainHeight)),
        width: clampedWidth,
      };
    },
    [
      activePage?.htmlContent,
      activePage?.noteContainers,
      findEditorForNode,
      hasHtmlRenderableContent,
    ]
  );

  const insertMovableImageAtCursor = useCallback(
    (src: string, alt: string) => {
      forceDiscreteUndoNextRef.current = true;
      const safeHtml = sanitizeRichNoteHtml(
        `<p><img src="${src}" alt="${escapeHtmlText(alt)}" /></p>`
      );
      const pos = resolveCanvasCursorPosition(340);
      const nowIso = new Date().toISOString();
      const newId = generateNotebookId('nc');
      const imageBox: NoteContainer = {
        id: newId,
        x: pos.x,
        y: pos.y,
        width: pos.width,
        htmlContent: safeHtml,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      updateActivePage((pg) => {
        const existing = pg.noteContainers || [];
        const filtered = pos.existingEmptyContainerId
          ? existing.filter((c) => c.id !== pos.existingEmptyContainerId)
          : existing;
        return {
          ...pg,
          noteContainers: [...filtered, imageBox],
        };
      });

      externalSyncCounterRef.current += 1;
      setEditorSyncKey(`img-${externalSyncCounterRef.current}`);
      setSelectedAttachmentId(null);
      setFocusedContainerId(newId);
      activeEditorTargetRef.current = { type: 'container', id: newId };
      lastCanvasCursorPosRef.current = { x: pos.x, y: pos.y + 40 };
    },
    [resolveCanvasCursorPosition, updateActivePage]
  );

  const handleInsertImageFile = useCallback(
    async (file: File) => {
      try {
        const dataUrl = await compressImageFileToDataUrl(file);
        insertMovableImageAtCursor(dataUrl, file.name);
        onNotify?.('success', 'Imagem inserida na página', file.name);
      } catch (err) {
        onNotify?.(
          'error',
          'Erro ao inserir imagem',
          err instanceof Error ? err.message : undefined
        );
      }
    },
    [insertMovableImageAtCursor, onNotify]
  );

  const handleInsertImageUrl = useCallback(
    (url: string) => {
      insertMovableImageAtCursor(escapeHtmlText(url), 'Imagem');
      onNotify?.('success', 'Imagem inserida na página');
    },
    [insertMovableImageAtCursor, onNotify]
  );

  const handleImportSpreadsheet = useCallback(
    async (file: File) => {
      try {
        const tableHtml = await parseSpreadsheetFileToHtmlTable(file);
        handleInsertHtml(tableHtml);
        onNotify?.('success', 'Planilha inserida como tabela', file.name);
      } catch (err) {
        onNotify?.(
          'error',
          'Não foi possível importar a planilha',
          err instanceof Error ? err.message : undefined
        );
      }
    },
    [handleInsertHtml, onNotify]
  );

  const handleAttachFile = useCallback(
    async (file: File) => {
      if (file.size > MAX_ATTACHMENT_BYTES) {
        onNotify?.(
          'warning',
          'Arquivo muito grande',
          `O limite por anexo é ${formatBytes(MAX_ATTACHMENT_BYTES)}.`
        );
        return;
      }
      try {
        const rawDataUrl = await readFileAsDataUrl(file);
        const dataUrl = coerceSafeAttachmentDataUrl(rawDataUrl);
        if (!dataUrl) {
          onNotify?.('error', 'Falha ao anexar arquivo');
          return;
        }
        const safeMimeType =
          dataUrl !== rawDataUrl
            ? 'application/octet-stream'
            : file.type || 'application/octet-stream';
        forceDiscreteUndoNextRef.current = true;
        const pos = resolveCanvasCursorPosition(148);
        const att: NotebookAttachment = {
          id: generateNotebookId('att'),
          name: file.name,
          size: file.size,
          mimeType: safeMimeType,
          dataUrl,
          addedAt: new Date().toISOString(),
          x: pos.x,
          y: pos.y,
          width: 148,
        };
        updateActivePage((pg) => {
          const nextContainers = pos.existingEmptyContainerId
            ? (pg.noteContainers || []).filter((c) => c.id !== pos.existingEmptyContainerId)
            : pg.noteContainers;
          return {
            ...pg,
            attachments: [...pg.attachments, att],
            noteContainers:
              nextContainers && nextContainers.length > 0 ? nextContainers : undefined,
          };
        });
        setFocusedContainerId(null);
        setSelectedAttachmentId(att.id);
        lastCanvasCursorPosRef.current = { x: pos.x + 160, y: pos.y };
        onNotify?.('success', 'Arquivo inserido na página', file.name);
      } catch {
        onNotify?.('error', 'Falha ao anexar arquivo');
      }
    },
    [onNotify, resolveCanvasCursorPosition, updateActivePage]
  );

  const handleInsertFilePrintout = useCallback(
    async (file: File) => {
      try {
        onNotify?.('info', 'Gerando cópia impressa...', file.name);
        const printout = await generateFilePrintout(file);
        const safePrintoutHtml = sanitizeRichNoteHtml(printout.htmlContent);
        forceDiscreteUndoNextRef.current = true;
        const pos = resolveCanvasCursorPosition(560);
        const nowIso = new Date().toISOString();

        let attachedFileItem: NotebookAttachment | null = null;
        if (file.size <= MAX_ATTACHMENT_BYTES) {
          const rawDataUrl = await readFileAsDataUrl(file);
          const dataUrl = coerceSafeAttachmentDataUrl(rawDataUrl);
          if (dataUrl) {
            attachedFileItem = {
              id: generateNotebookId('att'),
              name: file.name,
              size: file.size,
              mimeType:
                dataUrl !== rawDataUrl
                  ? 'application/octet-stream'
                  : file.type || 'application/octet-stream',
              dataUrl,
              addedAt: nowIso,
              x: pos.x,
              y: pos.y,
              width: 148,
            };
          }
        }

        const printoutId = generateNotebookId('nc');
        const printoutBox: NoteContainer = {
          id: printoutId,
          x: pos.x,
          y: attachedFileItem ? pos.y + 82 : pos.y,
          width: pos.width,
          htmlContent: safePrintoutHtml,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        updateActivePage((pg) => {
          const existing = pg.noteContainers || [];
          const filtered = pos.existingEmptyContainerId
            ? existing.filter((c) => c.id !== pos.existingEmptyContainerId)
            : existing;
          return {
            ...pg,
            attachments: attachedFileItem ? [...pg.attachments, attachedFileItem] : pg.attachments,
            noteContainers: [...filtered, printoutBox],
          };
        });

        externalSyncCounterRef.current += 1;
        setEditorSyncKey(`printout-${externalSyncCounterRef.current}`);
        setSelectedAttachmentId(null);
        setFocusedContainerId(printoutId);
        activeEditorTargetRef.current = { type: 'container', id: printoutId };
        lastCanvasCursorPosRef.current = { x: pos.x, y: printoutBox.y + 60 };
        onNotify?.(
          'success',
          'Cópia impressa inserida na página',
          `${file.name} (${printout.pageCount} ${printout.pageCount === 1 ? 'página' : 'páginas'})`
        );
      } catch (err) {
        onNotify?.(
          'error',
          'Não foi possível gerar a cópia impressa',
          err instanceof Error ? err.message : undefined
        );
      }
    },
    [onNotify, resolveCanvasCursorPosition, updateActivePage]
  );

  const handleApplyPageTemplate = useCallback(
    (tpl: NotebookPageTemplate) => {
      forceDiscreteUndoNextRef.current = true;
      updateActivePage((pg) => ({
        ...pg,
        title: pg.title.trim() ? pg.title : tpl.defaultTitle,
        htmlContent: pg.htmlContent.trim()
          ? `${pg.htmlContent}<hr />${tpl.html}`
          : tpl.html,
      }));
      externalSyncCounterRef.current += 1;
      setEditorSyncKey(`tpl-${externalSyncCounterRef.current}`);
      onNotify?.('success', 'Modelo aplicado', tpl.name);
    },
    [onNotify, updateActivePage]
  );

  // Handle paste inside editor (screenshots + copied canvas boxes + sanitized HTML)
  const handleEditorPaste = async (e: React.ClipboardEvent<HTMLDivElement>) => {
    if (handledPasteEventsRef.current.has(e.nativeEvent)) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    handledPasteEventsRef.current.add(e.nativeEvent);

    const target = activeEditorTargetRef.current;
    if (target.type === 'container') {
      const box = (activePage?.noteContainers || []).find((c) => c.id === target.id);
      if (box) {
        const isTargetEmpty = !hasHtmlRenderableContent(e.currentTarget.innerHTML);
        const copiedSameContainer = Boolean(
          canvasClipboardRef.current?.containers.some((c) => c.id === box.id)
        );
        if (
          (isTargetEmpty &&
            tryPasteCanvasClipboardFromData(e.clipboardData, { x: box.x, y: box.y }, box.id)) ||
          (!isTargetEmpty &&
            copiedSameContainer &&
            tryPasteCanvasClipboardFromData(e.clipboardData, undefined))
        ) {
          e.preventDefault();
          e.stopPropagation();
          e.nativeEvent.stopPropagation();
          return;
        }
      }
    }

    const items = Array.from(e.clipboardData?.items || []);
    const imageItem = items.find((it) => it.type.startsWith('image/'));
    if (imageItem) {
      e.preventDefault();
      e.stopPropagation();
      e.nativeEvent.stopPropagation();
      setCanvasClipboard(null);
      const file = imageItem.getAsFile();
      if (file) {
        await handleInsertImageFile(file);
      }
      return;
    }

    const pastedHtml = e.clipboardData?.getData('text/html');
    if (pastedHtml) {
      e.preventDefault();
      e.stopPropagation();
      e.nativeEvent.stopPropagation();
      setCanvasClipboard(null);
      const clean = sanitizeRichNoteHtml(pastedHtml);
      handleInsertHtml(clean);
      return;
    }

    if (e.clipboardData?.getData('text/plain')) {
      setCanvasClipboard(null);
    }
  };

  // Sync inline <input type="checkbox"> attribute changes inside editor HTML
  const handleEditorInputOrClick = (e: React.SyntheticEvent<HTMLDivElement>) => {
    const target = e.target;
    if (target instanceof HTMLInputElement && target.type === 'checkbox') {
      if (target.checked) {
        target.setAttribute('checked', 'checked');
      } else {
        target.removeAttribute('checked');
      }
    }
    syncDomElementToState(e.currentTarget);
  };

  const handleContainerBlur = (boxId: string, e: React.FocusEvent<HTMLDivElement>) => {
    saveSelection();
    syncDomElementToState(e.currentTarget);
    const nextEl = e.relatedTarget;
    if (
      nextEl instanceof HTMLElement &&
      (nextEl.closest(
        '[data-nb-keep-container="true"], [aria-label="Formatação rápida de texto selecionado"], [role="menu"], [role="dialog"]'
      ) ||
        nextEl === containerWrapperRefs.current[boxId])
    ) {
      return;
    }
    const isEmpty = !hasHtmlRenderableContent(e.currentTarget.innerHTML);
    if (isEmpty && !containerInteraction) {
      updateActivePage((pg) => {
        const nextBoxes = (pg.noteContainers || []).filter((c) => c.id !== boxId);
        return { ...pg, noteContainers: nextBoxes.length > 0 ? nextBoxes : undefined };
      });
      if (focusedContainerId === boxId) {
        setFocusedContainerId(null);
      }
      if (
        activeEditorTargetRef.current.type === 'container' &&
        activeEditorTargetRef.current.id === boxId
      ) {
        activeEditorTargetRef.current = { type: 'main' };
      }
    } else if (focusedContainerId === boxId) {
      setFocusedContainerId(null);
    }
  };

  const computeCanvasPointFromClient = useCallback(
    (clientX: number, clientY: number): { x: number; y: number } => {
      const canvasEl = canvasAreaRef.current;
      if (!canvasEl) return { x: 24, y: 20 };
      const rect = canvasEl.getBoundingClientRect();
      const { effectiveScale: scale, shiftX } = canvasViewportRef.current;
      return {
        x: Math.max(0, Math.round((clientX - rect.left) / scale + shiftX - 10)),
        y: Math.max(0, Math.round((clientY - rect.top) / scale - 20)),
      };
    },
    []
  );

  const spawnNoteContainerAt = useCallback(
    (x: number, y: number, htmlContent = '', width = 340): string => {
      forceDiscreteUndoNextRef.current = true;
      const cleanHtml = sanitizeRichNoteHtml(htmlContent);
      const nowIso = new Date().toISOString();
      const newId = generateNotebookId('nc');
      const newBox: NoteContainer = {
        id: newId,
        x: Math.max(0, Math.round(x)),
        y: Math.max(0, Math.round(y)),
        width: Math.max(140, Math.round(width)),
        htmlContent: cleanHtml,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      updateActivePage((pg) => {
        const nonEmpty = (pg.noteContainers || []).filter((c) => {
          const el = containerElsRef.current[c.id];
          return hasHtmlRenderableContent(el ? el.innerHTML : c.htmlContent);
        });
        return {
          ...pg,
          noteContainers: [...nonEmpty, newBox],
        };
      });
      if (cleanHtml) {
        externalSyncCounterRef.current += 1;
        setEditorSyncKey(`ctx-${externalSyncCounterRef.current}`);
      }
      setSelectionToolbarRect(null);
      setSelectedAttachmentIds([]);
      setSelectedContainerIds([]);
      activeEditorTargetRef.current = { type: 'container', id: newId };
      setFocusedContainerId(newId);
      setPendingFocusContainerId(newId);
      lastCanvasCursorPosRef.current = { x: newBox.x, y: newBox.y + 40 };
      return newId;
    },
    [hasHtmlRenderableContent, updateActivePage]
  );

  const resolveContextMenuEditorEl = useCallback(
    (ctx: NoteContextMenuCoords | null): HTMLDivElement | null => {
      if (!ctx) return null;
      if (ctx.targetType === 'main' || ctx.containerId === '__main__') {
        return editorRef.current;
      }
      if (ctx.targetType === 'canvas' || ctx.targetType === 'attachment') {
        return null;
      }
      return containerElsRef.current[ctx.containerId] || null;
    },
    []
  );

  const restoreSelectionIntoElement = useCallback((targetEl: HTMLDivElement) => {
    targetEl.focus();
    const sel = window.getSelection();
    if (
      sel &&
      savedRangeRef.current &&
      targetEl.contains(savedRangeRef.current.commonAncestorContainer)
    ) {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
    }
  }, []);

  const handleNoteExecCommand = (cmd: string, val?: string) => {
    if (!noteContextMenu) return;
    forceDiscreteUndoNextRef.current = true;
    const targetEl = resolveContextMenuEditorEl(noteContextMenu);
    if (!targetEl) {
      spawnNoteContainerAt(noteContextMenu.canvasX ?? 24, noteContextMenu.canvasY ?? 20, '');
      return;
    }
    restoreSelectionIntoElement(targetEl);
    try {
      document.execCommand(cmd, false, val);
    } catch {
      // Ignore unsupported command
    }
    saveSelection();
    syncDomElementToState(targetEl);
  };

  const handleNoteTableAction = (action: string, param?: string) => {
    if (!noteContextMenu) return;
    forceDiscreteUndoNextRef.current = true;
    const targetEl = resolveContextMenuEditorEl(noteContextMenu);
    if (!targetEl) {
      if (action === 'insert-table') {
        spawnNoteContainerAt(
          noteContextMenu.canvasX ?? 24,
          noteContextMenu.canvasY ?? 20,
          buildHtmlTableMarkup(2, 2),
          460
        );
      }
      return;
    }

    restoreSelectionIntoElement(targetEl);
    const tableInfo = findActiveTableInElement(targetEl);
    if (!tableInfo) {
      if (action === 'insert-table') {
        try {
          document.execCommand('insertHTML', false, buildHtmlTableMarkup(2, 2));
        } catch {
          const wrapper = document.createElement('div');
          wrapper.innerHTML = buildHtmlTableMarkup(2, 2);
          while (wrapper.firstChild) {
            targetEl.appendChild(wrapper.firstChild);
          }
        }
        saveSelection();
        syncDomElementToState(targetEl);
      }
      return;
    }

    const { table, cell, row, colIndex, rowIndex } = tableInfo;
    switch (action) {
      case 'insert-table': {
        try {
          document.execCommand('insertHTML', false, buildHtmlTableMarkup(2, 2));
        } catch {
          // Ignore nested table fallback
        }
        break;
      }
      case 'insert-col-left':
        insertTableColumn(table, colIndex, 'left');
        break;
      case 'insert-col-right':
        insertTableColumn(table, colIndex, 'right');
        break;
      case 'insert-row-above':
        insertTableRow(table, rowIndex, 'above');
        break;
      case 'insert-row-below':
        insertTableRow(table, rowIndex, 'below');
        break;
      case 'delete-col':
        deleteTableColumn(table, colIndex);
        break;
      case 'delete-row':
        deleteTableRow(table, rowIndex);
        break;
      case 'delete-table':
        deleteActiveTable(table);
        break;
      case 'merge-cells': {
        if (cell && cell.nextElementSibling instanceof HTMLTableCellElement) {
          const nextCell = cell.nextElementSibling;
          const nextText = (nextCell.innerHTML || '').replace(/&nbsp;/g, '').trim();
          if (nextText) {
            cell.innerHTML = `${cell.innerHTML} ${nextCell.innerHTML}`;
          }
          cell.colSpan = (cell.colSpan || 1) + (nextCell.colSpan || 1);
          nextCell.remove();
        }
        break;
      }
      case 'split-cells': {
        if (cell && (cell.colSpan || 1) > 1) {
          const extra = cell.colSpan - 1;
          cell.colSpan = 1;
          for (let i = 0; i < extra; i += 1) {
            const newCell = document.createElement(cell.tagName.toLowerCase());
            newCell.innerHTML = '&nbsp;';
            cell.after(newCell);
          }
        } else {
          insertTableColumn(table, colIndex, 'right');
        }
        break;
      }
      case 'select-table': {
        const sel = window.getSelection();
        if (sel) {
          const range = document.createRange();
          range.selectNode(table);
          sel.removeAllRanges();
          sel.addRange(range);
          saveSelection();
        }
        return;
      }
      case 'select-cols': {
        const sel = window.getSelection();
        if (sel && cell) {
          const range = document.createRange();
          range.selectNodeContents(cell);
          sel.removeAllRanges();
          sel.addRange(range);
          saveSelection();
        }
        return;
      }
      case 'select-rows': {
        const sel = window.getSelection();
        if (sel && row) {
          const range = document.createRange();
          range.selectNodeContents(row);
          sel.removeAllRanges();
          sel.addRange(range);
          saveSelection();
        }
        return;
      }
      case 'select-cell': {
        const sel = window.getSelection();
        if (sel && cell) {
          const range = document.createRange();
          range.selectNodeContents(cell);
          sel.removeAllRanges();
          sel.addRange(range);
          saveSelection();
        }
        return;
      }
      case 'shading':
        if (param) setTableCellShading(cell, param);
        break;
      case 'toggle-borders':
      case 'borders':
        toggleTableBorders(table);
        break;
      case 'toggle-header':
      case 'header-row':
        toggleTableHeaderRow(table);
        break;
      case 'sort-asc':
      case 'sort-selected':
        sortTableByColumn(table, colIndex, true);
        break;
      case 'sort-desc':
        sortTableByColumn(table, colIndex, false);
        break;
    }
    syncDomElementToState(targetEl);
  };

  const handleDeleteSelectionOrContainer = (ctx: NoteContextMenuCoords) => {
    forceDiscreteUndoNextRef.current = true;
    if (ctx.targetType === 'attachment' && ctx.attachmentId) {
      if (
        selectedAttachmentIds.includes(ctx.attachmentId) &&
        selectedContainerIds.length + selectedAttachmentIds.length > 1
      ) {
        handleDeleteSelectedCanvasItems();
        setNoteContextMenu(null);
        return;
      }
      updateActivePage((pg) => ({
        ...pg,
        attachments: pg.attachments.filter((a) => a.id !== ctx.attachmentId),
      }));
      setSelectedAttachmentIds((prev) => prev.filter((id) => id !== ctx.attachmentId));
      setNoteContextMenu(null);
      return;
    }

    if (ctx.targetType === 'canvas') {
      if (selectedContainerIds.length > 0 || selectedAttachmentIds.length > 0) {
        handleDeleteSelectedCanvasItems();
      }
      setNoteContextMenu(null);
      return;
    }

    const targetEl = resolveContextMenuEditorEl(ctx);
    if (targetEl) {
      restoreSelectionIntoElement(targetEl);
    }
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed && sel.toString().trim()) {
      document.execCommand('delete', false);
      if (targetEl) syncDomElementToState(targetEl);
    } else if (ctx.targetType !== 'main' && ctx.containerId !== '__main__') {
      updateActivePage((pg) => {
        const next = (pg.noteContainers || []).filter((c) => c.id !== ctx.containerId);
        return {
          ...pg,
          noteContainers: next.length > 0 ? next : undefined,
        };
      });
      setFocusedContainerId(null);
      setNoteContextMenu(null);
    }
  };

  const handleDeleteNoteContainer = useCallback(
    (containerId: string) => {
      if (isActiveTabLocked) return;
      forceDiscreteUndoNextRef.current = true;
      updateActivePage((pg) => {
        const next = (pg.noteContainers || []).filter((c) => c.id !== containerId);
        return {
          ...pg,
          noteContainers: next.length > 0 ? next : undefined,
        };
      });
      setSelectedContainerId((prev) => (prev === containerId ? null : prev));
      setFocusedContainerId((prev) => (prev === containerId ? null : prev));
      setNoteContextMenu((prev) => (prev?.containerId === containerId ? null : prev));
      setSelectionToolbarRect(null);
      if (
        activeEditorTargetRef.current.type === 'container' &&
        activeEditorTargetRef.current.id === containerId
      ) {
        activeEditorTargetRef.current = { type: 'main' };
      }
    },
    [isActiveTabLocked, updateActivePage]
  );

  const handleDeleteSelectedCanvasItems = useCallback(
    (explicitContainerIds?: string[], explicitAttachmentIds?: string[]) => {
      if (isActiveTabLocked) return;
      const containerIdSet = new Set(explicitContainerIds ?? selectedContainerIds);
      const attachmentIdSet = new Set(explicitAttachmentIds ?? selectedAttachmentIds);
      if (containerIdSet.size === 0 && attachmentIdSet.size === 0) return;

      forceDiscreteUndoNextRef.current = true;
      updateActivePage((pg) => {
        const nextContainers =
          containerIdSet.size > 0
            ? (pg.noteContainers || []).filter((c) => !containerIdSet.has(c.id))
            : pg.noteContainers;
        const nextAttachments =
          attachmentIdSet.size > 0
            ? pg.attachments.filter((a) => !attachmentIdSet.has(a.id))
            : pg.attachments;
        return {
          ...pg,
          noteContainers: nextContainers && nextContainers.length > 0 ? nextContainers : undefined,
          attachments: nextAttachments,
        };
      });

      setFocusedContainerId((prev) => (prev && containerIdSet.has(prev) ? null : prev));
      setSelectedContainerIds((prev) => prev.filter((id) => !containerIdSet.has(id)));
      setSelectedAttachmentIds((prev) => prev.filter((id) => !attachmentIdSet.has(id)));
      setNoteContextMenu((prev) => (prev && containerIdSet.has(prev.containerId) ? null : prev));
      setSelectionToolbarRect(null);
      if (
        activeEditorTargetRef.current.type === 'container' &&
        containerIdSet.has(activeEditorTargetRef.current.id)
      ) {
        activeEditorTargetRef.current = { type: 'main' };
      }
    },
    [isActiveTabLocked, selectedAttachmentIds, selectedContainerIds, updateActivePage]
  );

  const buildCanvasClipboardFromIds = useCallback(
    (
      mode: 'copy' | 'cut',
      containerIds: string[],
      attachmentIds: string[],
      htmlOverrides?: Record<string, string>
    ): CanvasClipboardSnapshot | null => {
      if (!activePage) return null;
      const containerSet = new Set(containerIds);
      const attachmentSet = new Set(attachmentIds);

      const containers: NoteContainer[] = [];
      for (const box of activePage.noteContainers || []) {
        if (!containerSet.has(box.id)) continue;
        const domEl = containerElsRef.current[box.id];
        const liveHtml =
          htmlOverrides?.[box.id] ??
          sanitizeRichNoteHtml(domEl ? domEl.innerHTML : box.htmlContent || '');
        containers.push({ ...box, htmlContent: liveHtml });
      }

      const attachments: NotebookAttachment[] = (activePage.attachments || [])
        .filter((att) => attachmentSet.has(att.id))
        .map((att) => ({ ...att }));

      if (containers.length === 0 && attachments.length === 0) return null;

      const plainChunks: string[] = [];
      const htmlChunks: string[] = [];
      for (const box of containers) {
        const plain = stripHtmlToPlainText(box.htmlContent);
        if (plain) plainChunks.push(plain);
        if (hasHtmlRenderableContent(box.htmlContent)) {
          htmlChunks.push(box.htmlContent);
        }
      }
      for (const att of attachments) {
        plainChunks.push(att.name);
      }

      return {
        mode,
        containers,
        attachments,
        plainTextSignature: plainChunks.join('\n'),
        htmlSignature: htmlChunks.join('\n'),
      };
    },
    [activePage, hasHtmlRenderableContent]
  );

  const copyCanvasItems = useCallback(
    (
      containerIds: string[],
      attachmentIds: string[],
      options?: {
        htmlOverrides?: Record<string, string>;
        skipSystemWrite?: boolean;
        silent?: boolean;
      }
    ): boolean => {
      const snapshot = buildCanvasClipboardFromIds(
        'copy',
        containerIds,
        attachmentIds,
        options?.htmlOverrides
      );
      if (!snapshot) return false;

      const hasRenderablePayload =
        snapshot.attachments.length > 0 ||
        snapshot.containers.some((c) => hasHtmlRenderableContent(c.htmlContent));

      if (!hasRenderablePayload) {
        if (!options?.silent) {
          onNotify?.('info', 'Caixa de texto vazia');
        }
        return false;
      }

      setCanvasClipboard(snapshot);
      lastCanvasCursorPosRef.current = null;
      if (!options?.skipSystemWrite) {
        void copyRichContentToClipboard(snapshot.plainTextSignature, snapshot.htmlSignature);
      }
      if (!options?.silent) {
        const total = snapshot.containers.length + snapshot.attachments.length;
        onNotify?.(
          'info',
          total === 1 && snapshot.attachments.length === 1
            ? 'Anexo copiado'
            : snapshot.containers.length === 1 && snapshot.attachments.length === 0
              ? 'Caixa de texto copiada'
              : 'Itens selecionados copiados'
        );
      }
      return true;
    },
    [buildCanvasClipboardFromIds, hasHtmlRenderableContent, onNotify]
  );

  const cutCanvasItems = useCallback(
    (
      containerIds: string[],
      attachmentIds: string[],
      options?: {
        htmlOverrides?: Record<string, string>;
        skipSystemWrite?: boolean;
        silent?: boolean;
      }
    ): boolean => {
      if (isActiveTabLocked) return false;
      const snapshot = buildCanvasClipboardFromIds(
        'cut',
        containerIds,
        attachmentIds,
        options?.htmlOverrides
      );
      if (!snapshot) return false;

      const hasRenderablePayload =
        snapshot.attachments.length > 0 ||
        snapshot.containers.some((c) => hasHtmlRenderableContent(c.htmlContent));

      if (hasRenderablePayload) {
        setCanvasClipboard(snapshot);
        lastCanvasCursorPosRef.current = null;
        if (!options?.skipSystemWrite) {
          void copyRichContentToClipboard(snapshot.plainTextSignature, snapshot.htmlSignature);
        }
      }

      handleDeleteSelectedCanvasItems(
        snapshot.containers.map((c) => c.id),
        snapshot.attachments.map((a) => a.id)
      );

      if (!options?.silent && hasRenderablePayload) {
        const total = snapshot.containers.length + snapshot.attachments.length;
        onNotify?.(
          'info',
          total === 1 && snapshot.attachments.length === 1
            ? 'Anexo recortado'
            : snapshot.containers.length === 1 && snapshot.attachments.length === 0
              ? 'Caixa de texto recortada'
              : 'Itens selecionados recortados'
        );
      }
      return true;
    },
    [
      buildCanvasClipboardFromIds,
      handleDeleteSelectedCanvasItems,
      hasHtmlRenderableContent,
      isActiveTabLocked,
      onNotify,
    ]
  );

  const pasteCanvasClipboardSnapshot = useCallback(
    (
      clip: CanvasClipboardSnapshot,
      targetSpot?: { x: number; y: number } | null,
      replaceEmptyContainerId?: string
    ): boolean => {
      if (isActiveTabLocked || !activePage) return false;
      if (clip.containers.length === 0 && clip.attachments.length === 0) return false;

      forceDiscreteUndoNextRef.current = true;
      const nowIso = new Date().toISOString();
      const { containers, attachments } = materializePastedCanvasItems(clip, {
        targetSpot,
        defaultOffset: 24,
        nowIso,
        generateId: generateNotebookId,
      });

      updateActivePage((pg) => {
        const baseContainers = (pg.noteContainers || []).filter(
          (c) => c.id !== replaceEmptyContainerId
        );
        return {
          ...pg,
          noteContainers: [...baseContainers, ...containers],
          attachments: [...pg.attachments, ...attachments],
        };
      });

      if (clip.mode === 'cut') {
        setCanvasClipboard((prev) => (prev ? { ...prev, mode: 'copy' } : null));
      }

      externalSyncCounterRef.current += 1;
      setEditorSyncKey(`paste-box-${externalSyncCounterRef.current}`);
      setSelectionToolbarRect(null);
      setFocusedContainerId(containers[0]?.id ?? null);
      setSelectedContainerIds(containers.map((c) => c.id));
      setSelectedAttachmentIds(attachments.map((a) => a.id));

      const firstBox = containers[0];
      if (firstBox) {
        activeEditorTargetRef.current = { type: 'container', id: firstBox.id };
        lastCanvasCursorPosRef.current = { x: firstBox.x + 24, y: firstBox.y + 24 };
        window.requestAnimationFrame(() => {
          containerWrapperRefs.current[firstBox.id]?.focus({ preventScroll: true });
        });
      }
      return true;
    },
    [activePage, isActiveTabLocked, updateActivePage]
  );

  const tryPasteCanvasClipboardFromData = useCallback(
    (
      clipboardData: DataTransfer | null | undefined,
      targetSpot?: { x: number; y: number } | null,
      replaceEmptyContainerId?: string
    ): boolean => {
      const clip = canvasClipboardRef.current;
      if (!clip) return false;

      const items = Array.from(clipboardData?.items || []);
      if (items.some((it) => it.type.startsWith('image/'))) {
        setCanvasClipboard(null);
        return false;
      }

      const normalizeClipText = (value: string) => value.replace(/\r\n/g, '\n').trim();
      const externalPlain = normalizeClipText(clipboardData?.getData('text/plain') || '');
      const externalHtml = (clipboardData?.getData('text/html') || '').trim();
      const expectedPlain = normalizeClipText(clip.plainTextSignature);

      const matchesInternalClip =
        (!externalPlain && !externalHtml) ||
        (Boolean(expectedPlain) && externalPlain === expectedPlain);

      if (!matchesInternalClip) {
        setCanvasClipboard(null);
        return false;
      }

      return pasteCanvasClipboardSnapshot(clip, targetSpot, replaceEmptyContainerId);
    },
    [pasteCanvasClipboardSnapshot]
  );

  const pasteFromSystemOrCanvasClipboard = useCallback(
    async (
      targetSpot?: { x: number; y: number } | null,
      targetEl?: HTMLDivElement | null,
      replaceEmptyContainerId?: string
    ) => {
      if (isActiveTabLocked || isAsyncPastingRef.current) return;
      isAsyncPastingRef.current = true;
      try {
        const canvasSpot =
          targetSpot !== undefined ? targetSpot : lastCanvasCursorPosRef.current;
        const fallbackSpot = canvasSpot ?? { x: 24, y: 20 };
        const clip = canvasClipboardRef.current;
        const allowCanvasObjectPaste = Boolean(
          clip && (!targetEl || replaceEmptyContainerId)
        );
        const normalizeClipText = (value: string) => value.replace(/\r\n/g, '\n').trim();

        if (typeof navigator !== 'undefined' && navigator.clipboard?.read) {
          try {
            const clipboardItems = await navigator.clipboard.read();
            for (const item of clipboardItems) {
              const imageType = item.types.find((t) => t.startsWith('image/'));
              if (imageType) {
                setCanvasClipboard(null);
                const blob = await item.getType(imageType);
                const ext = imageType.split('/')[1] || 'png';
                const file = new File([blob], `colagem.${ext}`, { type: imageType });
                await handleInsertImageFile(file);
                return;
              }
              if (item.types.includes('text/plain')) {
                const plainText = normalizeClipText(
                  await (await item.getType('text/plain')).text()
                );
                const expectedPlain = clip ? normalizeClipText(clip.plainTextSignature) : '';
                if (
                  allowCanvasObjectPaste &&
                  clip &&
                  ((!plainText && !expectedPlain) ||
                    (Boolean(expectedPlain) && plainText === expectedPlain))
                ) {
                  pasteCanvasClipboardSnapshot(clip, canvasSpot, replaceEmptyContainerId);
                  return;
                }
              }
              if (item.types.includes('text/html')) {
                const blob = await item.getType('text/html');
                const rawHtml = await blob.text();
                const cleanHtml = sanitizeRichNoteHtml(rawHtml);
                if (cleanHtml) {
                  setCanvasClipboard(null);
                  if (targetEl) {
                    targetEl.focus();
                    const sel = window.getSelection();
                    if (
                      sel &&
                      savedRangeRef.current &&
                      targetEl.contains(savedRangeRef.current.commonAncestorContainer)
                    ) {
                      sel.removeAllRanges();
                      sel.addRange(savedRangeRef.current);
                    }
                    document.execCommand('insertHTML', false, cleanHtml);
                    saveSelection();
                    syncDomElementToState(targetEl);
                  } else {
                    spawnNoteContainerAt(fallbackSpot.x, fallbackSpot.y, cleanHtml, 420);
                  }
                  return;
                }
              }
              if (item.types.includes('text/plain')) {
                const blob = await item.getType('text/plain');
                const text = await blob.text();
                if (text) {
                  setCanvasClipboard(null);
                  if (targetEl) {
                    targetEl.focus();
                    const sel = window.getSelection();
                    if (
                      sel &&
                      savedRangeRef.current &&
                      targetEl.contains(savedRangeRef.current.commonAncestorContainer)
                    ) {
                      sel.removeAllRanges();
                      sel.addRange(savedRangeRef.current);
                    }
                    document.execCommand('insertText', false, text);
                    saveSelection();
                    syncDomElementToState(targetEl);
                  } else {
                    const html = text
                      .split(/\r?\n/)
                      .map((line) => `<p>${escapeHtmlText(line) || '<br>'}</p>`)
                      .join('');
                    spawnNoteContainerAt(fallbackSpot.x, fallbackSpot.y, html, 360);
                  }
                  return;
                }
              }
            }
          } catch {
            // Fall back to readText / internal canvasClipboard below
          }
        }

        if (allowCanvasObjectPaste && clip) {
          try {
            const text = await navigator.clipboard.readText();
            const trimmed = normalizeClipText(text);
            const expected = normalizeClipText(clip.plainTextSignature);
            if ((!trimmed && !expected) || (Boolean(expected) && trimmed === expected)) {
              pasteCanvasClipboardSnapshot(clip, canvasSpot, replaceEmptyContainerId);
              return;
            }
            if (text) {
              setCanvasClipboard(null);
              const html = text
                .split(/\r?\n/)
                .map((line) => `<p>${escapeHtmlText(line) || '<br>'}</p>`)
                .join('');
              spawnNoteContainerAt(fallbackSpot.x, fallbackSpot.y, html, 360);
              return;
            }
          } catch {
            pasteCanvasClipboardSnapshot(clip, canvasSpot, replaceEmptyContainerId);
            return;
          }
        }

        try {
          const text = await navigator.clipboard.readText();
          if (text) {
            setCanvasClipboard(null);
            if (targetEl) {
              targetEl.focus();
              const sel = window.getSelection();
              if (
                sel &&
                savedRangeRef.current &&
                targetEl.contains(savedRangeRef.current.commonAncestorContainer)
              ) {
                sel.removeAllRanges();
                sel.addRange(savedRangeRef.current);
              }
              document.execCommand('insertText', false, text);
              saveSelection();
              syncDomElementToState(targetEl);
            } else {
              const html = text
                .split(/\r?\n/)
                .map((line) => `<p>${escapeHtmlText(line) || '<br>'}</p>`)
                .join('');
              spawnNoteContainerAt(fallbackSpot.x, fallbackSpot.y, html, 360);
            }
          }
        } catch {
          onNotify?.('info', 'Use Ctrl+V na página para colar da área de transferência.');
        }
      } finally {
        isAsyncPastingRef.current = false;
      }
    },
    [
      handleInsertImageFile,
      isActiveTabLocked,
      onNotify,
      pasteCanvasClipboardSnapshot,
      saveSelection,
      spawnNoteContainerAt,
      syncDomElementToState,
    ]
  );

  const handleRibbonCopyOrCut = useCallback(
    (mode: 'copy' | 'cut') => {
      if (mode === 'cut' && isActiveTabLocked) return;

      const sel = window.getSelection();
      const liveRange =
        sel && sel.rangeCount > 0 && findEditorForNode(sel.getRangeAt(0).commonAncestorContainer)
          ? sel.getRangeAt(0)
          : savedRangeRef.current &&
              findEditorForNode(savedRangeRef.current.commonAncestorContainer)
            ? savedRangeRef.current
            : null;
      const selectedText = liveRange ? liveRange.toString() : '';
      const hasRangeSelection = Boolean(liveRange && !liveRange.collapsed && selectedText.trim());

      if (hasRangeSelection && liveRange) {
        const owner = findEditorForNode(liveRange.commonAncestorContainer);
        if (owner) {
          owner.el.focus();
          if (sel) {
            sel.removeAllRanges();
            sel.addRange(liveRange);
          }
          setCanvasClipboard(null);
          try {
            if (!document.execCommand(mode)) {
              void copyTextToClipboard(selectedText);
              if (mode === 'cut') document.execCommand('delete');
            }
          } catch {
            void copyTextToClipboard(selectedText);
            if (mode === 'cut') document.execCommand('delete');
          }
          saveSelection();
          syncDomElementToState(owner.el);
          return;
        }
      }

      if (selectedContainerIds.length > 0 || selectedAttachmentIds.length > 0) {
        if (mode === 'copy') {
          copyCanvasItems(selectedContainerIds, selectedAttachmentIds);
        } else {
          cutCanvasItems(selectedContainerIds, selectedAttachmentIds);
        }
        return;
      }

      const targetContainerId =
        focusedContainerId ||
        (activeEditorTargetRef.current.type === 'container'
          ? activeEditorTargetRef.current.id
          : null);
      if (targetContainerId) {
        if (mode === 'copy') {
          copyCanvasItems([targetContainerId], []);
        } else {
          cutCanvasItems([targetContainerId], []);
        }
      }
    },
    [
      copyCanvasItems,
      cutCanvasItems,
      findEditorForNode,
      focusedContainerId,
      isActiveTabLocked,
      saveSelection,
      selectedAttachmentIds,
      selectedContainerIds,
      syncDomElementToState,
    ]
  );

  const handleRibbonPaste = useCallback(() => {
    if (isActiveTabLocked) return;
    const isSelectedObject = selectedContainerIds.length > 0 || selectedAttachmentIds.length > 0;
    const rawTargetEl = isSelectedObject ? null : getActiveEditorEl();
    const activeTarget = activeEditorTargetRef.current;
    const focusedContainer =
      !isSelectedObject && activeTarget.type === 'container'
        ? (activePage?.noteContainers || []).find((c) => c.id === activeTarget.id)
        : null;
    const isEmptyFocusedBox = Boolean(
      focusedContainer &&
        rawTargetEl &&
        !hasHtmlRenderableContent(rawTargetEl.innerHTML)
    );
    const copiedSameContainer = Boolean(
      focusedContainer &&
        canvasClipboardRef.current?.containers.some((c) => c.id === focusedContainer.id)
    );
    const targetEl = copiedSameContainer ? null : rawTargetEl;
    const spot = isEmptyFocusedBox && focusedContainer
      ? { x: focusedContainer.x, y: focusedContainer.y }
      : lastCanvasCursorPosRef.current;

    void pasteFromSystemOrCanvasClipboard(
      spot,
      targetEl,
      isEmptyFocusedBox && focusedContainer ? focusedContainer.id : undefined
    );
  }, [
    activePage?.noteContainers,
    getActiveEditorEl,
    hasHtmlRenderableContent,
    isActiveTabLocked,
    pasteFromSystemOrCanvasClipboard,
    selectedAttachmentIds.length,
    selectedContainerIds.length,
  ]);

  useEffect(() => {
    if (
      !isActive ||
      (selectedContainerIds.length === 0 && selectedAttachmentIds.length === 0) ||
      !isLoaded ||
      isActiveTabLocked ||
      activeRibbon === 'arquivo'
    ) {
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        sectionDialog ||
        pageDialog ||
        isTrashModalOpen ||
        isPaperSizeModalOpen ||
        isQuickStickyOpen ||
        isCustomizeTagsOpen ||
        isImmersiveReaderOpen ||
        showPageDetails ||
        isGlobalSearchOpen
      ) {
        return;
      }

      const activeEl = document.activeElement as HTMLElement | null;
      if (activeEl) {
        if (activeEl.closest('[role="dialog"], [role="menu"]')) return;
        const tag = activeEl.tagName.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select' || activeEl.isContentEditable) {
          return;
        }
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        setSelectedContainerIds([]);
        setSelectedAttachmentIds([]);
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        e.stopPropagation();
        handleDeleteSelectedCanvasItems();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey) {
        const lowerKey = e.key.toLowerCase();
        if (lowerKey === 'c') {
          e.preventDefault();
          e.stopPropagation();
          copyCanvasItems(selectedContainerIds, selectedAttachmentIds);
        } else if (lowerKey === 'x') {
          e.preventDefault();
          e.stopPropagation();
          cutCanvasItems(selectedContainerIds, selectedAttachmentIds);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [
    activeRibbon,
    copyCanvasItems,
    cutCanvasItems,
    handleDeleteSelectedCanvasItems,
    isActive,
    isActiveTabLocked,
    isCustomizeTagsOpen,
    isGlobalSearchOpen,
    isImmersiveReaderOpen,
    isLoaded,
    isPaperSizeModalOpen,
    isQuickStickyOpen,
    isTrashModalOpen,
    pageDialog,
    sectionDialog,
    selectedAttachmentIds,
    selectedContainerIds,
    showPageDetails,
  ]);

  useEffect(() => {
    if (!isActive || !isLoaded || isActiveTabLocked || activeRibbon === 'arquivo') {
      return;
    }

    const onWindowPaste = (e: ClipboardEvent) => {
      if (e.defaultPrevented || handledPasteEventsRef.current.has(e)) {
        return;
      }
      if (
        sectionDialog ||
        pageDialog ||
        isTrashModalOpen ||
        isPaperSizeModalOpen ||
        isQuickStickyOpen ||
        isCustomizeTagsOpen ||
        isImmersiveReaderOpen ||
        showPageDetails ||
        isGlobalSearchOpen
      ) {
        return;
      }

      const eventTarget = e.target as HTMLElement | null;
      if (
        eventTarget?.closest(
          '[contenteditable="true"], input, textarea, select, [role="dialog"], [role="menu"]'
        )
      ) {
        return;
      }

      const activeEl = document.activeElement as HTMLElement | null;
      if (activeEl) {
        if (activeEl.closest('[role="dialog"], [role="menu"]')) return;
        const tag = activeEl.tagName.toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select' || activeEl.isContentEditable) {
          return;
        }
      }

      handledPasteEventsRef.current.add(e);
      const spot = lastCanvasCursorPosRef.current ?? undefined;
      if (tryPasteCanvasClipboardFromData(e.clipboardData, spot)) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      const items = Array.from(e.clipboardData?.items || []);
      const imageItem = items.find((it) => it.type.startsWith('image/'));
      if (imageItem) {
        const file = imageItem.getAsFile();
        if (file) {
          e.preventDefault();
          e.stopPropagation();
          void handleInsertImageFile(file);
          return;
        }
      }

      const pastedHtml = e.clipboardData?.getData('text/html');
      if (pastedHtml) {
        const cleanHtml = sanitizeRichNoteHtml(pastedHtml);
        if (cleanHtml) {
          e.preventDefault();
          e.stopPropagation();
          spawnNoteContainerAt(spot?.x ?? 24, spot?.y ?? 20, cleanHtml, 420);
          return;
        }
      }

      const pastedText = e.clipboardData?.getData('text/plain');
      if (pastedText) {
        e.preventDefault();
        e.stopPropagation();
        const html = pastedText
          .split(/\r?\n/)
          .map((line) => `<p>${escapeHtmlText(line) || '<br>'}</p>`)
          .join('');
        spawnNoteContainerAt(spot?.x ?? 24, spot?.y ?? 20, html, 360);
      }
    };

    window.addEventListener('paste', onWindowPaste);
    return () => window.removeEventListener('paste', onWindowPaste);
  }, [
    activeRibbon,
    handleInsertImageFile,
    isActive,
    isActiveTabLocked,
    isCustomizeTagsOpen,
    isGlobalSearchOpen,
    isImmersiveReaderOpen,
    isLoaded,
    isPaperSizeModalOpen,
    isQuickStickyOpen,
    isTrashModalOpen,
    pageDialog,
    sectionDialog,
    showPageDetails,
    spawnNoteContainerAt,
    tryPasteCanvasClipboardFromData,
  ]);

  const buildSelectedGroupItems = useCallback(
    (containerIds: string[], attachmentIds: string[]) => {
      const items: Array<{
        kind: 'container' | 'attachment';
        id: string;
        origX: number;
        origY: number;
      }> = [];
      const containerSet = new Set(containerIds);
      const attachmentSet = new Set(attachmentIds);
      for (const c of activePage?.noteContainers || []) {
        if (containerSet.has(c.id)) {
          items.push({ kind: 'container', id: c.id, origX: c.x, origY: c.y });
        }
      }
      for (const a of activePage?.attachments || []) {
        if (attachmentSet.has(a.id) && typeof a.x === 'number' && typeof a.y === 'number') {
          items.push({ kind: 'attachment', id: a.id, origX: a.x, origY: a.y });
        }
      }
      return items;
    },
    [activePage?.attachments, activePage?.noteContainers]
  );

  const startContainerInteraction = (
    e: React.PointerEvent<HTMLElement>,
    box: NoteContainer,
    mode: 'drag' | 'resize'
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setSelectionToolbarRect(null);

    const isAdditiveToggle = mode === 'drag' && (e.ctrlKey || e.metaKey || e.shiftKey);
    if (isAdditiveToggle) {
      setSelectedContainerIds((prev) =>
        prev.includes(box.id) ? prev.filter((id) => id !== box.id) : [...prev, box.id]
      );
      setFocusedContainerId(box.id);
      activeEditorTargetRef.current = { type: 'container', id: box.id };
      containerWrapperRefs.current[box.id]?.focus({ preventScroll: true });
      return;
    }

    const totalSelected = selectedContainerIds.length + selectedAttachmentIds.length;
    const isPartOfMultiSelection =
      mode === 'drag' && totalSelected > 1 && selectedContainerIds.includes(box.id);

    let groupItems:
      | Array<{ kind: 'container' | 'attachment'; id: string; origX: number; origY: number }>
      | undefined;

    if (isPartOfMultiSelection) {
      groupItems = buildSelectedGroupItems(selectedContainerIds, selectedAttachmentIds);
    } else {
      setSelectedAttachmentIds([]);
      setSelectedContainerIds([box.id]);
    }

    setFocusedContainerId(box.id);
    activeEditorTargetRef.current = { type: 'container', id: box.id };
    containerWrapperRefs.current[box.id]?.focus({ preventScroll: true });
    setContainerInteraction({
      kind: 'container',
      mode,
      containerId: box.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startScrollLeft: canvasScrollRef.current?.scrollLeft ?? 0,
      startScrollTop: canvasScrollRef.current?.scrollTop ?? 0,
      origX: box.x,
      origY: box.y,
      origWidth: box.width,
      x: box.x,
      y: box.y,
      width: box.width,
      dx: 0,
      dy: 0,
      groupItems,
    });
  };

  const startAttachmentDrag = (
    e: React.PointerEvent<HTMLElement>,
    att: NotebookAttachment
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setSelectionToolbarRect(null);
    setFocusedContainerId(null);

    if (e.ctrlKey || e.metaKey || e.shiftKey) {
      setSelectedAttachmentIds((prev) =>
        prev.includes(att.id) ? prev.filter((id) => id !== att.id) : [...prev, att.id]
      );
      return;
    }

    const totalSelected = selectedContainerIds.length + selectedAttachmentIds.length;
    const isPartOfMultiSelection = totalSelected > 1 && selectedAttachmentIds.includes(att.id);

    let groupItems:
      | Array<{ kind: 'container' | 'attachment'; id: string; origX: number; origY: number }>
      | undefined;

    if (isPartOfMultiSelection) {
      groupItems = buildSelectedGroupItems(selectedContainerIds, selectedAttachmentIds);
    } else {
      setSelectedContainerIds([]);
      setSelectedAttachmentIds([att.id]);
    }

    const origX = att.x ?? 24;
    const origY = att.y ?? 20;
    const origWidth = att.width ?? 148;
    setContainerInteraction({
      kind: 'attachment',
      mode: 'drag',
      containerId: att.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startScrollLeft: canvasScrollRef.current?.scrollLeft ?? 0,
      startScrollTop: canvasScrollRef.current?.scrollTop ?? 0,
      origX,
      origY,
      origWidth,
      x: origX,
      y: origY,
      width: origWidth,
      dx: 0,
      dy: 0,
      groupItems,
    });
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || isActiveTabLocked || containerInteraction) return;
    const target = e.target as HTMLElement | null;
    if (
      target?.closest(
        '[data-note-container-id], [data-canvas-attachment-id], .nb-flow-editor, button, input, textarea, a, [role="menu"], [role="dialog"]'
      )
    ) {
      return;
    }

    const canvasEl = canvasAreaRef.current;
    if (!canvasEl) return;

    const scale = canvasViewportRef.current.effectiveScale || 1;
    const startRect = canvasEl.getBoundingClientRect();
    const startX = Math.max(0, (e.clientX - startRect.left) / scale);
    const startY = Math.max(0, (e.clientY - startRect.top) / scale);
    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const isAdditive = e.ctrlKey || e.metaKey || e.shiftKey;
    const baseContainerIds = isAdditive ? [...selectedContainerIds] : [];
    const baseAttachmentIds = isAdditive ? [...selectedAttachmentIds] : [];

    let isDraggingMarquee = false;
    let lastClientX = startClientX;
    let lastClientY = startClientY;
    let rafId = 0;

    const updateMarqueeAt = (clientX: number, clientY: number) => {
      const currentCanvas = canvasAreaRef.current;
      if (!currentCanvas) return;
      const rect = currentCanvas.getBoundingClientRect();
      const curX = Math.max(0, (clientX - rect.left) / scale);
      const curY = Math.max(0, (clientY - rect.top) / scale);
      const box = normalizeMarqueeRect(startX, startY, curX, curY);
      setMarqueeBox(box);

      const hitContainerIds = new Set<string>(baseContainerIds);
      for (const [id, wrapperEl] of Object.entries(containerWrapperRefs.current)) {
        if (!wrapperEl) continue;
        const elRect = wrapperEl.getBoundingClientRect();
        const itemRect = {
          left: (elRect.left - rect.left) / scale,
          top: (elRect.top - rect.top) / scale,
          right: (elRect.right - rect.left) / scale,
          bottom: (elRect.bottom - rect.top) / scale,
        };
        if (rectsIntersect(box, itemRect)) {
          hitContainerIds.add(id);
        }
      }

      const hitAttachmentIds = new Set<string>(baseAttachmentIds);
      const attNodes = currentCanvas.querySelectorAll<HTMLElement>('[data-canvas-attachment-id]');
      attNodes.forEach((attEl) => {
        const attId = attEl.getAttribute('data-canvas-attachment-id');
        if (!attId) return;
        const elRect = attEl.getBoundingClientRect();
        const itemRect = {
          left: (elRect.left - rect.left) / scale,
          top: (elRect.top - rect.top) / scale,
          right: (elRect.right - rect.left) / scale,
          bottom: (elRect.bottom - rect.top) / scale,
        };
        if (rectsIntersect(box, itemRect)) {
          hitAttachmentIds.add(attId);
        }
      });

      setSelectedContainerIds(Array.from(hitContainerIds));
      setSelectedAttachmentIds(Array.from(hitAttachmentIds));
    };

    const tickAutoScroll = () => {
      if (isDraggingMarquee) {
        const scrollEl = canvasScrollRef.current;
        if (scrollEl) {
          const rect = scrollEl.getBoundingClientRect();
          let scrolled = false;
          if (lastClientX > rect.right - 24) {
            const step = Math.min(24, Math.max(6, Math.round((lastClientX - (rect.right - 24)) * 0.35)));
            scrollEl.scrollLeft += step;
            scrolled = true;
          } else if (lastClientX < rect.left + 24 && scrollEl.scrollLeft > 0) {
            const step = Math.min(24, Math.max(6, Math.round((rect.left + 24 - lastClientX) * 0.35)));
            scrollEl.scrollLeft = Math.max(0, scrollEl.scrollLeft - step);
            scrolled = true;
          }
          if (lastClientY > rect.bottom - 24) {
            const step = Math.min(24, Math.max(6, Math.round((lastClientY - (rect.bottom - 24)) * 0.35)));
            scrollEl.scrollTop += step;
            scrolled = true;
          } else if (lastClientY < rect.top + 24 && scrollEl.scrollTop > 0) {
            const step = Math.min(24, Math.max(6, Math.round((rect.top + 24 - lastClientY) * 0.35)));
            scrollEl.scrollTop = Math.max(0, scrollEl.scrollTop - step);
            scrolled = true;
          }
          if (scrolled) {
            updateMarqueeAt(lastClientX, lastClientY);
          }
        }
      }
      rafId = window.requestAnimationFrame(tickAutoScroll);
    };

    const onPointerMove = (ev: PointerEvent) => {
      lastClientX = ev.clientX;
      lastClientY = ev.clientY;
      if (!isDraggingMarquee) {
        if (Math.abs(ev.clientX - startClientX) < 5 && Math.abs(ev.clientY - startClientY) < 5) {
          return;
        }
        isDraggingMarquee = true;
        suppressNextCanvasClickRef.current = true;
        setSelectionToolbarRect(null);
        setNoteContextMenu(null);
        setFocusedContainerId(null);
        window.getSelection()?.removeAllRanges();
        if (document.activeElement instanceof HTMLElement && document.activeElement.isContentEditable) {
          document.activeElement.blur();
        }
        rafId = window.requestAnimationFrame(tickAutoScroll);
      }
      ev.preventDefault();
      updateMarqueeAt(ev.clientX, ev.clientY);
    };

    const finishMarquee = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', finishMarquee);
      window.removeEventListener('pointercancel', finishMarquee);
      if (isDraggingMarquee) {
        setMarqueeBox(null);
        window.setTimeout(() => {
          suppressNextCanvasClickRef.current = false;
        }, 0);
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', finishMarquee);
    window.addEventListener('pointercancel', finishMarquee);
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (suppressNextCanvasClickRef.current) {
      suppressNextCanvasClickRef.current = false;
      return;
    }
    if (isActiveTabLocked || containerInteraction || marqueeBox) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('[data-note-container-id], [data-canvas-attachment-id], .nb-flow-editor')) return;

    const sel = window.getSelection();
    if (sel && !sel.isCollapsed && sel.toString().trim()) return;

    const canvasEl = canvasAreaRef.current;
    if (!canvasEl) return;

    const rect = canvasEl.getBoundingClientRect();
    const { effectiveScale: scale, shiftX } = canvasViewportRef.current;
    const relX = (e.clientX - rect.left) / scale;
    const relY = (e.clientY - rect.top) / scale;

    const { x, y, width } = computeNewBoxPlacementOnCanvas({
      relX,
      relY,
      shiftX,
      viewportWidth: canvasViewportWidth,
      defaultWidth: 320,
    });

    lastCanvasCursorPosRef.current = { x, y };
    setSelectedContainerId(null);
    setSelectedAttachmentId(null);

    const nowIso = new Date().toISOString();
    const newId = generateNotebookId('nc');
    const newBox: NoteContainer = {
      id: newId,
      x,
      y,
      width,
      htmlContent: '',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    updateActivePage((pg) => {
      // Prune any previously left-behind empty containers before spawning the new one
      const nonEmpty = (pg.noteContainers || []).filter((c) => {
        const el = containerElsRef.current[c.id];
        return hasHtmlRenderableContent(el ? el.innerHTML : c.htmlContent);
      });
      return {
        ...pg,
        noteContainers: [...nonEmpty, newBox],
      };
    });
    setSelectionToolbarRect(null);
    activeEditorTargetRef.current = { type: 'container', id: newId };
    setFocusedContainerId(newId);
    setPendingFocusContainerId(newId);
  };

  // Tab operations
  const openTabMenuAtElement = (tabId: string, anchorEl: HTMLElement | null) => {
    if (!anchorEl) return;
    const rect = anchorEl.getBoundingClientRect();
    setTabMenuAnchor((prev) =>
      prev?.tabId === tabId ? null : { tabId, top: rect.bottom + 4, left: rect.left }
    );
  };

  const handleAddTab = () => {
    if (!activeNotebook) return;
    const nowIso = new Date().toISOString();
    const basePage = createEmptyPage('', nowIso);
    const newPage: NotebookPage = {
      ...basePage,
      lastEditedBy: activeNotebook.historyDisabled ? undefined : authorDisplayName,
      ...(viewPrefs.alwaysCreateRuleLines && viewPrefs.defaultRuleLines !== 'none'
        ? {
            ruleLines: viewPrefs.defaultRuleLines,
            ruleLineColor: viewPrefs.defaultRuleLineColor,
          }
        : {}),
    };
    const nextIdx = activeNotebook.tabs.length;
    const newTab: NotebookTab = {
      id: generateNotebookId('tab'),
      name: `Nova Seção ${nextIdx + 1}`,
      color: TAB_COLOR_ORDER[nextIdx % TAB_COLOR_ORDER.length],
      pages: [newPage],
      activePageId: newPage.id,
      createdAt: nowIso,
    };

    updateActiveNotebook((nb) => ({
      ...nb,
      tabs: [...nb.tabs, newTab],
      activeTabId: newTab.id,
    }));
    setRenamingTabId(newTab.id);
    setTabNameDraft(newTab.name);
    setTabMenuAnchor(null);
    externalSyncCounterRef.current += 1;
    setEditorSyncKey(`newtab-${externalSyncCounterRef.current}`);
  };

  const handleSelectTab = (tabId: string) => {
    if (!activeNotebook || tabId === activeNotebook.activeTabId) return;
    const hadPendingAutoVersion = Boolean(pendingAutoVersionPageIdRef.current);
    flushPendingAutoPageVersion(0);
    setTabMenuAnchor(null);
    setConfirmDeletePageId(null);
    setUnlockInput('');
    setUnlockError('');
    setWorkspace((prev) => {
      const target =
        prev.notebooks.find((n) => n.id === prev.activeNotebookId) || prev.notebooks[0];
      if (!target || target.activeTabId === tabId) return prev;
      if (!hadPendingAutoVersion && !hasPendingCloudSync(userKey)) {
        skipNextCloudSaveRef.current = true;
      }
      return {
        ...prev,
        notebooks: prev.notebooks.map((nb) =>
          nb.id === target.id ? { ...nb, activeTabId: tabId } : nb
        ),
      };
    });
  };

  const commitRenameTab = (tabId: string) => {
    const trimmed = tabNameDraft.trim();
    setRenamingTabId(null);
    if (!trimmed) return;
    updateActiveNotebook((nb) => ({
      ...nb,
      tabs: nb.tabs.map((t) => (t.id === tabId ? { ...t, name: trimmed } : t)),
    }));
  };

  const handleChangeTabColor = (tabId: string, color: NotebookTabColor) => {
    updateActiveNotebook((nb) => ({
      ...nb,
      tabs: nb.tabs.map((t) => (t.id === tabId ? { ...t, color } : t)),
    }));
  };

  const handleMoveTab = (tabId: string, dir: -1 | 1) => {
    updateActiveNotebook((nb) => {
      const idx = nb.tabs.findIndex((t) => t.id === tabId);
      const targetIdx = idx + dir;
      if (idx < 0 || targetIdx < 0 || targetIdx >= nb.tabs.length) return nb;
      const next = [...nb.tabs];
      const [moved] = next.splice(idx, 1);
      next.splice(targetIdx, 0, moved);
      return { ...nb, tabs: next };
    });
  };

  const handleMoveTabToEdge = (tabId: string, edge: 'start' | 'end') => {
    updateActiveNotebook((nb) => {
      const idx = nb.tabs.findIndex((t) => t.id === tabId);
      if (idx < 0) return nb;
      const next = [...nb.tabs];
      const [moved] = next.splice(idx, 1);
      if (edge === 'start') next.unshift(moved);
      else next.push(moved);
      return { ...nb, tabs: next };
    });
    setSectionDialog(null);
    onNotify?.('success', edge === 'start' ? 'Seção movida para o início' : 'Seção movida para o fim');
  };

  const isTabLocked = useCallback(
    (tab: NotebookTab | null | undefined): boolean =>
      Boolean(tab?.passwordHash && !unlockedTabIds[tab.id]),
    [unlockedTabIds]
  );

  const handleDuplicateTab = (tabId: string) => {
    const source = activeNotebook?.tabs.find((t) => t.id === tabId);
    if (!source) return;
    if (isTabLocked(source)) {
      onNotify?.(
        'warning',
        'Seção protegida por senha',
        'Desbloqueie a seção antes de copiá-la.'
      );
      return;
    }
    const nowIso = new Date().toISOString();
    const clonedPages: NotebookPage[] = source.pages.map((pg) => ({
      ...pg,
      id: generateNotebookId('pg'),
      noteContainers: pg.noteContainers?.map((c) => ({
        ...c,
        id: generateNotebookId('nc'),
        createdAt: nowIso,
        updatedAt: nowIso,
      })),
      checklist: pg.checklist.map((c) => ({ ...c, id: generateNotebookId('chk') })),
      attachments: pg.attachments.map((a) => ({ ...a, id: generateNotebookId('att') })),
      createdAt: nowIso,
      updatedAt: nowIso,
    }));
    const copyTab: NotebookTab = {
      ...source,
      id: generateNotebookId('tab'),
      name: `${source.name} (Cópia)`,
      pages: clonedPages,
      activePageId: clonedPages[0]?.id || '',
      createdAt: nowIso,
    };
    updateActiveNotebook((nb) => ({
      ...nb,
      tabs: [...nb.tabs, copyTab],
      activeTabId: copyTab.id,
    }));
    setSectionDialog(null);
    onNotify?.('success', 'Seção copiada', copyTab.name);
  };

  const handleMergeTabInto = (sourceTabId: string, targetTabId: string, removeSource: boolean) => {
    if (!targetTabId || sourceTabId === targetTabId) return;
    const source = activeNotebook?.tabs.find((t) => t.id === sourceTabId);
    const target = activeNotebook?.tabs.find((t) => t.id === targetTabId);
    if (!source || !target) return;
    if (isTabLocked(source) || isTabLocked(target)) {
      onNotify?.(
        'warning',
        'Seção protegida por senha',
        'Desbloqueie as seções protegidas antes de mesclá-las.'
      );
      return;
    }
    const nowIso = new Date().toISOString();
    const clonedPages: NotebookPage[] = source.pages.map((pg) => ({
      ...pg,
      id: generateNotebookId('pg'),
      noteContainers: pg.noteContainers?.map((c) => ({
        ...c,
        id: generateNotebookId('nc'),
        updatedAt: nowIso,
      })),
      checklist: pg.checklist.map((c) => ({ ...c, id: generateNotebookId('chk') })),
      attachments: pg.attachments.map((a) => ({ ...a, id: generateNotebookId('att') })),
      updatedAt: nowIso,
    }));

    updateActiveNotebook((nb) => {
      let nextTabs = nb.tabs.map((t) =>
        t.id === targetTabId ? { ...t, pages: [...t.pages, ...clonedPages] } : t
      );
      if (removeSource && nextTabs.length > 1) {
        nextTabs = nextTabs.filter((t) => t.id !== sourceTabId);
      }
      return {
        ...nb,
        tabs: nextTabs,
        activeTabId: targetTabId,
        reminders: removeSource
          ? nb.reminders.map((r) =>
              r.tabId === sourceTabId ? { ...r, tabId: targetTabId } : r
            )
          : nb.reminders,
      };
    });
    setSectionDialog(null);
    onNotify?.('success', 'Seção mesclada com sucesso');
  };

  const handleCopyTabLink = async (tab: NotebookTab) => {
    const base =
      typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}`
        : '';
    const link = `${base}?nbTab=${encodeURIComponent(tab.id)}`;
    const ok = await copyTextToClipboard(link);
    if (ok) {
      onNotify?.('success', 'Link da seção copiado', tab.name);
    }
  };

  const handleExportTabFormat = async (
    tab: NotebookTab,
    format: ExportFormat,
    customBaseName?: string
  ) => {
    if (!activeNotebook) return;
    if (isTabLocked(tab)) {
      onNotify?.(
        'warning',
        'Seção protegida por senha',
        'Desbloqueie a seção antes de exportá-la.'
      );
      return;
    }
    setIsExportingSection(true);
    try {
      const ctx = {
        workspace: workspaceRef.current,
        notebook: activeNotebook,
        tab,
        page: tab.pages[0] || activePage || createEmptyPage('Página'),
        unlockedTabIds,
      };
      const { blob, filename } = await buildExportBlobForFormat(
        'section',
        format,
        ctx,
        customBaseName || tab.name
      );

      const pickerWin = window as Window & {
        showSaveFilePicker?: (opts: {
          suggestedName?: string;
        }) => Promise<{
          createWritable: () => Promise<{
            write: (data: Blob) => Promise<void>;
            close: () => Promise<void>;
          }>;
        }>;
      };

      let savedViaPicker = false;
      if (typeof pickerWin.showSaveFilePicker === 'function') {
        try {
          const handle = await pickerWin.showSaveFilePicker({ suggestedName: filename });
          const writable = await handle.createWritable();
          await writable.write(blob);
          await writable.close();
          savedViaPicker = true;
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') {
            return;
          }
          // Fallback to browser download when picker is restricted inside iframe
        }
      }

      if (!savedViaPicker) {
        downloadBlob(blob, filename);
      }

      setSectionDialog(null);
      onNotify?.('success', 'Seção exportada com sucesso', filename);
    } catch (err) {
      onNotify?.(
        'error',
        'Erro ao exportar seção',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setIsExportingSection(false);
    }
  };

  const handleSaveSectionPassword = async (tabId: string) => {
    setPasswordError('');
    const targetTab = activeNotebook?.tabs.find((t) => t.id === tabId);
    if (!targetTab) return;
    if (targetTab.passwordHash) {
      if (!currentPasswordDraft) {
        setPasswordError('Informe a senha atual para alterar a proteção.');
        return;
      }
      const validCurrent = await verifySectionPassword(currentPasswordDraft, targetTab.passwordHash);
      if (!validCurrent) {
        setPasswordError('A senha atual informada está incorreta.');
        return;
      }
    }
    if (!passwordDraft.trim()) {
      setPasswordError('Informe uma senha para proteger a seção.');
      return;
    }
    if (passwordDraft !== passwordConfirmDraft) {
      setPasswordError('A confirmação da senha não confere.');
      return;
    }
    const hash = await createSectionPasswordHash(passwordDraft);
    updateActiveNotebook((nb) => ({
      ...nb,
      tabs: nb.tabs.map((t) => (t.id === tabId ? { ...t, passwordHash: hash } : t)),
    }));
    setUnlockedTabIds((prev) => ({ ...prev, [tabId]: true }));
    setCurrentPasswordDraft('');
    setPasswordDraft('');
    setPasswordConfirmDraft('');
    setSectionDialog(null);
    onNotify?.('success', 'Seção protegida por senha');
  };

  const handleRemoveSectionPassword = async (tabId: string) => {
    setPasswordError('');
    const targetTab = activeNotebook?.tabs.find((t) => t.id === tabId);
    if (!targetTab?.passwordHash) return;
    if (!currentPasswordDraft) {
      setPasswordError('Informe a senha atual para remover a proteção.');
      return;
    }
    const validCurrent = await verifySectionPassword(currentPasswordDraft, targetTab.passwordHash);
    if (!validCurrent) {
      setPasswordError('A senha atual informada está incorreta.');
      return;
    }
    updateActiveNotebook((nb) => ({
      ...nb,
      tabs: nb.tabs.map((t) => (t.id === tabId ? { ...t, passwordHash: undefined } : t)),
    }));
    setCurrentPasswordDraft('');
    setPasswordDraft('');
    setPasswordConfirmDraft('');
    setSectionDialog(null);
    onNotify?.('info', 'Proteção por senha removida');
  };

  const handleUnlockTabSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTab?.passwordHash) return;
    const valid = await verifySectionPassword(unlockInput, activeTab.passwordHash);
    if (valid) {
      const targetTabId = activeTab.id;
      const shouldUpgradeHash = isLegacySectionPasswordHash(activeTab.passwordHash);
      const plainPassword = unlockInput;
      setUnlockedTabIds((prev) => ({ ...prev, [targetTabId]: true }));
      setUnlockInput('');
      setUnlockError('');
      if (shouldUpgradeHash) {
        void createSectionPasswordHash(plainPassword).then((upgradedHash) => {
          updateActiveNotebook((nb) => ({
            ...nb,
            tabs: nb.tabs.map((t) =>
              t.id === targetTabId ? { ...t, passwordHash: upgradedHash } : t
            ),
          }));
        });
      }
    } else {
      setUnlockError('Senha incorreta.');
    }
  };

  const handleDeleteTab = (tabId: string) => {
    if (!activeNotebook || activeNotebook.tabs.length <= 1) return;
    const targetTab = activeNotebook.tabs.find((t) => t.id === tabId);
    if (isTabLocked(targetTab)) {
      onNotify?.(
        'warning',
        'Seção protegida por senha',
        'Desbloqueie a seção antes de excluí-la.'
      );
      return;
    }
    updateActiveNotebook((nb) => {
      const remaining = nb.tabs.filter((t) => t.id !== tabId);
      const nextActiveTabId =
        nb.activeTabId === tabId ? remaining[0].id : nb.activeTabId;
      return {
        ...nb,
        tabs: remaining,
        activeTabId: nextActiveTabId,
        reminders: nb.reminders.map((r) =>
          r.tabId === tabId ? { ...r, tabId: undefined, pageId: undefined } : r
        ),
      };
    });
    setTabMenuAnchor(null);
    onNotify?.('info', 'Aba removida');
  };

  // Page operations
  const openPageMenuAt = (pageId: string, top: number, left: number) => {
    setTabMenuAnchor(null);
    setPageMenuAnchor((prev) =>
      prev?.pageId === pageId && Math.abs(prev.top - top) < 4 && Math.abs(prev.left - left) < 4
        ? null
        : { pageId, top, left }
    );
  };

  const handleAddPageBelow = useCallback(
    (afterPageId?: string) => {
      if (!activeNotebook) return;
      const nowIso = new Date().toISOString();
      const basePage = createEmptyPage('', nowIso);
      const newPage: NotebookPage = {
        ...basePage,
        lastEditedBy: activeNotebook.historyDisabled ? undefined : authorDisplayName,
        ...(viewPrefs.alwaysCreateRuleLines && viewPrefs.defaultRuleLines !== 'none'
          ? {
              ruleLines: viewPrefs.defaultRuleLines,
              ruleLineColor: viewPrefs.defaultRuleLineColor,
            }
          : {}),
      };
      updateActiveNotebook((nb) => ({
        ...nb,
        tabs: nb.tabs.map((t) => {
          if (t.id !== nb.activeTabId) return t;
          const idx = afterPageId ? t.pages.findIndex((p) => p.id === afterPageId) : -1;
          const nextPages = [...t.pages];
          if (idx >= 0) {
            nextPages.splice(idx + 1, 0, newPage);
          } else {
            nextPages.push(newPage);
          }
          return { ...t, pages: nextPages, activePageId: newPage.id };
        }),
      }));
      setConfirmDeletePageId(null);
      setPageMenuAnchor(null);
      externalSyncCounterRef.current += 1;
      setEditorSyncKey(`newpg-${externalSyncCounterRef.current}`);
      window.setTimeout(() => pageTitleInputRef.current?.focus(), 0);
    },
    [
      activeNotebook,
      authorDisplayName,
      updateActiveNotebook,
      viewPrefs.alwaysCreateRuleLines,
      viewPrefs.defaultRuleLineColor,
      viewPrefs.defaultRuleLines,
    ]
  );

  const handleAddPage = () => handleAddPageBelow(activePage?.id);

  const handleSelectPage = (tabId: string, pageId: string) => {
    setConfirmDeletePageId(null);
    setPageMenuAnchor(null);
    if (autoVersionTimerRef.current !== null) {
      window.clearTimeout(autoVersionTimerRef.current);
      autoVersionTimerRef.current = null;
    }
    const hadPendingEditPageId = pendingAutoVersionPageIdRef.current;
    pendingAutoVersionPageIdRef.current = null;

    const nowIso = new Date().toISOString();
    setWorkspace((prev) => {
      const target =
        prev.notebooks.find((n) => n.id === prev.activeNotebookId) || prev.notebooks[0];
      if (!target) return prev;

      let didMutateContent = false;
      let didChangeSelection = target.activeTabId !== tabId;

      const nextTabs = target.tabs.map((t) => {
        // Auto-snapshot current active page before switching away if it was edited and history is active
        const withSnapshot =
          t.id === target.activeTabId && !target.historyDisabled
            ? t.pages.map((p) => {
                if (p.id !== t.activePageId || p.id === pageId) return p;
                if (hadPendingEditPageId !== p.id) return p;
                if (!hasPageSnapshotContent(p)) return p;
                const nextVersions = createPageVersionSnapshot(p, nowIso, authorDisplayName);
                if (nextVersions === p.versions) return p;
                didMutateContent = true;
                return { ...p, versions: nextVersions };
              })
            : t.pages;

        if (t.id !== tabId) {
          return withSnapshot === t.pages ? t : { ...t, pages: withSnapshot };
        }

        if (t.activePageId !== pageId) {
          didChangeSelection = true;
        }
        const nextPages = withSnapshot.map((p) => {
          if (p.id === pageId && p.isUnread) {
            didMutateContent = true;
            return { ...p, isUnread: false };
          }
          return p;
        });
        return {
          ...t,
          activePageId: pageId,
          pages: nextPages,
        };
      });

      if (!didMutateContent && !didChangeSelection) return prev;

      if (!didMutateContent) {
        if (!hasPendingCloudSync(userKey)) {
          skipNextCloudSaveRef.current = true;
        }
        return {
          ...prev,
          notebooks: prev.notebooks.map((nb) =>
            nb.id === target.id ? { ...nb, activeTabId: tabId, tabs: nextTabs } : nb
          ),
        };
      }

      return {
        ...prev,
        notebooks: prev.notebooks.map((nb) =>
          nb.id === target.id
            ? { ...nb, activeTabId: tabId, tabs: nextTabs, updatedAt: nowIso }
            : nb
        ),
        updatedAt: nowIso,
      };
    });
  };

  const commitRenamePage = (pageId: string) => {
    const trimmed = pageNameDraft.trim();
    setRenamingPageId(null);
    updateActiveNotebook((nb) => ({
      ...nb,
      tabs: nb.tabs.map((t) =>
        t.id === nb.activeTabId
          ? {
              ...t,
              pages: t.pages.map((p) =>
                p.id === pageId
                  ? { ...p, title: trimmed, updatedAt: new Date().toISOString() }
                  : p
              ),
            }
          : t
      ),
    }));
  };

  const handleTogglePinPage = (pageId: string) => {
    updateActiveNotebook((nb) => ({
      ...nb,
      tabs: nb.tabs.map((t) => {
        if (t.id !== nb.activeTabId) return t;
        const idx = t.pages.findIndex((p) => p.id === pageId);
        if (idx < 0) return t;
        const target = t.pages[idx];
        const nextPinned = !target.isPinned;
        const updated = { ...target, isPinned: nextPinned };
        const nextPages = [...t.pages];
        nextPages.splice(idx, 1);
        if (nextPinned) {
          nextPages.unshift(updated);
        } else {
          nextPages.splice(idx, 0, updated);
        }
        return { ...t, pages: nextPages };
      }),
    }));
  };

  const clonePageWithFreshIds = (pg: NotebookPage, nowIso: string, titleOverride?: string): NotebookPage => ({
    ...pg,
    id: generateNotebookId('pg'),
    title: titleOverride !== undefined ? titleOverride : pg.title,
    noteContainers: pg.noteContainers?.map((c) => ({
      ...c,
      id: generateNotebookId('nc'),
      createdAt: nowIso,
      updatedAt: nowIso,
    })),
    isPinned: false,
    isUnread: false,
    checklist: pg.checklist.map((c) => ({ ...c, id: generateNotebookId('chk') })),
    attachments: pg.attachments.map((a) => ({ ...a, id: generateNotebookId('att') })),
    versions: pg.versions?.map((v) => ({ ...v, id: generateNotebookId('ver') })),
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  const handleDuplicatePage = (pg: NotebookPage) => {
    const nowIso = new Date().toISOString();
    const copy = clonePageWithFreshIds(
      pg,
      nowIso,
      pg.title ? `${pg.title} (Cópia)` : 'Cópia sem título'
    );
    updateActiveNotebook((nb) => ({
      ...nb,
      tabs: nb.tabs.map((t) =>
        t.id === nb.activeTabId
          ? { ...t, pages: [...t.pages, copy], activePageId: copy.id }
          : t
      ),
    }));
    onNotify?.('success', 'Página duplicada');
  };

  const handleCutPage = (pg: NotebookPage) => {
    if (!activeNotebook || !activeTab) return;
    setPageClipboard({
      mode: 'cut',
      sourceNotebookId: activeNotebook.id,
      sourceTabId: activeTab.id,
      page: pg,
    });
    onNotify?.('info', 'Página recortada', pg.title || 'Página sem título');
  };

  const handleCopyPageToClipboard = (pg: NotebookPage) => {
    if (!activeNotebook || !activeTab) return;
    setPageClipboard({
      mode: 'copy',
      sourceNotebookId: activeNotebook.id,
      sourceTabId: activeTab.id,
      page: pg,
    });
    onNotify?.('info', 'Página copiada', pg.title || 'Página sem título');
  };

  const handlePastePageAfter = (afterPageId: string) => {
    if (!pageClipboard || !activeNotebook || !activeTab) return;
    const nowIso = new Date().toISOString();
    const isSameTabCut =
      pageClipboard.mode === 'cut' &&
      pageClipboard.sourceNotebookId === activeNotebook.id &&
      pageClipboard.sourceTabId === activeTab.id;

    if (isSameTabCut && pageClipboard.page.id === afterPageId) {
      setPageClipboard(null);
      return;
    }

    const pasted =
      pageClipboard.mode === 'cut'
        ? { ...pageClipboard.page, isUnread: false, updatedAt: nowIso }
        : clonePageWithFreshIds(
            pageClipboard.page,
            nowIso,
            pageClipboard.page.title ? `${pageClipboard.page.title} (Cópia)` : ''
          );

    setWorkspace((prev) => ({
      ...prev,
      notebooks: prev.notebooks.map((nb) => {
        const shouldRemoveFromSource =
          pageClipboard.mode === 'cut' && nb.id === pageClipboard.sourceNotebookId;
        const shouldInsertInTarget = nb.id === activeNotebook.id;
        if (!shouldRemoveFromSource && !shouldInsertInTarget) return nb;

        return {
          ...nb,
          tabs: nb.tabs.map((tab) => {
            let nextPages = [...tab.pages];
            let nextActivePageId = tab.activePageId;

            if (shouldRemoveFromSource && tab.id === pageClipboard.sourceTabId && !isSameTabCut) {
              const filtered = nextPages.filter((p) => p.id !== pageClipboard.page.id);
              nextPages = filtered.length > 0 ? filtered : [createEmptyPage('', nowIso)];
              if (nextActivePageId === pageClipboard.page.id) {
                nextActivePageId = nextPages[0].id;
              }
            }

            if (shouldInsertInTarget && tab.id === activeTab.id) {
              if (isSameTabCut) {
                nextPages = nextPages.filter((p) => p.id !== pageClipboard.page.id);
              }
              const targetIdx = nextPages.findIndex((p) => p.id === afterPageId);
              if (targetIdx >= 0) {
                nextPages.splice(targetIdx + 1, 0, pasted);
              } else {
                nextPages.push(pasted);
              }
              nextActivePageId = pasted.id;
            }

            return { ...tab, pages: nextPages, activePageId: nextActivePageId };
          }),
          updatedAt: nowIso,
        };
      }),
      updatedAt: nowIso,
    }));

    if (pageClipboard.mode === 'cut') {
      setPageClipboard(null);
    }
    externalSyncCounterRef.current += 1;
    setEditorSyncKey(`pastepg-${externalSyncCounterRef.current}`);
    onNotify?.('success', 'Página colada');
  };

  const handleCopyPageLink = async (tabId: string, pg: NotebookPage) => {
    const base =
      typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}`
        : '';
    const link = `${base}?nbTab=${encodeURIComponent(tabId)}&nbPage=${encodeURIComponent(pg.id)}`;
    const ok = await copyTextToClipboard(link);
    if (ok) {
      onNotify?.('success', 'Link da página copiado', pg.title || 'Página sem título');
    }
  };

  const openMoveCopyPageModal = useCallback(
    (pageId: string) => {
      if (!activeNotebook || !activeTab) return;
      setMovePageTargetNotebookId(activeNotebook.id);
      const otherTab = activeNotebook.tabs.find((t) => t.id !== activeTab.id);
      setMovePageTargetTabId(otherTab?.id || activeTab.id);
      setPageDialog({ type: 'moveCopy', pageId });
    },
    [activeNotebook, activeTab]
  );

  const handleMoveOrCopyPageTo = (
    pageId: string,
    targetNotebookId: string,
    targetTabId: string,
    mode: 'move' | 'copy'
  ) => {
    if (!activeNotebook || !activeTab) return;
    const sourcePage = activeTab.pages.find((p) => p.id === pageId);
    if (!sourcePage) return;

    if (mode === 'move' && targetNotebookId === activeNotebook.id && targetTabId === activeTab.id) {
      setPageDialog(null);
      return;
    }

    const nowIso = new Date().toISOString();
    const clonedForTarget = clonePageWithFreshIds(sourcePage, nowIso);
    const pageForTarget =
      mode === 'move'
        ? { ...sourcePage, isPinned: false, updatedAt: nowIso }
        : clonedForTarget;

    setWorkspace((prev) => ({
      ...prev,
      activeNotebookId: targetNotebookId,
      notebooks: prev.notebooks.map((nb) => {
        const isSourceNb = nb.id === activeNotebook.id;
        const isTargetNb = nb.id === targetNotebookId;
        if (!isSourceNb && !isTargetNb) return nb;

        return {
          ...nb,
          activeTabId: isTargetNb ? targetTabId : nb.activeTabId,
          tabs: nb.tabs.map((tab) => {
            let nextPages = [...tab.pages];
            let nextActivePageId = tab.activePageId;

            if (mode === 'move' && isSourceNb && tab.id === activeTab.id) {
              const filtered = nextPages.filter((p) => p.id !== pageId);
              nextPages = filtered.length > 0 ? filtered : [createEmptyPage('', nowIso)];
              if (nextActivePageId === pageId) {
                nextActivePageId = nextPages[0].id;
              }
            }

            if (isTargetNb && tab.id === targetTabId) {
              nextPages.push(pageForTarget);
              nextActivePageId = pageForTarget.id;
            }

            return { ...tab, pages: nextPages, activePageId: nextActivePageId };
          }),
          updatedAt: nowIso,
        };
      }),
      updatedAt: nowIso,
    }));

    setPageDialog(null);
    externalSyncCounterRef.current += 1;
    setEditorSyncKey(`mvpg-${externalSyncCounterRef.current}`);
    onNotify?.(
      'success',
      mode === 'move' ? 'Página movida' : 'Página copiada',
      sourcePage.title || 'Página sem título'
    );
  };

  const handleIndentPage = (pageId: string, delta: 1 | -1) => {
    updateActiveNotebook((nb) => ({
      ...nb,
      tabs: nb.tabs.map((t) => {
        if (t.id !== nb.activeTabId) return t;
        return {
          ...t,
          pages: t.pages.map((p) => {
            if (p.id !== pageId) return p;
            const current = p.indentLevel || 0;
            const next = Math.min(2, Math.max(0, current + delta)) as 0 | 1 | 2;
            return { ...p, indentLevel: next === 0 ? undefined : next };
          }),
        };
      }),
    }));
  };

  const handleMovePageOrder = (pageId: string, dir: -1 | 1) => {
    updateActiveNotebook((nb) => ({
      ...nb,
      tabs: nb.tabs.map((t) => {
        if (t.id !== nb.activeTabId) return t;
        const idx = t.pages.findIndex((p) => p.id === pageId);
        const targetIdx = idx + dir;
        if (idx < 0 || targetIdx < 0 || targetIdx >= t.pages.length) return t;
        const next = [...t.pages];
        const [moved] = next.splice(idx, 1);
        next.splice(targetIdx, 0, moved);
        return { ...t, pages: next };
      }),
    }));
  };

  useEffect(() => {
    return () => {
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, []);

  useEffect(() => {
    if (!pagesAreaContextMenu) return;
    const handleOutside = (e: MouseEvent) => {
      if (pagesAreaMenuRef.current && !pagesAreaMenuRef.current.contains(e.target as Node)) {
        setPagesAreaContextMenu(null);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPagesAreaContextMenu(null);
    };
    const handleResize = () => setPagesAreaContextMenu(null);
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
      window.removeEventListener('resize', handleResize);
    };
  }, [pagesAreaContextMenu]);

  const startReorderDrag = (
    e: React.PointerEvent<HTMLElement>,
    options: {
      kind: 'tab' | 'page';
      sourceId: string;
      label: string;
      accentColor?: string;
      axis: 'horizontal' | 'vertical';
    }
  ) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, [data-reorder-ignore="true"]')) {
      return;
    }

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    let isDragging = false;
    let latestSlot: DropSlot | null = null;
    let latestClientX = startClientX;
    let latestClientY = startClientY;
    let rafId = 0;

    const getOrderedRects = (): ItemRectSnapshot[] => {
      const nb = workspaceRef.current.notebooks.find(
        (n) => n.id === workspaceRef.current.activeNotebookId
      );
      if (!nb) return [];
      if (options.kind === 'tab') {
        const res: ItemRectSnapshot[] = [];
        for (const tab of nb.tabs) {
          const el = tabItemElsRef.current[tab.id];
          if (!el) continue;
          const r = el.getBoundingClientRect();
          res.push({ id: tab.id, left: r.left, right: r.right, top: r.top, bottom: r.bottom });
        }
        return res;
      }
      const tab = nb.tabs.find((t) => t.id === nb.activeTabId);
      if (!tab) return [];
      const res: ItemRectSnapshot[] = [];
      for (const pg of tab.pages) {
        const el = pageItemElsRef.current[pg.id];
        if (!el) continue;
        const r = el.getBoundingClientRect();
        res.push({ id: pg.id, left: r.left, right: r.right, top: r.top, bottom: r.bottom });
      }
      return res;
    };

    const updateDragAt = (clientX: number, clientY: number) => {
      const rects = getOrderedRects();
      const slot = resolveDropSlotFromRects(
        rects,
        options.sourceId,
        clientX,
        clientY,
        options.axis
      );
      latestSlot = slot;
      setReorderDrag({
        kind: options.kind,
        sourceId: options.sourceId,
        label: options.label,
        accentColor: options.accentColor,
        axis: options.axis,
        clientX,
        clientY,
        dropSlot: slot,
      });
    };

    const tickAutoScroll = () => {
      if (isDragging) {
        if (options.kind === 'tab' && options.axis === 'horizontal' && tabsBarRef.current) {
          const el = tabsBarRef.current;
          const r = el.getBoundingClientRect();
          let scrolled = false;
          if (latestClientX > r.right - 28) {
            el.scrollLeft += 10;
            scrolled = true;
          } else if (latestClientX < r.left + 28 && el.scrollLeft > 0) {
            el.scrollLeft = Math.max(0, el.scrollLeft - 10);
            scrolled = true;
          }
          if (scrolled) updateDragAt(latestClientX, latestClientY);
        } else if (options.kind === 'page' && pagesListScrollRef.current) {
          const el = pagesListScrollRef.current;
          const r = el.getBoundingClientRect();
          let scrolled = false;
          if (latestClientY > r.bottom - 24) {
            el.scrollTop += 10;
            scrolled = true;
          } else if (latestClientY < r.top + 24 && el.scrollTop > 0) {
            el.scrollTop = Math.max(0, el.scrollTop - 10);
            scrolled = true;
          }
          if (scrolled) updateDragAt(latestClientX, latestClientY);
        }
      }
      rafId = window.requestAnimationFrame(tickAutoScroll);
    };

    const onPointerMove = (ev: PointerEvent) => {
      latestClientX = ev.clientX;
      latestClientY = ev.clientY;
      if (!isDragging) {
        if (
          Math.abs(ev.clientX - startClientX) < 5 &&
          Math.abs(ev.clientY - startClientY) < 5
        ) {
          return;
        }
        isDragging = true;
        suppressReorderClickRef.current = true;
        setTabMenuAnchor(null);
        setPageMenuAnchor(null);
        document.body.style.cursor = 'grabbing';
        document.body.style.userSelect = 'none';
        window.getSelection()?.removeAllRanges();
        rafId = window.requestAnimationFrame(tickAutoScroll);
      }
      ev.preventDefault();
      updateDragAt(ev.clientX, ev.clientY);
    };

    const finishDrag = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', finishDrag);
      window.removeEventListener('pointercancel', finishDrag);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';

      if (isDragging) {
        setReorderDrag(null);
        if (latestSlot) {
          const { targetId, position } = latestSlot;
          if (options.kind === 'tab') {
            updateActiveNotebook((nb) => {
              const nextTabs = reorderByDropSlot(nb.tabs, options.sourceId, targetId, position);
              return nextTabs === nb.tabs ? nb : { ...nb, tabs: nextTabs };
            });
          } else {
            updateActiveNotebook((nb) => {
              const currentTab = nb.tabs.find((t) => t.id === nb.activeTabId);
              if (!currentTab) return nb;
              const nextPages = reorderByDropSlot(
                currentTab.pages,
                options.sourceId,
                targetId,
                position
              );
              if (nextPages === currentTab.pages) return nb;
              return {
                ...nb,
                tabs: nb.tabs.map((t) =>
                  t.id === nb.activeTabId ? { ...t, pages: nextPages } : t
                ),
              };
            });
          }
        }
        window.setTimeout(() => {
          suppressReorderClickRef.current = false;
        }, 0);
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);
  };

  const handleAdjustPanelWidth = (delta: number) => {
    setPagesPanelWidth((prev) =>
      Math.min(PANEL_WIDTH_MAX, Math.max(PANEL_WIDTH_MIN, prev + delta))
    );
  };

  useEffect(() => {
    if (!panelResizeDrag) return;
    const prevCursor = document.body.style.cursor;
    const prevUserSelect = document.body.style.userSelect;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const onPointerMove = (ev: PointerEvent) => {
      const dx = panelResizeDrag.startClientX - ev.clientX;
      const nextWidth = Math.min(
        PANEL_WIDTH_MAX,
        Math.max(PANEL_WIDTH_MIN, Math.round(panelResizeDrag.startWidth + dx))
      );
      setPagesPanelWidth(nextWidth);
    };

    const onPointerUp = () => {
      setPanelResizeDrag(null);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
      document.body.style.cursor = prevCursor;
      document.body.style.userSelect = prevUserSelect;
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [panelResizeDrag]);

  const handleToggleUnreadPage = useCallback(
    (pageId: string) => {
      updateActiveNotebook((nb) => ({
        ...nb,
        tabs: nb.tabs.map((t) =>
          t.id === nb.activeTabId
            ? {
                ...t,
                pages: t.pages.map((p) =>
                  p.id === pageId ? { ...p, isUnread: !p.isUnread } : p
                ),
              }
            : t
        ),
      }));
    },
    [updateActiveNotebook]
  );

  const handleRestorePageVersion = (pageId: string, versionId: string) => {
    forceDiscreteUndoNextRef.current = true;
    if (autoVersionTimerRef.current !== null) {
      window.clearTimeout(autoVersionTimerRef.current);
      autoVersionTimerRef.current = null;
    }
    pendingAutoVersionPageIdRef.current = null;
    const nowIso = new Date().toISOString();
    updateActiveNotebook((nb) => ({
      ...nb,
      tabs: nb.tabs.map((t) => {
        if (t.id !== nb.activeTabId) return t;
        return {
          ...t,
          pages: t.pages.map((p) => {
            if (p.id !== pageId) return p;
            const targetVersion = p.versions?.find((v) => v.id === versionId);
            if (!targetVersion) return p;
            const backedUpVersions = nb.historyDisabled
              ? p.versions
              : createPageVersionSnapshot(p, nowIso, authorDisplayName);
            const restoredContainers = targetVersion.noteContainers?.map((c) => ({ ...c }));
            prevPageContentRef.current = {
              pageId: p.id,
              title: targetVersion.title,
              htmlContent: targetVersion.htmlContent,
              noteContainers: restoredContainers,
            };
            return {
              ...p,
              title: targetVersion.title,
              htmlContent: targetVersion.htmlContent,
              noteContainers: restoredContainers,
              versions: backedUpVersions,
              updatedAt: nowIso,
            };
          }),
        };
      }),
    }));
    externalSyncCounterRef.current += 1;
    setEditorSyncKey(`restver-${externalSyncCounterRef.current}`);
    setPageDialog(null);
    onNotify?.('success', 'Versão da página restaurada');
  };

  const handleDeletePage = (pageId: string) => {
    const nowIso = new Date().toISOString();
    updateActiveNotebook((nb) => {
      const sourceTab = nb.tabs.find((t) => t.id === nb.activeTabId);
      const removedPage = sourceTab?.pages.find((p) => p.id === pageId);
      const nextTrashedPages =
        sourceTab && removedPage
          ? addTrashedPageEntry(nb, sourceTab, removedPage)
          : nb.trashedPages;

      return {
        ...nb,
        tabs: nb.tabs.map((t) => {
          if (t.id !== nb.activeTabId) return t;
          const remaining = t.pages.filter((p) => p.id !== pageId);
          const safePages = remaining.length > 0 ? remaining : [createEmptyPage('', nowIso)];
          const nextActivePageId =
            t.activePageId === pageId ? safePages[0].id : t.activePageId;
          return { ...t, pages: safePages, activePageId: nextActivePageId };
        }),
        trashedPages: nextTrashedPages,
        reminders: nb.reminders.map((r) =>
          r.pageId === pageId ? { ...r, pageId: undefined } : r
        ),
      };
    });
    setConfirmDeletePageId(null);
    setPageMenuAnchor(null);
    if (pageClipboard?.page.id === pageId) {
      setPageClipboard(null);
    }
    onNotify?.('info', 'Página movida para a lixeira do bloco');
  };

  // ---------- Histórico Ribbon Handlers ----------
  const handleClearSectionVersions = () => {
    if (!activeTab || isActiveTabLocked) return;
    if (autoVersionTimerRef.current !== null) {
      window.clearTimeout(autoVersionTimerRef.current);
      autoVersionTimerRef.current = null;
    }
    pendingAutoVersionPageIdRef.current = null;
    updateActiveNotebook((nb) => ({
      ...nb,
      tabs: nb.tabs.map((t) => (t.id === activeTab.id ? clearVersionsInTab(t) : t)),
    }));
    onNotify?.('info', 'Todas as versões da seção foram excluídas');
  };

  const handleClearNotebookVersions = () => {
    if (!activeNotebook) return;
    if (autoVersionTimerRef.current !== null) {
      window.clearTimeout(autoVersionTimerRef.current);
      autoVersionTimerRef.current = null;
    }
    pendingAutoVersionPageIdRef.current = null;
    updateActiveNotebook((nb) => clearVersionsInNotebook(nb, unlockedTabIds));
    onNotify?.('info', 'Todas as versões do bloco de anotações foram excluídas');
  };

  const handleRestoreTrashedPage = (trashedId: string) => {
    updateActiveNotebook((nb) => restoreTrashedPageInNotebook(nb, trashedId));
    externalSyncCounterRef.current += 1;
    setEditorSyncKey(`resttrashpg-${externalSyncCounterRef.current}`);
    onNotify?.('success', 'Página restaurada da lixeira');
  };

  const handleDeleteTrashedPage = (trashedId: string) => {
    updateActiveNotebook((nb) => {
      const next = (nb.trashedPages || []).filter((tp) => tp.id !== trashedId);
      return { ...nb, trashedPages: next.length > 0 ? next : undefined };
    });
    onNotify?.('info', 'Página removida definitivamente da lixeira');
  };

  const handleEmptyNotebookTrash = () => {
    updateActiveNotebook((nb) => ({ ...nb, trashedPages: undefined }));
    onNotify?.('info', 'Lixeira deste bloco esvaziada');
  };

  const handleToggleHistoryDisabled = () => {
    const nextDisabled = !activeNotebook?.historyDisabled;
    updateActiveNotebook((nb) => ({ ...nb, historyDisabled: nextDisabled }));
    onNotify?.(
      'info',
      nextDisabled
        ? 'Histórico desativado para este bloco'
        : 'Histórico reativado para este bloco'
    );
  };

  const handleMarkNotebookAsRead = () => {
    updateActiveNotebook((nb) => ({
      ...nb,
      tabs: nb.tabs.map((t) =>
        t.passwordHash && !unlockedTabIds[t.id]
          ? t
          : {
              ...t,
              pages: t.pages.map((p) => (p.isUnread ? { ...p, isUnread: false } : p)),
            }
      ),
    }));
    onNotify?.('success', 'Todas as páginas marcadas como lidas');
  };

  const handleGoToNextUnread = () => {
    if (!activeNotebook || !activeTab || !activePage) return;
    const next = findNextUnreadPage(activeNotebook, activeTab.id, activePage.id, unlockedTabIds);
    if (!next) {
      onNotify?.('info', 'Nenhuma página não lida encontrada neste bloco');
      return;
    }
    handleSelectPage(next.tabId, next.pageId);
  };

  // ---------- Revisão Ribbon Handlers ----------
  const captureSelectedEditorText = () => {
    if (typeof window === 'undefined') return '';
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return '';
    const range = sel.getRangeAt(0);
    if (!findEditorForNode(range.commonAncestorContainer)) return '';
    return sel.toString().trim();
  };

  const handleOpenReviewPanel = (
    mode: ReviewPanelTab,
    translateScope: 'selection' | 'page' = 'selection'
  ) => {
    const seedText = captureSelectedEditorText();
    saveSelection();
    setReviewPanel({ mode, translateScope, seedText });
  };

  const handleAddToDictionary = (word: string) => {
    const clean = word.trim().toLowerCase();
    if (!clean) return;
    setViewPrefs((prev) =>
      prev.customDictionary.includes(clean)
        ? prev
        : { ...prev, customDictionary: [...prev.customDictionary, clean] }
    );
    onNotify?.('success', `"${word}" adicionada ao dicionário`);
  };

  const handleReviewSpellStateChange = useCallback(
    (issues: SpellIssue[], activeIssue: SpellIssue | null) => {
      setPanelSpellState({ issues, activeIssue });
    },
    []
  );

  const livePagePlainText = useMemo(
    () =>
      isActive && isLoaded && activePage
        ? `${activePage.title}\n${stripHtmlToPlainText(getCombinedPageHtml(activePage))}`
        : '',
    [activePage, isActive, isLoaded]
  );

  // Live background spellcheck deferred slightly so first paint and page switches are instant
  useEffect(() => {
    if (!isActive || !isLoaded || reviewPanel?.mode === 'spell') return;

    if (!livePagePlainText.trim()) {
      setBgSpellIssues([]);
      return;
    }

    const controller = new AbortController();
    let active = true;

    const instantTimer = window.setTimeout(() => {
      if (!active) return;
      const instant = scanTextForSpellIssues(
        livePagePlainText,
        viewPrefs.spellLanguage,
        viewPrefs.customDictionary
      );
      setBgSpellIssues(instant);
    }, 180);

    const timer = window.setTimeout(() => {
      void checkSpellingWithFallback(
        livePagePlainText,
        viewPrefs.spellLanguage,
        viewPrefs.customDictionary,
        controller.signal
      )
        .then((res) => {
          if (!active || controller.signal.aborted) return;
          setBgSpellIssues(res.issues);
        })
        .catch(() => {
          // Offline instant scan already applied
        });
    }, 600);

    return () => {
      active = false;
      window.clearTimeout(instantTimer);
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [
    isActive,
    isLoaded,
    livePagePlainText,
    viewPrefs.spellLanguage,
    viewPrefs.customDictionary,
    reviewPanel?.mode,
  ]);

  // Paint red wavy underlines using CSS Custom Highlight API without mutating editor DOM
  useEffect(() => {
    const cssAny = typeof CSS !== 'undefined' ? (CSS as unknown as { highlights?: Map<string, unknown> }) : null;
    const HighlightCtor =
      typeof window !== 'undefined'
        ? (window as unknown as { Highlight?: new (...ranges: Range[]) => unknown }).Highlight
        : undefined;

    if (!cssAny?.highlights || !HighlightCtor) return;

    const activeIssues =
      reviewPanel?.mode === 'spell' && panelSpellState ? panelSpellState.issues : bgSpellIssues;
    const focusedIssue =
      reviewPanel?.mode === 'spell' && panelSpellState ? panelSpellState.activeIssue : null;

    const editors = getAllMountedEditorsOrdered();
    if (editors.length === 0 || activeIssues.length === 0) {
      cssAny.highlights.delete('nb-spell-error');
      cssAny.highlights.delete('nb-spell-active');
      return;
    }

    const seenWords = new Set<string>();
    const errorRanges: Range[] = [];
    for (const issue of activeIssues) {
      const key = issue.word.toLowerCase();
      if (seenWords.has(key)) continue;
      seenWords.add(key);
      errorRanges.push(...collectSpellHighlightRanges(editors, issue.word));
    }

    if (errorRanges.length > 0) {
      cssAny.highlights.set('nb-spell-error', new HighlightCtor(...errorRanges));
    } else {
      cssAny.highlights.delete('nb-spell-error');
    }

    if (focusedIssue) {
      const activeRanges = collectSpellHighlightRanges(editors, focusedIssue.word);
      if (activeRanges.length > 0) {
        cssAny.highlights.set('nb-spell-active', new HighlightCtor(...activeRanges));
      } else {
        cssAny.highlights.delete('nb-spell-active');
      }
    } else {
      cssAny.highlights.delete('nb-spell-active');
    }

    return () => {
      cssAny.highlights?.delete('nb-spell-error');
      cssAny.highlights?.delete('nb-spell-active');
    };
  }, [
    activePage?.id,
    activePage?.htmlContent,
    activePage?.noteContainers,
    reviewPanel?.mode,
    panelSpellState,
    bgSpellIssues,
  ]);

  const handleApplySpellReplacement = (
    wrong: string,
    right: string,
    replaceAll = false
  ) => {
    if (!activePage) return;
    let anyChanged = false;

    // 1. Check page title first (mirrors top-to-bottom scanning order)
    const titleRes = replaceTextInString(activePage.title, wrong, right, replaceAll);
    if (titleRes.changed) {
      updateActivePage((pg) => ({ ...pg, title: titleRes.next }));
      anyChanged = true;
      if (!replaceAll) {
        onNotify?.('success', 'Correção aplicada', `${wrong} → ${right}`);
        return;
      }
    }

    // 2. Check main flow editor and free-form note containers
    const editors = getAllMountedEditorsOrdered();
    const touched = new Set<HTMLDivElement>();
    for (const el of editors) {
      if (replaceTextInDom(el, wrong, right, replaceAll)) {
        touched.add(el);
        anyChanged = true;
        if (!replaceAll) {
          syncDomElementToState(el);
          onNotify?.('success', 'Correção aplicada', `${wrong} → ${right}`);
          return;
        }
      }
    }

    if (anyChanged) {
      touched.forEach((el) => syncDomElementToState(el));
      onNotify?.(
        'success',
        replaceAll ? 'Todas as ocorrências corrigidas' : 'Correção aplicada',
        `${wrong} → ${right}`
      );
    }
  };

  const handleApplyAllSpellFixes = (issues: SpellIssue[]) => {
    if (!activePage || issues.length === 0) return;
    const editors = getAllMountedEditorsOrdered();
    let applied = 0;
    let nextTitle = activePage.title;
    let titleChanged = false;
    const touched = new Set<HTMLDivElement>();

    for (const issue of issues) {
      const replacement = issue.suggestions[0]?.word || issue.suggestion;
      if (!replacement) continue;

      const titleRes = replaceTextInString(nextTitle, issue.word, replacement, true);
      if (titleRes.changed) {
        nextTitle = titleRes.next;
        titleChanged = true;
        applied += 1;
      }

      for (const el of editors) {
        if (replaceTextInDom(el, issue.word, replacement, true)) {
          applied += 1;
          touched.add(el);
        }
      }
    }

    if (titleChanged) {
      updateActivePage((pg) => ({ ...pg, title: nextTitle }));
    }
    if (applied > 0) {
      touched.forEach((el) => syncDomElementToState(el));
      onNotify?.('success', `${applied} correção(ões) automática(s) aplicada(s)`);
    }
  };

  const handleReplaceSelectionOrInsert = (text: string, mode: 'replace' | 'insert') => {
    const safeHtml = escapeHtmlText(text);
    if (
      mode === 'replace' &&
      savedRangeRef.current &&
      findEditorForNode(savedRangeRef.current.commonAncestorContainer)
    ) {
      handleInsertHtml(safeHtml);
    } else {
      handleInsertHtml(`<p>${safeHtml}</p>`);
    }
  };

  const handleUpdateImageAlt = (imgIndex: number, altText: string) => {
    const editors = getAllMountedEditorsOrdered();
    let offset = 0;
    for (const el of editors) {
      const imgs = el.querySelectorAll('img');
      const localIdx = imgIndex - offset;
      if (localIdx >= 0 && localIdx < imgs.length) {
        imgs[localIdx].setAttribute('alt', altText);
        syncDomElementToState(el);
        onNotify?.('success', 'Texto alternativo da imagem atualizado');
        return;
      }
      offset += imgs.length;
    }
  };

  const handleFixTableHeaders = (tableIndex: number) => {
    const editors = getAllMountedEditorsOrdered();
    let offset = 0;
    for (const el of editors) {
      const tables = el.querySelectorAll('table');
      const localIdx = tableIndex - offset;
      if (localIdx >= 0 && localIdx < tables.length) {
        const table = tables[localIdx];
        const firstRow = table.querySelector('tr');
        if (!firstRow) return;
        const cells = Array.from(firstRow.children);
        cells.forEach((cell) => {
          if (cell.tagName.toLowerCase() === 'td') {
            const th = document.createElement('th');
            th.innerHTML = cell.innerHTML;
            th.setAttribute('scope', 'col');
            cell.replaceWith(th);
          } else if (cell.tagName.toLowerCase() === 'th') {
            cell.setAttribute('scope', 'col');
          }
        });
        if (!table.querySelector('thead') && firstRow.parentElement?.tagName.toLowerCase() === 'tbody') {
          const thead = document.createElement('thead');
          thead.appendChild(firstRow);
          table.insertBefore(thead, table.firstChild);
        }
        syncDomElementToState(el);
        onNotify?.('success', 'Cabeçalho acessível adicionado à tabela');
        return;
      }
      offset += tables.length;
    }
  };

  const handleAddLinkedNote = (ref: LinkedNoteRef) => {
    updateActivePage((pg) => {
      const existing = pg.linkedNotes || [];
      if (
        ref.targetType === 'page' &&
        existing.some(
          (item) =>
            item.targetType === 'page' &&
            item.targetPageId === ref.targetPageId &&
            item.targetTabId === ref.targetTabId
        )
      ) {
        return pg;
      }
      return { ...pg, linkedNotes: [ref, ...existing] };
    });
    onNotify?.('success', 'Anotação vinculada à página', ref.title);
  };

  const handleRemoveLinkedNote = (refId: string) => {
    updateActivePage((pg) => ({
      ...pg,
      linkedNotes: (pg.linkedNotes || []).filter((item) => item.id !== refId),
    }));
  };

  // ---------- Exibir Ribbon Handlers ----------
  const handleSetRuleLines = (style: RuleLinesStyle) => {
    updateActivePage((pg) => ({
      ...pg,
      ruleLines: style,
      ruleLineColor: pg.ruleLineColor || viewPrefs.defaultRuleLineColor,
    }));
    if (viewPrefs.alwaysCreateRuleLines) {
      setViewPrefs((prev) => ({ ...prev, defaultRuleLines: style }));
    }
  };

  const handleSetRuleLineColor = (colorId: string) => {
    updateActivePage((pg) => ({ ...pg, ruleLineColor: colorId }));
    if (viewPrefs.alwaysCreateRuleLines) {
      setViewPrefs((prev) => ({ ...prev, defaultRuleLineColor: colorId }));
    }
  };

  const handleToggleAlwaysCreateRuleLines = () => {
    setViewPrefs((prev) => {
      const next = !prev.alwaysCreateRuleLines;
      const currentStyle = activePage?.ruleLines;
      const currentColor = activePage?.ruleLineColor;
      return {
        ...prev,
        alwaysCreateRuleLines: next,
        defaultRuleLines:
          next && currentStyle && currentStyle !== 'none'
            ? currentStyle
            : next && prev.defaultRuleLines === 'none'
            ? 'ruled_standard'
            : prev.defaultRuleLines,
        defaultRuleLineColor: currentColor || prev.defaultRuleLineColor,
      };
    });
  };

  const handleSaveQuickStickyNote = (title: string, body: string) => {
    if (!activeNotebook || !activeTab) return;
    const nowIso = new Date().toISOString();
    const basePage = createEmptyPage(title, nowIso);
    const bodyHtml = body
      .split(/\n+/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => `<p>${escapeHtmlText(line)}</p>`)
      .join('');
    const newPage: NotebookPage = {
      ...basePage,
      htmlContent: bodyHtml || `<p>${escapeHtmlText(body)}</p>`,
      lastEditedBy: activeNotebook.historyDisabled ? undefined : authorDisplayName,
      ...(viewPrefs.alwaysCreateRuleLines && viewPrefs.defaultRuleLines !== 'none'
        ? {
            ruleLines: viewPrefs.defaultRuleLines,
            ruleLineColor: viewPrefs.defaultRuleLineColor,
          }
        : {}),
    };
    updateActiveNotebook((nb) => ({
      ...nb,
      tabs: nb.tabs.map((t) =>
        t.id === activeTab.id
          ? { ...t, pages: [...t.pages, newPage], activePageId: newPage.id }
          : t
      ),
    }));
    externalSyncCounterRef.current += 1;
    setEditorSyncKey(`sticky-${externalSyncCounterRef.current}`);
    setIsQuickStickyOpen(false);
    onNotify?.('success', 'Anotação rápida criada no caderno', newPage.title);
  };

  // Reminders operations
  const handleAddReminder = (draft: {
    title: string;
    notes?: string;
    dueAt: string;
    repeat: ReminderRepeat;
    priority: ReminderPriority;
    linkToCurrentPage: boolean;
  }) => {
    if (!activeNotebook || !activeTab || !activePage) return;
    const nowIso = new Date().toISOString();
    const rem: NotebookReminder = {
      id: generateNotebookId('rem'),
      title: draft.title,
      notes: draft.notes,
      dueAt: draft.dueAt,
      repeat: draft.repeat,
      priority: draft.priority,
      completed: false,
      tabId: draft.linkToCurrentPage ? activeTab.id : undefined,
      pageId: draft.linkToCurrentPage ? activePage.id : undefined,
      createdAt: nowIso,
    };
    updateActiveNotebook((nb) => ({
      ...nb,
      reminders: [...nb.reminders, rem],
    }));
    onNotify?.('success', 'Lembrete agendado', rem.title);
  };

  const handleCompleteReminder = (id: string, targetNotebookId?: string) => {
    const nowIso = new Date().toISOString();
    const nbIdToUpdate = targetNotebookId || activeNotebook?.id;
    if (!nbIdToUpdate) return;
    setWorkspace((prev) => ({
      ...prev,
      notebooks: prev.notebooks.map((nb) => {
        if (nb.id !== nbIdToUpdate) return nb;
        const target = nb.reminders.find((r) => r.id === id);
        const nextReminders = nb.reminders.map((r) =>
          r.id === id ? { ...r, completed: true, completedAt: nowIso } : r
        );

        if (target && target.repeat !== 'none') {
          const nextDue = computeNextReminderDueAt(target.dueAt, target.repeat);
          if (nextDue) {
            nextReminders.push({
              ...target,
              id: generateNotebookId('rem'),
              dueAt: nextDue,
              completed: false,
              completedAt: undefined,
              firedAt: undefined,
              createdAt: nowIso,
            });
          }
        }

        return { ...nb, reminders: nextReminders, updatedAt: nowIso };
      }),
      updatedAt: nowIso,
    }));
    emitReminderDismissed(id);
  };

  const handleSnoozeReminder = (id: string, minutes: number, targetNotebookId?: string) => {
    const nowIso = new Date().toISOString();
    const nbIdToUpdate = targetNotebookId || activeNotebook?.id;
    if (!nbIdToUpdate) return;
    setWorkspace((prev) => ({
      ...prev,
      notebooks: prev.notebooks.map((nb) => {
        if (nb.id !== nbIdToUpdate) return nb;
        return {
          ...nb,
          reminders: nb.reminders.map((r) => {
            if (r.id !== id) return r;
            const baseMs = Math.max(Date.now(), new Date(r.dueAt).getTime());
            return {
              ...r,
              dueAt: new Date(baseMs + minutes * 60_000).toISOString(),
              firedAt: undefined,
            };
          }),
          updatedAt: nowIso,
        };
      }),
      updatedAt: nowIso,
    }));
    emitReminderDismissed(id, { clearFired: true });
    onNotify?.('info', `Lembrete adiado em ${minutes} minutos`);
  };

  const handleDeleteReminder = (id: string) => {
    updateActiveNotebook((nb) => ({
      ...nb,
      reminders: nb.reminders.filter((r) => r.id !== id),
    }));
    emitReminderDismissed(id, { clearFired: true });
  };

  // Export / Import / Copy
  const handleExportBackup = () => {
    const json = exportWorkspaceBackupJson(workspace);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cadernos-basisnote-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.('success', 'Backup completo exportado');
  };

  const handleImportBackup = async (file: File, mode: 'replace' | 'merge' = 'replace') => {
    try {
      let text = '';
      if (file.name.toLowerCase().endsWith('.onepkg')) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        text = extractZipEntryText(bytes, 'manifest.json') || '';
      } else {
        text = await file.text();
      }
      const imported = text ? importBackupToWorkspace(text) : null;
      if (!imported) {
        onNotify?.('error', 'Arquivo de backup inválido');
        return;
      }
      if (mode === 'merge') {
        const nowIso = new Date().toISOString();
        const existingIds = new Set(workspaceRef.current.notebooks.map((n) => n.id));
        const mergedNotebooks = imported.notebooks.map((nb) => ({
          ...nb,
          id: existingIds.has(nb.id) ? generateNotebookId('nbk') : nb.id,
          updatedAt: nowIso,
        }));
        const firstNewId = mergedNotebooks[0]?.id;
        setWorkspace((prev) => ({
          ...prev,
          notebooks: [...prev.notebooks, ...mergedNotebooks],
          activeNotebookId: firstNewId || prev.activeNotebookId,
          updatedAt: nowIso,
        }));
        externalSyncCounterRef.current += 1;
        setEditorSyncKey(`imp-merge-${externalSyncCounterRef.current}`);
        onNotify?.('success', 'Bloco(s) importado(s) para o workspace');
        return;
      }
      setWorkspace(imported);
      pageUndoBucketsRef.current = {};
      lastRecordedPageHistoryRef.current = null;
      externalSyncCounterRef.current += 1;
      setEditorSyncKey(`imp-${externalSyncCounterRef.current}`);
      onNotify?.('success', 'Cadernos restaurados com sucesso');
    } catch {
      onNotify?.('error', 'Erro ao ler arquivo de backup');
    }
  };

  const handleCopyPageText = async () => {
    if (!activePage) return;
    const plain = stripHtmlToPlainText(getCombinedPageHtml(activePage));
    const checklistLines =
      activePage.checklist.length > 0
        ? '\n\nChecklist:\n' +
          activePage.checklist.map((c) => `[${c.done ? 'x' : ' '}] ${c.text}`).join('\n')
        : '';
    const text = `${activePage.title || 'Página sem título'}\n\n${plain}${checklistLines}`.trim();
    const ok = await copyTextToClipboard(text);
    if (ok) {
      onNotify?.('success', 'Página copiada para a área de transferência');
    }
  };

  // Preserve explicit array order so "Mover Para Cima" / "Mover para Baixo" behave deterministically
  const sortedPages = useMemo(() => activeTab?.pages || [], [activeTab]);

  // OneNote page & format painter keyboard shortcuts (Ctrl+Alt+M, Ctrl+Alt+C, Ctrl+Alt+V, Ctrl+O, Ctrl+Q)
  const shortcutsRef = useRef({
    activePageId: activePage?.id,
    canRun: Boolean(isActive && isLoaded && activeNotebook && activeTab && activePage && !isActiveTabLocked),
    onMoveCopy: openMoveCopyPageModal,
    onNewPage: handleAddPageBelow,
    onToggleUnread: handleToggleUnreadPage,
    onCopyFormat: handleCopyFormatShortcut,
    onPasteFormat: () => handleApplyFormatPainterIfActive(),
  });
  shortcutsRef.current = {
    activePageId: activePage?.id,
    canRun: Boolean(isActive && isLoaded && activeNotebook && activeTab && activePage && !isActiveTabLocked),
    onMoveCopy: openMoveCopyPageModal,
    onNewPage: handleAddPageBelow,
    onToggleUnread: handleToggleUnreadPage,
    onCopyFormat: handleCopyFormatShortcut,
    onPasteFormat: () => handleApplyFormatPainterIfActive(),
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const s = shortcutsRef.current;
      if (!s.canRun || !s.activePageId) return;
      const key = e.key.toLowerCase();
      if (e.ctrlKey && e.altKey && !e.shiftKey && key === 'm') {
        e.preventDefault();
        s.onMoveCopy(s.activePageId);
      } else if (e.ctrlKey && e.altKey && !e.shiftKey && key === 'c') {
        e.preventDefault();
        s.onCopyFormat();
      } else if (e.ctrlKey && e.altKey && !e.shiftKey && key === 'v') {
        if (formatPainterRef.current) {
          e.preventDefault();
          s.onPasteFormat();
        }
      } else if (e.ctrlKey && !e.altKey && !e.shiftKey && key === 'o') {
        e.preventDefault();
        s.onNewPage(s.activePageId);
      } else if (e.ctrlKey && !e.altKey && !e.shiftKey && key === 'q') {
        e.preventDefault();
        s.onToggleUnread(s.activePageId);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const globalSearchResults = useMemo(() => {
    const q = globalSearchQuery.trim().toLowerCase();
    if (!q || !activeNotebook) return [];
    const results: Array<{
      tabId: string;
      tabName: string;
      tabColor: NotebookTabColor;
      pageId: string;
      pageTitle: string;
      snippet: string;
    }> = [];
    for (const tab of activeNotebook.tabs) {
      if (tab.passwordHash && !unlockedTabIds[tab.id]) continue;
      for (const pg of tab.pages) {
        const plain = stripHtmlToPlainText(getCombinedPageHtml(pg));
        const checkText = pg.checklist.map((c) => c.text).join(' ');
        const haystack = `${tab.name} ${pg.title} ${plain} ${checkText}`.toLowerCase();
        if (haystack.includes(q)) {
          results.push({
            tabId: tab.id,
            tabName: tab.name,
            tabColor: tab.color,
            pageId: pg.id,
            pageTitle: pg.title || 'Página sem título',
            snippet: plain.slice(0, 90),
          });
        }
      }
    }
    return results;
  }, [activeNotebook, globalSearchQuery, unlockedTabIds]);

  const pagePlainStats = useMemo(() => {
    if (!showPageDetails || !activePage) return { words: 0, chars: 0 };
    const txt = stripHtmlToPlainText(getCombinedPageHtml(activePage));
    const words = txt ? txt.split(/\s+/).filter(Boolean).length : 0;
    return { words, chars: txt.length };
  }, [activePage, showPageDetails]);

  const unreadCount = useMemo(
    () => countUnreadPages(activeNotebook, unlockedTabIds),
    [activeNotebook, unlockedTabIds]
  );

  const sectionVersionCount = useMemo(
    () => (isActiveTabLocked ? 0 : countTabPageVersions(activeTab)),
    [activeTab, isActiveTabLocked]
  );

  const notebookVersionCount = useMemo(
    () => countNotebookPageVersions(activeNotebook, unlockedTabIds),
    [activeNotebook, unlockedTabIds]
  );

  const activePageSurfaceBg = useMemo(
    () => getPageSurfaceColor(activePage?.pageColor, isDarkResolved),
    [activePage?.pageColor, isDarkResolved]
  );

  const hasRuledMarginLine = useMemo(
    () => isRuledMarginLineActive(activePage?.ruleLines, activePage?.ruleLineColor),
    [activePage?.ruleLines, activePage?.ruleLineColor]
  );

  const activeRuleMarginStyle = useMemo(
    () =>
      getRuleLinesMarginBackgroundStyle(
        activePage?.ruleLines,
        activePage?.ruleLineColor,
        isDarkResolved
      ),
    [activePage?.ruleLines, activePage?.ruleLineColor, isDarkResolved]
  );

  const activeRuleBodyStyle = useMemo(
    () =>
      getRuleLinesBodyBackgroundStyle(
        activePage?.ruleLines,
        activePage?.ruleLineColor,
        isDarkResolved
      ),
    [activePage?.ruleLines, activePage?.ruleLineColor, isDarkResolved]
  );

  const activePaperConfig = useMemo(
    () => PAPER_SIZE_OPTIONS.find((opt) => opt.id === (activePage?.paperSize || 'auto')),
    [activePage?.paperSize]
  );

  useEffect(() => {
    if (!isActive || !isLoaded || activeRibbon === 'arquivo' || isActiveTabLocked) return;
    const el = canvasScrollRef.current;
    if (!el) return;
    const measure = () => {
      const clientW = el.clientWidth;
      if (clientW <= 0) return;
      const horizontalPad = clientW < 640 ? 32 : 48;
      const rawInner = Math.max(0, clientW - horizontalPad);
      const paperInner = activePaperConfig?.maxWidthPx
        ? Math.max(0, activePaperConfig.maxWidthPx - horizontalPad)
        : rawInner;
      const nextWidth = Math.min(rawInner, paperInner);
      setCanvasViewportWidth((prev) => (prev === nextWidth ? prev : nextWidth));
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [
    activePage?.id,
    activePaperConfig?.maxWidthPx,
    activeRibbon,
    isActive,
    isActiveTabLocked,
    isLoaded,
  ]);

  const computedCanvasViewport = useMemo(() => {
    const positionedItems: Array<{ x: number; width: number }> = [];
    for (const box of activePage?.noteContainers || []) {
      positionedItems.push({ x: box.x, width: box.width });
    }
    for (const att of activePage?.attachments || []) {
      if (typeof att.x === 'number' && typeof att.y === 'number') {
        positionedItems.push({ x: att.x, width: att.width ?? 148 });
      }
    }
    const hasMainContent = hasHtmlRenderableContent(activePage?.htmlContent || '');
    return computeResponsiveCanvasViewport({
      viewportWidth: canvasViewportWidth,
      items: positionedItems,
      hasMainContent,
      manualZoomPercent: zoomPercent,
      zoomPageWidth,
    });
  }, [
    activePage?.attachments,
    activePage?.htmlContent,
    activePage?.noteContainers,
    canvasViewportWidth,
    hasHtmlRenderableContent,
    zoomPageWidth,
    zoomPercent,
  ]);

  if (containerInteraction) {
    if (!frozenCanvasViewportRef.current) {
      frozenCanvasViewportRef.current = canvasViewportRef.current;
    }
  } else {
    frozenCanvasViewportRef.current = null;
  }

  const activeCanvasViewport = frozenCanvasViewportRef.current ?? computedCanvasViewport;
  canvasViewportRef.current = activeCanvasViewport;

  return (
    <div
      className={
        isFullPageMode
          ? 'fixed inset-0 z-50 bg-white dark:bg-[#111927] flex flex-col overflow-hidden'
          : isDockedMode
          ? 'flex-1 min-h-0 w-full max-w-[780px] mx-auto flex flex-col bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#233046] rounded-lg shadow-[0_4px_14px_-2px_rgba(15,23,42,0.10),0_2px_6px_-1px_rgba(0,56,101,0.06)] dark:shadow-none'
          : 'flex-1 min-h-0 w-full flex flex-col bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#233046] rounded-lg shadow-[0_4px_14px_-2px_rgba(15,23,42,0.10),0_2px_6px_-1px_rgba(0,56,101,0.06)] dark:shadow-none'
      }
    >
      {isFullPageMode && (
        <div className="px-3 py-1.5 bg-[#003865] dark:bg-[#0B1220] text-white flex items-center justify-between gap-2 text-xs shrink-0">
          <span className="font-semibold truncate">
            Modo Página Inteira · {activePage?.title || 'Página sem título'}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-list-row-btn="true"
              onClick={() => setKeepAlwaysVisible((v) => !v)}
              className={`px-2 py-0.5 rounded text-[11px] font-medium !opacity-100 ${
                keepAlwaysVisible
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-white/15 hover:bg-white/25 text-white'
              }`}
            >
              {keepAlwaysVisible ? 'Fixado na Parte Superior' : 'Fixar Barra'}
            </button>
            <button
              type="button"
              data-list-row-btn="true"
              onClick={() => setIsFullPageMode(false)}
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-white text-[#003865] font-semibold hover:bg-slate-100 !opacity-100"
            >
              <Minimize2 className="w-3 h-3" />
              <span>Sair (Esc)</span>
            </button>
          </div>
        </div>
      )}

      {/* BasisNote Ribbon */}
      {(!isFullPageMode || keepAlwaysVisible) && (
        <div data-nb-keep-container="true" className="relative z-30 shrink-0">
          <NotebookRibbon
            notebookTitle={activeNotebook?.title || 'Sem caderno ativo'}
          notebooks={workspace.notebooks}
          activeNotebookId={activeNotebook?.id || ''}
          trashedNotebooks={workspace.trashedNotebooks}
          onSelectNotebook={handleSelectNotebook}
          onCreateNotebook={handleCreateNotebook}
          onRenameNotebook={handleRenameNotebook}
          onDeleteNotebook={handleDeleteNotebook}
          onRestoreNotebook={handleRestoreNotebook}
          onPermanentDeleteNotebook={handlePermanentDeleteNotebook}
          hasActiveNotebook={Boolean(activeNotebook)}
          activeRibbon={activeRibbon}
          onSelectRibbon={(sec) => {
            if (sec === 'arquivo') {
              if (activeRibbon === 'arquivo') {
                setActiveRibbon(previousRibbonRef.current || 'inicio');
              } else {
                syncEditorToState();
                setSelectionToolbarRect(null);
                previousRibbonRef.current = activeRibbon;
                setActiveRibbon('arquivo');
              }
              return;
            }
            previousRibbonRef.current = sec;
            setActiveRibbon(sec);
            if (sec === 'historico') {
              flushPendingAutoPageVersion(0);
            }
          }}
          saveStatus={saveStatus}
          cloudStatus={cloudStatus}
          cloudError={cloudError}
          lastCloudSyncedAt={lastCloudSyncedAt}
          onRetryCloudSync={() => {
            syncEditorToState();
            void syncWithCloudNow({
              forcePush: initialCloudSyncedRef.current || hasPendingCloudSync(userKey),
              notifyOnResult: true,
            });
          }}
          onExecCommand={handleExecCommand}
          onCutSelection={() => handleRibbonCopyOrCut('cut')}
          onCopySelection={() => handleRibbonCopyOrCut('copy')}
          onPasteSelection={handleRibbonPaste}
          formatPainterMode={formatPainter?.mode ?? 'off'}
          onActivateFormatPainter={handleActivateFormatPainter}
          onApplyBulletStyle={handleApplyBulletStyle}
          onApplyNumberingStyle={handleApplyNumberingStyle}
          onInsertHtml={handleInsertHtml}
          onApplyStyleTag={handleApplyStyleTag}
          onInsertInlineTask={handleInsertInlineTask}
          onApplyNoteTag={handleApplyNoteTag}
          onRemoveNoteTag={handleRemoveNoteTag}
          onOpenCustomizeTags={() => setIsCustomizeTagsOpen(true)}
          customTags={tagPrefs.customTags}
          personAName={tagPrefs.personAName}
          personBName={tagPrefs.personBName}
          onAttachFile={(f) => void handleAttachFile(f)}
          onInsertFilePrintout={(f) => void handleInsertFilePrintout(f)}
          onImportSpreadsheet={(f) => void handleImportSpreadsheet(f)}
          onInsertImageFile={(f) => void handleInsertImageFile(f)}
          onInsertImageUrl={handleInsertImageUrl}
          onApplyPageTemplate={handleApplyPageTemplate}
          onToggleGlobalSearch={() => setIsGlobalSearchOpen((v) => !v)}
          onCopyPageText={() => void handleCopyPageText()}
          onShowPageDetails={() => setShowPageDetails(true)}
          // Histórico
          activePageVersionCount={activePage?.versions?.length || 0}
          sectionVersionCount={sectionVersionCount}
          notebookVersionCount={notebookVersionCount}
          activePageIsUnread={Boolean(activePage?.isUnread)}
          unreadCount={unreadCount}
          trashedPageCount={activeNotebook?.trashedPages?.length || 0}
          historyDisabled={Boolean(activeNotebook?.historyDisabled)}
          showAuthors={viewPrefs.showAuthors}
          showUnreadHighlights={viewPrefs.showUnreadHighlights}
          onOpenPageVersions={() => {
            if (!activePage) return;
            flushPendingAutoPageVersion(0);
            setSelectedVersionId(activePage.versions?.[0]?.id || null);
            setPageDialog({ type: 'versions', pageId: activePage.id });
          }}
          onPreparePageVersionsMenu={() => flushPendingAutoPageVersion(0)}
          onClearSectionVersions={handleClearSectionVersions}
          onClearNotebookVersions={handleClearNotebookVersions}
          onOpenNotebookTrash={() => setIsTrashModalOpen(true)}
          onEmptyNotebookTrash={handleEmptyNotebookTrash}
          onToggleHistoryDisabled={handleToggleHistoryDisabled}
          onOpenRecentEdits={(range) => setHistoryPanel({ mode: 'recent', range })}
          onOpenFindByAuthor={() => setHistoryPanel({ mode: 'author', range: 'all' })}
          onToggleShowAuthors={() =>
            setViewPrefs((prev) => ({ ...prev, showAuthors: !prev.showAuthors }))
          }
          onToggleActivePageUnread={() => {
            if (activePage) handleToggleUnreadPage(activePage.id);
          }}
          onMarkNotebookAsRead={handleMarkNotebookAsRead}
          onToggleShowUnreadHighlights={() =>
            setViewPrefs((prev) => ({
              ...prev,
              showUnreadHighlights: !prev.showUnreadHighlights,
            }))
          }
          onGoToNextUnread={handleGoToNextUnread}
          // Revisão
          spellLanguage={viewPrefs.spellLanguage}
          onOpenReviewPanel={handleOpenReviewPanel}
          onChangeSpellLanguage={(lang) => {
            setViewPrefs((prev) => ({ ...prev, spellLanguage: lang }));
            onNotify?.('info', `Idioma de revisão alterado para ${lang}`);
          }}
          onOpenSectionPasswordModal={() => {
            if (!activeTab) return;
            setPasswordDraft('');
            setPasswordConfirmDraft('');
            setPasswordError('');
            setSectionDialog({ type: 'password', tabId: activeTab.id });
          }}
          isSectionProtected={Boolean(activeTab?.passwordHash)}
          // Exibir
          isDockedMode={isDockedMode}
          isFullPageMode={isFullPageMode}
          tabsLayout={viewPrefs.tabsLayout}
          isLiveCaptionsOpen={isLiveCaptionsOpen}
          zoomPercent={zoomPercent}
          zoomPageWidth={zoomPageWidth}
          activeRuleLines={activePage?.ruleLines || 'none'}
          activeRuleLineColor={activePage?.ruleLineColor || viewPrefs.defaultRuleLineColor}
          alwaysCreateRuleLines={viewPrefs.alwaysCreateRuleLines}
          activePageColor={activePage?.pageColor || 'none'}
          activePageHideTitle={Boolean(activePage?.hideTitle)}
          keepAlwaysVisible={keepAlwaysVisible}
          onToggleDockedMode={() => {
            setIsFullPageMode(false);
            setIsDockedMode((v) => !v);
          }}
          onToggleFullPageMode={() => {
            setIsDockedMode(false);
            setIsFullPageMode((v) => !v);
          }}
          onChangeTabsLayout={(layout) =>
            setViewPrefs((prev) => ({ ...prev, tabsLayout: layout }))
          }
          onOpenImmersiveReader={() => setIsImmersiveReaderOpen(true)}
          onToggleLiveCaptions={() => setIsLiveCaptionsOpen((v) => !v)}
          onSetZoomPercent={(pct) => {
            setZoomPageWidth(false);
            setZoomPercent(Math.min(200, Math.max(50, pct)));
          }}
          onSetZoomPageWidth={() => {
            setZoomPageWidth(true);
            setZoomPercent(100);
          }}
          onSetRuleLines={handleSetRuleLines}
          onSetRuleLineColor={handleSetRuleLineColor}
          onToggleAlwaysCreateRuleLines={handleToggleAlwaysCreateRuleLines}
          onSetPageColor={(colorId) => updateActivePage((pg) => ({ ...pg, pageColor: colorId }))}
          onToggleHidePageTitle={() =>
            updateActivePage((pg) => ({ ...pg, hideTitle: !pg.hideTitle }))
          }
          onResetNormalView={() => {
            setIsDockedMode(false);
            setIsFullPageMode(false);
            setZoomPercent(100);
            setZoomPageWidth(false);
            setViewPrefs((prev) => ({ ...prev, tabsLayout: 'horizontal' }));
          }}
          onOpenPaperSizeModal={() => setIsPaperSizeModalOpen(true)}
          onOpenNewDockedWindow={() => {
            setIsFullPageMode(false);
            setIsDockedMode(true);
            setIsQuickStickyOpen(true);
            onNotify?.('info', 'Modo encaixado com anotação rápida ativado');
          }}
          onOpenNewBrowserWindow={() => {
            if (activeTab && activePage) {
              void handleCopyPageLink(activeTab.id, activePage);
            }
          }}
          onOpenQuickStickyNote={() => setIsQuickStickyOpen(true)}
          onToggleKeepAlwaysVisible={() => setKeepAlwaysVisible((v) => !v)}
          />
        </div>
      )}

      {activeRibbon === 'arquivo' ? (
        <div key="arquivo-backstage" className="nb-backstage-enter flex-1 min-h-0 overflow-y-auto rounded-b-[7px]">
          <React.Suspense
            fallback={
              <div className="min-h-[420px] flex items-center justify-center bg-[#F8FAFC] dark:bg-[#111927] text-xs text-slate-500 dark:text-slate-400">
                Carregando painel de Arquivo...
              </div>
            }
          >
            <FileBackstageView
              workspace={workspace}
              activeNotebook={activeNotebook}
              activeTab={activeTab}
              activePage={activePage}
              unlockedTabIds={unlockedTabIds}
              userEmail={userEmail}
              userKey={userKey}
              onClose={() => setActiveRibbon(previousRibbonRef.current || 'inicio')}
              onSelectNotebook={handleSelectNotebook}
              onCreateNotebook={handleCreateNotebook}
              onDuplicateNotebookCopy={handleDuplicateNotebookCopy}
              onRenameNotebook={handleRenameNotebook}
              onRestoreNotebook={handleRestoreNotebook}
              onPermanentDeleteNotebook={handlePermanentDeleteNotebook}
              onImportBackup={handleImportBackup}
              onExportFullBackup={handleExportBackup}
              onOpenCustomizeTags={() => setIsCustomizeTagsOpen(true)}
              cloudStatus={cloudStatus}
              cloudError={cloudError}
              lastCloudSyncedAt={lastCloudSyncedAt}
              onNotify={onNotify}
            />
          </React.Suspense>
        </div>
      ) : !isLoaded ? (
        <div
          className="flex-1 min-h-0 bg-white dark:bg-[#111927] flex flex-col overflow-hidden rounded-b-[7px]"
          aria-busy="true"
          aria-label="Carregando anotações do BasisNote"
        >
          <div className="px-3 pt-2 pb-1.5 bg-[#F1F5F9] dark:bg-[#0D1524] border-b border-[#E0E4EC] dark:border-[#233046] flex items-center gap-2">
            <div className="h-7 w-28 rounded-t-md bg-slate-200 dark:bg-[#1C283C] animate-pulse" />
            <div className="h-7 w-24 rounded-t-md bg-slate-200/70 dark:bg-[#1C283C]/70 animate-pulse" />
          </div>
          <div className="flex-1 flex">
            <div className="flex-1 p-6 space-y-4">
              <div className="h-8 w-64 rounded bg-slate-200/80 dark:bg-[#1C283C] animate-pulse" />
              <div className="h-3 w-44 rounded bg-slate-100 dark:bg-[#162033] animate-pulse" />
              <div className="space-y-2.5 pt-3 max-w-2xl">
                <div className="h-3.5 w-full rounded bg-slate-100 dark:bg-[#162033] animate-pulse" />
                <div className="h-3.5 w-5/6 rounded bg-slate-100 dark:bg-[#162033] animate-pulse" />
                <div className="h-3.5 w-2/3 rounded bg-slate-100 dark:bg-[#162033] animate-pulse" />
              </div>
            </div>
            <div className="hidden md:block w-[260px] border-l border-[#E0E4EC] dark:border-[#233046] p-3 space-y-2 bg-[#F8FAFC] dark:bg-[#0F172A]">
              <div className="h-7 w-full rounded bg-slate-200/70 dark:bg-[#1C283C] animate-pulse" />
              <div className="h-9 w-full rounded bg-slate-200/50 dark:bg-[#1C283C]/60 animate-pulse" />
              <div className="h-9 w-full rounded bg-slate-200/40 dark:bg-[#1C283C]/40 animate-pulse" />
            </div>
          </div>
        </div>
      ) : !activeNotebook || !activeTab || !activePage ? (
        <div className="p-8 flex-1 min-h-0 overflow-y-auto bg-[#F8FAFC] dark:bg-[#111927] flex items-center justify-center rounded-b-[7px]">
          <div className="w-full max-w-lg bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#233046] rounded-lg shadow-sm p-6 space-y-5">
            <div className="text-center space-y-2">
              <div className="w-11 h-11 rounded-lg bg-[#003865] dark:bg-[#0F62FE] text-white inline-flex items-center justify-center mx-auto font-bold text-lg">
                B
              </div>
              <h2 className="text-base font-bold text-[#003865] dark:text-[#7CC4FF]">
                Nenhum caderno ativo no momento
              </h2>
              <p className="text-xs text-slate-500">
                Crie um novo caderno para começar a organizar suas abas e páginas, ou restaure um
                caderno excluído da lixeira.
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!emptyCreateTitle.trim()) return;
                handleCreateNotebook(emptyCreateTitle);
                setEmptyCreateTitle('');
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={emptyCreateTitle}
                onChange={(e) => setEmptyCreateTitle(e.target.value)}
                placeholder="Ex.: Projeto SAP S/4HANA"
                aria-label="Nome do novo caderno"
                className="flex-1 h-9 rounded border border-[#CBD5E1] bg-white dark:bg-[#111927] px-3 text-xs text-[#1E293B] dark:text-slate-100 focus:border-[#0F62FE] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!emptyCreateTitle.trim()}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded text-xs font-semibold text-white bg-[#0F62FE] hover:bg-[#0043CE] disabled:bg-slate-300"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Criar Caderno</span>
              </button>
            </form>

            {workspace.trashedNotebooks.length > 0 && (
              <div className="pt-4 border-t border-[#E0E4EC] dark:border-[#233046] space-y-2">
                <p className="text-xs font-bold text-[#003865] dark:text-slate-200 flex items-center gap-1.5">
                  <Trash2 className="w-3.5 h-3.5 text-slate-500" />
                  <span>Cadernos na Lixeira (recuperação em até 30 dias)</span>
                </p>
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {workspace.trashedNotebooks.map((entry) => {
                    const daysLeft = getTrashDaysRemaining(entry.expiresAt);
                    return (
                      <div
                        key={entry.notebook.id}
                        className="flex items-center justify-between gap-3 px-3 py-2 rounded border border-[#E0E4EC] dark:border-[#233046] bg-[#F8FAFC] dark:bg-[#111927]"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#1E293B] dark:text-slate-100 truncate">
                            {entry.notebook.title}
                          </p>
                          <p className="text-[11px] text-amber-700 dark:text-amber-400">
                            Disponível por mais {daysLeft} {daysLeft === 1 ? 'dia' : 'dias'}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            data-list-row-btn="true"
                            onClick={() => handleRestoreNotebook(entry.notebook.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#EFF5FF] text-[#0F62FE] hover:bg-[#DCE9FF] text-xs font-semibold !opacity-100"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Restaurar</span>
                          </button>
                          <button
                            type="button"
                            data-list-row-btn="true"
                            onClick={() => handlePermanentDeleteNotebook(entry.notebook.id)}
                            aria-label={`Excluir definitivamente ${entry.notebook.title}`}
                            className="p-1.5 text-slate-400 hover:text-rose-600 !opacity-100"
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
        </div>
      ) : (
        <>

      {/* Colored OneNote Section Tabs Bar (Horizontal Layout) */}
      {viewPrefs.tabsLayout === 'horizontal' && (
      <div
        ref={tabsBarRef}
        className="relative z-[1] shrink-0 px-3 pt-2 bg-[#F1F5F9] dark:bg-[#0D1524] border-b-[3px] flex items-end gap-1 overflow-x-auto"
        style={{ borderBottomColor: activeColor.bg }}
      >
        {activeNotebook.tabs.map((tab) => {
          const isActive = tab.id === activeTab.id;
          const colorCfg = TAB_COLOR_MAP[tab.color] || TAB_COLOR_MAP.emerald;
          const isRenaming = renamingTabId === tab.id;
          const isMenuOpen = tabMenuAnchor?.tabId === tab.id;
          const isLocked = Boolean(tab.passwordHash && !unlockedTabIds[tab.id]);
          const hasUnreadInTab =
            viewPrefs.showUnreadHighlights &&
            !isLocked &&
            tab.pages.some((p) => p.isUnread);

          const isDraggingThisTab =
            reorderDrag?.kind === 'tab' && reorderDrag.sourceId === tab.id;
          const tabDropPos =
            reorderDrag?.kind === 'tab' &&
            reorderDrag.axis === 'horizontal' &&
            reorderDrag.dropSlot?.targetId === tab.id
              ? reorderDrag.dropSlot.position
              : null;

          return (
            <div
              key={tab.id}
              ref={(el) => {
                tabItemElsRef.current[tab.id] = el;
              }}
              className="relative shrink-0"
            >
              {tabDropPos && (
                <span
                  aria-hidden="true"
                  className={`pointer-events-none absolute top-0 bottom-0 z-20 w-[2px] bg-[#0F62FE] dark:bg-[#7CC4FF] ${
                    tabDropPos === 'before' ? '-left-[3px]' : '-right-[3px]'
                  }`}
                >
                  <span className="absolute -top-1 -left-[3px] w-2 h-2 rounded-full bg-[#0F62FE] dark:bg-[#7CC4FF]" />
                </span>
              )}
              {isRenaming ? (
                <div
                  className="px-2.5 py-1 rounded-t-md flex items-center"
                  style={{ backgroundColor: colorCfg.bg }}
                >
                  <input
                    type="text"
                    autoFocus
                    value={tabNameDraft}
                    onChange={(e) => setTabNameDraft(e.target.value)}
                    onBlur={() => commitRenameTab(tab.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitRenameTab(tab.id);
                      if (e.key === 'Escape') setRenamingTabId(null);
                    }}
                    aria-label="Renomear aba"
                    className="w-32 h-6 px-1.5 text-xs font-semibold text-[#1E293B] bg-white rounded focus:outline-none"
                  />
                </div>
              ) : (
                <div
                  onPointerDown={(e) =>
                    startReorderDrag(e, {
                      kind: 'tab',
                      sourceId: tab.id,
                      label: tab.name,
                      accentColor: colorCfg.bg,
                      axis: 'horizontal',
                    })
                  }
                  onDragStart={(e) => e.preventDefault()}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    handleSelectTab(tab.id);
                    openTabMenuAtElement(tab.id, e.currentTarget);
                  }}
                  className={`inline-flex items-center rounded-t-md transition-all ${
                    isDraggingThisTab
                      ? 'opacity-45 scale-[0.97]'
                      : isActive
                        ? 'pb-0.5 shadow-sm'
                        : 'opacity-85 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: colorCfg.bg }}
                >
                  <button
                    type="button"
                    data-list-row-btn="true"
                    onClick={() => {
                      if (suppressReorderClickRef.current) return;
                      handleSelectTab(tab.id);
                    }}
                    onDoubleClick={() => {
                      setRenamingTabId(tab.id);
                      setTabNameDraft(tab.name);
                      setTabMenuAnchor(null);
                    }}
                    title="Clique para abrir · Arraste para mudar de posição · Duplo clique para renomear · Botão direito para opções"
                    className={`pl-3 pr-1.5 py-1.5 text-xs text-white whitespace-nowrap inline-flex items-center gap-1.5 select-none !opacity-100 ${
                      isActive || hasUnreadInTab ? 'font-bold' : 'font-medium'
                    }`}
                  >
                    {tab.passwordHash &&
                      (isLocked ? (
                        <Lock className="w-3 h-3 text-white/90 shrink-0" />
                      ) : (
                        <Unlock className="w-3 h-3 text-white/80 shrink-0" />
                      ))}
                    {hasUnreadInTab && (
                      <span
                        title="Possui páginas não lidas"
                        className="w-1.5 h-1.5 rounded-full bg-white shrink-0"
                      />
                    )}
                    <span>{tab.name}</span>
                  </button>

                  <button
                    type="button"
                    data-list-row-btn="true"
                    data-reorder-ignore="true"
                    aria-haspopup="menu"
                    aria-expanded={isMenuOpen}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelectTab(tab.id);
                      openTabMenuAtElement(tab.id, e.currentTarget.parentElement);
                    }}
                    aria-label={`Opções da aba ${tab.name}`}
                    className="pr-2 pl-0.5 py-1.5 text-white/85 hover:text-white !opacity-100"
                  >
                    <ChevronDown className="w-3 h-3" />
                  </button>
                </div>
              )}
            </div>
          );
        })}

        <button
          type="button"
          data-list-row-btn="true"
          onClick={handleAddTab}
          title="Criar nova aba de anotações"
          aria-label="Criar nova aba de anotações"
          className="px-2.5 py-1.5 mb-0.5 rounded-t-md bg-white dark:bg-[#161F30] border border-b-0 border-[#CBD5E1] dark:border-[#233046] text-[#003865] dark:text-[#7CC4FF] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] hover:text-[#0F62FE] inline-flex items-center justify-center shrink-0 !opacity-100"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>
      )}

      {/* History Side Panel (Edições Recentes / Encontrar por Autor) */}
      {historyPanel && (
        <HistorySidePanel
          mode={historyPanel.mode}
          notebook={activeNotebook}
          unlockedTabIds={unlockedTabIds}
          recentRange={historyPanel.range}
          onChangeRecentRange={(range) =>
            setHistoryPanel((prev) => (prev ? { ...prev, range } : { mode: 'recent', range }))
          }
          defaultAuthor={authorDisplayName}
          onSelectPage={(tabId, pageId) => {
            handleSelectPage(tabId, pageId);
          }}
          onClose={() => setHistoryPanel(null)}
        />
      )}

      {/* Live Captions Strip (Legendas ao Vivo) */}
      {isLiveCaptionsOpen && (
        <LiveCaptionsStrip
          language={viewPrefs.spellLanguage}
          onInsertCaptionText={(txt) => handleInsertHtml(`<p>${escapeHtmlText(txt)}</p>`)}
          onClose={() => setIsLiveCaptionsOpen(false)}
        />
      )}

      {/* Global Search Drawer */}
      {isGlobalSearchOpen && (
        <div className="shrink-0 p-3.5 border-b border-[#E0E4EC] bg-[#F8FAFC] space-y-2.5">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute left-3 top-2.5" />
              <input
                type="text"
                autoFocus
                value={globalSearchQuery}
                onChange={(e) => setGlobalSearchQuery(e.target.value)}
                placeholder="Buscar em todas as abas, páginas e checklists..."
                className="w-full h-9 rounded border border-[#CBD5E1] bg-white pl-8 pr-8 text-xs text-[#1E293B] focus:border-[#0F62FE] focus:outline-none"
              />
              {globalSearchQuery && (
                <button
                  type="button"
                  data-list-row-btn="true"
                  onClick={() => setGlobalSearchQuery('')}
                  className="p-1 text-slate-400 hover:text-slate-700 absolute right-1.5 top-1.5 !opacity-100"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <button
              type="button"
              data-list-row-btn="true"
              onClick={() => setIsGlobalSearchOpen(false)}
              className="px-3 h-9 text-xs font-medium text-slate-600 bg-white border border-[#CBD5E1] rounded !opacity-100"
            >
              Fechar
            </button>
          </div>

          {globalSearchQuery.trim() && (
            <div className="max-h-48 overflow-y-auto divide-y divide-[#E0E4EC] bg-white border border-[#CBD5E1] rounded">
              {globalSearchResults.length === 0 ? (
                <p className="px-3 py-3 text-xs text-slate-500 text-center">
                  Nenhuma anotação encontrada para "{globalSearchQuery}".
                </p>
              ) : (
                globalSearchResults.map((res) => (
                  <button
                    key={`${res.tabId}-${res.pageId}`}
                    type="button"
                    data-list-row-btn="true"
                    onClick={() => {
                      handleSelectPage(res.tabId, res.pageId);
                      setIsGlobalSearchOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 hover:bg-[#EFF5FF] flex items-center justify-between gap-3 !opacity-100"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: TAB_COLOR_MAP[res.tabColor].dot }}
                        />
                        <span className="text-[11px] font-semibold text-slate-500">
                          {res.tabName}
                        </span>
                        <span className="text-xs font-semibold text-[#003865] truncate">
                          {res.pageTitle}
                        </span>
                      </div>
                      {res.snippet && (
                        <p className="text-[11px] text-slate-500 truncate mt-0.5 pl-4">
                          {res.snippet}
                        </p>
                      )}
                    </div>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* Scheduled Reminders Drawer */}
      {isRemindersOpen && (
        <RemindersDrawer
          reminders={activeNotebook.reminders}
          tabs={activeNotebook.tabs}
          activeTabId={activeTab.id}
          activePageId={activePage.id}
          isCreatingDefaultOpen={openCreateReminder}
          onClose={() => {
            setIsRemindersOpen(false);
            setOpenCreateReminder(false);
          }}
          onAddReminder={handleAddReminder}
          onCompleteReminder={handleCompleteReminder}
          onSnoozeReminder={handleSnoozeReminder}
          onDeleteReminder={handleDeleteReminder}
          onOpenLinkedPage={(tabId, pageId) => {
            handleSelectPage(tabId, pageId);
            setIsRemindersOpen(false);
          }}
        />
      )}

      {/* Main Split Area: Left Editor Canvas + Right Pages Panel (OneNote layout) */}
      {isActiveTabLocked ? (
        <div className="flex-1 min-h-0 overflow-y-auto bg-[#F8FAFC] flex items-center justify-center p-6 rounded-b-[7px]">
          <form
            onSubmit={(e) => void handleUnlockTabSubmit(e)}
            className="w-full max-w-sm bg-white border border-[#CBD5E1] rounded-lg shadow-sm p-6 space-y-4 text-center"
          >
            <div className="w-11 h-11 rounded-full bg-[#EFF5FF] text-[#0F62FE] inline-flex items-center justify-center mx-auto">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#003865]">
                Esta seção está protegida por senha
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Digite a senha da seção <strong>{activeTab.name}</strong> para visualizar e editar
                suas páginas.
              </p>
            </div>
            <div className="space-y-2 text-left">
              <input
                type="password"
                autoFocus
                value={unlockInput}
                onChange={(e) => {
                  setUnlockInput(e.target.value);
                  setUnlockError('');
                }}
                placeholder="Senha da seção"
                className="w-full h-9 rounded border border-[#CBD5E1] px-3 text-xs text-[#1E293B] focus:border-[#0F62FE] focus:outline-none"
              />
              {unlockError && <p className="text-[11px] font-medium text-rose-600">{unlockError}</p>}
            </div>
            <button
              type="submit"
              className="w-full h-9 text-xs font-semibold text-white bg-[#0F62FE] hover:bg-[#0043CE] rounded"
            >
              Desbloquear Seção
            </button>
          </form>
        </div>
      ) : (
      <div
        className={`relative z-0 flex-1 min-h-0 flex flex-col lg:flex-row divide-y lg:divide-y-0 lg:divide-x divide-[#002849] dark:divide-[#CBD5E1] overflow-hidden ${
          isFullPageMode ? '' : 'rounded-b-[7px]'
        }`}
      >
        {/* Optional Vertical Tabs Column ("Guias Layout -> Guias Verticais") */}
        {viewPrefs.tabsLayout === 'vertical' && (
          <aside
            aria-label="Seções verticais"
            className="w-full lg:w-52 shrink-0 max-h-36 lg:max-h-none min-h-0 bg-[#003865] dark:bg-[#E8EEF5] p-2.5 flex flex-col gap-1.5 overflow-y-auto overscroll-contain"
          >
            <div className="flex items-center justify-between px-1 pb-1 border-b border-white/15 dark:border-[#CBD5E1]">
              <span className="text-[11px] font-bold uppercase tracking-wide text-white/75 dark:text-slate-600">
                Seções ({activeNotebook.tabs.length})
              </span>
              <button
                type="button"
                data-list-row-btn="true"
                onClick={handleAddTab}
                title="Criar nova aba de anotações"
                aria-label="Criar nova aba de anotações"
                className="p-1 rounded bg-white/15 dark:bg-white border border-white/30 dark:border-[#CBD5E1] text-white dark:text-[#003865] hover:bg-white/25 dark:hover:bg-[#EFF5FF] !opacity-100"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
            {activeNotebook.tabs.map((tab) => {
              const isActive = tab.id === activeTab.id;
              const colorCfg = TAB_COLOR_MAP[tab.color] || TAB_COLOR_MAP.emerald;
              const isLocked = Boolean(tab.passwordHash && !unlockedTabIds[tab.id]);
              const hasUnreadInTab =
                viewPrefs.showUnreadHighlights &&
                !isLocked &&
                tab.pages.some((p) => p.isUnread);
              const isDraggingThisTab =
                reorderDrag?.kind === 'tab' && reorderDrag.sourceId === tab.id;
              const tabDropPos =
                reorderDrag?.kind === 'tab' &&
                reorderDrag.axis === 'vertical' &&
                reorderDrag.dropSlot?.targetId === tab.id
                  ? reorderDrag.dropSlot.position
                  : null;
              return (
                <div
                  key={tab.id}
                  ref={(el) => {
                    tabItemElsRef.current[tab.id] = el;
                  }}
                  onPointerDown={(e) =>
                    startReorderDrag(e, {
                      kind: 'tab',
                      sourceId: tab.id,
                      label: tab.name,
                      accentColor: colorCfg.bg,
                      axis: 'vertical',
                    })
                  }
                  onDragStart={(e) => e.preventDefault()}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    handleSelectTab(tab.id);
                    openTabMenuAtElement(tab.id, e.currentTarget);
                  }}
                  className={`relative flex items-center justify-between gap-1 rounded-md px-2 py-1.5 transition-all ${
                    isDraggingThisTab
                      ? 'opacity-45'
                      : isActive
                        ? 'shadow-sm ring-1 ring-white/40'
                        : 'opacity-85 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: colorCfg.bg }}
                >
                  {tabDropPos && (
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute left-0 right-0 z-20 h-[2px] bg-[#0F62FE] dark:bg-[#7CC4FF] ${
                        tabDropPos === 'before' ? '-top-[3px]' : '-bottom-[3px]'
                      }`}
                    />
                  )}
                  <button
                    type="button"
                    data-list-row-btn="true"
                    onClick={() => {
                      if (suppressReorderClickRef.current) return;
                      handleSelectTab(tab.id);
                    }}
                    title="Clique para abrir · Arraste para mudar de posição"
                    className={`flex-1 min-w-0 text-left text-xs text-white flex items-center gap-1.5 truncate select-none !opacity-100 ${
                      isActive || hasUnreadInTab ? 'font-bold' : 'font-medium'
                    }`}
                  >
                    {tab.passwordHash &&
                      (isLocked ? (
                        <Lock className="w-3 h-3 shrink-0" />
                      ) : (
                        <Unlock className="w-3 h-3 shrink-0" />
                      ))}
                    {hasUnreadInTab && <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0" />}
                    <span className="truncate">{tab.name}</span>
                  </button>
                  <button
                    type="button"
                    data-list-row-btn="true"
                    data-reorder-ignore="true"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelectTab(tab.id);
                      openTabMenuAtElement(tab.id, e.currentTarget.parentElement);
                    }}
                    aria-label={`Opções da aba ${tab.name}`}
                    className="p-0.5 text-white/85 hover:text-white shrink-0 !opacity-100"
                  >
                    <ChevronDown className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </aside>
        )}

        {/* Left/Center: Page Canvas */}
        <div
          ref={canvasScrollRef}
          className="flex-1 min-h-0 flex flex-col bg-white dark:bg-[#111927] min-w-0 overflow-auto overscroll-contain"
          style={{
            backgroundColor: activePageSurfaceBg,
          }}
        >
          <div
            onPointerDown={handleCanvasPointerDown}
            onContextMenu={(e) => {
              if (isActiveTabLocked || marqueeBox) return;
              const target = e.target as HTMLElement | null;
              if (target?.closest('input, textarea, select, [role="menu"], [role="dialog"]')) {
                return;
              }
              e.preventDefault();
              e.stopPropagation();
              const pt = computeCanvasPointFromClient(e.clientX, e.clientY);
              lastCanvasCursorPosRef.current = pt;
              setFocusedContainerId(null);
              setNoteContextMenu({
                x: e.clientX,
                y: e.clientY,
                containerId: '__canvas__',
                targetType: 'canvas',
                canvasX: pt.x,
                canvasY: pt.y,
              });
            }}
            className={`relative p-4 sm:p-6 min-h-full shrink-0 flex flex-col gap-4 ${
              activePaperConfig?.maxWidthPx ? 'mx-auto w-full' : ''
            } ${marqueeBox ? 'cursor-crosshair select-none' : ''}`}
            style={{
              ...activeRuleMarginStyle,
              maxWidth: activePaperConfig?.maxWidthPx
                ? `${activePaperConfig.maxWidthPx}px`
                : undefined,
              minWidth:
                !activePaperConfig?.maxWidthPx && activeCanvasViewport.canvasMinWidth
                  ? `${activeCanvasViewport.canvasMinWidth + (canvasViewportWidth > 0 && canvasViewportWidth < 600 ? 32 : 48)}px`
                  : undefined,
              zoom: activeCanvasViewport.effectiveScale,
            }}
          >
            {/* Page Title + Date/Time line (hidden when Ocultar Título da Página is enabled) */}
            {!activePage.hideTitle && (
              <div className={`max-w-3xl space-y-1 ${hasRuledMarginLine ? 'pl-6' : ''}`}>
                <input
                  ref={pageTitleInputRef}
                  type="text"
                  spellCheck
                  lang={viewPrefs.spellLanguage}
                  value={activePage.title}
                  onFocus={() => {
                    setSelectedContainerId(null);
                    setSelectedAttachmentId(null);
                  }}
                  onChange={(e) =>
                    updateActivePage((pg) => ({ ...pg, title: e.target.value }))
                  }
                  placeholder="Página sem título"
                  aria-label="Título da página"
                  className="w-full text-2xl font-bold text-[#003865] dark:text-[#F1F5F9] bg-transparent border-b border-[#CBD5E1] dark:border-[#233046] pb-1.5 focus:border-[#0F62FE] focus:outline-none"
                />
                {(pageTimestamp.dateLabel || viewPrefs.showAuthors) && (
                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400 pt-0.5">
                    {pageTimestamp.dateLabel && (
                      <>
                        <span>{pageTimestamp.dateLabel}</span>
                        <span className="tabular-nums">{pageTimestamp.timeLabel}</span>
                      </>
                    )}
                    {viewPrefs.showAuthors && (
                      <span className="px-1.5 py-0.5 rounded bg-[#EFF5FF] dark:bg-[#1E2E4A] text-[#003865] dark:text-[#7CC4FF] text-[11px] font-medium">
                        Autor: {activePage.lastEditedBy || authorDisplayName}
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Free-form OneNote Click-Anywhere Canvas + Legacy Flow Block */}
            {(() => {
              const hasMainContent = hasHtmlRenderableContent(activePage.htmlContent || '');
              const containers = activePage.noteContainers || [];
              const positionedAttachments = activePage.attachments.filter(
                (a) => typeof a.x === 'number' && typeof a.y === 'number'
              );
              const selectedContainerIdSet = new Set(selectedContainerIds);
              const selectedAttachmentIdSet = new Set(selectedAttachmentIds);
              const groupOffsetByContainer = new Map<string, { x: number; y: number }>();
              const groupOffsetByAttachment = new Map<string, { x: number; y: number }>();
              if (containerInteraction?.mode === 'drag' && containerInteraction.groupItems) {
                for (const item of containerInteraction.groupItems) {
                  const pos = {
                    x: Math.max(0, item.origX + containerInteraction.dx),
                    y: Math.max(0, item.origY + containerInteraction.dy),
                  };
                  if (item.kind === 'container') {
                    groupOffsetByContainer.set(item.id, pos);
                  } else {
                    groupOffsetByAttachment.set(item.id, pos);
                  }
                }
              }

              const maxContainerBottom = containers.reduce((maxB, box) => {
                const groupPos = groupOffsetByContainer.get(box.id);
                const isInteracting =
                  containerInteraction?.kind === 'container' &&
                  containerInteraction.containerId === box.id;
                const y = groupPos ? groupPos.y : isInteracting ? containerInteraction.y : box.y;
                const elHeight = containerElsRef.current[box.id]?.offsetHeight || 64;
                return Math.max(maxB, y + elHeight + 40);
              }, 0);
              const maxAttachmentBottom = positionedAttachments.reduce((maxB, att) => {
                const groupPos = groupOffsetByAttachment.get(att.id);
                const isInteracting =
                  containerInteraction?.kind === 'attachment' &&
                  containerInteraction.containerId === att.id;
                const y = groupPos ? groupPos.y : isInteracting ? containerInteraction.y : att.y ?? 0;
                return Math.max(maxB, y + 140);
              }, 0);
              const maxBoxBottom = Math.max(
                maxContainerBottom,
                maxAttachmentBottom,
                marqueeBox ? marqueeBox.bottom + 40 : 0
              );

              const maxContainerRight = containers.reduce((maxR, box) => {
                const groupPos = groupOffsetByContainer.get(box.id);
                const isInteracting =
                  containerInteraction?.kind === 'container' &&
                  containerInteraction.containerId === box.id;
                const x = groupPos ? groupPos.x : isInteracting ? containerInteraction.x : box.x;
                const width = isInteracting ? containerInteraction.width : box.width;
                return Math.max(maxR, x + width + 40);
              }, 0);
              const maxAttachmentRight = positionedAttachments.reduce((maxR, att) => {
                const groupPos = groupOffsetByAttachment.get(att.id);
                const isInteracting =
                  containerInteraction?.kind === 'attachment' &&
                  containerInteraction.containerId === att.id;
                const x = groupPos ? groupPos.x : isInteracting ? containerInteraction.x : att.x ?? 24;
                const width = isInteracting ? containerInteraction.width : att.width ?? 148;
                return Math.max(maxR, x + width + 40);
              }, 0);
              const maxBoxRight = Math.max(
                maxContainerRight,
                maxAttachmentRight,
                marqueeBox ? marqueeBox.right + 40 : 0
              );

              return (
                <div
                  ref={canvasAreaRef}
                  onClick={handleCanvasClick}
                  className={`relative flex-1 ${marqueeBox ? 'cursor-crosshair select-none' : 'cursor-text select-text'}`}
                  style={{
                    minHeight: `${Math.max(420, maxBoxBottom + 120)}px`,
                    minWidth: activeCanvasViewport.canvasMinWidth
                      ? `${activeCanvasViewport.canvasMinWidth}px`
                      : maxBoxRight > 0 && containerInteraction
                        ? `${Math.max(0, maxBoxRight - activeCanvasViewport.shiftX)}px`
                        : undefined,
                  }}
                >
                  {/* Marquee drag-to-select rectangle */}
                  {marqueeBox && (
                    <div
                      aria-hidden="true"
                      data-canvas-marquee="true"
                      className="pointer-events-none absolute z-[25] rounded-[2px] border border-[#0F62FE] bg-[#0F62FE]/12 dark:border-[#38BDF8] dark:bg-[#38BDF8]/15"
                      style={{
                        left: `${marqueeBox.left}px`,
                        top: `${marqueeBox.top}px`,
                        width: `${marqueeBox.width}px`,
                        height: `${marqueeBox.height}px`,
                      }}
                    />
                  )}
                  {/* Horizontal rule / grid lines starting below Title & Date */}
                  {Object.keys(activeRuleBodyStyle).length > 0 && (
                    <span
                      aria-hidden="true"
                      data-rule-lines-layer="true"
                      className={`pointer-events-none absolute -left-6 -right-6 z-0 ${
                        activePage.hideTitle ? '-top-6' : 'top-0'
                      } -bottom-6`}
                      style={activeRuleBodyStyle}
                    />
                  )}

                  {/* Empty canvas placeholder hint */}
                  {!hasMainContent && containers.length === 0 && positionedAttachments.length === 0 && (
                    <p
                      className={`relative z-[1] pointer-events-none select-none text-sm text-slate-400 dark:text-slate-500 ${
                        hasRuledMarginLine ? 'pl-6' : ''
                      }`}
                    >
                      Clique em qualquer lugar da página para iniciar uma caixa de texto, inserir arquivos/imagens ou colar prints (Ctrl+V)...
                    </p>
                  )}

                  {/* Legacy / template flow block (keeps existing rich content intact without blocking clicks below) */}
                  <div
                    ref={editorRef}
                    contentEditable
                    suppressContentEditableWarning
                    spellCheck
                    lang={viewPrefs.spellLanguage}
                    onFocus={() => {
                      activeEditorTargetRef.current = { type: 'main' };
                      setFocusedContainerId(null);
                      setSelectedContainerId(null);
                      setSelectedAttachmentId(null);
                    }}
                    onInput={handleEditorInputOrClick}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleEditorInputOrClick(e);
                    }}
                    onKeyDown={(e) => {
                      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && /^[1-9]$/.test(e.key)) {
                        const matchedTag = NOTEBOOK_TAGS.find((t) => t.shortcutDigit === e.key);
                        if (matchedTag) {
                          e.preventDefault();
                          saveSelection();
                          handleApplyNoteTag(matchedTag);
                          setSelectionToolbarRect(null);
                        }
                      }
                    }}
                    onKeyUp={(e) => {
                      saveSelection();
                      if (e.key === 'Shift' && !window.getSelection()?.isCollapsed) {
                        handleApplyFormatPainterIfActive(e.currentTarget);
                      }
                      syncSelectionToolbar();
                    }}
                    onMouseUp={(e) => {
                      saveSelection();
                      handleApplyFormatPainterIfActive(e.currentTarget);
                      syncSelectionToolbar();
                    }}
                    onBlur={(e) => {
                      saveSelection();
                      syncDomElementToState(e.currentTarget);
                    }}
                    onContextMenu={(e) => {
                      if (isActiveTabLocked) return;
                      e.preventDefault();
                      e.stopPropagation();
                      saveSelection();
                      activeEditorTargetRef.current = { type: 'main' };
                      setFocusedContainerId(null);
                      setSelectedContainerIds([]);
                      setSelectedAttachmentIds([]);
                      const pt = computeCanvasPointFromClient(e.clientX, e.clientY);
                      setNoteContextMenu({
                        x: e.clientX,
                        y: e.clientY,
                        containerId: '__main__',
                        targetType: 'main',
                        canvasX: pt.x,
                        canvasY: pt.y,
                      });
                    }}
                    onPaste={(e) => void handleEditorPaste(e)}
                    className={`nb-editor nb-flow-editor text-sm text-[#1E293B] dark:text-[#F1F5F9] leading-relaxed ${
                      hasRuledMarginLine ? 'pl-6 ' : ''
                    }${
                      formatPainter ? 'nb-format-painter-active ' : ''
                    }${
                      hasMainContent
                        ? 'relative z-[1] mb-4'
                        : 'h-0 overflow-hidden opacity-0 pointer-events-none'
                    }`}
                  />

                  {/* Positioned OneNote-style Note Containers */}
                  {containers.map((box) => {
                    const groupPos = groupOffsetByContainer.get(box.id);
                    const isInteractingThis =
                      (containerInteraction?.kind === 'container' &&
                        containerInteraction.containerId === box.id) ||
                      Boolean(groupPos);
                    const renderX = groupPos
                      ? groupPos.x
                      : isInteractingThis && containerInteraction
                        ? containerInteraction.x
                        : box.x;
                    const renderY = groupPos
                      ? groupPos.y
                      : isInteractingThis && containerInteraction
                        ? containerInteraction.y
                        : box.y;
                    const renderWidth =
                      containerInteraction?.kind === 'container' &&
                      containerInteraction.containerId === box.id
                        ? containerInteraction.width
                        : box.width;
                    const isFocused = focusedContainerId === box.id;
                    const isSelectedContainer = selectedContainerIdSet.has(box.id);
                    const isActiveOrInteracting = isFocused || isSelectedContainer || isInteractingThis;
                    const containsImage = /<img\b/i.test(box.htmlContent || '');

                    return (
                      <div
                        key={box.id}
                        ref={(el) => {
                          containerWrapperRefs.current[box.id] = el;
                        }}
                        tabIndex={-1}
                        aria-selected={isSelectedContainer}
                        data-note-container-id={box.id}
                        data-selected={isSelectedContainer ? 'true' : undefined}
                        onPointerDown={(e) => {
                          if (e.target === e.currentTarget) {
                            e.stopPropagation();
                            setSelectionToolbarRect(null);
                            setSelectedAttachmentIds([]);
                            setSelectedContainerIds([box.id]);
                            setFocusedContainerId(box.id);
                            activeEditorTargetRef.current = { type: 'container', id: box.id };
                            containerWrapperRefs.current[box.id]?.focus({ preventScroll: true });
                          }
                        }}
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => {
                          if (
                            isSelectedContainer &&
                            (e.key === 'Delete' || e.key === 'Backspace') &&
                            !(e.target as HTMLElement)?.isContentEditable
                          ) {
                            e.preventDefault();
                            e.stopPropagation();
                            handleDeleteSelectedCanvasItems();
                          } else if (
                            isSelectedContainer &&
                            !(e.target as HTMLElement)?.isContentEditable &&
                            (e.ctrlKey || e.metaKey) &&
                            !e.altKey &&
                            !e.shiftKey
                          ) {
                            const lowerKey = e.key.toLowerCase();
                            if (lowerKey === 'c') {
                              e.preventDefault();
                              e.stopPropagation();
                              copyCanvasItems(selectedContainerIds, selectedAttachmentIds);
                            } else if (lowerKey === 'x' && !isActiveTabLocked) {
                              e.preventDefault();
                              e.stopPropagation();
                              cutCanvasItems(selectedContainerIds, selectedAttachmentIds);
                            }
                          } else if (e.key === 'Escape' && isSelectedContainer) {
                            e.preventDefault();
                            e.stopPropagation();
                            setSelectedContainerIds([]);
                            setSelectedAttachmentIds([]);
                          }
                        }}
                        onContextMenu={(e) => {
                          if (isActiveTabLocked) return;
                          e.preventDefault();
                          e.stopPropagation();
                          saveSelection();
                          setNoteContextMenu({
                            x: e.clientX,
                            y: e.clientY,
                            containerId: box.id,
                            targetType: 'container',
                            canvasX: box.x,
                            canvasY: box.y,
                          });
                          activeEditorTargetRef.current = { type: 'container', id: box.id };
                          setFocusedContainerId(box.id);
                          if (!selectedContainerIdSet.has(box.id)) {
                            setSelectedAttachmentIds([]);
                            setSelectedContainerIds([box.id]);
                          }
                        }}
                        className={`group/notebox absolute z-[2] rounded-[2px] border transition-colors focus:outline-none ${
                          isSelectedContainer
                            ? 'z-[4] border-[#0F62FE] ring-2 ring-[#0F62FE]/25 dark:border-[#38BDF8] dark:ring-[#38BDF8]/25 shadow-sm'
                            : isActiveOrInteracting
                              ? 'z-[3] border-[#B8C0CC] dark:border-[#3B4B66] shadow-xs'
                              : 'border-transparent hover:border-[#CBD5E1] dark:hover:border-[#334155]'
                        }`}
                        style={{
                          left: `${Math.max(0, renderX - activeCanvasViewport.shiftX)}px`,
                          top: `${renderY}px`,
                          width: `${renderWidth}px`,
                          backgroundColor: isActiveOrInteracting
                            ? activePageSurfaceBg ?? (isDarkResolved ? '#111927' : '#FFFFFF')
                            : undefined,
                        }}
                      >
                        {/* OneNote top grip bar: centered •••• drag handle & right-aligned ◄ ► width resizer */}
                        <div
                          onPointerDown={(e) => startContainerInteraction(e, box, 'drag')}
                          onClick={(e) => {
                            e.stopPropagation();
                          }}
                          title="Clique para selecionar (Ctrl+C copiar, Ctrl+X recortar, Delete remover) ou arraste para mover"
                          className={`relative h-[18px] flex items-center justify-center select-none cursor-grab active:cursor-grabbing border-b transition-opacity duration-100 ${
                            isSelectedContainer
                              ? 'opacity-100 pointer-events-auto bg-[#DBEAFE] border-[#93C5FD] dark:bg-[#1E3A5F] dark:border-[#38BDF8]'
                              : isActiveOrInteracting
                                ? 'opacity-100 pointer-events-auto bg-[#E4E6EA] border-[#D0D4DC] dark:bg-[#233046] dark:border-[#334155]'
                                : 'opacity-0 pointer-events-none group-hover/notebox:opacity-100 group-hover/notebox:pointer-events-auto group-hover/notebox:bg-[#E4E6EA] group-hover/notebox:border-[#D0D4DC] dark:group-hover/notebox:bg-[#233046] dark:group-hover/notebox:border-[#334155]'
                          }`}
                        >
                          <div className="flex items-center gap-[3px]" aria-hidden="true">
                            <span className={`w-[3px] h-[3px] rounded-full ${isSelectedContainer ? 'bg-[#0F62FE] dark:bg-[#38BDF8]' : 'bg-[#6B7280] dark:bg-[#94A3B8]'}`} />
                            <span className={`w-[3px] h-[3px] rounded-full ${isSelectedContainer ? 'bg-[#0F62FE] dark:bg-[#38BDF8]' : 'bg-[#6B7280] dark:bg-[#94A3B8]'}`} />
                            <span className={`w-[3px] h-[3px] rounded-full ${isSelectedContainer ? 'bg-[#0F62FE] dark:bg-[#38BDF8]' : 'bg-[#6B7280] dark:bg-[#94A3B8]'}`} />
                            <span className={`w-[3px] h-[3px] rounded-full ${isSelectedContainer ? 'bg-[#0F62FE] dark:bg-[#38BDF8]' : 'bg-[#6B7280] dark:bg-[#94A3B8]'}`} />
                          </div>

                          <div
                            role="separator"
                            aria-orientation="vertical"
                            title="Arrastar para redimensionar largura"
                            onPointerDown={(e) => startContainerInteraction(e, box, 'resize')}
                            className="absolute right-0.5 top-0 bottom-0 px-1 flex items-center gap-[2px] cursor-ew-resize text-[#6B7280] hover:text-[#1E293B] dark:text-[#94A3B8] dark:hover:text-white"
                          >
                            <svg
                              viewBox="0 0 6 10"
                              className="w-[5px] h-[8px] fill-current"
                              aria-hidden="true"
                            >
                              <path d="M5 1L1 5l4 4V1z" />
                            </svg>
                            <svg
                              viewBox="0 0 6 10"
                              className="w-[5px] h-[8px] fill-current"
                              aria-hidden="true"
                            >
                              <path d="M1 1l4 4-4 4V1z" />
                            </svg>
                          </div>
                        </div>

                        {/* Editable Note Container body */}
                        <div
                          ref={(el) => {
                            containerElsRef.current[box.id] = el;
                          }}
                          contentEditable
                          suppressContentEditableWarning
                          spellCheck
                          lang={viewPrefs.spellLanguage}
                          onFocus={() => {
                            activeEditorTargetRef.current = { type: 'container', id: box.id };
                            setSelectedAttachmentId(null);
                            setSelectedContainerId(null);
                            setFocusedContainerId(box.id);
                          }}
                          onInput={handleEditorInputOrClick}
                          onPointerDown={(e) => {
                            if ((e.target as HTMLElement)?.tagName === 'IMG') {
                              startContainerInteraction(e, box, 'drag');
                            }
                          }}
                          onDragStart={(e) => {
                            if ((e.target as HTMLElement)?.tagName === 'IMG') {
                              e.preventDefault();
                            }
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            activeEditorTargetRef.current = { type: 'container', id: box.id };
                            setSelectedAttachmentId(null);
                            if ((e.target as HTMLElement)?.tagName !== 'IMG') {
                              setSelectedContainerId(null);
                            }
                            setFocusedContainerId(box.id);
                            handleEditorInputOrClick(e);
                          }}
                          onKeyDown={(e) => {
                            if (
                              (e.ctrlKey || e.metaKey) &&
                              !e.altKey &&
                              !e.shiftKey &&
                              /^[1-9]$/.test(e.key)
                            ) {
                              const matchedTag = NOTEBOOK_TAGS.find(
                                (t) => t.shortcutDigit === e.key
                              );
                              if (matchedTag) {
                                e.preventDefault();
                                saveSelection();
                                handleApplyNoteTag(matchedTag);
                                setSelectionToolbarRect(null);
                              }
                            } else if (
                              (e.ctrlKey || e.metaKey) &&
                              !e.altKey &&
                              !e.shiftKey &&
                              (e.key.toLowerCase() === 'c' || e.key.toLowerCase() === 'x')
                            ) {
                              const sel = window.getSelection();
                              const hasRangeSelection = Boolean(
                                sel &&
                                  !sel.isCollapsed &&
                                  (sel.toString().length > 0 ||
                                    Boolean(
                                      sel
                                        .getRangeAt(0)
                                        .cloneContents()
                                        .querySelector('img, table, input')
                                    ))
                              );
                              if (!hasRangeSelection) {
                                e.preventDefault();
                                e.stopPropagation();
                                const liveHtml = sanitizeRichNoteHtml(e.currentTarget.innerHTML);
                                if (e.key.toLowerCase() === 'c') {
                                  copyCanvasItems([box.id], [], {
                                    htmlOverrides: { [box.id]: liveHtml },
                                  });
                                } else if (!isActiveTabLocked) {
                                  cutCanvasItems([box.id], [], {
                                    htmlOverrides: { [box.id]: liveHtml },
                                  });
                                }
                              }
                            } else if (
                              (e.key === 'Backspace' || e.key === 'Delete') &&
                              !hasHtmlRenderableContent(e.currentTarget.innerHTML)
                            ) {
                              e.preventDefault();
                              updateActivePage((pg) => {
                                const next = (pg.noteContainers || []).filter(
                                  (c) => c.id !== box.id
                                );
                                return {
                                  ...pg,
                                  noteContainers: next.length > 0 ? next : undefined,
                                };
                              });
                              setFocusedContainerId(null);
                              activeEditorTargetRef.current = { type: 'main' };
                            }
                          }}
                          onKeyUp={(e) => {
                            saveSelection();
                            if (e.key === 'Shift' && !window.getSelection()?.isCollapsed) {
                              handleApplyFormatPainterIfActive(e.currentTarget);
                            }
                            syncSelectionToolbar();
                          }}
                          onMouseUp={(e) => {
                            saveSelection();
                            handleApplyFormatPainterIfActive(e.currentTarget);
                            syncSelectionToolbar();
                          }}
                          onCopy={(e) => {
                            const sel = window.getSelection();
                            const hasRangeSelection = Boolean(
                              sel &&
                                !sel.isCollapsed &&
                                (sel.toString().length > 0 ||
                                  Boolean(
                                    sel
                                      .getRangeAt(0)
                                      .cloneContents()
                                      .querySelector('img, table, input')
                                  ))
                            );
                            if (hasRangeSelection) {
                              setCanvasClipboard(null);
                              return;
                            }
                            e.preventDefault();
                            e.stopPropagation();
                            const liveHtml = sanitizeRichNoteHtml(e.currentTarget.innerHTML);
                            const plain = stripHtmlToPlainText(liveHtml);
                            if (e.clipboardData) {
                              if (plain) e.clipboardData.setData('text/plain', plain);
                              if (liveHtml) e.clipboardData.setData('text/html', liveHtml);
                            }
                            copyCanvasItems([box.id], [], {
                              htmlOverrides: { [box.id]: liveHtml },
                              skipSystemWrite: Boolean(e.clipboardData && (plain || liveHtml)),
                            });
                          }}
                          onCut={(e) => {
                            if (isActiveTabLocked) return;
                            const sel = window.getSelection();
                            const hasRangeSelection = Boolean(
                              sel &&
                                !sel.isCollapsed &&
                                (sel.toString().length > 0 ||
                                  Boolean(
                                    sel
                                      .getRangeAt(0)
                                      .cloneContents()
                                      .querySelector('img, table, input')
                                  ))
                            );
                            if (hasRangeSelection) {
                              setCanvasClipboard(null);
                              return;
                            }
                            e.preventDefault();
                            e.stopPropagation();
                            const liveHtml = sanitizeRichNoteHtml(e.currentTarget.innerHTML);
                            const plain = stripHtmlToPlainText(liveHtml);
                            if (e.clipboardData) {
                              if (plain) e.clipboardData.setData('text/plain', plain);
                              if (liveHtml) e.clipboardData.setData('text/html', liveHtml);
                            }
                            cutCanvasItems([box.id], [], {
                              htmlOverrides: { [box.id]: liveHtml },
                              skipSystemWrite: Boolean(e.clipboardData && (plain || liveHtml)),
                            });
                          }}
                          onBlur={(e) => handleContainerBlur(box.id, e)}
                          onPaste={(e) => void handleEditorPaste(e)}
                          className={`nb-editor nb-notebox-editor w-full max-w-full min-w-0 box-border overflow-x-hidden px-2.5 py-1.5 min-h-[30px] text-sm text-[#1E293B] dark:text-[#F1F5F9] leading-relaxed ${
                            formatPainter ? 'nb-format-painter-active ' : ''
                          }${
                            containsImage ? '[&_img]:cursor-grab [&_img:active]:cursor-grabbing [&_img]:select-none' : ''
                          }`}
                        />

                        {/* Corner resize handle for effortless image/container resizing */}
                        {containsImage && (
                          <div
                            role="separator"
                            aria-orientation="horizontal"
                            title="Arrastar para redimensionar imagem"
                            onPointerDown={(e) => startContainerInteraction(e, box, 'resize')}
                            className={`absolute -right-1.5 -bottom-1.5 w-3.5 h-3.5 rounded-[2px] border border-[#0F62FE] bg-white dark:bg-[#161F30] cursor-nwse-resize shadow-xs transition-opacity ${
                              isActiveOrInteracting
                                ? 'opacity-100 pointer-events-auto'
                                : 'opacity-0 pointer-events-none group-hover/notebox:opacity-100 group-hover/notebox:pointer-events-auto'
                            }`}
                          />
                        )}
                      </div>
                    );
                  })}

                  {/* Positioned OneNote-style File Attachment Tiles */}
                  {positionedAttachments.map((att) => {
                    const groupPos = groupOffsetByAttachment.get(att.id);
                    const isDraggingThis =
                      (containerInteraction?.kind === 'attachment' &&
                        containerInteraction.containerId === att.id) ||
                      Boolean(groupPos);
                    const renderX = groupPos
                      ? groupPos.x
                      : isDraggingThis && containerInteraction
                        ? containerInteraction.x
                        : att.x ?? 24;
                    const renderY = groupPos
                      ? groupPos.y
                      : isDraggingThis && containerInteraction
                        ? containerInteraction.y
                        : att.y ?? 20;
                    const renderWidth =
                      containerInteraction?.kind === 'attachment' &&
                      containerInteraction.containerId === att.id
                        ? containerInteraction.width
                        : att.width ?? 148;
                    const isSelectedAtt = selectedAttachmentIdSet.has(att.id);
                    return (
                      <CanvasAttachmentTile
                        key={att.id}
                        attachment={att}
                        x={Math.max(0, renderX - activeCanvasViewport.shiftX)}
                        y={renderY}
                        width={renderWidth}
                        isSelected={isSelectedAtt}
                        isDragging={isDraggingThis}
                        sizeLabel={formatBytes(att.size)}
                        onSelect={() => {
                          setFocusedContainerId(null);
                          setSelectedContainerIds([]);
                          setSelectedAttachmentIds([att.id]);
                        }}
                        onStartDrag={(e) => startAttachmentDrag(e, att)}
                        onContextMenu={(e) => {
                          if (isActiveTabLocked) return;
                          e.preventDefault();
                          e.stopPropagation();
                          setFocusedContainerId(null);
                          if (!selectedAttachmentIdSet.has(att.id)) {
                            setSelectedContainerIds([]);
                            setSelectedAttachmentIds([att.id]);
                          }
                          setNoteContextMenu({
                            x: e.clientX,
                            y: e.clientY,
                            containerId: '__attachment__',
                            targetType: 'attachment',
                            attachmentId: att.id,
                            canvasX: att.x ?? 24,
                            canvasY: att.y ?? 20,
                          });
                        }}
                        onRemove={() => {
                          if (
                            isSelectedAtt &&
                            selectedContainerIds.length + selectedAttachmentIds.length > 1
                          ) {
                            handleDeleteSelectedCanvasItems();
                            return;
                          }
                          forceDiscreteUndoNextRef.current = true;
                          updateActivePage((pg) => ({
                            ...pg,
                            attachments: pg.attachments.filter((a) => a.id !== att.id),
                          }));
                          setSelectedAttachmentIds((prev) => prev.filter((id) => id !== att.id));
                        }}
                      />
                    );
                  })}
                </div>
              );
            })()}

            {/* Legacy unpositioned Attachments Section (only shown for older attachments without canvas x/y) */}
            {(() => {
              const legacyAttachments = activePage.attachments.filter(
                (a) => typeof a.x !== 'number' || typeof a.y !== 'number'
              );
              if (legacyAttachments.length === 0) return null;
              return (
                <div className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-3.5 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#003865]">
                    <Paperclip className="w-3.5 h-3.5 text-[#0F62FE]" />
                    <span>Anexos da Página ({legacyAttachments.length})</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {legacyAttachments.map((att) => (
                      <div
                        key={att.id}
                        className="inline-flex items-center gap-2 bg-white border border-[#CBD5E1] rounded px-2.5 py-1.5 text-xs"
                      >
                        <FileText className="w-3.5 h-3.5 text-[#0F62FE] shrink-0" />
                        <div className="min-w-0">
                          <p className="font-medium text-[#1E293B] truncate max-w-[180px]">
                            {att.name}
                          </p>
                          <p className="text-[10px] text-slate-400">{formatBytes(att.size)}</p>
                        </div>
                        {isSafeAttachmentDataUrl(att.dataUrl) && (
                          <a
                            href={att.dataUrl}
                            download={att.name}
                            title="Baixar arquivo"
                            className="p-1 text-slate-500 hover:text-[#0F62FE]"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          data-list-row-btn="true"
                          onClick={() =>
                            updateActivePage((pg) => ({
                              ...pg,
                              attachments: pg.attachments.filter((a) => a.id !== att.id),
                            }))
                          }
                          aria-label={`Remover anexo ${att.name}`}
                          className="p-1 text-slate-400 hover:text-rose-600 !opacity-100"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>

        {/* Revisão Side Drawer (Ortografia, Sinônimos, Acessibilidade, Traduzir, Anotações Vinculadas) */}
        {reviewPanel && (
          <ReviewDrawerPanel
            activeTabMode={reviewPanel.mode}
            onChangeMode={(mode) =>
              setReviewPanel((prev) =>
                prev
                  ? { ...prev, mode }
                  : { mode, translateScope: 'selection', seedText: '' }
              )
            }
            notebook={activeNotebook}
            activeTabId={activeTab.id}
            activePage={activePage}
            spellLanguage={viewPrefs.spellLanguage}
            onChangeSpellLanguage={(lang) => {
              setViewPrefs((prev) => ({ ...prev, spellLanguage: lang }));
              onNotify?.('info', `Idioma de revisão alterado para ${lang}`);
            }}
            customDictionary={viewPrefs.customDictionary}
            onAddToDictionary={handleAddToDictionary}
            onApplySpellReplacement={handleApplySpellReplacement}
            onApplyAllSpellFixes={handleApplyAllSpellFixes}
            onSpellStateChange={handleReviewSpellStateChange}
            selectedTextSeed={reviewPanel.seedText}
            translateScope={reviewPanel.translateScope}
            onReplaceSelectionOrInsert={handleReplaceSelectionOrInsert}
            onUpdateImageAlt={handleUpdateImageAlt}
            onFixTableHeaders={handleFixTableHeaders}
            onFocusPageTitle={() => {
              updateActivePage((pg) => ({ ...pg, hideTitle: false }));
              window.setTimeout(() => pageTitleInputRef.current?.focus(), 0);
            }}
            onAddLinkedNote={handleAddLinkedNote}
            onRemoveLinkedNote={handleRemoveLinkedNote}
            onJumpToPage={(tabId, pageId) => handleSelectPage(tabId, pageId)}
            onNotify={onNotify}
            onClose={() => {
              setPanelSpellState(null);
              setReviewPanel(null);
            }}
          />
        )}

        {/* Right Sidebar: Pages List (mirrors Microsoft OneNote right sidebar) */}
        <aside
          aria-label="Páginas da aba"
          style={{ '--nb-panel-w': `${pagesPanelWidth}px` } as React.CSSProperties}
          className={`relative w-full lg:w-[var(--nb-panel-w)] shrink-0 min-h-0 max-h-[220px] lg:max-h-none flex flex-col bg-[#003865] dark:bg-[#EEF2F7] min-w-0 ${
            panelResizeDrag ? '' : 'transition-[width] duration-150'
          }`}
        >
          <div className="shrink-0 p-3 border-b border-white/20 dark:border-[#CBD5E1] bg-[#003865] dark:bg-[#E4EBF4] space-y-2">
            <button
              type="button"
              data-list-row-btn="true"
              onClick={handleAddPage}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#002B52] dark:text-white bg-[#FFFFFF] dark:bg-[#003865] border border-[#D8E2EE] dark:border-[#002442] hover:bg-[#E8F1FF] dark:hover:bg-[#0B4A7E] hover:border-[#FFFFFF] dark:hover:border-[#38BDF8] rounded shadow-xs transition-colors !opacity-100"
            >
              <Plus className="w-3.5 h-3.5 text-[#0F62FE] dark:text-[#7CC4FF]" />
              <span>Adicionar Página</span>
            </button>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-white/85 dark:text-[#334155] flex items-center justify-between px-0.5">
              <span className="inline-flex items-center gap-1 truncate">
                <FolderKanban className="w-3 h-3" />
                {activeTab.name}
              </span>
              <span className="tabular-nums">{sortedPages.length}</span>
            </p>
          </div>

          <div
            ref={pagesListScrollRef}
            onContextMenu={(e) => {
              if (isActiveTabLocked) return;
              e.preventDefault();
              e.stopPropagation();
              setPageMenuAnchor(null);
              setTabMenuAnchor(null);
              setNoteContextMenu(null);
              setPagesAreaContextMenu({ top: e.clientY, left: e.clientX });
            }}
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain divide-y divide-white/12 dark:divide-[#CBD5E1] bg-[#003865] dark:bg-[#EEF2F7]"
          >
            {sortedPages.map((pg) => {
              const isActive = pg.id === activePage.id;
              const isRenaming = renamingPageId === pg.id;
              const isConfirmDel = confirmDeletePageId === pg.id;
              const hasLinkedReminder = activeNotebook.reminders.some(
                (r) => !r.completed && r.pageId === pg.id
              );
              const indentLevel = pg.indentLevel || 0;
              const indentPaddingClass =
                indentLevel === 1 ? 'pl-6 pr-2.5' : indentLevel === 2 ? 'pl-10 pr-2.5' : 'px-3';
              const isCutPending =
                pageClipboard?.mode === 'cut' &&
                pageClipboard.sourceNotebookId === activeNotebook.id &&
                pageClipboard.sourceTabId === activeTab.id &&
                pageClipboard.page.id === pg.id;
              const isDraggingThisPage =
                reorderDrag?.kind === 'page' && reorderDrag.sourceId === pg.id;
              const pageDropPos =
                reorderDrag?.kind === 'page' && reorderDrag.dropSlot?.targetId === pg.id
                  ? reorderDrag.dropSlot.position
                  : null;

              return (
                <div
                  key={pg.id}
                  ref={(el) => {
                    pageItemElsRef.current[pg.id] = el;
                  }}
                  onPointerDown={(e) => {
                    if (isRenaming || isConfirmDel) return;
                    startReorderDrag(e, {
                      kind: 'page',
                      sourceId: pg.id,
                      label: pg.title || 'Página sem título',
                      accentColor: activeColor.bg,
                      axis: 'vertical',
                    });
                  }}
                  onDragStart={(e) => e.preventDefault()}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    openPageMenuAt(pg.id, e.clientY, e.clientX);
                  }}
                  className={`relative group ${indentPaddingClass} py-2.5 transition-colors ${
                    isDraggingThisPage
                      ? 'opacity-45'
                      : isActive
                        ? 'bg-white/18 dark:bg-[#FFFFFF] border-l-[3px] ring-1 ring-inset ring-white/45 dark:ring-[#CBD5E1]'
                        : 'hover:bg-white/12 dark:hover:bg-[#FFFFFF]/80'
                  } ${isCutPending ? 'opacity-60 border-dashed' : ''}`}
                  style={isActive ? { borderLeftColor: activeColor.bg } : undefined}
                >
                  {pageDropPos && (
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none absolute left-0 right-0 z-20 h-[2px] bg-[#7CC4FF] dark:bg-[#0F62FE] ${
                        pageDropPos === 'before' ? 'top-0' : 'bottom-0'
                      }`}
                    >
                      <span className="absolute -left-0.5 -top-[3px] w-2 h-2 rounded-full bg-[#7CC4FF] dark:bg-[#0F62FE]" />
                    </span>
                  )}
                  {isRenaming ? (
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        autoFocus
                        value={pageNameDraft}
                        onChange={(e) => setPageNameDraft(e.target.value)}
                        onBlur={() => commitRenamePage(pg.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitRenamePage(pg.id);
                          if (e.key === 'Escape') setRenamingPageId(null);
                        }}
                        aria-label="Renomear página"
                        className="flex-1 h-7 px-2 text-xs bg-[#002849] dark:bg-[#FFFFFF] border border-[#7CC4FF] dark:border-[#0F62FE] rounded focus:outline-none text-white dark:text-[#0F172A] selection:bg-[#0F62FE] selection:text-white dark:selection:bg-[#0F62FE]/25 dark:selection:text-[#002B52]"
                      />
                      <button
                        type="button"
                        data-list-row-btn="true"
                        onClick={() => commitRenamePage(pg.id)}
                        className="p-1 text-emerald-300 dark:text-emerald-600 !opacity-100"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : isConfirmDel ? (
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-[11px] font-semibold text-rose-200 dark:text-rose-600">
                        Excluir?
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          data-list-row-btn="true"
                          onClick={() => handleDeletePage(pg.id)}
                          className="px-2 py-0.5 text-[11px] font-semibold text-white bg-rose-600 rounded !opacity-100"
                        >
                          Sim
                        </button>
                        <button
                          type="button"
                          data-list-row-btn="true"
                          onClick={() => setConfirmDeletePageId(null)}
                          className="px-2 py-0.5 text-[11px] text-white dark:text-[#334155] bg-white/15 dark:bg-[#FFFFFF] border border-white/35 dark:border-[#CBD5E1] rounded !opacity-100"
                        >
                          Não
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-1.5">
                      <button
                        type="button"
                        data-list-row-btn="true"
                        onClick={() => {
                          if (suppressReorderClickRef.current) return;
                          handleSelectPage(activeTab.id, pg.id);
                        }}
                        onDoubleClick={() => {
                          setRenamingPageId(pg.id);
                          setPageNameDraft(pg.title);
                        }}
                        title="Clique para abrir · Arraste para mudar de posição · Duplo clique para renomear"
                        className="flex-1 text-left min-w-0 select-none !opacity-100 selection:bg-[#0F62FE] selection:text-white dark:selection:bg-[#0F62FE]/25 dark:selection:text-[#002B52]"
                      >
                        <div className="flex items-center gap-1.5 min-w-0 selection:bg-[#0F62FE] selection:text-white dark:selection:bg-[#0F62FE]/25 dark:selection:text-[#002B52]">
                          {indentLevel > 0 && (
                            <span
                              aria-hidden="true"
                              className="w-1.5 h-3 border-l border-b border-white/35 dark:border-[#94A3B8] shrink-0 -mt-0.5"
                            />
                          )}
                          {viewPrefs.showUnreadHighlights && pg.isUnread && (
                            <span
                              title="Página não lida"
                              className="w-1.5 h-1.5 rounded-full bg-[#7CC4FF] dark:bg-[#0F62FE] shrink-0"
                            />
                          )}
                          <p
                            className={`text-xs truncate ${
                              viewPrefs.showUnreadHighlights && pg.isUnread
                                ? 'font-bold text-[#93C5FD] dark:text-[#0F62FE]'
                                : isActive
                                ? 'font-semibold text-white dark:text-[#002B52]'
                                : 'font-medium text-white/95 dark:text-[#0F172A]'
                            }`}
                          >
                            {pg.title || 'Página sem título'}
                          </p>
                        </div>
                        {(hasLinkedReminder ||
                          pg.isPinned ||
                          (pg.versions?.length || 0) > 0 ||
                          viewPrefs.showAuthors) && (
                          <div className="flex flex-wrap items-center gap-2 mt-1 text-[10px] text-white/75 dark:text-[#475569]">
                            {pg.isPinned && (
                              <Pin className="w-2.5 h-2.5 text-[#7CC4FF] dark:text-[#0F62FE]" />
                            )}
                            {hasLinkedReminder && (
                              <Bell className="w-2.5 h-2.5 text-amber-300 dark:text-amber-600" />
                            )}
                            {(pg.versions?.length || 0) > 0 && (
                              <span
                                title={`${pg.versions?.length} versão(ões) salva(s)`}
                                className="inline-flex items-center gap-0.5 tabular-nums"
                              >
                                <History className="w-2.5 h-2.5" />
                                {pg.versions?.length}
                              </span>
                            )}
                            {viewPrefs.showAuthors && (
                              <span className="truncate max-w-[130px]">
                                {pg.lastEditedBy || authorDisplayName}
                              </span>
                            )}
                          </div>
                        )}
                      </button>

                      <div
                        data-reorder-ignore="true"
                        className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0"
                      >
                        <button
                          type="button"
                          data-list-row-btn="true"
                          onClick={(e) => {
                            e.stopPropagation();
                            const rect = e.currentTarget.getBoundingClientRect();
                            openPageMenuAt(pg.id, rect.bottom + 4, rect.right - 316);
                          }}
                          title="Opções da página"
                          aria-label={`Opções de ${pg.title || 'página'}`}
                          aria-haspopup="menu"
                          aria-expanded={pageMenuAnchor?.pageId === pg.id}
                          className="p-1 text-white/75 dark:text-[#475569] hover:text-white dark:hover:text-[#0F62FE] !opacity-100"
                        >
                          <MoreVertical className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          data-list-row-btn="true"
                          onClick={() => {
                            setRenamingPageId(pg.id);
                            setPageNameDraft(pg.title);
                          }}
                          title="Renomear página"
                          aria-label={`Renomear ${pg.title || 'página'}`}
                          className="p-1 text-white/75 dark:text-[#475569] hover:text-white dark:hover:text-[#0F62FE] !opacity-100"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          data-list-row-btn="true"
                          onClick={() => handleTogglePinPage(pg.id)}
                          title={pg.isPinned ? 'Desafixar' : 'Fixar no topo'}
                          aria-label="Fixar página"
                          className={`p-1 !opacity-100 ${
                            pg.isPinned
                              ? 'text-[#7CC4FF] dark:text-[#0F62FE]'
                              : 'text-white/75 dark:text-[#475569] hover:text-white dark:hover:text-[#0F62FE]'
                          }`}
                        >
                          <Pin className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          data-list-row-btn="true"
                          onClick={() => handleDuplicatePage(pg)}
                          title="Duplicar página"
                          aria-label="Duplicar página"
                          className="p-1 text-slate-400 hover:text-[#0F62FE] !opacity-100"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          data-list-row-btn="true"
                          onClick={() => setConfirmDeletePageId(pg.id)}
                          title="Excluir página"
                          aria-label={`Excluir ${pg.title || 'página'}`}
                          className="p-1 text-slate-400 hover:text-rose-600 !opacity-100"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Left-edge drag handle to resize Pages sidebar smoothly with the mouse */}
          <div
            role="separator"
            tabIndex={0}
            aria-orientation="vertical"
            aria-label="Ajustar largura do painel de páginas"
            aria-valuemin={PANEL_WIDTH_MIN}
            aria-valuemax={PANEL_WIDTH_MAX}
            aria-valuenow={pagesPanelWidth}
            title="Arrastar para ajustar largura (duplo clique para padrão)"
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setPanelResizeDrag({
                startClientX: e.clientX,
                startWidth: pagesPanelWidth,
              });
            }}
            onDoubleClick={(e) => {
              e.stopPropagation();
              setPagesPanelWidth(PANEL_WIDTH_DEFAULT);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') {
                e.preventDefault();
                handleAdjustPanelWidth(16);
              } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                handleAdjustPanelWidth(-16);
              }
            }}
            className="group/resizer hidden lg:flex items-center justify-center absolute -left-[5px] top-0 bottom-0 w-[10px] z-20 cursor-col-resize select-none focus:outline-none"
          >
            <span
              aria-hidden="true"
              className={`w-[3px] h-full rounded-full transition-colors ${
                panelResizeDrag
                  ? 'bg-[#38BDF8] dark:bg-[#0F62FE]'
                  : 'bg-transparent group-hover/resizer:bg-[#38BDF8]/75 dark:group-hover/resizer:bg-[#0F62FE]/70 group-focus-visible/resizer:bg-[#38BDF8]'
              }`}
            />
          </div>
        </aside>
      </div>
      )}

      {/* Portal-rendered Tab Options Menu (never clipped by overflow-x-auto or containers) */}
      {tabMenuAnchor &&
        (() => {
          const targetIdx = activeNotebook.tabs.findIndex((t) => t.id === tabMenuAnchor.tabId);
          const targetTab = targetIdx >= 0 ? activeNotebook.tabs[targetIdx] : null;
          if (!targetTab) return null;
          return (
            <TabOptionsMenu
              anchor={tabMenuAnchor}
              tab={targetTab}
              tabIndex={targetIdx}
              totalTabs={activeNotebook.tabs.length}
              isUnlocked={!targetTab.passwordHash || Boolean(unlockedTabIds[targetTab.id])}
              onClose={() => setTabMenuAnchor(null)}
              onRename={() => {
                if (isTabLocked(targetTab)) {
                  onNotify?.('warning', 'Seção protegida por senha', 'Desbloqueie a seção antes de renomeá-la.');
                  return;
                }
                setRenamingTabId(targetTab.id);
                setTabNameDraft(targetTab.name);
              }}
              onOpenExportModal={() => {
                if (isTabLocked(targetTab)) {
                  onNotify?.('warning', 'Seção protegida por senha', 'Desbloqueie a seção antes de exportá-la.');
                  return;
                }
                setSectionExportFormat('one');
                setSectionExportFilename(targetTab.name);
                setSectionDialog({ type: 'export', tabId: targetTab.id });
              }}
              onDelete={() => handleDeleteTab(targetTab.id)}
              onOpenMoveOrCopyModal={() => {
                if (isTabLocked(targetTab)) {
                  onNotify?.('warning', 'Seção protegida por senha', 'Desbloqueie a seção antes de mover ou copiar.');
                  return;
                }
                setSectionDialog({ type: 'moveCopy', tabId: targetTab.id });
              }}
              onOpenMergeModal={() => {
                if (isTabLocked(targetTab)) {
                  onNotify?.('warning', 'Seção protegida por senha', 'Desbloqueie a seção antes de mesclá-la.');
                  return;
                }
                const firstOther = activeNotebook.tabs.find(
                  (t) => t.id !== targetTab.id && !isTabLocked(t)
                );
                setMergeTargetTabId(firstOther?.id || '');
                setMergeRemoveSource(true);
                setSectionDialog({ type: 'merge', tabId: targetTab.id });
              }}
              onCopyLink={() => void handleCopyTabLink(targetTab)}
              onNewSection={handleAddTab}
              onOpenPasswordModal={() => {
                setCurrentPasswordDraft('');
                setPasswordDraft('');
                setPasswordConfirmDraft('');
                setPasswordError('');
                setSectionDialog({ type: 'password', tabId: targetTab.id });
              }}
              onLockNow={() =>
                setUnlockedTabIds((prev) => {
                  const next = { ...prev };
                  delete next[targetTab.id];
                  return next;
                })
              }
              onChangeColor={(col) => handleChangeTabColor(targetTab.id, col)}
              onMove={(dir) => handleMoveTab(targetTab.id, dir)}
            />
          );
        })()}

      {/* Section Action Modals (Export / Move or Copy / Merge / Password) */}
      {sectionDialog &&
        (() => {
          const dlgTab = activeNotebook.tabs.find((t) => t.id === sectionDialog.tabId);
          if (!dlgTab) return null;

          return (
            <div
              role="dialog"
              aria-modal="true"
              className="fixed inset-0 z-[60] bg-slate-950/55 backdrop-blur-[2px] flex items-center justify-center p-4"
            >
              <div
                className={`bg-[#FFFFFF] dark:bg-[#161F30] border border-[#94A3B8] dark:border-[#334155] ring-1 ring-slate-900/10 dark:ring-white/10 rounded-xl shadow-[0_24px_48px_-12px_rgba(15,23,42,0.32)] dark:shadow-[0_24px_54px_-12px_rgba(0,0,0,0.78)] w-full p-5 space-y-4 ${
                  sectionDialog.type === 'export' ? 'max-w-lg' : 'max-w-md'
                }`}
              >
                <div className="flex items-center justify-between border-b border-[#E0E4EC] dark:border-[#233046] pb-3">
                  <h3 className="text-sm font-bold text-[#003865] dark:text-[#7CC4FF]">
                    {sectionDialog.type === 'export' && `Exportar Seção: ${dlgTab.name}`}
                    {sectionDialog.type === 'moveCopy' && `Mover ou Copiar: ${dlgTab.name}`}
                    {sectionDialog.type === 'merge' && `Mesclar Seção: ${dlgTab.name}`}
                    {sectionDialog.type === 'password' && `Senha da Seção: ${dlgTab.name}`}
                  </h3>
                  <button
                    type="button"
                    data-list-row-btn="true"
                    onClick={() => setSectionDialog(null)}
                    className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 !opacity-100"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {sectionDialog.type === 'export' && (
                  <div className="space-y-3.5 text-xs">
                    <p className="text-slate-600 dark:text-slate-300">
                      Salvar todas as <strong>{dlgTab.pages.length}</strong> página(s) desta seção
                      no formato desejado:
                    </p>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="section-export-filename"
                        className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                      >
                        Nome do arquivo:
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          id="section-export-filename"
                          type="text"
                          value={sectionExportFilename}
                          onChange={(e) => setSectionExportFilename(e.target.value)}
                          placeholder={dlgTab.name}
                          className="flex-1 min-w-0 h-9 rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0D131D] px-3 text-xs text-[#1E293B] dark:text-[#F1F5F9] focus:border-[#0F62FE] focus:outline-none"
                        />
                        <span className="shrink-0 px-2.5 h-9 inline-flex items-center rounded border border-[#E0E4EC] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0D131D] font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          .{sectionExportFormat}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        Arquivo final:{' '}
                        <span className="font-mono text-[#003865] dark:text-[#7CC4FF]">
                          {buildCustomExportFilename(
                            sectionExportFilename || dlgTab.name,
                            sectionExportFormat
                          )}
                        </span>
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="section-export-type"
                        className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                      >
                        Tipo:
                      </label>
                      <select
                        id="section-export-type"
                        value={sectionExportFormat}
                        onChange={(e) => setSectionExportFormat(e.target.value as ExportFormat)}
                        className="w-full h-9 rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0D131D] px-2.5 text-xs text-[#1E293B] dark:text-[#F1F5F9] focus:border-[#0F62FE] focus:outline-none"
                      >
                        {SECTION_EXPORT_FORMAT_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>

                      <div
                        role="radiogroup"
                        aria-label="Opções de formato da seção"
                        className="border border-[#CBD5E1] dark:border-[#334155] rounded overflow-hidden divide-y divide-[#E0E4EC] dark:divide-[#233046] bg-white dark:bg-[#0D131D]"
                      >
                        {SECTION_EXPORT_FORMAT_OPTIONS.map((opt) => {
                          const isSelected = sectionExportFormat === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              role="radio"
                              aria-checked={isSelected}
                              data-list-row-btn="true"
                              onClick={() => setSectionExportFormat(opt.id)}
                              className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 transition-colors !opacity-100 cursor-pointer ${
                                isSelected
                                  ? 'bg-[#0F62FE] text-white font-semibold'
                                  : 'text-[#1E293B] dark:text-[#E2E8F0] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A]'
                              }`}
                            >
                              <span className="truncate">{opt.label}</span>
                              <span
                                className={`text-[10px] font-mono uppercase shrink-0 ${
                                  isSelected
                                    ? 'text-white/90'
                                    : 'text-slate-400 dark:text-slate-500'
                                }`}
                              >
                                *.{opt.extension}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E0E4EC] dark:border-[#233046]">
                      <button
                        type="button"
                        data-list-row-btn="true"
                        onClick={() => setSectionDialog(null)}
                        className="px-3.5 py-2 rounded border border-[#CBD5E1] dark:border-[#334155] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#1E2E4A] font-medium !opacity-100 cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        data-list-row-btn="true"
                        disabled={isExportingSection}
                        onClick={() =>
                          void handleExportTabFormat(
                            dlgTab,
                            sectionExportFormat,
                            sectionExportFilename || dlgTab.name
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-[#0F62FE] hover:bg-[#0043CE] disabled:bg-slate-400 text-white font-semibold !opacity-100 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{isExportingSection ? 'Salvando...' : 'Salvar'}</span>
                      </button>
                    </div>
                  </div>
                )}

                {sectionDialog.type === 'moveCopy' && (
                  <div className="space-y-3 text-xs">
                    <button
                      type="button"
                      data-list-row-btn="true"
                      onClick={() => handleDuplicateTab(dlgTab.id)}
                      className="w-full p-3 text-left rounded border border-[#CBD5E1] hover:border-[#0F62FE] hover:bg-[#EFF5FF] !opacity-100"
                    >
                      <p className="font-bold text-[#003865]">Copiar seção inteira</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Cria uma nova aba duplicando todas as {dlgTab.pages.length} página(s).
                      </p>
                    </button>

                    <div className="pt-2 border-t border-[#E0E4EC] space-y-2">
                      <p className="font-semibold text-slate-600">Mover posição da aba:</p>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          data-list-row-btn="true"
                          onClick={() => handleMoveTabToEdge(dlgTab.id, 'start')}
                          className="px-3 py-2 rounded border border-[#CBD5E1] hover:bg-[#EFF5FF] font-medium text-[#003865] !opacity-100"
                        >
                          Mover para o Início
                        </button>
                        <button
                          type="button"
                          data-list-row-btn="true"
                          onClick={() => handleMoveTabToEdge(dlgTab.id, 'end')}
                          className="px-3 py-2 rounded border border-[#CBD5E1] hover:bg-[#EFF5FF] font-medium text-[#003865] !opacity-100"
                        >
                          Mover para o Fim
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {sectionDialog.type === 'merge' && (
                  <div className="space-y-3 text-xs">
                    <p className="text-slate-600">
                      Mover ou copiar as <strong>{dlgTab.pages.length}</strong> página(s) de{' '}
                      <strong>{dlgTab.name}</strong> para outra seção:
                    </p>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Seção de destino
                      </label>
                      <select
                        value={mergeTargetTabId}
                        onChange={(e) => setMergeTargetTabId(e.target.value)}
                        className="w-full h-9 rounded border border-[#CBD5E1] bg-white px-2.5 text-xs text-[#1E293B]"
                      >
                        {activeNotebook.tabs
                          .filter((t) => t.id !== dlgTab.id)
                          .map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name} ({t.pages.length} pág.)
                            </option>
                          ))}
                      </select>
                    </div>
                    <label className="inline-flex items-center gap-2 text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={mergeRemoveSource}
                        onChange={(e) => setMergeRemoveSource(e.target.checked)}
                        className="accent-[#0F62FE]"
                      />
                      <span>Remover a seção "{dlgTab.name}" após mesclar</span>
                    </label>
                    <div className="flex justify-end gap-2 pt-2 border-t border-[#E0E4EC]">
                      <button
                        type="button"
                        onClick={() => setSectionDialog(null)}
                        className="px-3 py-1.5 rounded border border-[#CBD5E1] text-slate-600"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={!mergeTargetTabId}
                        onClick={() =>
                          handleMergeTabInto(dlgTab.id, mergeTargetTabId, mergeRemoveSource)
                        }
                        className="px-4 py-1.5 rounded font-semibold text-white bg-[#0F62FE] hover:bg-[#0043CE] disabled:bg-slate-300"
                      >
                        Mesclar Seções
                      </button>
                    </div>
                  </div>
                )}

                {sectionDialog.type === 'password' && (
                  <div className="space-y-3 text-xs">
                    <p className="text-slate-600 dark:text-slate-300">
                      {dlgTab.passwordHash
                        ? 'Esta seção está protegida por senha. Informe a senha atual para definir uma nova senha ou remover a proteção.'
                        : 'Defina uma senha para bloquear a leitura e edição desta seção até que ela seja desbloqueada.'}
                    </p>
                    <div className="space-y-2">
                      {dlgTab.passwordHash && (
                        <input
                          type="password"
                          autoComplete="current-password"
                          value={currentPasswordDraft}
                          onChange={(e) => {
                            setCurrentPasswordDraft(e.target.value);
                            setPasswordError('');
                          }}
                          placeholder="Senha atual"
                          className="w-full h-9 rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0D131D] px-3 text-xs text-[#1E293B] dark:text-[#F1F5F9]"
                        />
                      )}
                      <input
                        type="password"
                        autoComplete="new-password"
                        value={passwordDraft}
                        onChange={(e) => {
                          setPasswordDraft(e.target.value);
                          setPasswordError('');
                        }}
                        placeholder="Nova senha"
                        className="w-full h-9 rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0D131D] px-3 text-xs text-[#1E293B] dark:text-[#F1F5F9]"
                      />
                      <input
                        type="password"
                        autoComplete="new-password"
                        value={passwordConfirmDraft}
                        onChange={(e) => {
                          setPasswordConfirmDraft(e.target.value);
                          setPasswordError('');
                        }}
                        placeholder="Confirmar nova senha"
                        className="w-full h-9 rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0D131D] px-3 text-xs text-[#1E293B] dark:text-[#F1F5F9]"
                      />
                      {passwordError && (
                        <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                          {passwordError}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E0E4EC] dark:border-[#233046]">
                      {dlgTab.passwordHash ? (
                        <button
                          type="button"
                          onClick={() => void handleRemoveSectionPassword(dlgTab.id)}
                          className="px-3 py-1.5 rounded text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 font-semibold"
                        >
                          Remover Senha
                        </button>
                      ) : (
                        <span />
                      )}
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setCurrentPasswordDraft('');
                            setPasswordDraft('');
                            setPasswordConfirmDraft('');
                            setPasswordError('');
                            setSectionDialog(null);
                          }}
                          className="px-3 py-1.5 rounded border border-[#CBD5E1] dark:border-[#334155] text-slate-600 dark:text-slate-300"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSaveSectionPassword(dlgTab.id)}
                          className="px-4 py-1.5 rounded font-semibold text-white bg-[#0F62FE] hover:bg-[#0043CE]"
                        >
                          Salvar Senha
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })()}

      {/* Page Details Modal */}
      {showPageDetails && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="page-details-title"
          className="fixed inset-0 z-[60] bg-slate-950/55 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="bg-[#FFFFFF] dark:bg-[#161F30] border border-[#94A3B8] dark:border-[#334155] ring-1 ring-slate-900/10 dark:ring-white/10 rounded-xl shadow-[0_24px_48px_-12px_rgba(15,23,42,0.32)] dark:shadow-[0_24px_54px_-12px_rgba(0,0,0,0.78)] w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E0E4EC] pb-3">
              <h3 id="page-details-title" className="text-sm font-bold text-[#003865]">
                Detalhes da Página
              </h3>
              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => setShowPageDetails(false)}
                className="p-1 text-slate-400 hover:text-slate-700 !opacity-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <dt className="text-slate-400">Conta vinculada</dt>
                <dd className="font-semibold text-[#1E293B] truncate mt-0.5">
                  {userEmail || userKey}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Aba / Seção</dt>
                <dd className="font-semibold text-[#1E293B] truncate mt-0.5">{activeTab.name}</dd>
              </div>
              <div>
                <dt className="text-slate-400">Criada em</dt>
                <dd className="font-medium text-[#1E293B] mt-0.5">
                  {formatPtBrPageTimestamp(activePage.createdAt).dateLabel}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Última atualização</dt>
                <dd className="font-medium text-[#1E293B] mt-0.5">
                  {formatPtBrPageTimestamp(activePage.updatedAt).timeLabel}
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Palavras / Caracteres</dt>
                <dd className="font-medium text-[#1E293B] mt-0.5 tabular-nums">
                  {pagePlainStats.words} palavras · {pagePlainStats.chars} chars
                </dd>
              </div>
              <div>
                <dt className="text-slate-400">Anexos</dt>
                <dd className="font-medium text-[#1E293B] mt-0.5 tabular-nums">
                  {activePage.attachments.length} anexos
                </dd>
              </div>
            </dl>

            <div className="flex justify-end pt-2 border-t border-[#E0E4EC]">
              <button
                type="button"
                onClick={() => setShowPageDetails(false)}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-[#0F62FE] rounded"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Portal-rendered Note Container Context Menu */}
      {noteContextMenu && (() => {
        const liveSelectedText =
          window.getSelection()?.toString() || savedRangeRef.current?.toString() || '';
        const hasTextSelection = Boolean(liveSelectedText.trim());
        const targetContextContainer =
          noteContextMenu.targetType === 'container'
            ? (activePage.noteContainers || []).find((c) => c.id === noteContextMenu.containerId) ||
              null
            : null;
        const hasObjectSelection =
          noteContextMenu.targetType === 'attachment' ||
          noteContextMenu.targetType === 'container' ||
          (noteContextMenu.targetType === 'canvas' &&
            (selectedContainerIds.length > 0 || selectedAttachmentIds.length > 0));
        const targetAttachment =
          noteContextMenu.targetType === 'attachment' && noteContextMenu.attachmentId
            ? activePage.attachments.find((a) => a.id === noteContextMenu.attachmentId) || null
            : null;
        const isCanvasOrAttachment =
          noteContextMenu.targetType === 'canvas' || noteContextMenu.targetType === 'attachment';
        const effectiveContextContainerIds =
          selectedContainerIds.length > 0
            ? selectedContainerIds
            : targetContextContainer
              ? [targetContextContainer.id]
              : [];
        const effectiveContextAttachmentIds =
          selectedAttachmentIds.length > 0
            ? selectedAttachmentIds
            : targetAttachment
              ? [targetAttachment.id]
              : [];

        return (
          <NoteContainerContextMenu
            coords={noteContextMenu}
            authorDisplayName={activePage.lastEditedBy || authorDisplayName}
            authorEmail={userEmail}
            timestampLabel={formatPtBrCompactTimestamp(activePage.updatedAt || activePage.createdAt)}
            notebookTitle={activeNotebook?.title || ''}
            pageTitle={activePage?.title || ''}
            selectedText={liveSelectedText}
            canCutCopy={hasTextSelection || hasObjectSelection}
            attachmentActions={
              targetAttachment
                ? {
                    label: targetAttachment.name,
                    onDownload: () => {
                      if (!isSafeAttachmentDataUrl(targetAttachment.dataUrl)) return;
                      const link = document.createElement('a');
                      link.href = targetAttachment.dataUrl;
                      link.download = targetAttachment.name;
                      document.body.appendChild(link);
                      link.click();
                      link.remove();
                    },
                    onRemove: () => handleDeleteSelectionOrContainer(noteContextMenu),
                  }
                : null
            }
            onExecCommand={handleNoteExecCommand}
            onApplyStyleTag={(styleId) => {
              if (isCanvasOrAttachment) {
                spawnNoteContainerAt(noteContextMenu.canvasX ?? 24, noteContextMenu.canvasY ?? 20, '');
                return;
              }
              handleApplyStyleTag(styleId);
            }}
            onApplyNoteTag={(tag) => {
              if (isCanvasOrAttachment) {
                const safeId = escapeHtmlText(tag.id);
                const safeBg = escapeHtmlText(tag.badgeBg);
                const safeFg = escapeHtmlText(tag.badgeFg);
                const safeLabel = escapeHtmlText(tag.label);
                const safeSymbol = escapeHtmlText(tag.symbol);
                const html =
                  tag.mode === 'task'
                    ? `<label class="nb-inline-task" data-note-tag="${safeId}"><input type="checkbox" data-inline-chk="${generateNotebookId('chk')}" /><span>&nbsp;${tag.id === 'tarefas_pendentes' ? 'Tarefa...' : `<span class="nb-note-tag" data-note-tag="${safeId}" style="background-color:${safeBg};color:${safeFg};" contenteditable="false">${safeSymbol} ${safeLabel}</span>`}</span></label>&nbsp;`
                    : `<span class="nb-note-tag" data-note-tag="${safeId}" style="background-color:${safeBg};color:${safeFg};" contenteditable="false">${safeSymbol} ${safeLabel}</span>&nbsp;`;
                spawnNoteContainerAt(
                  noteContextMenu.canvasX ?? 24,
                  noteContextMenu.canvasY ?? 20,
                  html
                );
                return;
              }
              handleApplyNoteTag(tag);
            }}
            onRemoveNoteTag={() => {
              if (!isCanvasOrAttachment) handleRemoveNoteTag();
            }}
            onOpenCustomizeTags={() => setIsCustomizeTagsOpen(true)}
            customTags={tagPrefs.customTags}
            personAName={tagPrefs.personAName}
            personBName={tagPrefs.personBName}
            onWrapOrInsertTask={() => {
              if (isCanvasOrAttachment) {
                const chkId = generateNotebookId('chk');
                spawnNoteContainerAt(
                  noteContextMenu.canvasX ?? 24,
                  noteContextMenu.canvasY ?? 20,
                  `<div><label class="nb-inline-task"><input type="checkbox" data-inline-chk="${chkId}" /><span>&nbsp;Tarefa...</span></label></div>`
                );
                return;
              }
              handleWrapOrInsertTask();
            }}
            onDeleteSelectionOrContainer={() => handleDeleteSelectionOrContainer(noteContextMenu)}
            onIgnoreSpell={(word) => {
              setViewPrefs((prev) => ({
                ...prev,
                customDictionary: [...prev.customDictionary, word],
              }));
            }}
            onAddToDictionary={(word) => {
              setViewPrefs((prev) => ({
                ...prev,
                customDictionary: [...prev.customDictionary, word],
              }));
            }}
            onOpenSpellCheck={() => handleOpenReviewPanel('spell')}
            onOpenTranslate={() => handleOpenReviewPanel('translate')}
            onCut={() => {
              const targetEl = resolveContextMenuEditorEl(noteContextMenu);
              if (targetEl && hasTextSelection) {
                setCanvasClipboard(null);
                restoreSelectionIntoElement(targetEl);
                try {
                  document.execCommand('cut');
                } catch {
                  void copyTextToClipboard(liveSelectedText);
                  document.execCommand('delete');
                }
                syncDomElementToState(targetEl);
                return;
              }
              if (effectiveContextContainerIds.length > 0 || effectiveContextAttachmentIds.length > 0) {
                cutCanvasItems(effectiveContextContainerIds, effectiveContextAttachmentIds);
              }
            }}
            onCopy={() => {
              const targetEl = resolveContextMenuEditorEl(noteContextMenu);
              if (targetEl && hasTextSelection) {
                setCanvasClipboard(null);
                restoreSelectionIntoElement(targetEl);
                try {
                  if (!document.execCommand('copy')) {
                    void copyTextToClipboard(liveSelectedText);
                  }
                } catch {
                  void copyTextToClipboard(liveSelectedText);
                }
                return;
              }
              if (effectiveContextContainerIds.length > 0 || effectiveContextAttachmentIds.length > 0) {
                copyCanvasItems(effectiveContextContainerIds, effectiveContextAttachmentIds);
              }
            }}
            onPaste={async () => {
              const targetEl = resolveContextMenuEditorEl(noteContextMenu);
              const isEmptyContainerTarget = Boolean(
                noteContextMenu.targetType === 'container' &&
                  targetEl &&
                  !hasHtmlRenderableContent(targetEl.innerHTML)
              );
              const copiedSameContainer = Boolean(
                noteContextMenu.targetType === 'container' &&
                  !hasTextSelection &&
                  canvasClipboardRef.current?.containers.some(
                    (c) => c.id === noteContextMenu.containerId
                  )
              );
              const spot =
                noteContextMenu.targetType === 'canvas' || isEmptyContainerTarget
                  ? {
                      x: noteContextMenu.canvasX ?? 24,
                      y: noteContextMenu.canvasY ?? 20,
                    }
                  : copiedSameContainer
                    ? undefined
                    : {
                        x: noteContextMenu.canvasX ?? 24,
                        y: noteContextMenu.canvasY ?? 20,
                      };
              if (spot) {
                lastCanvasCursorPosRef.current = spot;
              }
              await pasteFromSystemOrCanvasClipboard(
                spot,
                copiedSameContainer ? null : targetEl,
                isEmptyContainerTarget ? noteContextMenu.containerId : undefined
              );
            }}
            onLink={() => {
              if (isCanvasOrAttachment) {
                savedRangeRef.current = null;
                pendingContextMenuSpotRef.current = {
                  x: noteContextMenu.canvasX ?? 24,
                  y: noteContextMenu.canvasY ?? 20,
                };
              } else {
                pendingContextMenuSpotRef.current = null;
                saveSelection();
              }
              setContextLinkUrl('');
              setContextLinkError('');
              setContextLinkModalOpen(true);
            }}
            onCopyParagraphLink={() => {
              if (activeNotebook && activeTab && activePage) {
                const suffix =
                  noteContextMenu.containerId === '__canvas__' ||
                  noteContextMenu.containerId === '__main__'
                    ? ''
                    : `/box/${noteContextMenu.containerId}`;
                const link = `basisnote://book/${activeNotebook.id}/tab/${activeTab.id}/page/${activePage.id}${suffix}`;
                copyTextToClipboard(link);
                onNotify?.('success', 'Link do parágrafo copiado para a área de transferência.');
              }
            }}
            onCopilotAction={(action) => {
              onNotify?.('info', `Ação Copilot executada: ${action}`);
            }}
            onTableAction={handleNoteTableAction}
            onClose={() => setNoteContextMenu(null)}
          />
        );
      })()}

      {/* Safe In-App Link Insertion Modal (Context Menu) */}
      {contextLinkModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="context-link-modal-title"
          onClick={() => setContextLinkModalOpen(false)}
          className="fixed inset-0 z-[70] bg-slate-950/55 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              const safeUrl = sanitizeHttpUrl(contextLinkUrl);
              if (!safeUrl) {
                setContextLinkError('Informe uma URL válida iniciada por http:// ou https://.');
                return;
              }
              const pendingSpot = pendingContextMenuSpotRef.current;
              pendingContextMenuSpotRef.current = null;
              const safeHref = escapeHtmlText(safeUrl);
              if (pendingSpot && !savedRangeRef.current) {
                spawnNoteContainerAt(
                  pendingSpot.x,
                  pendingSpot.y,
                  `<p><a href="${safeHref}" target="_blank" rel="noopener noreferrer">${safeHref}</a></p>`,
                  360
                );
              } else {
                const targetEl = restoreSelection();
                const sel = window.getSelection();
                const selectedText = sel && !sel.isCollapsed ? sel.toString().trim() : '';
                const label = escapeHtmlText(selectedText || safeUrl);
                handleInsertHtml(
                  `<a href="${safeHref}" target="_blank" rel="noopener noreferrer">${label}</a>`
                );
                if (targetEl) {
                  syncDomElementToState(targetEl);
                }
              }
              setContextLinkModalOpen(false);
              setContextLinkUrl('');
              setContextLinkError('');
            }}
            className="w-full max-w-md rounded-xl bg-[#FFFFFF] dark:bg-[#161F30] border border-[#94A3B8] dark:border-[#334155] ring-1 ring-slate-900/10 dark:ring-white/10 shadow-[0_24px_48px_-12px_rgba(15,23,42,0.32)] dark:shadow-[0_24px_54px_-12px_rgba(0,0,0,0.78)] p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#E0E4EC] dark:border-[#233046] pb-3">
              <h3
                id="context-link-modal-title"
                className="text-sm font-bold text-[#003865] dark:text-[#E2E8F0]"
              >
                Inserir Link Seguro
              </h3>
              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => setContextLinkModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white !opacity-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="context-link-url-input"
                className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
              >
                URL de destino (https://)
              </label>
              <input
                id="context-link-url-input"
                type="url"
                autoFocus
                autoComplete="off"
                placeholder="https://portal.empresa.com/..."
                value={contextLinkUrl}
                onChange={(e) => {
                  setContextLinkUrl(e.target.value);
                  setContextLinkError('');
                }}
                className="w-full h-9 rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0D131D] px-3 text-xs text-[#1E293B] dark:text-[#F1F5F9]"
              />
              {contextLinkError && (
                <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                  {contextLinkError}
                </p>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E0E4EC] dark:border-[#233046]">
              <button
                type="button"
                onClick={() => setContextLinkModalOpen(false)}
                className="px-3 py-1.5 text-xs rounded border border-[#CBD5E1] dark:border-[#334155] text-slate-600 dark:text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 text-xs font-semibold rounded text-white bg-[#0F62FE] hover:bg-[#0043CE]"
              >
                Inserir Link
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Portal-rendered Page Options Menu */}
      {pageMenuAnchor &&
        (() => {
          const targetIdx = sortedPages.findIndex((p) => p.id === pageMenuAnchor.pageId);
          const targetPage = targetIdx >= 0 ? sortedPages[targetIdx] : null;
          if (!targetPage) return null;
          return (
            <PageOptionsMenu
              anchor={pageMenuAnchor}
              page={targetPage}
              pageIndex={targetIdx}
              totalPages={sortedPages.length}
              canPaste={Boolean(pageClipboard)}
              canIncreasePanelWidth={pagesPanelWidth < PANEL_WIDTH_MAX}
              canDecreasePanelWidth={pagesPanelWidth > PANEL_WIDTH_MIN}
              onClose={() => setPageMenuAnchor(null)}
              onRename={() => {
                setRenamingPageId(targetPage.id);
                setPageNameDraft(targetPage.title);
              }}
              onDelete={() => handleDeletePage(targetPage.id)}
              onCut={() => handleCutPage(targetPage)}
              onCopy={() => handleCopyPageToClipboard(targetPage)}
              onPaste={() => handlePastePageAfter(targetPage.id)}
              onCopyLink={() => void handleCopyPageLink(activeTab.id, targetPage)}
              onOpenMoveOrCopyModal={() => openMoveCopyPageModal(targetPage.id)}
              onNewPage={() => handleAddPageBelow(targetPage.id)}
              onMakeSubpage={() => handleIndentPage(targetPage.id, 1)}
              onPromoteSubpage={() => handleIndentPage(targetPage.id, -1)}
              onMovePage={(dir) => handleMovePageOrder(targetPage.id, dir)}
              onIncreasePanelWidth={() => handleAdjustPanelWidth(PANEL_WIDTH_STEP)}
              onDecreasePanelWidth={() => handleAdjustPanelWidth(-PANEL_WIDTH_STEP)}
              onToggleUnread={() => handleToggleUnreadPage(targetPage.id)}
              onShowVersions={() => {
                if (targetPage.id === activePage?.id) {
                  flushPendingAutoPageVersion(0);
                }
                setSelectedVersionId(targetPage.versions?.[0]?.id || null);
                setPageDialog({ type: 'versions', pageId: targetPage.id });
              }}
            />
          );
        })()}

      {/* Portal-rendered Pages List Empty-Area Context Menu (matches image_bf0fe972.png) */}
      {pagesAreaContextMenu &&
        typeof document !== 'undefined' &&
        createPortal(
          (() => {
            const menuWidth = 216;
            const menuHeight = 46;
            const maxLeft = Math.max(12, window.innerWidth - menuWidth - 12);
            const maxTop = Math.max(12, window.innerHeight - menuHeight - 12);
            const left = Math.min(Math.max(12, pagesAreaContextMenu.left), maxLeft);
            const top = Math.min(Math.max(12, pagesAreaContextMenu.top), maxTop);
            return (
              <div
                ref={pagesAreaMenuRef}
                role="menu"
                aria-label="Opções da lista de páginas"
                onPointerDown={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
                style={{ top: `${top}px`, left: `${left}px`, width: `${menuWidth}px` }}
                className="fixed z-[9999] bg-white dark:bg-[#1E2530] border border-[#CBD5E1] dark:border-[#334155] rounded-lg shadow-2xl py-1.5 text-xs select-none"
              >
                <button
                  type="button"
                  role="menuitem"
                  data-list-row-btn="true"
                  onClick={() => {
                    setPagesAreaContextMenu(null);
                    handleAddPageBelow();
                  }}
                  className="w-full text-left px-3 py-1.5 text-[#1E293B] dark:text-[#F1F5F9] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] flex items-center gap-2.5 transition-colors !opacity-100"
                >
                  <Plus className="w-4 h-4 text-[#0F62FE] dark:text-[#7CC4FF] shrink-0" />
                  <span>
                    <u>N</u>ova Página (Ctrl+O)
                  </span>
                </button>
              </div>
            );
          })(),
          document.body
        )}

      {/* Page Action Modals (Move or Copy / Version History) */}
      {pageDialog &&
        (() => {
          const dlgPage = activeTab.pages.find((p) => p.id === pageDialog.pageId);
          if (!dlgPage) return null;

          if (pageDialog.type === 'moveCopy') {
            const targetNb =
              workspace.notebooks.find((n) => n.id === movePageTargetNotebookId) || activeNotebook;
            const targetTabs = targetNb.tabs;
            const effectiveTargetTabId = targetTabs.some((t) => t.id === movePageTargetTabId)
              ? movePageTargetTabId
              : targetTabs[0]?.id || '';
            const isSameSection =
              targetNb.id === activeNotebook.id && effectiveTargetTabId === activeTab.id;

            return (
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="move-copy-page-title"
                className="fixed inset-0 z-[60] bg-slate-950/55 backdrop-blur-[2px] flex items-center justify-center p-4"
              >
                <div className="bg-[#FFFFFF] dark:bg-[#161F30] border border-[#94A3B8] dark:border-[#334155] ring-1 ring-slate-900/10 dark:ring-white/10 rounded-xl shadow-[0_24px_48px_-12px_rgba(15,23,42,0.32)] dark:shadow-[0_24px_54px_-12px_rgba(0,0,0,0.78)] w-full max-w-md p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-[#E0E4EC] dark:border-[#233046] pb-3">
                    <h3
                      id="move-copy-page-title"
                      className="text-sm font-bold text-[#003865] dark:text-[#E2E8F0] inline-flex items-center gap-2 truncate"
                    >
                      <FolderInput className="w-4 h-4 text-[#0F62FE] shrink-0" />
                      <span className="truncate">
                        Mover ou Copiar: {dlgPage.title || 'Página sem título'}
                      </span>
                    </h3>
                    <button
                      type="button"
                      data-list-row-btn="true"
                      onClick={() => setPageDialog(null)}
                      className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white !opacity-100"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Caderno de destino
                      </label>
                      <select
                        value={targetNb.id}
                        onChange={(e) => {
                          const nextNbId = e.target.value;
                          setMovePageTargetNotebookId(nextNbId);
                          const nextNb = workspace.notebooks.find((n) => n.id === nextNbId);
                          if (nextNb) {
                            const preferredTab =
                              nextNb.tabs.find((t) => t.id !== activeTab.id) || nextNb.tabs[0];
                            setMovePageTargetTabId(preferredTab?.id || '');
                          }
                        }}
                        className="w-full h-9 rounded border border-[#CBD5E1] dark:border-[#233046] bg-white dark:bg-[#0D131D] px-2.5 text-xs text-[#1E293B] dark:text-[#F1F5F9]"
                      >
                        {workspace.notebooks.map((nb) => (
                          <option key={nb.id} value={nb.id}>
                            {nb.title} ({nb.tabs.length} seções)
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                        Seção (aba) de destino
                      </label>
                      <select
                        value={effectiveTargetTabId}
                        onChange={(e) => setMovePageTargetTabId(e.target.value)}
                        className="w-full h-9 rounded border border-[#CBD5E1] dark:border-[#233046] bg-white dark:bg-[#0D131D] px-2.5 text-xs text-[#1E293B] dark:text-[#F1F5F9]"
                      >
                        {targetTabs.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name} ({t.pages.length} pág.)
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E0E4EC] dark:border-[#233046]">
                    <button
                      type="button"
                      onClick={() => setPageDialog(null)}
                      className="px-3 py-1.5 text-xs rounded border border-[#CBD5E1] dark:border-[#233046] text-slate-600 dark:text-slate-300"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={!effectiveTargetTabId}
                      onClick={() =>
                        handleMoveOrCopyPageTo(
                          dlgPage.id,
                          targetNb.id,
                          effectiveTargetTabId,
                          'copy'
                        )
                      }
                      className="px-3.5 py-1.5 text-xs font-semibold rounded border border-[#0F62FE] text-[#0F62FE] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] disabled:opacity-40"
                    >
                      Copiar
                    </button>
                    <button
                      type="button"
                      disabled={!effectiveTargetTabId || isSameSection}
                      onClick={() =>
                        handleMoveOrCopyPageTo(
                          dlgPage.id,
                          targetNb.id,
                          effectiveTargetTabId,
                          'move'
                        )
                      }
                      className="px-4 py-1.5 text-xs font-semibold rounded text-white bg-[#0F62FE] hover:bg-[#0043CE] disabled:bg-slate-300 dark:disabled:bg-slate-700"
                    >
                      Mover
                    </button>
                  </div>
                </div>
              </div>
            );
          }

          const versions = dlgPage.versions || [];
          const activeVersion =
            versions.find((v) => v.id === selectedVersionId) || versions[0] || null;

          return (
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="page-versions-title"
              className="fixed inset-0 z-[60] bg-slate-950/55 backdrop-blur-[2px] flex items-center justify-center p-4"
            >
              <div className="bg-[#FFFFFF] dark:bg-[#161F30] border border-[#94A3B8] dark:border-[#334155] ring-1 ring-slate-900/10 dark:ring-white/10 rounded-xl shadow-[0_24px_48px_-12px_rgba(15,23,42,0.32)] dark:shadow-[0_24px_54px_-12px_rgba(0,0,0,0.78)] w-full max-w-2xl p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-[#E0E4EC] dark:border-[#233046] pb-3">
                  <h3
                    id="page-versions-title"
                    className="text-sm font-bold text-[#003865] dark:text-[#E2E8F0] inline-flex items-center gap-2 truncate"
                  >
                    <History className="w-4 h-4 text-[#0F62FE] shrink-0" />
                    <span className="truncate">
                      Versões da Página: {dlgPage.title || 'Página sem título'}
                    </span>
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-list-row-btn="true"
                      onClick={() => setPageDialog(null)}
                      className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white !opacity-100"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {versions.length === 0 ? (
                  <div className="py-10 text-center space-y-2 text-xs text-slate-500 dark:text-slate-400">
                    <History className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600" />
                    <p className="font-semibold text-slate-700 dark:text-slate-300">
                      Nenhuma versão anterior registrada ainda.
                    </p>
                    <p>
                      {activeNotebook?.historyDisabled
                        ? 'O histórico está desativado para este bloco de anotações.'
                        : 'As versões são gravadas automaticamente conforme você edita a página.'}
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3 min-h-[260px]">
                    <div className="md:col-span-4 border border-[#E0E4EC] dark:border-[#233046] rounded overflow-y-auto max-h-[300px] divide-y divide-[#E0E4EC] dark:divide-[#233046]">
                      {versions.map((ver) => {
                        const ts = formatPtBrPageTimestamp(ver.savedAt);
                        const isSel = activeVersion?.id === ver.id;
                        return (
                          <button
                            key={ver.id}
                            type="button"
                            data-list-row-btn="true"
                            onClick={() => setSelectedVersionId(ver.id)}
                            className={`w-full text-left px-3 py-2 text-xs transition-colors !opacity-100 ${
                              isSel
                                ? 'bg-[#EFF5FF] dark:bg-[#1E2E4A] text-[#003865] dark:text-white font-semibold'
                                : 'hover:bg-slate-50 dark:hover:bg-[#1B263B] text-[#1E293B] dark:text-[#CBD5E1]'
                            }`}
                          >
                            <p className="truncate">{ver.title || 'Página sem título'}</p>
                            <p className="text-[10px] text-slate-400 tabular-nums mt-0.5 truncate">
                              {ts.dateLabel} · {ts.timeLabel}
                              {ver.editedBy ? ` · ${ver.editedBy}` : ''}
                            </p>
                          </button>
                        );
                      })}
                    </div>

                    <div className="md:col-span-8 border border-[#E0E4EC] dark:border-[#233046] rounded p-3 flex flex-col justify-between bg-[#F8FAFC] dark:bg-[#0D131D] max-h-[300px]">
                      {activeVersion ? (
                        <>
                          <div className="overflow-y-auto space-y-2 pr-1">
                            <p className="text-xs font-bold text-[#003865] dark:text-white border-b border-[#E0E4EC] dark:border-[#233046] pb-1.5">
                              {activeVersion.title || 'Página sem título'}
                            </p>
                            <div
                              className="nb-editor text-xs text-[#1E293B] dark:text-[#CBD5E1]"
                              dangerouslySetInnerHTML={{
                                __html:
                                  sanitizeRichNoteHtml(getCombinedPageHtml(activeVersion)) ||
                                  '<p class="text-slate-400"><em>Página vazia</em></p>',
                              }}
                            />
                          </div>
                          <div className="flex justify-end pt-2 mt-2 border-t border-[#E0E4EC] dark:border-[#233046]">
                            <button
                              type="button"
                              onClick={() => handleRestorePageVersion(dlgPage.id, activeVersion.id)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F62FE] hover:bg-[#0043CE] rounded"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              Restaurar Esta Versão
                            </button>
                          </div>
                        </>
                      ) : null}
                    </div>
                  </div>
                )}

                <div className="flex justify-end pt-2 border-t border-[#E0E4EC] dark:border-[#233046]">
                  <button
                    type="button"
                    onClick={() => setPageDialog(null)}
                    className="px-4 py-1.5 text-xs font-semibold rounded border border-[#CBD5E1] dark:border-[#233046] text-slate-600 dark:text-slate-300"
                  >
                    Fechar
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
      {/* Floating Selection Mini Toolbar (mirrors OneNote text-selection bar) */}
      {selectionToolbarRect && !isActiveTabLocked && (
        <SelectionMiniToolbar
          rect={selectionToolbarRect}
          onExecCommand={handleExecCommand}
          formatPainterMode={formatPainter?.mode ?? 'off'}
          onActivateFormatPainter={handleActivateFormatPainter}
          onApplyStyleTag={handleApplyStyleTag}
          onApplyBulletStyle={handleApplyBulletStyle}
          onApplyNumberingStyle={handleApplyNumberingStyle}
          onWrapOrInsertTask={handleWrapOrInsertTask}
          onApplyNoteTag={(tag) => {
            handleApplyNoteTag(tag);
            setSelectionToolbarRect(null);
          }}
          onRemoveNoteTag={() => {
            handleRemoveNoteTag();
            setSelectionToolbarRect(null);
          }}
          onOpenCustomizeTags={() => {
            setSelectionToolbarRect(null);
            setIsCustomizeTagsOpen(true);
          }}
          customTags={tagPrefs.customTags}
          personAName={tagPrefs.personAName}
          personBName={tagPrefs.personBName}
          onDeleteSelection={handleDeleteSelectedEditorText}
          onClose={() => setSelectionToolbarRect(null)}
        />
      )}
        </>
      )}

      {/* Customize Tags Modal ("Personalizar Marcas...") — available both in Editor & File Backstage */}
      {isCustomizeTagsOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="customize-tags-title"
          className="fixed inset-0 z-[60] bg-slate-950/55 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="bg-[#FFFFFF] dark:bg-[#161F30] border border-[#94A3B8] dark:border-[#334155] ring-1 ring-slate-900/10 dark:ring-white/10 rounded-xl shadow-[0_24px_48px_-12px_rgba(15,23,42,0.32)] dark:shadow-[0_24px_54px_-12px_rgba(0,0,0,0.78)] w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E0E4EC] dark:border-[#233046] pb-3">
              <div className="flex items-center gap-2">
                <Settings className="w-4 h-4 text-[#0F62FE]" />
                <h2
                  id="customize-tags-title"
                  className="text-sm font-bold text-[#003865] dark:text-[#7CC4FF]"
                >
                  Personalizar Marcas
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsCustomizeTagsOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Pessoa A (Discutir com...)
                  </label>
                  <input
                    type="text"
                    value={tagPrefs.personAName}
                    onChange={(e) =>
                      setTagPrefs((prev) => ({ ...prev, personAName: e.target.value }))
                    }
                    placeholder="Ex: Maria"
                    className="w-full h-8 rounded border border-[#CBD5E1] dark:border-[#233046] bg-white dark:bg-[#0D131D] px-2.5 text-xs text-[#1E293B] dark:text-[#F1F5F9]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Pessoa B (Discutir com...)
                  </label>
                  <input
                    type="text"
                    value={tagPrefs.personBName}
                    onChange={(e) =>
                      setTagPrefs((prev) => ({ ...prev, personBName: e.target.value }))
                    }
                    placeholder="Ex: João"
                    className="w-full h-8 rounded border border-[#CBD5E1] dark:border-[#233046] bg-white dark:bg-[#0D131D] px-2.5 text-xs text-[#1E293B] dark:text-[#F1F5F9]"
                  />
                </div>
              </div>

              <div className="border-t border-[#E0E4EC] dark:border-[#233046] pt-3 space-y-2.5">
                <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  Criar Marca Personalizada
                </p>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newCustomTagSymbol}
                    onChange={(e) => setNewCustomTagSymbol(e.target.value.slice(0, 2))}
                    placeholder="★"
                    aria-label="Símbolo da marca"
                    className="w-12 h-8 text-center rounded border border-[#CBD5E1] dark:border-[#233046] bg-white dark:bg-[#0D131D] text-xs text-[#1E293B] dark:text-[#F1F5F9]"
                  />
                  <input
                    type="text"
                    value={newCustomTagLabel}
                    onChange={(e) => setNewCustomTagLabel(e.target.value)}
                    placeholder="Nome da marca (ex: Revisar SAP)"
                    className="flex-1 h-8 rounded border border-[#CBD5E1] dark:border-[#233046] bg-white dark:bg-[#0D131D] px-2.5 text-xs text-[#1E293B] dark:text-[#F1F5F9]"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {CUSTOM_TAG_COLOR_PRESETS.map((preset, idx) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setNewCustomTagColorIdx(idx)}
                        title={preset.label}
                        className={`w-5 h-5 rounded border ${
                          newCustomTagColorIdx === idx
                            ? 'ring-2 ring-[#0F62FE] border-[#0F62FE]'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                        style={{ backgroundColor: preset.bg }}
                      />
                    ))}
                  </div>
                  <select
                    value={newCustomTagMode}
                    onChange={(e) =>
                      setNewCustomTagMode(e.target.value === 'task' ? 'task' : 'badge')
                    }
                    className="h-8 rounded border border-[#CBD5E1] dark:border-[#233046] bg-white dark:bg-[#0D131D] px-2 text-xs text-[#1E293B] dark:text-[#F1F5F9]"
                  >
                    <option value="badge">Etiqueta</option>
                    <option value="task">Com caixa de seleção</option>
                  </select>
                </div>

                <button
                  type="button"
                  disabled={!newCustomTagLabel.trim()}
                  onClick={() => {
                    const label = newCustomTagLabel.trim();
                    if (!label) return;
                    const preset =
                      CUSTOM_TAG_COLOR_PRESETS[newCustomTagColorIdx] ||
                      CUSTOM_TAG_COLOR_PRESETS[0];
                    const nextTag: CustomNotebookTag = {
                      id: generateNotebookId('ctag'),
                      label,
                      symbol: newCustomTagSymbol.trim() || '★',
                      badgeBg: preset.bg,
                      badgeFg: preset.fg,
                      mode: newCustomTagMode,
                    };
                    setTagPrefs((prev) => ({
                      ...prev,
                      customTags: [...prev.customTags, nextTag],
                    }));
                    setNewCustomTagLabel('');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded bg-[#0F62FE] hover:bg-[#0043CE] text-white disabled:bg-slate-300 dark:disabled:bg-slate-700"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Adicionar Marca
                </button>
              </div>

              {tagPrefs.customTags.length > 0 && (
                <div className="border-t border-[#E0E4EC] dark:border-[#233046] pt-3 space-y-1.5 max-h-36 overflow-y-auto">
                  {tagPrefs.customTags.map((ct) => (
                    <div
                      key={ct.id}
                      className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-[#F8FAFC] dark:bg-[#0D131D] border border-[#E0E4EC] dark:border-[#233046]"
                    >
                      <span className="inline-flex items-center gap-2 text-xs text-[#1E293B] dark:text-slate-200 truncate">
                        <span
                          className="px-1.5 py-0.5 rounded text-[11px] font-semibold"
                          style={{ backgroundColor: ct.badgeBg, color: ct.badgeFg }}
                        >
                          {ct.symbol} {ct.label}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setTagPrefs((prev) => ({
                            ...prev,
                            customTags: prev.customTags.filter((item) => item.id !== ct.id),
                          }))
                        }
                        title="Remover marca personalizada"
                        className="p-1 text-slate-400 hover:text-rose-600 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end pt-2 border-t border-[#E0E4EC] dark:border-[#233046]">
              <button
                type="button"
                onClick={() => setIsCustomizeTagsOpen(false)}
                className="px-4 py-1.5 text-xs font-semibold rounded bg-[#003865] hover:bg-[#002849] text-white"
              >
                Concluído
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lixeira do Bloco de Anotações */}
      {isTrashModalOpen && activeNotebook && (
        <NotebookTrashModal
          notebook={activeNotebook}
          trashedNotebooks={workspace.trashedNotebooks}
          onRestorePage={handleRestoreTrashedPage}
          onDeleteTrashedPage={handleDeleteTrashedPage}
          onEmptyPageTrash={handleEmptyNotebookTrash}
          onRestoreNotebook={handleRestoreNotebook}
          onPermanentDeleteNotebook={handlePermanentDeleteNotebook}
          onClose={() => setIsTrashModalOpen(false)}
        />
      )}

      {/* Leitura Avançada (Immersive Reader) */}
      {isImmersiveReaderOpen && activePage && (
        <ImmersiveReaderModal
          page={activePage}
          language={viewPrefs.spellLanguage}
          onClose={() => setIsImmersiveReaderOpen(false)}
        />
      )}

      {/* Tamanho do Papel */}
      {isPaperSizeModalOpen && activePage && (
        <PaperSizeModal
          currentSize={(activePage.paperSize || 'auto') as PaperSizeOption}
          onSelectSize={(size) => updateActivePage((pg) => ({ ...pg, paperSize: size }))}
          onClose={() => setIsPaperSizeModalOpen(false)}
        />
      )}

      {/* Nova Anotação Rápida */}
      {isQuickStickyOpen && (
        <QuickStickyNoteModal
          onSaveAsNewPage={handleSaveQuickStickyNote}
          onClose={() => setIsQuickStickyOpen(false)}
        />
      )}

      {/* Floating drag ghost pill when reordering tabs or pages */}
      {reorderDrag &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            aria-hidden="true"
            style={{
              left: `${reorderDrag.clientX + 12}px`,
              top: `${reorderDrag.clientY + 12}px`,
            }}
            className="fixed z-[10000] pointer-events-none inline-flex items-center gap-1.5 max-w-[220px] px-2.5 py-1 rounded-md bg-[#003865] dark:bg-[#161F30] text-white border border-white/25 dark:border-[#38BDF8]/60 shadow-lg text-xs font-semibold"
          >
            {reorderDrag.accentColor && (
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: reorderDrag.accentColor }}
              />
            )}
            <span className="truncate">{reorderDrag.label}</span>
          </div>,
          document.body
        )}
    </div>
  );
};
