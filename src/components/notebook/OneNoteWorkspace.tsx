import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BookOpen,
  Check,
  CheckSquare,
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
  ChecklistItem,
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
  TAB_COLOR_MAP,
  TAB_COLOR_ORDER,
  addTrashedPageEntry,
  computeNextReminderDueAt,
  createDefaultNotebookState,
  createDefaultWorkspaceState,
  createEmptyNotebookItem,
  createEmptyPage,
  createPageVersionSnapshot,
  exportSectionBackupJson,
  exportWorkspaceBackupJson,
  formatPtBrPageTimestamp,
  formatPtBrCompactTimestamp,
  generateNotebookId,
  getDueReminders,
  getTrashDaysRemaining,
  hashSectionPassword,
  importBackupToWorkspace,
  moveNotebookToTrash,
  restoreNotebookFromTrash,
  restoreTrashedPageInNotebook,
  saveNotebookWorkspaceForUser,
} from '../../utils/notebookStorage';
import {
  hasPendingCloudSync,
  loadNotebookWorkspaceWithCloud,
  saveNotebookWorkspaceToCloud,
  setPendingCloudSync,
  type CloudSyncStatus,
} from '../../utils/notebookCloudSync';
import {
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
  countUnreadPages,
  findNextUnreadPage,
  getPageSurfaceColor,
  getRuleLinesBackgroundStyle,
  type RecentEditRange,
  type SpellIssue,
  type SpellLanguage,
} from '../../utils/notebookReviewAndView';
import { copyTextToClipboard } from '../../utils/clipboard';
import { NotebookRibbon, type RibbonSection } from './NotebookRibbon';
import { type NoteStyleId } from './NoteStylesMenu';
import {
  NOTEBOOK_TAGS,
  type CustomNotebookTag,
  type NotebookTagDefinition,
} from './NoteTagsMenu';
import { PageOptionsMenu, type PageMenuAnchor } from './PageOptionsMenu';
import { RemindersDrawer } from './RemindersDrawer';
import {
  SelectionMiniToolbar,
  type SelectionToolbarRect,
} from './SelectionMiniToolbar';
import { FileBackstageView } from './FileBackstageView';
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
  isDark?: boolean;
  onToggleTheme?: () => void;
  onNotify?: (
    type: 'success' | 'warning' | 'error' | 'info',
    title: string,
    description?: string
  ) => void;
}

const MAX_ATTACHMENT_BYTES = 3 * 1024 * 1024; // 3 MB per attachment
const PANEL_WIDTH_MIN = 200;
const PANEL_WIDTH_MAX = 460;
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

  const lowerTarget = target.toLowerCase();
  let changed = false;

  for (const node of textNodes) {
    const val = node.nodeValue || '';
    const idx = val.toLowerCase().indexOf(lowerTarget);
    if (idx < 0) continue;

    if (replaceAll) {
      let nextVal = val;
      let cursor = nextVal.toLowerCase().indexOf(lowerTarget);
      while (cursor >= 0) {
        nextVal =
          nextVal.slice(0, cursor) + replacement + nextVal.slice(cursor + target.length);
        cursor = nextVal.toLowerCase().indexOf(lowerTarget, cursor + replacement.length);
      }
      node.nodeValue = nextVal;
      changed = true;
    } else {
      node.nodeValue = val.slice(0, idx) + replacement + val.slice(idx + target.length);
      return true;
    }
  }

  return changed;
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

export const OneNoteWorkspace: React.FC<OneNoteWorkspaceProps> = ({
  userKey,
  userId,
  userEmail,
  isDark,
  onToggleTheme,
  onNotify,
}) => {
  const [workspace, setWorkspace] = useState<NotebookWorkspaceState>(() =>
    createDefaultWorkspaceState()
  );
  const [isLoaded, setIsLoaded] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving'>('saved');
  const [cloudStatus, setCloudStatus] = useState<CloudSyncStatus>('unconfigured');
  const [emptyCreateTitle, setEmptyCreateTitle] = useState('');

  const [activeRibbon, setActiveRibbon] = useState<RibbonSection>('inicio');
  const [isRemindersOpen, setIsRemindersOpen] = useState(false);
  const [openCreateReminder, setOpenCreateReminder] = useState(false);
  const [isChecklistOpen, setIsChecklistOpen] = useState(false);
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
  const [mergeTargetTabId, setMergeTargetTabId] = useState('');
  const [mergeRemoveSource, setMergeRemoveSource] = useState(true);
  const [passwordDraft, setPasswordDraft] = useState('');
  const [passwordConfirmDraft, setPasswordConfirmDraft] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [unlockedTabIds, setUnlockedTabIds] = useState<Record<string, boolean>>({});
  const [unlockInput, setUnlockInput] = useState('');
  const [unlockError, setUnlockError] = useState('');

  // Page management states
  const [pageMenuAnchor, setPageMenuAnchor] = useState<PageMenuAnchor | null>(null);
  const [noteContextMenu, setNoteContextMenu] = useState<NoteContextMenuCoords | null>(null);
  const [renamingPageId, setRenamingPageId] = useState<string | null>(null);
  const [pageNameDraft, setPageNameDraft] = useState('');
  const [confirmDeletePageId, setConfirmDeletePageId] = useState<string | null>(null);
  const [pagesPanelWidth, setPagesPanelWidth] = useState<number>(() => loadSavedPanelWidth());
  const [pageClipboard, setPageClipboard] = useState<{
    mode: 'cut' | 'copy';
    sourceNotebookId: string;
    sourceTabId: string;
    page: NotebookPage;
  } | null>(null);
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
  const [tagPrefs, setTagPrefs] = useState<NoteTagPreferences>(() => loadSavedTagPreferences());
  const [isCustomizeTagsOpen, setIsCustomizeTagsOpen] = useState(false);
  const [newCustomTagLabel, setNewCustomTagLabel] = useState('');
  const [newCustomTagSymbol, setNewCustomTagSymbol] = useState('★');
  const [newCustomTagColorIdx, setNewCustomTagColorIdx] = useState(0);
  const [newCustomTagMode, setNewCustomTagMode] = useState<'badge' | 'task'>('badge');

  // Checklist input state
  const [newCheckText, setNewCheckText] = useState('');
  const [newCheckPriority, setNewCheckPriority] = useState<ReminderPriority>('media');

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
  const [isImmersiveReaderOpen, setIsImmersiveReaderOpen] = useState(false);
  const [isLiveCaptionsOpen, setIsLiveCaptionsOpen] = useState(false);
  const [isDockedMode, setIsDockedMode] = useState(false);
  const [isFullPageMode, setIsFullPageMode] = useState(false);
  const [zoomPercent, setZoomPercent] = useState(100);
  const [zoomPageWidth, setZoomPageWidth] = useState(false);
  const [isPaperSizeModalOpen, setIsPaperSizeModalOpen] = useState(false);
  const [isQuickStickyOpen, setIsQuickStickyOpen] = useState(false);
  const [keepAlwaysVisible, setKeepAlwaysVisible] = useState(false);

  // Editor refs
  const editorRef = useRef<HTMLDivElement>(null);
  const canvasAreaRef = useRef<HTMLDivElement>(null);
  const containerElsRef = useRef<Record<string, HTMLDivElement | null>>({});
  const activeEditorTargetRef = useRef<{ type: 'main' } | { type: 'container'; id: string }>({
    type: 'main',
  });
  const [focusedContainerId, setFocusedContainerId] = useState<string | null>(null);
  const [pendingFocusContainerId, setPendingFocusContainerId] = useState<string | null>(null);
  const [containerInteraction, setContainerInteraction] = useState<null | {
    mode: 'drag' | 'resize';
    containerId: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    origWidth: number;
    x: number;
    y: number;
    width: number;
  }>(null);
  const pageTitleInputRef = useRef<HTMLInputElement>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const tabsBarRef = useRef<HTMLDivElement>(null);
  const workspaceRef = useRef<NotebookWorkspaceState>(workspace);
  workspaceRef.current = workspace;
  const loadedUserKeyRef = useRef<string | null>(null);
  const skipNextAutoSaveRef = useRef<boolean>(false);
  const saveTimerRef = useRef<number | null>(null);
  const cloudSaveTimerRef = useRef<number | null>(null);
  const externalSyncCounterRef = useRef(0);
  const [editorSyncKey, setEditorSyncKey] = useState('init');
  const previousRibbonRef = useRef<RibbonSection>('inicio');

  // Load user-scoped notebooks from local cache + Supabase cloud whenever logged-in user changes
  useEffect(() => {
    let cancelled = false;
    setIsLoaded(false);
    setCloudStatus('syncing');
    loadNotebookWorkspaceWithCloud(userKey, userId, userEmail).then((result) => {
      if (cancelled) return;
      const loaded = result.workspace;
      loadedUserKeyRef.current = userKey;
      setCloudStatus(result.status);

      // Support deep-link (?nbTab=<id>&nbPage=<id> or #nb-tab=<id>) across all user notebooks
      let initialWorkspace = loaded;
      if (typeof window !== 'undefined') {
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
            initialWorkspace = {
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
              initialWorkspace = {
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
              break;
            }
          }
        }
      }

      skipNextAutoSaveRef.current = true;
      setWorkspace(initialWorkspace);
      setUnlockedTabIds({});
      setTabMenuAnchor(null);
      setPageMenuAnchor(null);
      setIsLoaded(true);
      externalSyncCounterRef.current += 1;
      setEditorSyncKey(`load-${userKey}-${externalSyncCounterRef.current}`);
    });
    return () => {
      cancelled = true;
    };
  }, [userKey, userId, userEmail]);

  // Persist pages sidebar width preference
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(PANEL_WIDTH_STORAGE_KEY, String(pagesPanelWidth));
    } catch {
      // Ignore storage quota errors
    }
  }, [pagesPanelWidth]);

  // Debounced auto-save to IndexedDB + localStorage + Supabase Cloud per user
  useEffect(() => {
    if (!isLoaded || loadedUserKeyRef.current !== userKey) return;
    if (skipNextAutoSaveRef.current) {
      skipNextAutoSaveRef.current = false;
      setSaveStatus('saved');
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
      void saveNotebookWorkspaceForUser(userKey, workspaceRef.current).then(() => {
        setSaveStatus('saved');
      });
      saveTimerRef.current = null;
    }, 350);

    cloudSaveTimerRef.current = window.setTimeout(() => {
      if (userId) {
        setCloudStatus('syncing');
        void saveNotebookWorkspaceToCloud(
          userKey,
          workspaceRef.current,
          userId,
          userEmail
        ).then((res) => {
          setCloudStatus(res.status);
        });
      }
      cloudSaveTimerRef.current = null;
    }, 1100);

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
  }, [isLoaded, workspace, userKey, userId, userEmail]);

  // Flush pending cloud edits on reconnect, tab hide, or unmount
  useEffect(() => {
    if (!isLoaded || !userId) return;

    const flushPendingCloud = () => {
      if (!hasPendingCloudSync(userKey)) return;
      setCloudStatus('syncing');
      void saveNotebookWorkspaceToCloud(
        userKey,
        workspaceRef.current,
        userId,
        userEmail
      ).then((res) => {
        setCloudStatus(res.status);
      });
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        void saveNotebookWorkspaceForUser(userKey, workspaceRef.current);
        flushPendingCloud();
      }
    };

    window.addEventListener('online', flushPendingCloud);
    window.addEventListener('pagehide', flushPendingCloud);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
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
  }, [isLoaded, userKey, userId, userEmail]);

  // Live scheduled reminders checker (every 15 seconds across all active notebooks)
  useEffect(() => {
    if (!isLoaded) return;

    const checkReminders = () => {
      const current = workspaceRef.current;
      const dueEntries: Array<{ notebookId: string; rem: NotebookReminder }> = [];

      for (const nb of current.notebooks) {
        const due = getDueReminders(nb.reminders, Date.now());
        for (const rem of due) {
          dueEntries.push({ notebookId: nb.id, rem });
        }
      }

      if (dueEntries.length === 0) return;

      const nowIso = new Date().toISOString();
      const dueIds = new Set(dueEntries.map((entry) => entry.rem.id));

      for (const { rem } of dueEntries) {
        onNotify?.('warning', `Lembrete: ${rem.title}`, rem.notes || 'Agendado no BasisNote');
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          try {
            new Notification(`SAP BASIS — ${rem.title}`, {
              body: rem.notes || 'Lembrete agendado no seu caderno BasisNote',
            });
          } catch {
            // Ignore browser notification exceptions
          }
        }
      }

      setWorkspace((prev) => ({
        ...prev,
        notebooks: prev.notebooks.map((nb) => ({
          ...nb,
          reminders: nb.reminders.map((r) => (dueIds.has(r.id) ? { ...r, firedAt: nowIso } : r)),
          updatedAt: nowIso,
        })),
        updatedAt: nowIso,
      }));
    };

    checkReminders();
    const timer = window.setInterval(checkReminders, 15_000);
    return () => window.clearInterval(timer);
  }, [isLoaded, onNotify]);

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

  // Sync contentEditable HTML ONLY when switching notebook/page/tab or external reload/template/unlock
  useEffect(() => {
    if (!isLoaded || !activePage || !activeTab || isActiveTabLocked) return;
    if (editorRef.current) {
      const clean = sanitizeRichNoteHtml(activePage.htmlContent || '');
      if (editorRef.current.innerHTML !== clean) {
        editorRef.current.innerHTML = clean;
      }
    }
    for (const box of activePage.noteContainers || []) {
      const el = containerElsRef.current[box.id];
      if (!el || document.activeElement === el) continue;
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
    setPendingFocusContainerId(null);
    setContainerInteraction(null);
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
        return {
          ...prev,
          notebooks: prev.notebooks.map((nb) =>
            nb.id === target.id ? { ...updater(nb), updatedAt: nowIso } : nb
          ),
          updatedAt: nowIso,
        };
      });
    },
    []
  );

  const authorDisplayName = userEmail || userKey || 'Você';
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
    if (!isFullPageMode) return;
    const onEsc = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' &&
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
      updateActiveNotebook((nb) => ({
        ...nb,
        tabs: nb.tabs.map((tab) => {
          if (tab.id !== nb.activeTabId) return tab;
          return {
            ...tab,
            pages: tab.pages.map((pg) => {
              if (pg.id !== tab.activePageId) return pg;
              const nextPg = updater(pg);
              return {
                ...nextPg,
                lastEditedBy: nb.historyDisabled ? nextPg.lastEditedBy : authorDisplayName,
                updatedAt: nowIso,
              };
            }),
          };
        }),
      }));
    },
    [authorDisplayName, updateActiveNotebook]
  );

  // Multi-notebook management handlers
  const handleSelectNotebook = useCallback((notebookId: string) => {
    setTabMenuAnchor(null);
    setConfirmDeletePageId(null);
    setSectionDialog(null);
    setUnlockInput('');
    setUnlockError('');
    setWorkspace((prev) => {
      if (!prev.notebooks.some((n) => n.id === notebookId)) return prev;
      return { ...prev, activeNotebookId: notebookId };
    });
    externalSyncCounterRef.current += 1;
    setEditorSyncKey(`selnb-${externalSyncCounterRef.current}`);
  }, []);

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

  // Global pointer drag & resize handler for Note Containers
  useEffect(() => {
    if (!containerInteraction) return;
    const scale = zoomPageWidth ? 1 : zoomPercent / 100;
    const onPointerMove = (ev: PointerEvent) => {
      const canvasRect = canvasAreaRef.current?.getBoundingClientRect();
      const canvasW = canvasRect ? canvasRect.width / scale : 900;
      const dx = (ev.clientX - containerInteraction.startClientX) / scale;
      const dy = (ev.clientY - containerInteraction.startClientY) / scale;
      setContainerInteraction((prev) => {
        if (!prev) return null;
        if (prev.mode === 'drag') {
          const nextX = Math.max(
            0,
            Math.min(Math.round(prev.origX + dx), Math.max(0, Math.round(canvasW - prev.origWidth)))
          );
          const nextY = Math.max(0, Math.round(prev.origY + dy));
          return { ...prev, x: nextX, y: nextY };
        }
        const maxW = Math.max(180, Math.round(canvasW - prev.origX));
        const nextWidth = Math.max(140, Math.min(maxW, Math.round(prev.origWidth + dx)));
        return { ...prev, width: nextWidth };
      });
    };
    const onPointerUp = () => {
      setContainerInteraction((current) => {
        if (current) {
          const nowIso = new Date().toISOString();
          updateActivePage((pg) => ({
            ...pg,
            noteContainers: (pg.noteContainers || []).map((c) =>
              c.id === current.containerId
                ? { ...c, x: current.x, y: current.y, width: current.width, updatedAt: nowIso }
                : c
            ),
          }));
          setFocusedContainerId(current.containerId);
          activeEditorTargetRef.current = { type: 'container', id: current.containerId };
        }
        return null;
      });
    };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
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
    const onScrollOrResize = () => {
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
        updateActivePage((pg) => ({ ...pg, htmlContent: cleanHtml }));
        return;
      }
      for (const [id, boxEl] of Object.entries(containerElsRef.current)) {
        if (boxEl === el) {
          const cleanHtml = sanitizeRichNoteHtml(el.innerHTML);
          const nowIso = new Date().toISOString();
          updateActivePage((pg) => ({
            ...pg,
            noteContainers: (pg.noteContainers || []).map((c) =>
              c.id === id ? { ...c, htmlContent: cleanHtml, updatedAt: nowIso } : c
            ),
          }));
          return;
        }
      }
    },
    [updateActivePage]
  );

  const syncEditorToState = useCallback(() => {
    syncDomElementToState(getActiveEditorEl());
  }, [getActiveEditorEl, syncDomElementToState]);

  const handleExecCommand = useCallback(
    (command: string, value?: string) => {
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
        } else {
          document.execCommand(command, false, value);
        }
      } catch {
        // Fallback ignore unsupported command
      }
      saveSelection();
      syncDomElementToState(targetEl);
    },
    [restoreSelection, saveSelection, syncDomElementToState]
  );

  const handleInsertHtml = useCallback(
    (html: string) => {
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

  const handleInsertImageFile = useCallback(
    async (file: File) => {
      try {
        const dataUrl = await compressImageFileToDataUrl(file);
        handleInsertHtml(
          `<p><img src="${dataUrl}" alt="${escapeHtmlText(file.name)}" /></p>`
        );
        onNotify?.('success', 'Imagem inserida', file.name);
      } catch (err) {
        onNotify?.(
          'error',
          'Erro ao inserir imagem',
          err instanceof Error ? err.message : undefined
        );
      }
    },
    [handleInsertHtml, onNotify]
  );

  const handleInsertImageUrl = useCallback(
    (url: string) => {
      handleInsertHtml(`<p><img src="${escapeHtmlText(url)}" alt="Imagem" /></p>`);
    },
    [handleInsertHtml]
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
        const dataUrl = await readFileAsDataUrl(file);
        const att: NotebookAttachment = {
          id: generateNotebookId('att'),
          name: file.name,
          size: file.size,
          mimeType: file.type || 'application/octet-stream',
          dataUrl,
          addedAt: new Date().toISOString(),
        };
        updateActivePage((pg) => ({
          ...pg,
          attachments: [...pg.attachments, att],
        }));
        onNotify?.('success', 'Arquivo anexado', file.name);
      } catch {
        onNotify?.('error', 'Falha ao anexar arquivo');
      }
    },
    [onNotify, updateActivePage]
  );

  const handleApplyPageTemplate = useCallback(
    (tpl: NotebookPageTemplate) => {
      const nowIso = new Date().toISOString();
      const newChecklist: ChecklistItem[] = (tpl.checklist || []).map((txt) => ({
        id: generateNotebookId('chk'),
        text: txt,
        done: false,
        priority: 'media',
        createdAt: nowIso,
      }));
      updateActivePage((pg) => ({
        ...pg,
        title: pg.title.trim() ? pg.title : tpl.defaultTitle,
        htmlContent: pg.htmlContent.trim()
          ? `${pg.htmlContent}<hr />${tpl.html}`
          : tpl.html,
        checklist: [...pg.checklist, ...newChecklist],
      }));
      if (newChecklist.length > 0) setIsChecklistOpen(true);
      externalSyncCounterRef.current += 1;
      setEditorSyncKey(`tpl-${externalSyncCounterRef.current}`);
      onNotify?.('success', 'Modelo aplicado', tpl.name);
    },
    [onNotify, updateActivePage]
  );

  // Handle paste inside editor (screenshots + sanitized HTML)
  const handleEditorPaste = async (e: React.ClipboardEvent<HTMLDivElement>) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imageItem = items.find((it) => it.type.startsWith('image/'));
    if (imageItem) {
      e.preventDefault();
      const file = imageItem.getAsFile();
      if (file) {
        await handleInsertImageFile(file);
      }
      return;
    }

    const pastedHtml = e.clipboardData?.getData('text/html');
    if (pastedHtml) {
      e.preventDefault();
      const clean = sanitizeRichNoteHtml(pastedHtml);
      handleInsertHtml(clean);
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
      nextEl.closest(
        '[data-nb-keep-container="true"], [aria-label="Formatação rápida de texto selecionado"], [role="menu"], [role="dialog"]'
      )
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

  const handleNoteExecCommand = (cmd: string, val?: string) => {
    if (!noteContextMenu) return;
    const containerEl = containerElsRef.current[noteContextMenu.containerId];
    if (containerEl) {
      containerEl.focus();
    }
    document.execCommand(cmd, false, val);
    if (containerEl) {
      syncDomElementToState(containerEl);
    }
  };

  const handleNoteTableAction = (action: string, param?: string) => {
    if (!noteContextMenu) return;
    const containerEl = containerElsRef.current[noteContextMenu.containerId];
    if (!containerEl) return;
    const tableInfo = findActiveTableInElement(containerEl);
    if (!tableInfo) {
      if (action === 'insert-table') {
        const table = document.createElement('table');
        table.className = 'border-collapse w-full my-2 border border-slate-300 dark:border-slate-600 text-xs';
        for (let r = 0; r < 2; r++) {
          const tr = document.createElement('tr');
          for (let c = 0; c < 2; c++) {
            const cell = document.createElement(r === 0 ? 'th' : 'td');
            cell.className = 'border border-slate-300 dark:border-slate-600 p-1.5';
            cell.innerHTML = r === 0 ? `Cabeçalho ${c + 1}` : `Dado ${c + 1}`;
            tr.appendChild(cell);
          }
          table.appendChild(tr);
        }
        containerEl.appendChild(table);
        syncDomElementToState(containerEl);
      }
      return;
    }

    const { table, cell, row, colIndex, rowIndex } = tableInfo;
    switch (action) {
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
      case 'shading':
        if (param) setTableCellShading(cell, param);
        break;
      case 'borders':
        toggleTableBorders(table);
        break;
      case 'header-row':
        toggleTableHeaderRow(table);
        break;
      case 'sort-asc':
        sortTableByColumn(table, colIndex, true);
        break;
      case 'sort-desc':
        sortTableByColumn(table, colIndex, false);
        break;
    }
    syncDomElementToState(containerEl);
  };

  const handleDeleteSelectionOrContainer = (containerId: string) => {
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed && sel.toString().trim()) {
      document.execCommand('delete', false);
      const containerEl = containerElsRef.current[containerId];
      if (containerEl) syncDomElementToState(containerEl);
    } else {
      updateActivePage((pg) => {
        const next = (pg.noteContainers || []).filter((c) => c.id !== containerId);
        return {
          ...pg,
          noteContainers: next.length > 0 ? next : undefined,
        };
      });
      setFocusedContainerId(null);
      setNoteContextMenu(null);
    }
  };

  const startContainerInteraction = (
    e: React.PointerEvent<HTMLElement>,
    box: NoteContainer,
    mode: 'drag' | 'resize'
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setSelectionToolbarRect(null);
    setFocusedContainerId(box.id);
    activeEditorTargetRef.current = { type: 'container', id: box.id };
    setContainerInteraction({
      mode,
      containerId: box.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: box.x,
      origY: box.y,
      origWidth: box.width,
      x: box.x,
      y: box.y,
      width: box.width,
    });
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isActiveTabLocked || containerInteraction) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('[data-note-container-id], .nb-flow-editor')) return;

    const sel = window.getSelection();
    if (sel && !sel.isCollapsed && sel.toString().trim()) return;

    const canvasEl = canvasAreaRef.current;
    if (!canvasEl) return;

    const rect = canvasEl.getBoundingClientRect();
    const scale = zoomPageWidth ? 1 : zoomPercent / 100;
    const relX = (e.clientX - rect.left) / scale;
    const relY = (e.clientY - rect.top) / scale;
    const canvasWidth = rect.width / scale;

    const desiredMinWidth = 180;
    const rawX = Math.max(0, Math.round(relX - 10));
    const x = Math.min(rawX, Math.max(0, Math.round(canvasWidth - desiredMinWidth)));
    const width = Math.min(320, Math.max(desiredMinWidth, Math.round(canvasWidth - x - 12)));
    const y = Math.max(0, Math.round(relY - 26));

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
    setTabMenuAnchor(null);
    setConfirmDeletePageId(null);
    setUnlockInput('');
    setUnlockError('');
    updateActiveNotebook((nb) => ({ ...nb, activeTabId: tabId }));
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

  const handleDuplicateTab = (tabId: string) => {
    const source = activeNotebook?.tabs.find((t) => t.id === tabId);
    if (!source) return;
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
    if (!source) return;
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

  const handleExportTabHtml = (tab: NotebookTab) => {
    const safeTabName = escapeHtmlText(tab.name);
    const pagesHtml = tab.pages
      .map((pg) => {
        const t = escapeHtmlText(pg.title || 'Página sem título');
        const body = sanitizeRichNoteHtml(getCombinedPageHtml(pg));
        const chk =
          pg.checklist.length > 0
            ? `<ul>${pg.checklist
                .map((c) => `<li>[${c.done ? 'x' : ' '}] ${escapeHtmlText(c.text)}</li>`)
                .join('')}</ul>`
            : '';
        return `<section style="margin-bottom:32px;padding-bottom:24px;border-bottom:1px solid #cbd5e1;"><h2>${t}</h2>${body}${chk}</section>`;
      })
      .join('');

    const doc = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8" /><title>${safeTabName}</title><style>body{font-family:system-ui,sans-serif;max-width:900px;margin:32px auto;padding:0 16px;color:#1e293b;line-height:1.6}table{border-collapse:collapse;width:100%}th,td{border:1px solid #cbd5e1;padding:6px 10px;text-align:left}th{background:#f1f5f9}</style></head><body><h1>Seção: ${safeTabName}</h1>${pagesHtml}</body></html>`;
    const blob = new Blob([doc], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `secao-${tab.name.toLowerCase().replace(/[^a-z0-9-_]+/gi, '-')}.html`;
    a.click();
    URL.revokeObjectURL(url);
    setSectionDialog(null);
    onNotify?.('success', 'Seção exportada (.html)', tab.name);
  };

  const handleExportTabJson = (tab: NotebookTab) => {
    const json = exportSectionBackupJson(tab);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `secao-${tab.name.toLowerCase().replace(/[^a-z0-9-_]+/gi, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setSectionDialog(null);
    onNotify?.('success', 'Backup da seção exportado (.json)', tab.name);
  };

  const handleSaveSectionPassword = async (tabId: string) => {
    setPasswordError('');
    if (!passwordDraft.trim()) {
      setPasswordError('Informe uma senha para proteger a seção.');
      return;
    }
    if (passwordDraft !== passwordConfirmDraft) {
      setPasswordError('A confirmação da senha não confere.');
      return;
    }
    const hash = await hashSectionPassword(passwordDraft);
    updateActiveNotebook((nb) => ({
      ...nb,
      tabs: nb.tabs.map((t) => (t.id === tabId ? { ...t, passwordHash: hash } : t)),
    }));
    setUnlockedTabIds((prev) => ({ ...prev, [tabId]: true }));
    setPasswordDraft('');
    setPasswordConfirmDraft('');
    setSectionDialog(null);
    onNotify?.('success', 'Seção protegida por senha');
  };

  const handleRemoveSectionPassword = (tabId: string) => {
    updateActiveNotebook((nb) => ({
      ...nb,
      tabs: nb.tabs.map((t) => (t.id === tabId ? { ...t, passwordHash: undefined } : t)),
    }));
    setSectionDialog(null);
    onNotify?.('info', 'Proteção por senha removida');
  };

  const handleUnlockTabSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTab?.passwordHash) return;
    const hash = await hashSectionPassword(unlockInput);
    if (hash === activeTab.passwordHash) {
      setUnlockedTabIds((prev) => ({ ...prev, [activeTab.id]: true }));
      setUnlockInput('');
      setUnlockError('');
    } else {
      setUnlockError('Senha incorreta.');
    }
  };

  const handleDeleteTab = (tabId: string) => {
    if (!activeNotebook || activeNotebook.tabs.length <= 1) return;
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
    const nowIso = new Date().toISOString();
    updateActiveNotebook((nb) => ({
      ...nb,
      activeTabId: tabId,
      tabs: nb.tabs.map((t) => {
        // Snapshot current active page before switching away if it has content and history is active
        const withSnapshot =
          t.id === nb.activeTabId && !nb.historyDisabled
            ? t.pages.map((p) => {
                if (p.id !== t.activePageId || p.id === pageId) return p;
                const combined = getCombinedPageHtml(p);
                const hasContent = Boolean(
                  p.title.trim() ||
                    stripHtmlToPlainText(combined) ||
                    /<(img|table|hr|input)\b/i.test(combined)
                );
                if (!hasContent) return p;
                const nextVersions = createPageVersionSnapshot(p, nowIso, authorDisplayName);
                return nextVersions === p.versions ? p : { ...p, versions: nextVersions };
              })
            : t.pages;

        if (t.id !== tabId) {
          return withSnapshot === t.pages ? t : { ...t, pages: withSnapshot };
        }
        return {
          ...t,
          activePageId: pageId,
          pages: withSnapshot.map((p) =>
            p.id === pageId && p.isUnread ? { ...p, isUnread: false } : p
          ),
        };
      }),
    }));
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

  const handleAdjustPanelWidth = (delta: number) => {
    setPagesPanelWidth((prev) =>
      Math.min(PANEL_WIDTH_MAX, Math.max(PANEL_WIDTH_MIN, prev + delta))
    );
  };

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

  const handleSaveManualPageVersion = (pageId: string) => {
    const nowIso = new Date().toISOString();
    updateActiveNotebook((nb) => ({
      ...nb,
      tabs: nb.tabs.map((t) =>
        t.id === nb.activeTabId
          ? {
              ...t,
              pages: t.pages.map((p) =>
                p.id === pageId
                  ? {
                      ...p,
                      versions: createPageVersionSnapshot(p, nowIso, authorDisplayName),
                      updatedAt: nowIso,
                    }
                  : p
              ),
            }
          : t
      ),
    }));
    onNotify?.('success', 'Versão da página salva no histórico');
  };

  const handleRestorePageVersion = (pageId: string, versionId: string) => {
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
            const backedUpVersions = createPageVersionSnapshot(p, nowIso, authorDisplayName);
            return {
              ...p,
              title: targetVersion.title,
              htmlContent: targetVersion.htmlContent,
              noteContainers: targetVersion.noteContainers?.map((c) => ({ ...c })),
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
  const handleClearActivePageVersions = () => {
    if (!activePage) return;
    updateActivePage((pg) => ({ ...pg, versions: undefined }));
    onNotify?.('info', 'Versões anteriores desta página removidas');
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

  const handleApplySpellReplacement = (wrong: string, right: string) => {
    const editors = getAllMountedEditorsOrdered();
    for (const el of editors) {
      if (replaceTextInDom(el, wrong, right, false)) {
        syncDomElementToState(el);
        onNotify?.('success', 'Correção aplicada', `${wrong} → ${right}`);
        return;
      }
    }
  };

  const handleApplyAllSpellFixes = (issues: SpellIssue[]) => {
    const editors = getAllMountedEditorsOrdered();
    if (editors.length === 0 || issues.length === 0) return;
    let applied = 0;
    const touched = new Set<HTMLDivElement>();
    for (const issue of issues) {
      for (const el of editors) {
        if (replaceTextInDom(el, issue.word, issue.suggestion, true)) {
          applied += 1;
          touched.add(el);
        }
      }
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

  // Checklist operations
  const handleAddChecklistItem = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newCheckText.trim();
    if (!clean) return;
    const item: ChecklistItem = {
      id: generateNotebookId('chk'),
      text: clean,
      done: false,
      priority: newCheckPriority,
      createdAt: new Date().toISOString(),
    };
    updateActivePage((pg) => ({ ...pg, checklist: [...pg.checklist, item] }));
    setNewCheckText('');
  };

  const handleToggleChecklistItem = (itemId: string) => {
    updateActivePage((pg) => ({
      ...pg,
      checklist: pg.checklist.map((c) => (c.id === itemId ? { ...c, done: !c.done } : c)),
    }));
  };

  const handleDeleteChecklistItem = (itemId: string) => {
    updateActivePage((pg) => ({
      ...pg,
      checklist: pg.checklist.filter((c) => c.id !== itemId),
    }));
  };

  const handleClearCompletedChecklist = () => {
    updateActivePage((pg) => ({
      ...pg,
      checklist: pg.checklist.filter((c) => !c.done),
    }));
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

  const handleCompleteReminder = (id: string) => {
    const nowIso = new Date().toISOString();
    updateActiveNotebook((nb) => {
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

      return { ...nb, reminders: nextReminders };
    });
  };

  const handleSnoozeReminder = (id: string, minutes: number) => {
    updateActiveNotebook((nb) => ({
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
    }));
    onNotify?.('info', `Lembrete adiado em ${minutes} minutos`);
  };

  const handleDeleteReminder = (id: string) => {
    updateActiveNotebook((nb) => ({
      ...nb,
      reminders: nb.reminders.filter((r) => r.id !== id),
    }));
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
      const text = await file.text();
      const imported = importBackupToWorkspace(text);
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

  // OneNote page keyboard shortcuts (Ctrl+Alt+M, Ctrl+O, Ctrl+Q)
  const shortcutsRef = useRef({
    activePageId: activePage?.id,
    canRun: Boolean(isLoaded && activeNotebook && activeTab && activePage && !isActiveTabLocked),
    onMoveCopy: openMoveCopyPageModal,
    onNewPage: handleAddPageBelow,
    onToggleUnread: handleToggleUnreadPage,
  });
  shortcutsRef.current = {
    activePageId: activePage?.id,
    canRun: Boolean(isLoaded && activeNotebook && activeTab && activePage && !isActiveTabLocked),
    onMoveCopy: openMoveCopyPageModal,
    onNewPage: handleAddPageBelow,
    onToggleUnread: handleToggleUnreadPage,
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const s = shortcutsRef.current;
      if (!s.canRun || !s.activePageId) return;
      const key = e.key.toLowerCase();
      if (e.ctrlKey && e.altKey && !e.shiftKey && key === 'm') {
        e.preventDefault();
        s.onMoveCopy(s.activePageId);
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

  const nowMs = Date.now();
  const activeReminders = activeNotebook?.reminders || [];
  const pendingReminderCount = useMemo(
    () => activeReminders.filter((r) => !r.completed).length,
    [activeReminders]
  );
  const overdueReminderCount = useMemo(
    () =>
      activeReminders.filter((r) => !r.completed && new Date(r.dueAt).getTime() <= nowMs).length,
    [activeReminders, nowMs]
  );

  const checklistItems = activePage?.checklist || [];
  const checklistDoneCount = checklistItems.filter((c) => c.done).length;
  const shouldShowChecklist = Boolean(activePage && (isChecklistOpen || checklistItems.length > 0));
  const pagePlainStats = useMemo(() => {
    const txt = stripHtmlToPlainText(getCombinedPageHtml(activePage));
    const words = txt ? txt.split(/\s+/).filter(Boolean).length : 0;
    return { words, chars: txt.length };
  }, [activePage]);

  const unreadCount = useMemo(
    () => countUnreadPages(activeNotebook, unlockedTabIds),
    [activeNotebook, unlockedTabIds]
  );

  const activePageSurfaceBg = useMemo(
    () => getPageSurfaceColor(activePage?.pageColor, isDarkResolved),
    [activePage?.pageColor, isDarkResolved]
  );

  const activeRuleLinesStyle = useMemo(
    () =>
      getRuleLinesBackgroundStyle(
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

  return (
    <div
      className={
        isFullPageMode
          ? 'fixed inset-0 z-40 bg-white dark:bg-[#111927] flex flex-col overflow-hidden'
          : isDockedMode
          ? 'max-w-[780px] mx-auto bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#233046] rounded-lg shadow-[0_4px_14px_-2px_rgba(15,23,42,0.10),0_2px_6px_-1px_rgba(0,56,101,0.06)] dark:shadow-none overflow-hidden'
          : 'bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#233046] rounded-lg shadow-[0_4px_14px_-2px_rgba(15,23,42,0.10),0_2px_6px_-1px_rgba(0,56,101,0.06)] dark:shadow-none overflow-hidden'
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
        <div data-nb-keep-container="true" className="shrink-0">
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
            if (sec === 'lembretes') {
              setIsRemindersOpen((prev) => !prev || activeRibbon !== 'lembretes');
            }
            if (sec === 'checklist') {
              setIsChecklistOpen(true);
            }
          }}
          pendingReminderCount={pendingReminderCount}
          overdueReminderCount={overdueReminderCount}
          saveStatus={saveStatus}
          cloudStatus={cloudStatus}
          onExecCommand={handleExecCommand}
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
          onImportSpreadsheet={(f) => void handleImportSpreadsheet(f)}
          onInsertImageFile={(f) => void handleInsertImageFile(f)}
          onInsertImageUrl={handleInsertImageUrl}
          onApplyPageTemplate={handleApplyPageTemplate}
          onOpenNewReminder={() => {
            setActiveRibbon('lembretes');
            setOpenCreateReminder(true);
            setIsRemindersOpen(true);
          }}
          onToggleChecklistPanel={() => setIsChecklistOpen((v) => !v)}
          isChecklistOpen={isChecklistOpen}
          onToggleGlobalSearch={() => setIsGlobalSearchOpen((v) => !v)}
          onCopyPageText={() => void handleCopyPageText()}
          onShowPageDetails={() => setShowPageDetails(true)}
          // Histórico
          activePageVersionCount={activePage?.versions?.length || 0}
          activePageIsUnread={Boolean(activePage?.isUnread)}
          unreadCount={unreadCount}
          trashedPageCount={activeNotebook?.trashedPages?.length || 0}
          historyDisabled={Boolean(activeNotebook?.historyDisabled)}
          showAuthors={viewPrefs.showAuthors}
          showUnreadHighlights={viewPrefs.showUnreadHighlights}
          onOpenPageVersions={() => {
            if (!activePage) return;
            setSelectedVersionId(activePage.versions?.[0]?.id || null);
            setPageDialog({ type: 'versions', pageId: activePage.id });
          }}
          onSavePageVersionNow={() => {
            if (activePage) handleSaveManualPageVersion(activePage.id);
          }}
          onClearPageVersions={handleClearActivePageVersions}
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
          onToggleCanvasTheme={() => {
            if (onToggleTheme) {
              onToggleTheme();
            } else if (typeof document !== 'undefined') {
              document.documentElement.classList.toggle('dark');
            }
          }}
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
        <FileBackstageView
          workspace={workspace}
          activeNotebook={activeNotebook}
          activeTab={activeTab}
          activePage={activePage}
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
          onNotify={onNotify}
        />
      ) : !activeNotebook || !activeTab || !activePage ? (
        <div className="p-8 min-h-[420px] bg-[#F8FAFC] dark:bg-[#111927] flex items-center justify-center">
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
        className="px-3 pt-2 bg-[#F1F5F9] dark:bg-[#0D1524] border-b-[3px] flex items-end gap-1 overflow-x-auto"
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

          return (
            <div key={tab.id} className="relative shrink-0">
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
                  onContextMenu={(e) => {
                    e.preventDefault();
                    handleSelectTab(tab.id);
                    openTabMenuAtElement(tab.id, e.currentTarget);
                  }}
                  className={`inline-flex items-center rounded-t-md transition-all ${
                    isActive ? 'pb-0.5 shadow-sm' : 'opacity-85 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: colorCfg.bg }}
                >
                  <button
                    type="button"
                    data-list-row-btn="true"
                    onClick={() => handleSelectTab(tab.id)}
                    onDoubleClick={() => {
                      setRenamingTabId(tab.id);
                      setTabNameDraft(tab.name);
                      setTabMenuAnchor(null);
                    }}
                    title="Clique para abrir · Duplo clique para renomear · Botão direito para opções"
                    className={`pl-3 pr-1.5 py-1.5 text-xs text-white whitespace-nowrap inline-flex items-center gap-1.5 !opacity-100 ${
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
        <div className="p-3.5 border-b border-[#E0E4EC] bg-[#F8FAFC] space-y-2.5">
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
        <div className="min-h-[420px] bg-[#F8FAFC] flex items-center justify-center p-6">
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
        className={`flex flex-col lg:flex-row divide-y lg:divide-y-0 lg:divide-x divide-[#E0E4EC] dark:divide-[#233046] ${
          isFullPageMode ? 'flex-1 min-h-0 overflow-hidden' : 'min-h-[540px]'
        }`}
      >
        {/* Optional Vertical Tabs Column ("Guias Layout -> Guias Verticais") */}
        {viewPrefs.tabsLayout === 'vertical' && (
          <aside
            aria-label="Seções verticais"
            className="w-full lg:w-52 shrink-0 bg-[#F1F5F9] dark:bg-[#0D1524] p-2.5 flex flex-col gap-1.5 overflow-y-auto"
          >
            <div className="flex items-center justify-between px-1 pb-1 border-b border-[#E0E4EC] dark:border-[#233046]">
              <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Seções ({activeNotebook.tabs.length})
              </span>
              <button
                type="button"
                data-list-row-btn="true"
                onClick={handleAddTab}
                title="Criar nova aba de anotações"
                aria-label="Criar nova aba de anotações"
                className="p-1 rounded bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#233046] text-[#003865] dark:text-[#7CC4FF] hover:bg-[#EFF5FF] !opacity-100"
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
              return (
                <div
                  key={tab.id}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    handleSelectTab(tab.id);
                    openTabMenuAtElement(tab.id, e.currentTarget);
                  }}
                  className={`flex items-center justify-between gap-1 rounded-md px-2 py-1.5 transition-all ${
                    isActive ? 'shadow-sm ring-1 ring-white/40' : 'opacity-85 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: colorCfg.bg }}
                >
                  <button
                    type="button"
                    data-list-row-btn="true"
                    onClick={() => handleSelectTab(tab.id)}
                    className={`flex-1 min-w-0 text-left text-xs text-white flex items-center gap-1.5 truncate !opacity-100 ${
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
          className="flex-1 flex flex-col bg-white dark:bg-[#111927] min-w-0 overflow-auto"
          style={{
            backgroundColor: activePageSurfaceBg,
            ...activeRuleLinesStyle,
          }}
        >
          <div
            className={`p-6 flex-1 flex flex-col gap-4 ${
              activePaperConfig?.maxWidthPx ? 'mx-auto w-full' : ''
            }`}
            style={{
              maxWidth: activePaperConfig?.maxWidthPx
                ? `${activePaperConfig.maxWidthPx}px`
                : undefined,
              zoom: zoomPageWidth ? 1 : zoomPercent / 100,
            }}
          >
            {/* Page Title + Date/Time line (hidden when Ocultar Título da Página is enabled) */}
            {!activePage.hideTitle && (
              <div className="max-w-3xl space-y-1">
                <input
                  ref={pageTitleInputRef}
                  type="text"
                  value={activePage.title}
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
              const maxBoxBottom = containers.reduce((maxB, box) => {
                const isInteracting = containerInteraction?.containerId === box.id;
                const y = isInteracting ? containerInteraction.y : box.y;
                const elHeight = containerElsRef.current[box.id]?.offsetHeight || 64;
                return Math.max(maxB, y + elHeight + 40);
              }, 0);

              return (
                <div
                  ref={canvasAreaRef}
                  onClick={handleCanvasClick}
                  className="relative flex-1 cursor-text select-text"
                  style={{ minHeight: `${Math.max(420, maxBoxBottom + 120)}px` }}
                >
                  {/* Empty canvas placeholder hint */}
                  {!hasMainContent && containers.length === 0 && (
                    <p className="pointer-events-none select-none text-sm text-slate-400 dark:text-slate-500">
                      Clique em qualquer lugar da página para iniciar uma caixa de texto, colar prints (Ctrl+V) ou usar a barra acima...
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
                    onKeyUp={() => {
                      saveSelection();
                      syncSelectionToolbar();
                    }}
                    onMouseUp={() => {
                      saveSelection();
                      syncSelectionToolbar();
                    }}
                    onBlur={(e) => {
                      saveSelection();
                      syncDomElementToState(e.currentTarget);
                    }}
                    onPaste={(e) => void handleEditorPaste(e)}
                    className={`nb-editor nb-flow-editor text-sm text-[#1E293B] dark:text-[#F1F5F9] leading-relaxed ${
                      hasMainContent
                        ? 'relative z-[1] mb-4'
                        : 'h-0 overflow-hidden opacity-0 pointer-events-none'
                    }`}
                  />

                  {/* Positioned OneNote-style Note Containers */}
                  {containers.map((box) => {
                    const isInteractingThis = containerInteraction?.containerId === box.id;
                    const renderX = isInteractingThis ? containerInteraction.x : box.x;
                    const renderY = isInteractingThis ? containerInteraction.y : box.y;
                    const renderWidth = isInteractingThis ? containerInteraction.width : box.width;
                    const isFocused = focusedContainerId === box.id;
                    const isActiveOrInteracting = isFocused || isInteractingThis;

                    return (
                      <div
                        key={box.id}
                        data-note-container-id={box.id}
                        onClick={(e) => e.stopPropagation()}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setNoteContextMenu({
                            x: e.clientX,
                            y: e.clientY,
                            containerId: box.id,
                          });
                          activeEditorTargetRef.current = { type: 'container', id: box.id };
                          setFocusedContainerId(box.id);
                        }}
                        className={`group/notebox absolute z-[2] rounded-[2px] border transition-colors ${
                          isActiveOrInteracting
                            ? 'z-[3] border-[#B8C0CC] dark:border-[#3B4B66] shadow-xs'
                            : 'border-transparent hover:border-[#CBD5E1] dark:hover:border-[#334155]'
                        }`}
                        style={{
                          left: `${renderX}px`,
                          top: `${renderY}px`,
                          width: `${renderWidth}px`,
                          backgroundColor: isActiveOrInteracting ? activePageSurfaceBg : undefined,
                        }}
                      >
                        {/* OneNote top grip bar: centered •••• drag handle & right-aligned ◄ ► width resizer */}
                        <div
                          onPointerDown={(e) => startContainerInteraction(e, box, 'drag')}
                          title="Arrastar caixa de anotação"
                          className={`relative h-[18px] flex items-center justify-center select-none cursor-grab active:cursor-grabbing border-b transition-opacity duration-100 ${
                            isActiveOrInteracting
                              ? 'opacity-100 pointer-events-auto bg-[#E4E6EA] border-[#D0D4DC] dark:bg-[#233046] dark:border-[#334155]'
                              : 'opacity-0 pointer-events-none group-hover/notebox:opacity-100 group-hover/notebox:pointer-events-auto group-hover/notebox:bg-[#E4E6EA] group-hover/notebox:border-[#D0D4DC] dark:group-hover/notebox:bg-[#233046] dark:group-hover/notebox:border-[#334155]'
                          }`}
                        >
                          <div className="flex items-center gap-[3px]" aria-hidden="true">
                            <span className="w-[3px] h-[3px] rounded-full bg-[#6B7280] dark:bg-[#94A3B8]" />
                            <span className="w-[3px] h-[3px] rounded-full bg-[#6B7280] dark:bg-[#94A3B8]" />
                            <span className="w-[3px] h-[3px] rounded-full bg-[#6B7280] dark:bg-[#94A3B8]" />
                            <span className="w-[3px] h-[3px] rounded-full bg-[#6B7280] dark:bg-[#94A3B8]" />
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
                            setFocusedContainerId(box.id);
                          }}
                          onInput={handleEditorInputOrClick}
                          onClick={(e) => {
                            e.stopPropagation();
                            activeEditorTargetRef.current = { type: 'container', id: box.id };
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
                          onKeyUp={() => {
                            saveSelection();
                            syncSelectionToolbar();
                          }}
                          onMouseUp={() => {
                            saveSelection();
                            syncSelectionToolbar();
                          }}
                          onBlur={(e) => handleContainerBlur(box.id, e)}
                          onPaste={(e) => void handleEditorPaste(e)}
                          className="nb-editor px-2.5 py-1.5 min-h-[30px] text-sm text-[#1E293B] dark:text-[#F1F5F9] leading-relaxed"
                        />
                      </div>
                    );
                  })}
                </div>
              );
            })()}

            {/* Checklist Section (Page Tasks) */}
            {shouldShowChecklist && (
              <div className="mt-2 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CheckSquare className="w-4 h-4 text-[#0F62FE]" />
                    <h3 className="text-xs font-bold uppercase tracking-wide text-[#003865]">
                      Checklist da Página
                    </h3>
                    {activePage.checklist.length > 0 && (
                      <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                        {checklistDoneCount}/{activePage.checklist.length} concluídas
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {checklistDoneCount > 0 && (
                      <button
                        type="button"
                        data-list-row-btn="true"
                        onClick={handleClearCompletedChecklist}
                        className="text-[11px] font-medium text-slate-500 hover:text-rose-600 !opacity-100"
                      >
                        Limpar concluídas
                      </button>
                    )}
                    {activePage.checklist.length === 0 && (
                      <button
                        type="button"
                        data-list-row-btn="true"
                        onClick={() => setIsChecklistOpen(false)}
                        className="text-[11px] text-slate-400 hover:text-slate-700 !opacity-100"
                      >
                        Ocultar
                      </button>
                    )}
                  </div>
                </div>

                {activePage.checklist.length > 0 && (
                  <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 transition-all"
                      style={{
                        width: `${Math.round(
                          (checklistDoneCount / activePage.checklist.length) * 100
                        )}%`,
                      }}
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  {activePage.checklist.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 bg-white border border-[#E0E4EC] rounded px-3 py-1.5"
                    >
                      <label className="flex items-center gap-2.5 flex-1 min-w-0 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={item.done}
                          onChange={() => handleToggleChecklistItem(item.id)}
                          className="w-4 h-4 accent-[#0F62FE] shrink-0"
                        />
                        <span
                          className={`text-xs truncate ${
                            item.done ? 'line-through text-slate-400' : 'text-[#1E293B]'
                          }`}
                        >
                          {item.text}
                        </span>
                      </label>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${
                            item.priority === 'alta'
                              ? 'bg-rose-100 text-rose-700'
                              : item.priority === 'media'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {item.priority}
                        </span>
                        <button
                          type="button"
                          data-list-row-btn="true"
                          onClick={() => handleDeleteChecklistItem(item.id)}
                          aria-label={`Remover tarefa ${item.text}`}
                          className="p-1 text-slate-400 hover:text-rose-600 !opacity-100"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <form onSubmit={handleAddChecklistItem} className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={newCheckText}
                    onChange={(e) => setNewCheckText(e.target.value)}
                    placeholder="Adicionar item ao checklist..."
                    className="flex-1 min-w-[200px] h-8 rounded border border-[#CBD5E1] bg-white px-3 text-xs text-[#1E293B] focus:border-[#0F62FE] focus:outline-none"
                  />
                  <select
                    aria-label="Prioridade da tarefa"
                    value={newCheckPriority}
                    onChange={(e) => setNewCheckPriority(e.target.value as ReminderPriority)}
                    className="h-8 rounded border border-[#CBD5E1] bg-white px-2 text-xs text-[#1E293B]"
                  >
                    <option value="alta">Alta</option>
                    <option value="media">Média</option>
                    <option value="baixa">Baixa</option>
                  </select>
                  <button
                    type="submit"
                    disabled={!newCheckText.trim()}
                    className="px-3 h-8 text-xs font-semibold text-white bg-[#0F62FE] hover:bg-[#0043CE] disabled:bg-slate-300 rounded"
                  >
                    Adicionar
                  </button>
                </form>
              </div>
            )}

            {/* Attachments Section */}
            {activePage.attachments.length > 0 && (
              <div className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] p-3.5 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#003865]">
                  <Paperclip className="w-3.5 h-3.5 text-[#0F62FE]" />
                  <span>Anexos da Página ({activePage.attachments.length})</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {activePage.attachments.map((att) => (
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
                      <a
                        href={att.dataUrl}
                        download={att.name}
                        title="Baixar arquivo"
                        className="p-1 text-slate-500 hover:text-[#0F62FE]"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </a>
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
            )}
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
            onClose={() => setReviewPanel(null)}
          />
        )}

        {/* Right Sidebar: Pages List (mirrors Microsoft OneNote right sidebar) */}
        <aside
          aria-label="Páginas da aba"
          style={{ '--nb-panel-w': `${pagesPanelWidth}px` } as React.CSSProperties}
          className="w-full lg:w-[var(--nb-panel-w)] shrink-0 flex flex-col bg-[#F8FAFC] dark:bg-[#111927] min-w-0 transition-[width] duration-150"
        >
          <div className="p-3 border-b border-[#E0E4EC] dark:border-[#233046] space-y-2">
            <button
              type="button"
              data-list-row-btn="true"
              onClick={handleAddPage}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#003865] dark:text-[#E2E8F0] bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#233046] hover:border-[#0F62FE] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] rounded transition-colors !opacity-100"
            >
              <Plus className="w-3.5 h-3.5 text-[#0F62FE]" />
              <span>Adicionar Página</span>
            </button>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 flex items-center justify-between px-0.5">
              <span className="inline-flex items-center gap-1 truncate">
                <FolderKanban className="w-3 h-3" />
                {activeTab.name}
              </span>
              <span className="tabular-nums">{sortedPages.length}</span>
            </p>
          </div>

          <div className="flex-1 overflow-y-auto max-h-[520px] divide-y divide-[#E0E4EC] dark:divide-[#233046]">
            {sortedPages.map((pg) => {
              const isActive = pg.id === activePage.id;
              const isRenaming = renamingPageId === pg.id;
              const isConfirmDel = confirmDeletePageId === pg.id;
              const doneTasks = pg.checklist.filter((c) => c.done).length;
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

              return (
                <div
                  key={pg.id}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    openPageMenuAt(pg.id, e.clientY, e.clientX);
                  }}
                  className={`group ${indentPaddingClass} py-2.5 transition-colors ${
                    isActive
                      ? 'bg-[#EFF5FF] dark:bg-[#1E2E4A] border-l-[3px]'
                      : 'hover:bg-white dark:hover:bg-[#161F30]'
                  } ${isCutPending ? 'opacity-60 border-dashed' : ''}`}
                  style={isActive ? { borderLeftColor: activeColor.bg } : undefined}
                >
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
                        className="flex-1 h-7 px-2 text-xs bg-white dark:bg-[#0D131D] border border-[#0F62FE] rounded focus:outline-none text-[#1E293B] dark:text-[#F1F5F9]"
                      />
                      <button
                        type="button"
                        data-list-row-btn="true"
                        onClick={() => commitRenamePage(pg.id)}
                        className="p-1 text-emerald-600 !opacity-100"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : isConfirmDel ? (
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-[11px] font-semibold text-rose-600">Excluir?</span>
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
                          className="px-2 py-0.5 text-[11px] text-slate-600 bg-white border border-[#CBD5E1] rounded !opacity-100"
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
                        onClick={() => handleSelectPage(activeTab.id, pg.id)}
                        onDoubleClick={() => {
                          setRenamingPageId(pg.id);
                          setPageNameDraft(pg.title);
                        }}
                        className="flex-1 text-left min-w-0 !opacity-100"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          {indentLevel > 0 && (
                            <span
                              aria-hidden="true"
                              className="w-1.5 h-3 border-l border-b border-slate-300 dark:border-slate-600 shrink-0 -mt-0.5"
                            />
                          )}
                          {viewPrefs.showUnreadHighlights && pg.isUnread && (
                            <span
                              title="Página não lida"
                              className="w-1.5 h-1.5 rounded-full bg-[#0F62FE] shrink-0"
                            />
                          )}
                          <p
                            className={`text-xs truncate ${
                              viewPrefs.showUnreadHighlights && pg.isUnread
                                ? 'font-bold text-[#0F62FE] dark:text-[#7CC4FF]'
                                : isActive
                                ? 'font-semibold text-[#003865] dark:text-white'
                                : 'font-medium text-[#1E293B] dark:text-[#CBD5E1]'
                            }`}
                          >
                            {pg.title || 'Página sem título'}
                          </p>
                        </div>
                        {(pg.checklist.length > 0 ||
                          hasLinkedReminder ||
                          pg.isPinned ||
                          (pg.versions?.length || 0) > 0 ||
                          viewPrefs.showAuthors) && (
                          <div className="flex flex-wrap items-center gap-2 mt-1 text-[10px] text-slate-400">
                            {pg.isPinned && <Pin className="w-2.5 h-2.5 text-[#0F62FE]" />}
                            {pg.checklist.length > 0 && (
                              <span className="inline-flex items-center gap-0.5 tabular-nums">
                                <CheckSquare className="w-2.5 h-2.5" />
                                {doneTasks}/{pg.checklist.length}
                              </span>
                            )}
                            {hasLinkedReminder && <Bell className="w-2.5 h-2.5 text-amber-500" />}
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

                      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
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
                          className="p-1 text-slate-400 hover:text-[#0F62FE] !opacity-100"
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
                          className="p-1 text-slate-400 hover:text-[#0F62FE] !opacity-100"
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
                            pg.isPinned ? 'text-[#0F62FE]' : 'text-slate-400 hover:text-[#0F62FE]'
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
                setRenamingTabId(targetTab.id);
                setTabNameDraft(targetTab.name);
              }}
              onOpenExportModal={() => setSectionDialog({ type: 'export', tabId: targetTab.id })}
              onDelete={() => handleDeleteTab(targetTab.id)}
              onOpenMoveOrCopyModal={() =>
                setSectionDialog({ type: 'moveCopy', tabId: targetTab.id })
              }
              onOpenMergeModal={() => {
                const firstOther = activeNotebook.tabs.find((t) => t.id !== targetTab.id);
                setMergeTargetTabId(firstOther?.id || '');
                setMergeRemoveSource(true);
                setSectionDialog({ type: 'merge', tabId: targetTab.id });
              }}
              onCopyLink={() => void handleCopyTabLink(targetTab)}
              onNewSection={handleAddTab}
              onOpenPasswordModal={() => {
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
              className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
            >
              <div className="bg-white border border-[#CBD5E1] rounded-lg shadow-xl w-full max-w-md p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-[#E0E4EC] pb-3">
                  <h3 className="text-sm font-bold text-[#003865]">
                    {sectionDialog.type === 'export' && `Exportar Seção: ${dlgTab.name}`}
                    {sectionDialog.type === 'moveCopy' && `Mover ou Copiar: ${dlgTab.name}`}
                    {sectionDialog.type === 'merge' && `Mesclar Seção: ${dlgTab.name}`}
                    {sectionDialog.type === 'password' && `Senha da Seção: ${dlgTab.name}`}
                  </h3>
                  <button
                    type="button"
                    data-list-row-btn="true"
                    onClick={() => setSectionDialog(null)}
                    className="p-1 text-slate-400 hover:text-slate-700 !opacity-100"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {sectionDialog.type === 'export' && (
                  <div className="space-y-3 text-xs">
                    <p className="text-slate-600">
                      Escolha o formato de exportação para todas as{' '}
                      <strong>{dlgTab.pages.length}</strong> página(s) desta seção:
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        data-list-row-btn="true"
                        onClick={() => handleExportTabHtml(dlgTab)}
                        className="p-3 text-left rounded border border-[#CBD5E1] hover:border-[#0F62FE] hover:bg-[#EFF5FF] space-y-1 !opacity-100"
                      >
                        <p className="font-bold text-[#003865]">Documento HTML (.html)</p>
                        <p className="text-[11px] text-slate-500">
                          Ideal para leitura, compartilhamento e impressão em PDF.
                        </p>
                      </button>
                      <button
                        type="button"
                        data-list-row-btn="true"
                        onClick={() => handleExportTabJson(dlgTab)}
                        className="p-3 text-left rounded border border-[#CBD5E1] hover:border-[#0F62FE] hover:bg-[#EFF5FF] space-y-1 !opacity-100"
                      >
                        <p className="font-bold text-[#003865]">Backup da Seção (.json)</p>
                        <p className="text-[11px] text-slate-500">
                          Preserva checklists, anexos e formatação completa.
                        </p>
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
                    <p className="text-slate-600">
                      {dlgTab.passwordHash
                        ? 'Esta seção já está protegida por senha. Você pode definir uma nova senha ou remover a proteção.'
                        : 'Defina uma senha para bloquear a leitura e edição desta seção até que ela seja desbloqueada.'}
                    </p>
                    <div className="space-y-2">
                      <input
                        type="password"
                        value={passwordDraft}
                        onChange={(e) => {
                          setPasswordDraft(e.target.value);
                          setPasswordError('');
                        }}
                        placeholder="Nova senha"
                        className="w-full h-9 rounded border border-[#CBD5E1] px-3 text-xs text-[#1E293B]"
                      />
                      <input
                        type="password"
                        value={passwordConfirmDraft}
                        onChange={(e) => {
                          setPasswordConfirmDraft(e.target.value);
                          setPasswordError('');
                        }}
                        placeholder="Confirmar nova senha"
                        className="w-full h-9 rounded border border-[#CBD5E1] px-3 text-xs text-[#1E293B]"
                      />
                      {passwordError && (
                        <p className="text-[11px] font-medium text-rose-600">{passwordError}</p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E0E4EC]">
                      {dlgTab.passwordHash ? (
                        <button
                          type="button"
                          onClick={() => handleRemoveSectionPassword(dlgTab.id)}
                          className="px-3 py-1.5 rounded text-rose-600 hover:bg-rose-50 font-semibold"
                        >
                          Remover Senha
                        </button>
                      ) : (
                        <span />
                      )}
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSectionDialog(null)}
                          className="px-3 py-1.5 rounded border border-[#CBD5E1] text-slate-600"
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
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#CBD5E1] rounded-lg shadow-xl w-full max-w-md p-5 space-y-4">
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
                <dt className="text-slate-400">Tarefas / Anexos</dt>
                <dd className="font-medium text-[#1E293B] mt-0.5 tabular-nums">
                  {checklistDoneCount}/{activePage.checklist.length} tarefas ·{' '}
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
      {noteContextMenu && (
        <NoteContainerContextMenu
          coords={noteContextMenu}
          authorDisplayName={activePage.lastEditedBy || authorDisplayName}
          authorEmail={userEmail}
          timestampLabel={formatPtBrCompactTimestamp(activePage.updatedAt || activePage.createdAt)}
          notebookTitle={activeNotebook?.title || ''}
          pageTitle={activePage?.title || ''}
          selectedText={window.getSelection()?.toString() || ''}
          onExecCommand={handleNoteExecCommand}
          onApplyStyleTag={handleApplyStyleTag}
          onApplyNoteTag={(tag) => handleApplyNoteTag(tag)}
          onRemoveNoteTag={() => handleRemoveNoteTag()}
          onOpenCustomizeTags={() => setIsCustomizeTagsOpen(true)}
          customTags={tagPrefs.customTags}
          personAName={tagPrefs.personAName}
          personBName={tagPrefs.personBName}
          onWrapOrInsertTask={handleWrapOrInsertTask}
          onDeleteSelectionOrContainer={() => handleDeleteSelectionOrContainer(noteContextMenu.containerId)}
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
          onCut={() => document.execCommand('cut')}
          onCopy={() => document.execCommand('copy')}
          onPaste={async () => {
            try {
              const text = await navigator.clipboard.readText();
              if (text) document.execCommand('insertText', false, text);
            } catch {
              // ignore
            }
          }}
          onLink={() => {
            const url = prompt('Digite a URL do link:');
            if (url) {
              document.execCommand('createLink', false, url);
            }
          }}
          onCopyParagraphLink={() => {
            if (activeNotebook && activeTab && activePage) {
              const link = `basisnote://book/${activeNotebook.id}/tab/${activeTab.id}/page/${activePage.id}/box/${noteContextMenu.containerId}`;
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
                setSelectedVersionId(targetPage.versions?.[0]?.id || null);
                setPageDialog({ type: 'versions', pageId: targetPage.id });
              }}
            />
          );
        })()}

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
                className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
              >
                <div className="bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#233046] rounded-lg shadow-xl w-full max-w-md p-5 space-y-4">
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
              className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
            >
              <div className="bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#233046] rounded-lg shadow-xl w-full max-w-2xl p-5 space-y-4">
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
                      onClick={() => handleSaveManualPageVersion(dlgPage.id)}
                      className="px-2.5 py-1 text-[11px] font-semibold text-white bg-[#0F62FE] hover:bg-[#0043CE] rounded !opacity-100"
                    >
                      Salvar Versão Agora
                    </button>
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
                      As versões são gravadas automaticamente ao alternar páginas editadas ou
                      clicando em &ldquo;Salvar Versão Agora&rdquo;.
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
                            <p className="text-[10px] text-slate-400 tabular-nums mt-0.5">
                              {ts.dateLabel} · {ts.timeLabel}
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
          onApplyStyleTag={handleApplyStyleTag}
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
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#233046] rounded-lg shadow-xl w-full max-w-md p-5 space-y-4">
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
    </div>
  );
};
