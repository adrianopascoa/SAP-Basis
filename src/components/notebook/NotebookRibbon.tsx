import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  BookOpen,
  CalendarClock,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ClipboardPaste,
  Clock,
  Cloud,
  CloudOff,
  Copy,
  Eraser,
  FileSpreadsheet,
  FileText,
  Highlighter,
  History,
  Image as ImageIcon,
  Indent,
  Info,
  Italic,
  Languages,
  Layers,
  LayoutPanelLeft,
  Link2,
  List,
  ListOrdered,
  Lock,
  Outdent,
  PaintBucket,
  PanelLeft,
  Paperclip,
  Pencil,
  Plus,
  Redo2,
  RefreshCw,
  RotateCcw,
  Ruler,
  Scissors,
  Search,
  SeparatorHorizontal,
  SpellCheck,
  StickyNote,
  Strikethrough,
  Table2,
  Trash2,
  Underline,
  Undo2,
  UserMinus,
  UserSearch,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { NotebookItem, RuleLinesStyle, TrashedNotebookItem } from '../../types/notebook';
import { getTrashDaysRemaining } from '../../utils/notebookStorage';
import {
  escapeHtmlText,
  NOTEBOOK_PAGE_TEMPLATES,
  type NotebookPageTemplate,
} from '../../utils/notebookEditor';
import { sanitizeHttpUrl } from '../../utils/storageValidation';
import {
  PAGE_COLOR_OPTIONS,
  RECENT_EDIT_OPTIONS,
  RULE_LINE_COLORS,
  SPELL_LANGUAGE_OPTIONS,
  ZOOM_PRESETS,
  type RecentEditRange,
  type SpellLanguage,
} from '../../utils/notebookReviewAndView';
import {
  NoteStyleButtonIcon,
  NoteStylesDropdown,
  type NoteStyleId,
} from './NoteStylesMenu';
import {
  FontColorDropdown,
  HighlightColorDropdown,
} from './NoteColorMenus';
import {
  NoteTagButtonIcon,
  NoteTagsDropdown,
  type CustomNotebookTag,
  type NotebookTagDefinition,
} from './NoteTagsMenu';
import {
  BulletLibraryDropdown,
  NumberingLibraryDropdown,
  WORD_FONT_FAMILIES,
  WORD_FONT_SIZES,
  type BulletStyleId,
  type NumberingStyleId,
} from './NoteListMenus';
import { SymbolPickerModal } from './SymbolPickerModal';
import {
  QUICK_INSERT_SYMBOLS,
  buildSymbolInsertHtml,
  loadRecentSymbols,
  recordRecentSymbol,
} from '../../utils/notebookSymbols';
import {
  BASISNOTE_CLOUD_SETUP_SQL,
  type CloudSyncDiagnostics,
  type CloudSyncStatus,
} from '../../utils/notebookCloudSync';
import { copyTextToClipboard } from '../../utils/clipboard';
import type { FormatPainterMode } from '../../utils/formatPainter';
import { FormatPainterIcon } from './FormatPainterIcon';
import { useMenuViewportClamp, useSubmenuSide } from './useMenuViewportClamp';

export type RibbonSection =
  | 'arquivo'
  | 'inicio'
  | 'inserir'
  | 'historico'
  | 'revisao'
  | 'exibir';

const RIBBON_FLAT_BTN =
  'inline-flex items-center gap-1.5 px-2 py-1 text-xs font-medium text-[#1E293B] dark:text-[#E2E8F0] hover:bg-[#E2E8F0] dark:hover:bg-white/15 rounded transition-colors cursor-pointer whitespace-nowrap shrink-0';
const RIBBON_FLAT_BTN_ACTIVE =
  'inline-flex items-center gap-1.5 px-2 py-1 text-xs font-semibold text-[#003865] dark:text-[#7CC4FF] bg-[#DCE9FF] dark:bg-[#1E2E4A] rounded transition-colors cursor-pointer whitespace-nowrap shrink-0';

interface RibbonPopoverPortalProps {
  children: React.ReactNode;
}

/**
 * Anchors floating ribbon menus and tooltips in a fixed document.body portal
 * matching the trigger element's screen rect so Row 2 horizontal scrolling never clips them.
 */
const RibbonPopoverPortal: React.FC<RibbonPopoverPortalProps> = ({ children }) => {
  const probeRef = useRef<HTMLSpanElement>(null);
  const [anchorRect, setAnchorRect] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
  } | null>(null);

  useLayoutEffect(() => {
    const update = () => {
      const parent = probeRef.current?.parentElement;
      if (!parent) return;
      const r = parent.getBoundingClientRect();
      setAnchorRect((prev) => {
        if (
          prev &&
          Math.abs(prev.top - r.top) < 0.5 &&
          Math.abs(prev.left - r.left) < 0.5 &&
          Math.abs(prev.width - r.width) < 0.5 &&
          Math.abs(prev.height - r.height) < 0.5
        ) {
          return prev;
        }
        return { top: r.top, left: r.left, width: r.width, height: r.height };
      });
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, []);

  return (
    <>
      <span ref={probeRef} className="hidden" aria-hidden="true" />
      {anchorRect &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            data-ribbon-popover="true"
            style={{
              position: 'fixed',
              top: anchorRect.top,
              left: anchorRect.left,
              width: anchorRect.width,
              height: anchorRect.height,
            }}
            className="z-[9999] pointer-events-none"
          >
            {children}
          </div>,
          document.body
        )}
    </>
  );
};

interface RibbonFloatingBoxProps {
  role?: 'menu' | 'tooltip';
  ariaLabel?: string;
  className: string;
  allowFlipVertical?: boolean;
  constrainHeight?: boolean;
  children: React.ReactNode;
}

const RibbonFloatingBox: React.FC<RibbonFloatingBoxProps> = ({
  role = 'menu',
  ariaLabel,
  className,
  allowFlipVertical = true,
  constrainHeight = true,
  children,
}) => {
  const { menuRef, shiftX, openUp, maxHeight } = useMenuViewportClamp([], {
    allowFlipVertical,
  });

  return (
    <div
      ref={menuRef}
      role={role}
      aria-label={ariaLabel}
      style={{
        transform: shiftX !== 0 ? `translateX(${Math.round(shiftX)}px)` : undefined,
        maxHeight: constrainHeight && maxHeight ? `${Math.round(maxHeight)}px` : undefined,
      }}
      className={`absolute left-0 ${
        openUp ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
      } z-[9999] max-w-[calc(100vw-16px)] ${
        constrainHeight && maxHeight ? 'overflow-y-auto overflow-x-hidden' : ''
      } ${className}`}
    >
      {children}
    </div>
  );
};

interface RibbonFloatingFormProps {
  ariaLabel?: string;
  onSubmit: (e: React.FormEvent) => void;
  className: string;
  children: React.ReactNode;
}

const RibbonFloatingForm: React.FC<RibbonFloatingFormProps> = ({
  ariaLabel,
  onSubmit,
  className,
  children,
}) => {
  const { menuRef, shiftX, openUp, maxHeight } = useMenuViewportClamp<HTMLFormElement>([]);

  return (
    <form
      ref={menuRef}
      role="dialog"
      aria-label={ariaLabel}
      onSubmit={onSubmit}
      style={{
        transform: shiftX !== 0 ? `translateX(${Math.round(shiftX)}px)` : undefined,
        maxHeight: maxHeight ? `${Math.round(maxHeight)}px` : undefined,
      }}
      className={`absolute left-0 ${
        openUp ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
      } z-[9999] max-w-[calc(100vw-16px)] ${
        maxHeight ? 'overflow-y-auto overflow-x-hidden' : ''
      } ${className}`}
    >
      {children}
    </form>
  );
};

interface NotebookRibbonProps {
  notebookTitle: string;
  notebooks: NotebookItem[];
  activeNotebookId: string;
  trashedNotebooks: TrashedNotebookItem[];
  onSelectNotebook: (notebookId: string) => void;
  onCreateNotebook: (title: string) => void;
  onRenameNotebook: (notebookId: string, nextTitle: string) => void;
  onDeleteNotebook: (notebookId: string) => void;
  onRestoreNotebook: (notebookId: string) => void;
  onPermanentDeleteNotebook: (notebookId: string) => void;
  hasActiveNotebook: boolean;
  activeRibbon: RibbonSection;
  onSelectRibbon: (section: RibbonSection) => void;
  saveStatus: 'saved' | 'saving';
  cloudStatus?: CloudSyncStatus;
  cloudError?: CloudSyncDiagnostics | null;
  lastCloudSyncedAt?: string | null;
  onRetryCloudSync?: () => void;
  onExecCommand: (command: string, value?: string) => void;
  onCutSelection?: () => void;
  onCopySelection?: () => void;
  onPasteSelection?: () => void;
  formatPainterMode?: FormatPainterMode;
  onActivateFormatPainter?: (locked: boolean) => void;
  onApplyBulletStyle?: (styleId: BulletStyleId) => void;
  onApplyNumberingStyle?: (styleId: NumberingStyleId, startAt?: number) => void;
  onInsertHtml: (html: string) => void;
  onApplyStyleTag: (styleType: NoteStyleId) => void;
  onInsertInlineTask: () => void;
  onApplyNoteTag: (tag: NotebookTagDefinition | CustomNotebookTag) => void;
  onRemoveNoteTag: () => void;
  onOpenCustomizeTags: () => void;
  customTags?: CustomNotebookTag[];
  personAName?: string;
  personBName?: string;
  onAttachFile: (file: File) => void;
  onInsertFilePrintout: (file: File) => void;
  onImportSpreadsheet: (file: File) => void;
  onInsertImageFile: (file: File) => void;
  onInsertImageUrl: (url: string) => void;
  onApplyPageTemplate: (tpl: NotebookPageTemplate) => void;
  onToggleGlobalSearch: () => void;
  onCopyPageText: () => void;
  onShowPageDetails: () => void;
  // Histórico props
  activePageVersionCount: number;
  sectionVersionCount: number;
  notebookVersionCount: number;
  activePageIsUnread: boolean;
  unreadCount: number;
  trashedPageCount: number;
  historyDisabled: boolean;
  showAuthors: boolean;
  showUnreadHighlights: boolean;
  onOpenPageVersions: () => void;
  onPreparePageVersionsMenu?: () => void;
  onClearSectionVersions: () => void;
  onClearNotebookVersions: () => void;
  onOpenNotebookTrash: () => void;
  onEmptyNotebookTrash: () => void;
  onToggleHistoryDisabled: () => void;
  onOpenRecentEdits: (range: RecentEditRange) => void;
  onOpenFindByAuthor: () => void;
  onToggleShowAuthors: () => void;
  onToggleActivePageUnread: () => void;
  onMarkNotebookAsRead: () => void;
  onToggleShowUnreadHighlights: () => void;
  onGoToNextUnread: () => void;
  // Revisão props
  spellLanguage: SpellLanguage;
  onOpenReviewPanel: (
    mode: 'spell' | 'thesaurus' | 'accessibility' | 'translate' | 'linked',
    translateScope?: 'selection' | 'page'
  ) => void;
  onChangeSpellLanguage: (lang: SpellLanguage) => void;
  onOpenSectionPasswordModal: () => void;
  isSectionProtected: boolean;
  // Exibir props
  isDockedMode: boolean;
  isFullPageMode: boolean;
  tabsLayout: 'horizontal' | 'vertical';
  isLiveCaptionsOpen: boolean;
  zoomPercent: number;
  zoomPageWidth: boolean;
  activeRuleLines: RuleLinesStyle;
  activeRuleLineColor: string;
  alwaysCreateRuleLines: boolean;
  activePageColor: string;
  activePageHideTitle: boolean;
  keepAlwaysVisible: boolean;
  onToggleDockedMode: () => void;
  onToggleFullPageMode: () => void;
  onChangeTabsLayout: (layout: 'horizontal' | 'vertical') => void;
  onOpenImmersiveReader: () => void;
  onToggleLiveCaptions: () => void;
  onSetZoomPercent: (pct: number) => void;
  onSetZoomPageWidth: () => void;
  onSetRuleLines: (style: RuleLinesStyle) => void;
  onSetRuleLineColor: (colorId: string) => void;
  onToggleAlwaysCreateRuleLines: () => void;
  onSetPageColor: (colorId: string) => void;
  onToggleHidePageTitle: () => void;
  onResetNormalView: () => void;
  onOpenPaperSizeModal: () => void;
  onOpenNewDockedWindow: () => void;
  onOpenNewBrowserWindow: () => void;
  onOpenQuickStickyNote: () => void;
  onToggleKeepAlwaysVisible: () => void;
}

export const NotebookRibbon = React.memo<NotebookRibbonProps>(({
  notebookTitle,
  notebooks,
  activeNotebookId,
  trashedNotebooks,
  onSelectNotebook,
  onCreateNotebook,
  onRenameNotebook,
  onDeleteNotebook,
  onRestoreNotebook,
  onPermanentDeleteNotebook,
  hasActiveNotebook,
  activeRibbon,
  onSelectRibbon,
  saveStatus,
  cloudStatus,
  cloudError,
  lastCloudSyncedAt,
  onRetryCloudSync,
  onExecCommand,
  onCutSelection,
  onCopySelection,
  onPasteSelection,
  formatPainterMode = 'off',
  onActivateFormatPainter,
  onApplyBulletStyle,
  onApplyNumberingStyle,
  onInsertHtml,
  onApplyStyleTag,
  onInsertInlineTask,
  onApplyNoteTag,
  onRemoveNoteTag,
  onOpenCustomizeTags,
  customTags,
  personAName,
  personBName,
  onAttachFile,
  onInsertFilePrintout,
  onImportSpreadsheet,
  onInsertImageFile,
  onInsertImageUrl,
  onApplyPageTemplate,
  onToggleGlobalSearch,
  onCopyPageText,
  onShowPageDetails,
  activePageVersionCount,
  sectionVersionCount,
  notebookVersionCount,
  activePageIsUnread,
  unreadCount,
  trashedPageCount,
  historyDisabled,
  showAuthors,
  showUnreadHighlights,
  onOpenPageVersions,
  onPreparePageVersionsMenu,
  onClearSectionVersions,
  onClearNotebookVersions,
  onOpenNotebookTrash,
  onEmptyNotebookTrash,
  onToggleHistoryDisabled,
  onOpenRecentEdits,
  onOpenFindByAuthor,
  onToggleShowAuthors,
  onToggleActivePageUnread,
  onMarkNotebookAsRead,
  onToggleShowUnreadHighlights,
  onGoToNextUnread,
  spellLanguage,
  onOpenReviewPanel,
  onChangeSpellLanguage,
  onOpenSectionPasswordModal,
  isSectionProtected,
  isDockedMode,
  isFullPageMode,
  tabsLayout,
  isLiveCaptionsOpen,
  zoomPercent,
  zoomPageWidth,
  activeRuleLines,
  activeRuleLineColor,
  alwaysCreateRuleLines,
  activePageColor,
  activePageHideTitle,
  keepAlwaysVisible,
  onToggleDockedMode,
  onToggleFullPageMode,
  onChangeTabsLayout,
  onOpenImmersiveReader,
  onToggleLiveCaptions,
  onSetZoomPercent,
  onSetZoomPageWidth,
  onSetRuleLines,
  onSetRuleLineColor,
  onToggleAlwaysCreateRuleLines,
  onSetPageColor,
  onToggleHidePageTitle,
  onResetNormalView,
  onOpenPaperSizeModal,
  onOpenNewDockedWindow,
  onOpenNewBrowserWindow,
  onOpenQuickStickyNote,
  onToggleKeepAlwaysVisible,
}) => {
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(notebookTitle);
  const [notebookMenuAnchor, setNotebookMenuAnchor] = useState<{ top: number; left: number } | null>(
    null
  );
  const [newNotebookTitle, setNewNotebookTitle] = useState('');
  const [renamingNotebookId, setRenamingNotebookId] = useState<string | null>(null);
  const [renameNotebookDraft, setRenameNotebookDraft] = useState('');
  const [confirmDeleteNotebookId, setConfirmDeleteNotebookId] = useState<string | null>(null);
  const [showTrashSection, setShowTrashSection] = useState(false);
  const [openMenu, setOpenMenu] = useState<
    | null
    | 'textColor'
    | 'highlight'
    | 'bullets'
    | 'numbering'
    | 'styles'
    | 'tags'
    | 'table'
    | 'image'
    | 'templates'
    | 'link'
    | 'datetime'
    | 'symbol'
    | 'histVersions'
    | 'histTrash'
    | 'histRecent'
    | 'histUnread'
    | 'revTranslate'
    | 'revLanguage'
    | 'viewLayout'
    | 'viewRuleLines'
    | 'viewPageColor'
    | 'cloudStatus'
  >(null);
  const [copiedCloudSql, setCopiedCloudSql] = useState(false);
  const [showRuleColorSubmenu, setShowRuleColorSubmenu] = useState(false);
  const { anchorRef: ruleColorSubmenuAnchorRef, side: ruleColorSubmenuSide } = useSubmenuSide(
    showRuleColorSubmenu,
    198
  );

  const [hoverTable, setHoverTable] = useState<{ r: number; c: number }>({ r: 3, c: 3 });
  const [lastTextColor, setLastTextColor] = useState('#FFFF00');
  const [lastHighlightColor, setLastHighlightColor] = useState('#FFFF00');
  const [activeBulletStyle, setActiveBulletStyle] = useState<BulletStyleId>('disc-md');
  const [activeNumberingStyle, setActiveNumberingStyle] = useState<NumberingStyleId>('decimal-dot');
  const [linkText, setLinkText] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [isSymbolModalOpen, setIsSymbolModalOpen] = useState(false);
  const [recentSymbols, setRecentSymbols] = useState<string[]>(() => loadRecentSymbols());
  const [showPrintoutTip, setShowPrintoutTip] = useState(false);
  const [showFormatPainterTip, setShowFormatPainterTip] = useState(false);

  const ribbonRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const tabBtnRefs = useRef<Partial<Record<RibbonSection, HTMLButtonElement | null>>>({});
  const prevRibbonRef = useRef<RibbonSection>(activeRibbon);
  const [isRibbonExpanded, setIsRibbonExpanded] = useState(false);
  const [ribbonDirection, setRibbonDirection] = useState<'none' | 'forward' | 'backward'>('none');
  const [navIndicator, setNavIndicator] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });
  const notebookBtnRef = useRef<HTMLButtonElement>(null);
  const notebookPortalRef = useRef<HTMLDivElement>(null);
  const attachInputRef = useRef<HTMLInputElement>(null);
  const printoutInputRef = useRef<HTMLInputElement>(null);
  const spreadsheetInputRef = useRef<HTMLInputElement>(null);
  const imageFileInputRef = useRef<HTMLInputElement>(null);

  const isRow2Visible = isRibbonExpanded && activeRibbon !== 'arquivo';
  const showActiveTabHighlight = activeRibbon === 'arquivo' || isRibbonExpanded;

  if (prevRibbonRef.current !== activeRibbon) {
    const order: RibbonSection[] = [
      'arquivo',
      'inicio',
      'inserir',
      'historico',
      'revisao',
      'exibir',
    ];
    const prevIdx = order.indexOf(prevRibbonRef.current);
    const nextIdx = order.indexOf(activeRibbon);
    prevRibbonRef.current = activeRibbon;
    const nextDir = !isRibbonExpanded
      ? 'none'
      : nextIdx > prevIdx
        ? 'forward'
        : nextIdx < prevIdx
          ? 'backward'
          : 'none';
    if (nextDir !== ribbonDirection) {
      setRibbonDirection(nextDir);
    }
  }

  useLayoutEffect(() => {
    const updateIndicator = () => {
      const navEl = navRef.current;
      const btnEl = tabBtnRefs.current[activeRibbon];
      if (!navEl || !btnEl) return;
      setNavIndicator({
        left: btnEl.offsetLeft + 6,
        width: Math.max(16, btnEl.offsetWidth - 12),
        ready: true,
      });
    };
    updateIndicator();

    const navEl = navRef.current;
    if (!navEl || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(updateIndicator);
    ro.observe(navEl);
    const activeBtn = tabBtnRefs.current[activeRibbon];
    if (activeBtn) ro.observe(activeBtn);
    return () => ro.disconnect();
  }, [activeRibbon, isRibbonExpanded]);

  useEffect(() => {
    setTitleDraft(notebookTitle);
  }, [notebookTitle]);

  useEffect(() => {
    if (!openMenu && !notebookMenuAnchor && !isRibbonExpanded) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const inRibbon = ribbonRef.current?.contains(target);
      const inRibbonPopover = Boolean(
        target instanceof Element && target.closest('[data-ribbon-popover="true"]')
      );
      const inNbPortal = notebookPortalRef.current?.contains(target);
      if (!inRibbon && !inRibbonPopover && !inNbPortal) {
        setOpenMenu(null);
        setNotebookMenuAnchor(null);
        setConfirmDeleteNotebookId(null);
        setRenamingNotebookId(null);
        if (!isSymbolModalOpen) {
          setIsRibbonExpanded(false);
          setRibbonDirection('none');
        }
      } else if (openMenu && !inRibbon && !inRibbonPopover) {
        setOpenMenu(null);
      } else if (notebookMenuAnchor && !inNbPortal && !notebookBtnRef.current?.contains(target)) {
        setNotebookMenuAnchor(null);
        setConfirmDeleteNotebookId(null);
        setRenamingNotebookId(null);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (openMenu || notebookMenuAnchor) {
          setOpenMenu(null);
          setNotebookMenuAnchor(null);
          setConfirmDeleteNotebookId(null);
          setRenamingNotebookId(null);
        } else if (isRibbonExpanded && !isSymbolModalOpen) {
          setIsRibbonExpanded(false);
          setRibbonDirection('none');
        }
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [notebookMenuAnchor, openMenu, isRibbonExpanded, isSymbolModalOpen]);

  const commitNotebookTitle = () => {
    setEditingTitle(false);
    const trimmed = titleDraft.trim();
    if (trimmed && trimmed !== notebookTitle && activeNotebookId) {
      onRenameNotebook(activeNotebookId, trimmed);
    } else {
      setTitleDraft(notebookTitle);
    }
  };

  const toggleNotebookMenu = () => {
    if (notebookMenuAnchor) {
      setNotebookMenuAnchor(null);
      setConfirmDeleteNotebookId(null);
      setRenamingNotebookId(null);
      return;
    }
    const rect = notebookBtnRef.current?.getBoundingClientRect();
    if (!rect) return;
    const maxLeft = Math.max(8, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 348);
    setNotebookMenuAnchor({
      top: rect.bottom + 6,
      left: Math.min(rect.left, maxLeft),
    });
    setConfirmDeleteNotebookId(null);
    setRenamingNotebookId(null);
  };

  const handleCreateNotebookSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newNotebookTitle.trim();
    if (!clean) return;
    onCreateNotebook(clean);
    setNewNotebookTitle('');
    setNotebookMenuAnchor(null);
  };

  const commitRenameNotebookItem = (id: string) => {
    const clean = renameNotebookDraft.trim();
    setRenamingNotebookId(null);
    if (clean) {
      onRenameNotebook(id, clean);
    }
  };

  const keepFocus = (e: React.MouseEvent) => {
    e.preventDefault();
  };

  const insertFormattedDateTime = (mode: 'date' | 'time' | 'both') => {
    const now = new Date();
    const dateStr = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' }).format(now);
    const timeStr = new Intl.DateTimeFormat('pt-BR', { timeStyle: 'short' }).format(now);
    const value = mode === 'date' ? dateStr : mode === 'time' ? timeStr : `${dateStr} ${timeStr}`;
    onInsertHtml(`<span>${value} </span>`);
    setOpenMenu(null);
  };

  const handleInsertSymbolGlyph = (symbol: string, fontFamily = '(texto normal)') => {
    onInsertHtml(buildSymbolInsertHtml(symbol, fontFamily));
    setRecentSymbols((prev) => recordRecentSymbol(symbol, prev));
    setOpenMenu(null);
  };

  const handleInsertLinkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const safeUrl = sanitizeHttpUrl(linkUrl);
    if (!safeUrl) return;
    const label = escapeHtmlText(linkText.trim() || safeUrl);
    const safeHref = escapeHtmlText(safeUrl);
    onInsertHtml(`<a href="${safeHref}" target="_blank" rel="noopener noreferrer">${label}</a> `);
    setLinkText('');
    setLinkUrl('');
    setOpenMenu(null);
  };

  const handleInsertImageUrlSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const safeUrl = sanitizeHttpUrl(imageUrlInput);
    if (!safeUrl || !safeUrl.startsWith('https://')) return;
    onInsertImageUrl(safeUrl);
    setImageUrlInput('');
    setOpenMenu(null);
  };

  return (
    <div
      ref={ribbonRef}
      className={`relative z-30 border-b border-[#E0E4EC] dark:border-[#233046] bg-[#F8FAFC] dark:bg-[#0F172A] select-none ${
        isFullPageMode ? '' : 'rounded-t-[7px]'
      }`}
    >
      {/* Hidden file inputs */}
      <input
        ref={attachInputRef}
        type="file"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onAttachFile(f);
          e.target.value = '';
        }}
      />
      <input
        ref={printoutInputRef}
        type="file"
        accept=".pdf,.txt,.csv,.md,.json,.xml,.log,.sql,.xlsx,.xls,.doc,.docx,image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onInsertFilePrintout(f);
          e.target.value = '';
        }}
      />
      <input
        ref={spreadsheetInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onImportSpreadsheet(f);
          e.target.value = '';
        }}
      />
      <input
        ref={imageFileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onInsertImageFile(f);
          e.target.value = '';
        }}
      />

      {/* Row 1: Clean responsive bar — notebook selector + scrollable tabs + always-visible sync status & search */}
      <div
        className={`px-3 sm:px-4 xl:h-12 flex flex-wrap xl:flex-nowrap items-center justify-between gap-x-2 sm:gap-x-3 bg-white dark:bg-[#161F30] relative z-20 ${
          isFullPageMode ? '' : 'rounded-t-[7px]'
        }`}
      >
        {/* Left group: Notebook Switcher + Nav (tabs wrap to scrollable row 2 below xl, inline on xl+) */}
        <div className="contents xl:flex xl:items-center xl:gap-2 xl:min-w-0 xl:flex-1">
          {/* Notebook name & selector */}
          <div className="order-1 flex items-center gap-1.5 sm:gap-2 min-w-0 max-w-[68vw] sm:max-w-none xl:shrink-0 py-2 xl:py-0">
            <span
              aria-hidden="true"
              className="w-6 h-6 inline-flex items-center justify-center shrink-0"
            >
              <svg
                viewBox="0 0 24 24"
                className="w-5 h-5 text-[#00A4EF]"
                fill="currentColor"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  fillRule="evenodd"
                  clipRule="evenodd"
                  d="M5.2 2.5C3.98497 2.5 3 3.48497 3 4.7V19.3C3 20.515 3.98497 21.5 5.2 21.5H14.8C16.015 21.5 17 20.515 17 19.3V4.7C17 3.48497 16.015 2.5 14.8 2.5H5.2ZM7.2 6.4C6.64772 6.4 6.2 6.84772 6.2 7.4V8.4C6.2 8.95228 6.64772 9.4 7.2 9.4H12.8C13.3523 9.4 13.8 8.95228 13.8 8.4V7.4C13.8 6.84772 13.3523 6.4 12.8 6.4H7.2Z"
                />
                <rect x="18" y="4.8" width="2.8" height="3.8" rx="0.8" />
                <rect x="18" y="10.1" width="2.8" height="3.8" rx="0.8" />
                <rect x="18" y="15.4" width="2.8" height="3.8" rx="0.8" />
              </svg>
            </span>
            {editingTitle && hasActiveNotebook ? (
              <input
                type="text"
                autoFocus
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={commitNotebookTitle}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitNotebookTitle();
                  if (e.key === 'Escape') {
                    setTitleDraft(notebookTitle);
                    setEditingTitle(false);
                  }
                }}
                aria-label="Nome do caderno"
                className="h-7 w-full max-w-[180px] sm:max-w-[240px] min-w-0 px-2 text-xs sm:text-sm font-bold text-[#003865] dark:text-[#7CC4FF] bg-white dark:bg-[#111927] border border-[#0F62FE] rounded focus:outline-none"
              />
            ) : (
              <button
                ref={notebookBtnRef}
                type="button"
                data-list-row-btn="true"
                aria-haspopup="menu"
                aria-expanded={Boolean(notebookMenuAnchor)}
                onClick={toggleNotebookMenu}
                onDoubleClick={() => {
                  if (hasActiveNotebook) {
                    setNotebookMenuAnchor(null);
                    setEditingTitle(true);
                  }
                }}
                title="Gerenciar cadernos (trocar, criar, excluir ou recuperar)"
                className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-[#003865] dark:text-[#7CC4FF] hover:text-[#0F62FE] hover:opacity-70 active:opacity-50 transition-opacity whitespace-nowrap min-w-0 max-w-full sm:max-w-[260px] xl:max-w-[210px] 2xl:max-w-[260px] cursor-pointer"
              >
                <span className="truncate">{hasActiveNotebook ? notebookTitle : 'Sem caderno ativo'}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                    notebookMenuAnchor ? 'rotate-180' : ''
                  }`}
                />
              </button>
            )}
            <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 shrink-0 hidden xl:block ml-1" />
          </div>

          {/* Ribbon section navigation tabs: smooth horizontal scrollable row below xl, inline on xl+ */}
          <nav
            ref={navRef}
            aria-label="Faixa de opções do Bloco de Notas"
            className="nb-scroll order-3 xl:order-2 relative w-full xl:w-auto xl:flex-1 flex items-center gap-0.5 overflow-x-auto scroll-smooth min-w-0 border-t border-slate-100 dark:border-[#233046] xl:border-t-0 py-1.5 xl:py-1"
          >
            {navIndicator.ready && showActiveTabHighlight && (
              <span
                aria-hidden="true"
                style={{
                  transform: `translateX(${navIndicator.left}px)`,
                  width: `${navIndicator.width}px`,
                }}
                className="pointer-events-none absolute left-0 bottom-0.5 h-[2px] rounded-full bg-[#0F62FE] dark:bg-[#38BDF8] transition-[transform,width,opacity] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]"
              />
            )}
            {(
              [
                { id: 'arquivo', label: 'Arquivo' },
                { id: 'inicio', label: 'Página Inicial' },
                { id: 'inserir', label: 'Inserir' },
                { id: 'historico', label: 'Versões' },
                { id: 'revisao', label: 'Revisão' },
                { id: 'exibir', label: 'Exibir' },
              ] as const
            ).map((tab) => {
              const isActive = showActiveTabHighlight && activeRibbon === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabBtnRefs.current[tab.id] = el;
                  }}
                  type="button"
                  data-list-row-btn="true"
                  aria-current={isActive ? 'page' : undefined}
                  aria-expanded={
                    tab.id === 'arquivo'
                      ? activeRibbon === 'arquivo'
                      : isRibbonExpanded && activeRibbon === tab.id
                  }
                  onMouseDown={keepFocus}
                  onClick={() => {
                    setOpenMenu(null);
                    setNotebookMenuAnchor(null);
                    if (tab.id === 'arquivo') {
                      setIsRibbonExpanded(false);
                      setRibbonDirection('none');
                      onSelectRibbon('arquivo');
                      return;
                    }
                    if (isRibbonExpanded && activeRibbon === tab.id) {
                      setIsRibbonExpanded(false);
                      setRibbonDirection('none');
                      return;
                    }
                    onSelectRibbon(tab.id);
                    setIsRibbonExpanded(true);
                  }}
                  className={`relative px-2.5 xl:px-2 2xl:px-2.5 py-1 text-xs font-semibold rounded transition-[color,background-color] duration-200 ease-out whitespace-nowrap shrink-0 inline-flex items-center gap-1 !opacity-100 cursor-pointer ${
                    isActive
                      ? 'bg-[#EFF5FF] dark:bg-[#1C273A] text-[#003865] dark:text-[#7CC4FF] font-bold'
                      : 'text-slate-600 dark:text-slate-400 hover:text-[#003865] dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-white/10'
                  }`}
                >
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Right: utilities (always-visible cloud sync status + Search) */}
        <div className="order-2 xl:order-3 flex items-center justify-end gap-1.5 sm:gap-2 shrink-0 py-2 xl:py-0">
          {(() => {
            const isSyncing = saveStatus === 'saving' || cloudStatus === 'syncing';
            const isIssue =
              cloudStatus === 'offline' ||
              cloudStatus === 'error' ||
              cloudStatus === 'table_missing';
            const statusLabel = isSyncing
              ? 'Sincronizando...'
              : cloudStatus === 'cloud'
                ? 'Salvo na nuvem'
                : cloudStatus === 'offline'
                  ? 'Salvo localmente (offline)'
                  : cloudStatus === 'error'
                    ? 'Falha na nuvem (salvo local)'
                    : cloudStatus === 'table_missing'
                      ? 'Nuvem não configurada'
                      : 'Salvo localmente';

            const showSqlHelper =
              cloudStatus === 'table_missing' ||
              cloudError?.kind === 'table_missing' ||
              cloudError?.kind === 'permission' ||
              cloudError?.kind === 'schema';

            const formattedLastSync = lastCloudSyncedAt
              ? (() => {
                  const d = new Date(lastCloudSyncedAt);
                  return Number.isNaN(d.getTime())
                    ? null
                    : d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
                })()
              : null;

            return (
              <div className="relative inline-flex items-center">
                <button
                  type="button"
                  data-list-row-btn="true"
                  aria-label={statusLabel}
                  onClick={() => {
                    setCopiedCloudSql(false);
                    setOpenMenu((prev) => (prev === 'cloudStatus' ? null : 'cloudStatus'));
                  }}
                  title={
                    cloudError?.message ||
                    (cloudStatus === 'cloud'
                      ? 'Sincronizado com a nuvem (clique para detalhes)'
                      : statusLabel)
                  }
                  className={`inline-flex items-center gap-1 px-1.5 sm:px-2 py-1 rounded-md text-[11px] font-medium tabular-nums whitespace-nowrap transition-colors cursor-pointer ${
                    isSyncing
                      ? 'text-[#0F62FE] dark:text-[#7CC4FF] bg-[#EFF5FF] dark:bg-[#0F62FE]/15 border border-[#0F62FE]/25'
                      : cloudStatus === 'error' || cloudStatus === 'table_missing'
                        ? 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 hover:bg-amber-100 dark:hover:bg-amber-900/50'
                        : cloudStatus === 'offline'
                          ? 'text-amber-700 dark:text-amber-300 bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 hover:bg-amber-100/80'
                          : cloudStatus === 'cloud'
                            ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-50/80 dark:bg-emerald-950/35 border border-emerald-200/80 dark:border-emerald-700/50 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/40'
                            : 'text-slate-500 dark:text-slate-400 bg-slate-100/80 dark:bg-[#1E293B]/70 border border-slate-200 dark:border-[#334155] hover:bg-slate-200/60 dark:hover:bg-[#1E293B]'
                  }`}
                >
                  {isSyncing ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                  ) : cloudStatus === 'cloud' ? (
                    <Cloud className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : cloudStatus === 'offline' ? (
                    <CloudOff className="w-3.5 h-3.5 shrink-0" />
                  ) : isIssue ? (
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <Cloud className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  )}
                  <span className="hidden sm:inline truncate max-w-[175px]">{statusLabel}</span>
                </button>

                {openMenu === 'cloudStatus' && (
                  <div
                    role="dialog"
                    aria-label="Status da sincronização na nuvem"
                    className="absolute right-0 top-full mt-1.5 z-[90] w-[340px] max-w-[calc(100vw-68px)] sm:max-w-[calc(100vw-24px)] whitespace-normal select-text rounded-lg border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#111927] shadow-xl p-3 text-left space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#003865] dark:text-slate-100 break-words">
                          {isSyncing
                            ? 'Sincronizando com a nuvem...'
                            : cloudStatus === 'cloud'
                              ? 'Sincronizado na nuvem'
                              : cloudStatus === 'offline'
                                ? 'Sem conexão com a nuvem'
                                : cloudStatus === 'table_missing'
                                  ? 'Tabela na nuvem não encontrada'
                                  : cloudStatus === 'error'
                                    ? 'Não foi possível sincronizar na nuvem'
                                    : 'Armazenamento local'}
                        </p>
                        {formattedLastSync && cloudStatus === 'cloud' && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Última sincronização às {formattedLastSync}
                          </p>
                        )}
                      </div>
                    </div>

                    {cloudError ? (
                      <div className="rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 p-2.5 space-y-1.5">
                        <p className="text-[11px] leading-relaxed font-medium text-amber-900 dark:text-amber-200 whitespace-normal break-words [overflow-wrap:anywhere]">
                          {cloudError.message}
                          {cloudError.code ? ` (Código: ${cloudError.code})` : ''}
                        </p>
                        <p className="text-[11px] leading-relaxed text-amber-800/90 dark:text-amber-300/90 whitespace-normal break-words [overflow-wrap:anywhere]">
                          {cloudError.userActionHint}
                        </p>
                        {cloudError.technicalDetail && (
                          <p className="text-[11px] leading-snug font-mono text-amber-800/75 dark:text-amber-300/75 whitespace-normal break-words [overflow-wrap:anywhere]">
                            Detalhe: {cloudError.technicalDetail}
                          </p>
                        )}
                        {cloudError.heavyItems && cloudError.heavyItems.length > 0 && (
                          <div className="pt-1 border-t border-amber-200/70 dark:border-amber-800/50 space-y-1">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-900/90 dark:text-amber-200/90">
                              Maiores itens:
                            </p>
                            <ul className="space-y-0.5 text-[11px] text-amber-900 dark:text-amber-200">
                              {cloudError.heavyItems.map((item, idx) => (
                                <li
                                  key={`${item.label}-${idx}`}
                                  className="flex items-start justify-between gap-2"
                                >
                                  <span className="min-w-0 break-words [overflow-wrap:anywhere]">
                                    • {item.label}
                                  </span>
                                  <span className="shrink-0 font-semibold tabular-nums">
                                    {item.sizeLabel}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300 whitespace-normal break-words [overflow-wrap:anywhere]">
                        {cloudStatus === 'cloud'
                          ? 'Suas anotações estão sincronizadas automaticamente entre navegadores e dispositivos.'
                          : cloudStatus === 'unconfigured'
                            ? 'Operando com cache local do navegador. Configure o Supabase e entre na sua conta para sincronizar na nuvem.'
                            : 'Suas anotações estão salvas com segurança neste navegador.'}
                      </p>
                    )}

                    {showSqlHelper && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                            SQL para Supabase (basisnote_workspaces)
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              void copyTextToClipboard(BASISNOTE_CLOUD_SETUP_SQL).then((ok) => {
                                if (ok) setCopiedCloudSql(true);
                              });
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold text-[#0F62FE] hover:bg-[#EFF5FF] dark:hover:bg-[#1E293B] cursor-pointer"
                          >
                            {copiedCloudSql ? (
                              <>
                                <Check className="w-3 h-3" />
                                <span>Copiado</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copiar SQL</span>
                              </>
                            )}
                          </button>
                        </div>
                        <pre className="max-h-28 overflow-auto rounded bg-slate-900 text-slate-100 p-2 text-[11px] leading-relaxed font-mono">
                          {BASISNOTE_CLOUD_SETUP_SQL}
                        </pre>
                      </div>
                    )}

                    {cloudStatus !== 'unconfigured' && onRetryCloudSync && (
                      <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={() => {
                            onRetryCloudSync();
                            setOpenMenu(null);
                          }}
                          disabled={isSyncing}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0F62FE] hover:bg-[#0043CE] disabled:opacity-60 text-white text-[11px] font-semibold transition-colors cursor-pointer"
                        >
                          <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`} />
                          <span>Sincronizar agora</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}
          <button
            type="button"
            data-list-row-btn="true"
            onClick={() => {
              setOpenMenu(null);
              setIsRibbonExpanded(false);
              setRibbonDirection('none');
              onToggleGlobalSearch();
            }}
            title="Buscar em todas as abas e páginas"
            className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 text-xs font-medium text-[#003865] dark:text-slate-200 bg-slate-100 dark:bg-[#1E293B] hover:bg-[#EFF5FF] dark:hover:bg-[#233046] hover:opacity-70 active:opacity-50 rounded whitespace-nowrap transition-all cursor-pointer"
          >
            <Search className="w-3.5 h-3.5 text-[#0F62FE]" />
            <span className="hidden sm:inline">Buscar</span>
          </button>
        </div>
      </div>

      {/* Row 2: Active Ribbon Commands (single non-wrapping horizontally scrollable bar in normal flow so it never covers section tabs) */}
      {isRow2Visible && (
      <div
        key={activeRibbon}
        className={`relative z-30 border-t border-[#E0E4EC] dark:border-[#233046] bg-[#F8FAFC] dark:bg-[#0F172A] shadow-xs ${
          ribbonDirection === 'backward'
            ? 'nb-ribbon-switch-backward'
            : ribbonDirection === 'forward'
              ? 'nb-ribbon-switch-forward'
              : 'nb-backstage-enter'
        }`}
      >
      <div
        className="nb-ribbon-row2 nb-scroll px-3 py-1.5 flex flex-nowrap items-center gap-1.5 min-h-[44px] overflow-x-auto scroll-smooth"
      >
        {activeRibbon === 'inicio' && (
          <>
            {/* Clipboard: Paste / Cut / Copy + Undo / Redo / Clear formatting */}
            <div className="flex items-center gap-0.5 pr-1.5 border-r border-[#CBD5E1] dark:border-slate-700 shrink-0">
              {onPasteSelection && (
                <button
                  type="button"
                  data-list-row-btn="true"
                  onMouseDown={keepFocus}
                  onClick={onPasteSelection}
                  title="Colar (Ctrl+V)"
                  aria-label="Colar (Ctrl+V)"
                  className="p-1.5 rounded hover:bg-white dark:hover:bg-white/10 text-slate-700 dark:text-slate-200"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                </button>
              )}
              {onCutSelection && (
                <button
                  type="button"
                  data-list-row-btn="true"
                  onMouseDown={keepFocus}
                  onClick={onCutSelection}
                  title="Recortar seleção ou caixa de texto (Ctrl+X)"
                  aria-label="Recortar (Ctrl+X)"
                  className="p-1.5 rounded hover:bg-white dark:hover:bg-white/10 text-slate-700 dark:text-slate-200"
                >
                  <Scissors className="w-3.5 h-3.5" />
                </button>
              )}
              {onCopySelection && (
                <button
                  type="button"
                  data-list-row-btn="true"
                  onMouseDown={keepFocus}
                  onClick={onCopySelection}
                  title="Copiar seleção ou caixa de texto (Ctrl+C)"
                  aria-label="Copiar (Ctrl+C)"
                  className="p-1.5 rounded hover:bg-white dark:hover:bg-white/10 text-slate-700 dark:text-slate-200"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              )}
              {(onPasteSelection || onCutSelection || onCopySelection) && (
                <div className="h-4 w-px bg-[#CBD5E1] dark:bg-slate-700 mx-0.5" />
              )}
              <button
                type="button"
                data-list-row-btn="true"
                onMouseDown={keepFocus}
                onClick={() => onExecCommand('undo')}
                title="Desfazer (Ctrl+Z)"
                className="p-1.5 rounded hover:bg-white dark:hover:bg-white/10 text-slate-700 dark:text-slate-200"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-list-row-btn="true"
                onMouseDown={keepFocus}
                onClick={() => onExecCommand('redo')}
                title="Refazer (Ctrl+Y)"
                className="p-1.5 rounded hover:bg-white dark:hover:bg-white/10 text-slate-700 dark:text-slate-200"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-list-row-btn="true"
                onMouseDown={keepFocus}
                onClick={() => onExecCommand('removeFormat')}
                title="Limpar formatação"
                className="p-1.5 rounded hover:bg-white dark:hover:bg-white/10 text-slate-700 dark:text-slate-200"
              >
                <Eraser className="w-3.5 h-3.5" />
              </button>

              {/* Pincel de Formatação (Format Painter) */}
              <div
                className="relative inline-flex items-center"
                onMouseEnter={() => setShowFormatPainterTip(true)}
                onMouseLeave={() => setShowFormatPainterTip(false)}
              >
                <button
                  type="button"
                  data-list-row-btn="true"
                  onMouseDown={keepFocus}
                  onClick={(e) => {
                    setShowFormatPainterTip(false);
                    onActivateFormatPainter?.(e.detail >= 2);
                  }}
                  onDoubleClick={() => {
                    setShowFormatPainterTip(false);
                    onActivateFormatPainter?.(true);
                  }}
                  aria-label="Pincel de Formatação (Ctrl+Alt+C)"
                  aria-pressed={formatPainterMode !== 'off'}
                  className={`relative p-1.5 rounded transition-colors !opacity-100 ${
                    formatPainterMode !== 'off'
                      ? 'bg-[#DCE9FF] dark:bg-[#0F62FE]/30 text-[#003865] dark:text-[#7CC4FF] ring-1 ring-[#0F62FE]/60 dark:ring-[#38BDF8]/60'
                      : 'hover:bg-white dark:hover:bg-white/10 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <FormatPainterIcon className="w-3.5 h-3.5" />
                  {formatPainterMode === 'locked' && (
                    <span
                      aria-hidden="true"
                      className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-amber-500 ring-1 ring-white dark:ring-[#161F30]"
                    />
                  )}
                </button>
                {showFormatPainterTip && (
                  <RibbonPopoverPortal>
                  <RibbonFloatingBox
                    role="tooltip"
                    allowFlipVertical={false}
                    constrainHeight={false}
                    className="pointer-events-none w-72 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#1E293B] text-left shadow-lg overflow-hidden"
                  >
                    <div className="px-3 py-2.5 space-y-2">
                      <p className="text-xs font-bold text-[#1E293B] dark:text-[#F1F5F9]">
                        Pincel de Formatação (Ctrl+Alt+C)
                      </p>
                      <p className="text-[11px] leading-snug text-slate-600 dark:text-slate-300">
                        Gostou da aparência de uma seleção específica? Você pode aplicar essa
                        aparência em outro conteúdo no documento.
                      </p>
                      <div className="text-[11px] leading-snug text-slate-600 dark:text-slate-300 space-y-0.5">
                        <p className="font-medium text-[#1E293B] dark:text-slate-200">
                          Para começar:
                        </p>
                        <p>1. Selecione o conteúdo com a formatação desejada</p>
                        <p>2. Clique em Pincel de Formatação</p>
                        <p>3. Selecione algo para aplicar automaticamente a formatação</p>
                      </div>
                      <p className="text-[11px] leading-snug text-slate-600 dark:text-slate-300">
                        INFO: para aplicar a formatação em vários locais, clique duas vezes no
                        Pincel de Formatação.
                      </p>
                    </div>
                    <div className="px-3 py-1.5 border-t border-[#E0E4EC] dark:border-[#334155] flex items-center gap-1.5 text-[11px] font-medium text-[#0070F2] dark:text-[#60A5FA] bg-white/60 dark:bg-black/15">
                      <span className="inline-flex items-center justify-center w-4 h-4 rounded-full border border-current text-[11px] font-bold">
                        ?
                      </span>
                      <span>Dê-me mais informações</span>
                    </div>
                  </RibbonFloatingBox>
                  </RibbonPopoverPortal>
                )}
              </div>
            </div>

            {/* Font family & size */}
            <div className="flex items-center gap-1 pr-1.5 border-r border-[#CBD5E1] dark:border-slate-700 shrink-0">
              <select
                aria-label="Fonte"
                defaultValue={WORD_FONT_FAMILIES[0].value}
                onChange={(e) => onExecCommand('fontName', e.target.value)}
                className="h-7 max-w-[155px] rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#161F30] px-2 text-xs text-[#1E293B] dark:text-slate-100 focus:border-[#0F62FE] focus:outline-none"
              >
                {WORD_FONT_FAMILIES.map((f) => (
                  <option key={f.label} value={f.value} style={{ fontFamily: f.value }}>
                    {f.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Tamanho da fonte"
                defaultValue="11"
                onChange={(e) => onExecCommand('fontSize', `${e.target.value}pt`)}
                className="h-7 w-[54px] rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#161F30] px-1.5 text-xs text-[#1E293B] dark:text-slate-100 tabular-nums focus:border-[#0F62FE] focus:outline-none"
              >
                {WORD_FONT_SIZES.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </div>

            {/* B / I / U / S */}
            <div className="flex items-center gap-0.5 pr-1.5 border-r border-[#CBD5E1] dark:border-slate-700 shrink-0">
              <button
                type="button"
                data-list-row-btn="true"
                onMouseDown={keepFocus}
                onClick={() => onExecCommand('bold')}
                title="Negrito (Ctrl+B)"
                className="p-1.5 rounded hover:bg-white dark:hover:bg-white/10 text-slate-700 dark:text-slate-200"
              >
                <Bold className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-list-row-btn="true"
                onMouseDown={keepFocus}
                onClick={() => onExecCommand('italic')}
                title="Itálico (Ctrl+I)"
                className="p-1.5 rounded hover:bg-white dark:hover:bg-white/10 text-slate-700 dark:text-slate-200"
              >
                <Italic className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-list-row-btn="true"
                onMouseDown={keepFocus}
                onClick={() => onExecCommand('underline')}
                title="Sublinhado (Ctrl+U)"
                className="p-1.5 rounded hover:bg-white dark:hover:bg-white/10 text-slate-700 dark:text-slate-200"
              >
                <Underline className="w-3.5 h-3.5" />
              </button>


              {/* Highlight Color (OneNote split button + palette) */}
              <div className="relative inline-flex items-center">
                <button
                  type="button"
                  data-list-row-btn="true"
                  onMouseDown={keepFocus}
                  onClick={() => onExecCommand('hiliteColor', lastHighlightColor)}
                  title="Realçar texto selecionado"
                  className="inline-flex flex-col items-center justify-center px-1.5 py-1 rounded-l hover:bg-white dark:hover:bg-white/10 text-slate-700 dark:text-slate-200"
                >
                  <Highlighter className="w-3.5 h-3.5 text-slate-700 dark:text-slate-200" />
                  <span
                    className="w-4 h-1 rounded-[1px] mt-0.5 border border-slate-300/60 dark:border-slate-600/80"
                    style={{
                      backgroundColor:
                        lastHighlightColor === 'transparent' ? '#CBD5E1' : lastHighlightColor,
                    }}
                  />
                </button>
                <button
                  type="button"
                  data-list-row-btn="true"
                  onMouseDown={keepFocus}
                  onClick={() => setOpenMenu((m) => (m === 'highlight' ? null : 'highlight'))}
                  title="Escolher cor do realce"
                  aria-label="Escolher cor do realce"
                  className="inline-flex items-center px-0.5 py-1.5 rounded-r hover:bg-white dark:hover:bg-white/10 text-slate-600 dark:text-slate-300"
                >
                  <ChevronDown className="w-3 h-3" />
                </button>
                {openMenu === 'highlight' && (
                  <RibbonPopoverPortal>
                  <HighlightColorDropdown
                    activeColor={lastHighlightColor}
                    onKeepFocus={keepFocus}
                    onSelectColor={(color) => {
                      setLastHighlightColor(color);
                      onExecCommand('hiliteColor', color);
                      setOpenMenu(null);
                    }}
                  />
                  </RibbonPopoverPortal>
                )}
              </div>
            </div>

            {/* Lists, indent & alignment */}
            <div className="flex items-center gap-0.5 pr-1.5 border-r border-[#CBD5E1] dark:border-slate-700 shrink-0">
              {/* Marcadores (split button + Biblioteca de Marcadores) */}
              <div className="relative inline-flex items-center">
                <button
                  type="button"
                  data-list-row-btn="true"
                  onMouseDown={keepFocus}
                  onClick={() => {
                    const nextStyle: BulletStyleId =
                      activeBulletStyle === 'none' ? 'disc-md' : activeBulletStyle;
                    if (onApplyBulletStyle) {
                      onApplyBulletStyle(nextStyle);
                    } else {
                      onExecCommand('insertUnorderedList');
                    }
                  }}
                  title="Marcadores"
                  aria-label="Marcadores"
                  className="p-1.5 rounded-l hover:bg-white dark:hover:bg-white/10 text-slate-700 dark:text-slate-200"
                >
                  <List className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  data-list-row-btn="true"
                  onMouseDown={keepFocus}
                  onClick={() => setOpenMenu((m) => (m === 'bullets' ? null : 'bullets'))}
                  title="Biblioteca de Marcadores"
                  aria-label="Abrir Biblioteca de Marcadores"
                  className="inline-flex items-center px-0.5 py-1.5 rounded-r hover:bg-white dark:hover:bg-white/10 text-slate-600 dark:text-slate-300"
                >
                  <ChevronDown className="w-3 h-3" />
                </button>
                {openMenu === 'bullets' && (
                  <RibbonPopoverPortal>
                  <BulletLibraryDropdown
                    activeBullet={activeBulletStyle}
                    onKeepFocus={keepFocus}
                    onSelectBullet={(styleId) => {
                      setActiveBulletStyle(styleId);
                      if (onApplyBulletStyle) {
                        onApplyBulletStyle(styleId);
                      } else {
                        onExecCommand('insertUnorderedList');
                      }
                      setOpenMenu(null);
                    }}
                  />
                  </RibbonPopoverPortal>
                )}
              </div>

              {/* Numeração (split button + Biblioteca de Numeração) */}
              <div className="relative inline-flex items-center">
                <button
                  type="button"
                  data-list-row-btn="true"
                  onMouseDown={keepFocus}
                  onClick={() => {
                    const nextStyle: NumberingStyleId =
                      activeNumberingStyle === 'none' ? 'decimal-dot' : activeNumberingStyle;
                    if (onApplyNumberingStyle) {
                      onApplyNumberingStyle(nextStyle);
                    } else {
                      onExecCommand('insertOrderedList');
                    }
                  }}
                  title="Numeração"
                  aria-label="Numeração"
                  className="p-1.5 rounded-l hover:bg-white dark:hover:bg-white/10 text-slate-700 dark:text-slate-200"
                >
                  <ListOrdered className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  data-list-row-btn="true"
                  onMouseDown={keepFocus}
                  onClick={() => setOpenMenu((m) => (m === 'numbering' ? null : 'numbering'))}
                  title="Biblioteca de Numeração"
                  aria-label="Abrir Biblioteca de Numeração"
                  className="inline-flex items-center px-0.5 py-1.5 rounded-r hover:bg-white dark:hover:bg-white/10 text-slate-600 dark:text-slate-300"
                >
                  <ChevronDown className="w-3 h-3" />
                </button>
                {openMenu === 'numbering' && (
                  <RibbonPopoverPortal>
                  <NumberingLibraryDropdown
                    activeNumbering={activeNumberingStyle}
                    onKeepFocus={keepFocus}
                    onSelectNumbering={(styleId, startAt) => {
                      setActiveNumberingStyle(styleId);
                      if (onApplyNumberingStyle) {
                        onApplyNumberingStyle(styleId, startAt);
                      } else {
                        onExecCommand('insertOrderedList');
                      }
                      setOpenMenu(null);
                    }}
                  />
                  </RibbonPopoverPortal>
                )}
              </div>

              <button
                type="button"
                data-list-row-btn="true"
                onMouseDown={keepFocus}
                onClick={() => onExecCommand('outdent')}
                title="Diminuir recuo"
                className="p-1.5 rounded hover:bg-white dark:hover:bg-white/10 text-slate-700 dark:text-slate-200"
              >
                <Outdent className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-list-row-btn="true"
                onMouseDown={keepFocus}
                onClick={() => onExecCommand('indent')}
                title="Aumentar recuo"
                className="p-1.5 rounded hover:bg-white dark:hover:bg-white/10 text-slate-700 dark:text-slate-200"
              >
                <Indent className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-list-row-btn="true"
                onMouseDown={keepFocus}
                onClick={() => onExecCommand('justifyLeft')}
                title="Alinhar à esquerda"
                className="p-1.5 rounded hover:bg-white dark:hover:bg-white/10 text-slate-700 dark:text-slate-200"
              >
                <AlignLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-list-row-btn="true"
                onMouseDown={keepFocus}
                onClick={() => onExecCommand('justifyCenter')}
                title="Centralizar"
                className="p-1.5 rounded hover:bg-white dark:hover:bg-white/10 text-slate-700 dark:text-slate-200"
              >
                <AlignCenter className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-list-row-btn="true"
                onMouseDown={keepFocus}
                onClick={() => onExecCommand('justifyRight')}
                title="Alinhar à direita"
                className="p-1.5 rounded hover:bg-white dark:hover:bg-white/10 text-slate-700 dark:text-slate-200"
              >
                <AlignRight className="w-3.5 h-3.5" />
              </button>

            </div>

            {/* Tags & Styles */}
            <div className="h-5 w-px bg-[#CBD5E1] dark:bg-slate-700 mx-0.5 shrink-0" />
            <div className="flex items-center gap-0.5 shrink-0">
              <div className="relative shrink-0">
                <button
                  type="button"
                  data-list-row-btn="true"
                  onMouseDown={keepFocus}
                  onClick={() => setOpenMenu((m) => (m === 'tags' ? null : 'tags'))}
                  className={RIBBON_FLAT_BTN}
                >
                  <NoteTagButtonIcon className="w-4 h-4 text-[#003865] dark:text-[#7CC4FF]" />
                  <span>Rótulos</span>
                  <ChevronDown className="w-3 h-3 text-slate-500 dark:text-slate-400" />
                </button>
                {openMenu === 'tags' && (
                  <RibbonPopoverPortal>
                  <NoteTagsDropdown
                    customTags={customTags}
                    personAName={personAName}
                    personBName={personBName}
                    onKeepFocus={keepFocus}
                    onSelectTag={(tag) => {
                      onApplyNoteTag(tag);
                      setOpenMenu(null);
                    }}
                    onSelectCustomTag={(ct) => {
                      onApplyNoteTag(ct);
                      setOpenMenu(null);
                    }}
                    onOpenCustomize={() => {
                      setOpenMenu(null);
                      onOpenCustomizeTags();
                    }}
                    onRemoveTag={() => {
                      onRemoveNoteTag();
                      setOpenMenu(null);
                    }}
                  />
                  </RibbonPopoverPortal>
                )}
              </div>

              <div className="relative shrink-0">
                <button
                  type="button"
                  data-list-row-btn="true"
                  onMouseDown={keepFocus}
                  onClick={() => setOpenMenu((m) => (m === 'styles' ? null : 'styles'))}
                  className={RIBBON_FLAT_BTN}
                >
                  <NoteStyleButtonIcon className="w-4 h-4 text-[#003865] dark:text-[#7CC4FF]" />
                  <span>Estilos</span>
                  <ChevronDown className="w-3 h-3 text-slate-500 dark:text-slate-400" />
                </button>
                {openMenu === 'styles' && (
                  <RibbonPopoverPortal>
                  <NoteStylesDropdown
                    onKeepFocus={keepFocus}
                    onSelectStyle={(styleId) => {
                      onApplyStyleTag(styleId);
                      setOpenMenu(null);
                    }}
                  />
                  </RibbonPopoverPortal>
                )}
              </div>
            </div>
          </>
        )}

        {activeRibbon === 'inserir' && (
          <>
            {/* Table grid picker */}
            <div className="relative shrink-0">
              <button
                type="button"
                data-list-row-btn="true"
                onMouseDown={keepFocus}
                onClick={() => setOpenMenu((m) => (m === 'table' ? null : 'table'))}
                className={RIBBON_FLAT_BTN}
              >
                <Table2 className="w-3.5 h-3.5 text-[#0F62FE]" />
                <span>Tabela</span>
                <ChevronDown className="w-3 h-3 text-slate-500 dark:text-slate-400" />
              </button>
              {openMenu === 'table' && (
                <RibbonPopoverPortal>
                <RibbonFloatingBox
                  ariaLabel="Inserir tabela"
                  className="bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#334155] rounded-lg shadow-xl p-3 w-48"
                >
                  <p className="text-[11px] font-semibold text-[#003865] dark:text-[#7CC4FF] mb-2">
                    Tabela {hoverTable.r} × {hoverTable.c}
                  </p>
                  <div className="grid grid-cols-6 gap-1">
                    {Array.from({ length: 6 }, (_, rIdx) =>
                      Array.from({ length: 6 }, (_, cIdx) => {
                        const r = rIdx + 1;
                        const c = cIdx + 1;
                        const active = r <= hoverTable.r && c <= hoverTable.c;
                        return (
                          <button
                            key={`${r}-${c}`}
                            type="button"
                            data-list-row-btn="true"
                            onMouseEnter={() => setHoverTable({ r, c })}
                            onMouseDown={keepFocus}
                            onClick={() => {
                              onInsertHtml(
                                (() => {
                                  const header = Array.from(
                                    { length: c },
                                    (_, i) => `<th>Coluna ${i + 1}</th>`
                                  ).join('');
                                  const rows = Array.from({ length: Math.max(1, r - 1) }, () => {
                                    const cells = Array.from({ length: c }, () => '<td>&nbsp;</td>').join('');
                                    return `<tr>${cells}</tr>`;
                                  }).join('');
                                  return `<table><thead><tr>${header}</tr></thead><tbody>${rows}</tbody></table><p><br></p>`;
                                })()
                              );
                              setOpenMenu(null);
                            }}
                            aria-label={`Inserir tabela ${r} por ${c}`}
                            className={`w-5 h-5 rounded-xs border ${
                              active
                                ? 'bg-[#0F62FE] border-[#0043CE]'
                                : 'bg-slate-50 dark:bg-[#1E293B] border-[#CBD5E1] dark:border-[#334155]'
                            }`}
                          />
                        );
                      })
                    )}
                  </div>
                </RibbonFloatingBox>
                </RibbonPopoverPortal>
              )}
            </div>

            {/* Insert Space / Divider */}
            <button
              type="button"
              data-list-row-btn="true"
              onMouseDown={keepFocus}
              onClick={() => onInsertHtml('<hr /><p><br></p>')}
              className={RIBBON_FLAT_BTN}
            >
              <SeparatorHorizontal className="w-3.5 h-3.5 text-[#0F62FE]" />
              <span>Inserir Espaço / Divisor</span>
            </button>

            <div className="h-5 w-px bg-[#CBD5E1] dark:bg-slate-700 mx-0.5 shrink-0" />

            {/* File Printout (Cópia Impressa de Arquivo) */}
            <div
              className="relative shrink-0"
              onMouseEnter={() => setShowPrintoutTip(true)}
              onMouseLeave={() => setShowPrintoutTip(false)}
            >
              <button
                type="button"
                data-list-row-btn="true"
                onFocus={() => setShowPrintoutTip(true)}
                onBlur={() => setShowPrintoutTip(false)}
                onClick={() => {
                  setShowPrintoutTip(false);
                  printoutInputRef.current?.click();
                }}
                aria-label="Cópia Impressa de Arquivo"
                className={RIBBON_FLAT_BTN}
              >
                <svg
                  viewBox="0 0 16 16"
                  className="w-3.5 h-3.5 text-[#0F62FE] shrink-0"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.25"
                  aria-hidden="true"
                >
                  <path d="M3 1.5h6.5L13 5v9.5H3V1.5z" />
                  <path d="M9.5 1.5V5H13" />
                  <rect x="4.8" y="6.2" width="6.4" height="5.4" rx="0.5" />
                  <path d="M6 8h4M6 9.8h3" strokeLinecap="round" />
                </svg>
                <span>Cópia Impressa de Arquivo</span>
              </button>
              {showPrintoutTip && (
                <RibbonPopoverPortal>
                <RibbonFloatingBox
                  role="tooltip"
                  allowFlipVertical={false}
                  constrainHeight={false}
                  className="pointer-events-none w-64 rounded-md border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#1E293B] px-3 py-2.5 text-left shadow-lg"
                >
                  <p className="text-xs font-bold text-[#1E293B] dark:text-[#F1F5F9]">
                    Cópia Impressa de Arquivo
                  </p>
                  <p className="mt-1 text-[11px] leading-snug text-slate-600 dark:text-slate-300">
                    Adicione uma cópia impressa de um arquivo a esta página.
                  </p>
                  <p className="mt-1.5 text-[11px] leading-snug text-slate-600 dark:text-slate-300">
                    O BasisNote pode procurar texto nas impressões.
                  </p>
                </RibbonFloatingBox>
                </RibbonPopoverPortal>
              )}
            </div>

            {/* File Attachment */}
            <button
              type="button"
              data-list-row-btn="true"
              onClick={() => attachInputRef.current?.click()}
              className={RIBBON_FLAT_BTN}
            >
              <Paperclip className="w-3.5 h-3.5 text-[#0F62FE]" />
              <span>Anexo de Arquivo</span>
            </button>

            {/* Spreadsheet Import */}
            <button
              type="button"
              data-list-row-btn="true"
              onClick={() => spreadsheetInputRef.current?.click()}
              title="Importar arquivo Excel (.xlsx) ou CSV como tabela"
              className={RIBBON_FLAT_BTN}
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>Planilha</span>
            </button>

            {/* Images */}
            <div className="relative shrink-0">
              <button
                type="button"
                data-list-row-btn="true"
                onMouseDown={keepFocus}
                onClick={() => setOpenMenu((m) => (m === 'image' ? null : 'image'))}
                className={RIBBON_FLAT_BTN}
              >
                <ImageIcon className="w-3.5 h-3.5 text-[#0F62FE]" />
                <span>Imagens</span>
                <ChevronDown className="w-3 h-3 text-slate-500 dark:text-slate-400" />
              </button>
              {openMenu === 'image' && (
                <RibbonPopoverPortal>
                <RibbonFloatingBox
                  ariaLabel="Inserir imagem"
                  className="bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#334155] rounded-lg shadow-xl p-3 w-72 space-y-2.5"
                >
                  <button
                    type="button"
                    data-list-row-btn="true"
                    onClick={() => {
                      setOpenMenu(null);
                      imageFileInputRef.current?.click();
                    }}
                    className="w-full px-3 py-2 text-xs font-semibold text-[#003865] dark:text-[#7CC4FF] bg-[#EFF5FF] dark:bg-[#1E2E4A] hover:bg-[#DCE9FF] dark:hover:bg-[#273B5E] rounded text-left"
                  >
                    Carregar imagem do computador...
                  </button>
                  <form onSubmit={handleInsertImageUrlSubmit} className="space-y-1.5 pt-1 border-t border-[#E0E4EC] dark:border-[#233046]">
                    <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Ou inserir por URL (HTTPS):
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="url"
                        value={imageUrlInput}
                        onChange={(e) => setImageUrlInput(e.target.value)}
                        placeholder="https://..."
                        className="flex-1 h-7 rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0F172A] px-2 text-xs text-[#1E293B] dark:text-slate-100"
                      />
                      <button
                        type="submit"
                        className="px-2.5 h-7 text-xs font-semibold text-white bg-[#0F62FE] rounded"
                      >
                        OK
                      </button>
                    </div>
                  </form>
                </RibbonFloatingBox>
                </RibbonPopoverPortal>
              )}
            </div>

            <div className="h-5 w-px bg-[#CBD5E1] dark:bg-slate-700 mx-0.5 shrink-0" />

            {/* Page Templates */}
            <div className="relative shrink-0">
              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => setOpenMenu((m) => (m === 'templates' ? null : 'templates'))}
                className={RIBBON_FLAT_BTN}
              >
                <FileText className="w-3.5 h-3.5 text-[#7719AA]" />
                <span>Modelos de Página</span>
                <ChevronDown className="w-3 h-3 text-slate-500 dark:text-slate-400" />
              </button>
              {openMenu === 'templates' && (
                <RibbonPopoverPortal>
                <RibbonFloatingBox
                  ariaLabel="Modelos de página"
                  className="bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#334155] rounded-lg shadow-xl py-1 w-72"
                >
                  {NOTEBOOK_PAGE_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      data-list-row-btn="true"
                      onClick={() => {
                        onApplyPageTemplate(tpl);
                        setOpenMenu(null);
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A]"
                    >
                      <p className="text-xs font-semibold text-[#003865] dark:text-[#7CC4FF]">{tpl.name}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{tpl.description}</p>
                    </button>
                  ))}
                </RibbonFloatingBox>
                </RibbonPopoverPortal>
              )}
            </div>

            {/* Link */}
            <div className="relative shrink-0">
              <button
                type="button"
                data-list-row-btn="true"
                onMouseDown={keepFocus}
                onClick={() => setOpenMenu((m) => (m === 'link' ? null : 'link'))}
                className={RIBBON_FLAT_BTN}
              >
                <Link2 className="w-3.5 h-3.5 text-[#0F62FE]" />
                <span>Link</span>
              </button>
              {openMenu === 'link' && (
                <RibbonPopoverPortal>
                <RibbonFloatingForm
                  ariaLabel="Inserir link"
                  onSubmit={handleInsertLinkSubmit}
                  className="bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#334155] rounded-lg shadow-xl p-3 w-72 space-y-2"
                >
                  <input
                    type="text"
                    value={linkText}
                    onChange={(e) => setLinkText(e.target.value)}
                    placeholder="Texto de exibição"
                    className="w-full h-8 rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0F172A] px-2.5 text-xs text-[#1E293B] dark:text-slate-100"
                  />
                  <input
                    type="url"
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    placeholder="https://..."
                    required
                    className="w-full h-8 rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0F172A] px-2.5 text-xs font-mono text-[#1E293B] dark:text-slate-100"
                  />
                  <div className="flex justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setOpenMenu(null)}
                      className="px-2.5 py-1 text-xs text-slate-600 dark:text-slate-300 rounded border border-[#CBD5E1] dark:border-[#334155]"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-3 py-1 text-xs font-semibold text-white bg-[#0F62FE] rounded"
                    >
                      Inserir
                    </button>
                  </div>
                </RibbonFloatingForm>
                </RibbonPopoverPortal>
              )}
            </div>

            <div className="h-5 w-px bg-[#CBD5E1] dark:bg-slate-700 mx-0.5 shrink-0" />

            {/* Date & Time */}
            <div className="relative shrink-0">
              <button
                type="button"
                data-list-row-btn="true"
                onMouseDown={keepFocus}
                onClick={() => setOpenMenu((m) => (m === 'datetime' ? null : 'datetime'))}
                aria-haspopup="menu"
                aria-expanded={openMenu === 'datetime'}
                className={RIBBON_FLAT_BTN}
              >
                <svg
                  viewBox="0 0 18 18"
                  className="w-4 h-4 shrink-0"
                  fill="none"
                  aria-hidden="true"
                >
                  <rect
                    x="1.5"
                    y="3"
                    width="12"
                    height="11"
                    rx="1.2"
                    stroke="currentColor"
                    strokeWidth="1.2"
                  />
                  <path d="M4.5 1.5v2.5M10.5 1.5v2.5M1.5 6.2h12" stroke="currentColor" strokeWidth="1.2" />
                  <circle cx="13" cy="13" r="3.8" fill="#0F62FE" stroke="#ffffff" strokeWidth="1" />
                  <path d="M13 11.2v2l1.2.8" stroke="#ffffff" strokeWidth="1.1" strokeLinecap="round" />
                </svg>
                <span>Data e Hora</span>
                <ChevronDown className="w-3 h-3 text-slate-500 dark:text-slate-400" />
              </button>
              {openMenu === 'datetime' && (
                <RibbonPopoverPortal>
                <RibbonFloatingBox
                  ariaLabel="Opções de Data e Hora"
                  className="bg-white dark:bg-[#1E293B] border border-[#CBD5E1] dark:border-[#334155] rounded-md shadow-xl py-1 w-44"
                >
                  <button
                    type="button"
                    role="menuitem"
                    data-list-row-btn="true"
                    onMouseDown={keepFocus}
                    onClick={() => insertFormattedDateTime('date')}
                    className="w-full flex items-center gap-2.5 text-left px-3 py-1.5 text-xs text-[#1E293B] dark:text-[#F1F5F9] hover:bg-[#EFF5FF] dark:hover:bg-[#334155]"
                  >
                    <svg
                      viewBox="0 0 18 18"
                      className="w-4 h-4 shrink-0 text-slate-600 dark:text-slate-300"
                      fill="none"
                      aria-hidden="true"
                    >
                      <rect
                        x="2"
                        y="3.2"
                        width="14"
                        height="12.5"
                        rx="1.2"
                        stroke="currentColor"
                        strokeWidth="1.2"
                      />
                      <path d="M5.5 1.8v2.4M12.5 1.8v2.4M2 6.5h14" stroke="currentColor" strokeWidth="1.2" />
                      <text
                        x="9"
                        y="13.2"
                        textAnchor="middle"
                        fill="currentColor"
                        fontSize="7"
                        fontWeight="600"
                      >
                        7
                      </text>
                    </svg>
                    <span>
                      <u className="underline underline-offset-2">D</u>ata
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    data-list-row-btn="true"
                    onMouseDown={keepFocus}
                    onClick={() => insertFormattedDateTime('time')}
                    className="w-full flex items-center gap-2.5 text-left px-3 py-1.5 text-xs text-[#1E293B] dark:text-[#F1F5F9] hover:bg-[#EFF5FF] dark:hover:bg-[#334155]"
                  >
                    <Clock className="w-4 h-4 shrink-0 text-slate-600 dark:text-slate-300" />
                    <span>
                      <u className="underline underline-offset-2">H</u>ora
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    data-list-row-btn="true"
                    onMouseDown={keepFocus}
                    onClick={() => insertFormattedDateTime('both')}
                    className="w-full flex items-center gap-2.5 text-left px-3 py-1.5 text-xs text-[#1E293B] dark:text-[#F1F5F9] hover:bg-[#EFF5FF] dark:hover:bg-[#334155]"
                  >
                    <svg
                      viewBox="0 0 18 18"
                      className="w-4 h-4 shrink-0 text-slate-600 dark:text-slate-300"
                      fill="none"
                      aria-hidden="true"
                    >
                      <rect
                        x="1.5"
                        y="3"
                        width="12"
                        height="11"
                        rx="1.2"
                        stroke="currentColor"
                        strokeWidth="1.2"
                      />
                      <path d="M4.5 1.5v2.5M10.5 1.5v2.5M1.5 6.2h12" stroke="currentColor" strokeWidth="1.2" />
                      <circle cx="13" cy="13" r="3.8" fill="#0F62FE" stroke="#ffffff" strokeWidth="1" />
                      <path d="M13 11.2v2l1.2.8" stroke="#ffffff" strokeWidth="1.1" strokeLinecap="round" />
                    </svg>
                    <span>
                      <u className="underline underline-offset-2">D</u>ata e Hora
                    </span>
                  </button>
                </RibbonFloatingBox>
                </RibbonPopoverPortal>
              )}
            </div>

            {/* Symbol (Símbolo) */}
            <div className="relative shrink-0">
              <button
                type="button"
                data-list-row-btn="true"
                onMouseDown={keepFocus}
                onClick={() => setOpenMenu((m) => (m === 'symbol' ? null : 'symbol'))}
                aria-haspopup="menu"
                aria-expanded={openMenu === 'symbol'}
                className={RIBBON_FLAT_BTN}
              >
                <span
                  aria-hidden="true"
                  className="text-[15px] leading-none font-serif text-[#003865] dark:text-[#7CC4FF]"
                >
                  Ω
                </span>
                <span>Símbolo</span>
                <ChevronDown className="w-3 h-3 text-slate-500 dark:text-slate-400" />
              </button>
              {openMenu === 'symbol' && (
                <RibbonPopoverPortal>
                <RibbonFloatingBox
                  ariaLabel="Símbolos rápidos"
                  className="bg-white dark:bg-[#1E293B] border border-[#CBD5E1] dark:border-[#334155] rounded-md shadow-xl w-[224px] overflow-hidden"
                >
                  <div className="grid grid-cols-5 gap-1 p-2">
                    {QUICK_INSERT_SYMBOLS.map((sym) => (
                      <button
                        key={sym}
                        type="button"
                        role="menuitem"
                        data-list-row-btn="true"
                        onMouseDown={keepFocus}
                        onClick={() => handleInsertSymbolGlyph(sym)}
                        title={`Inserir ${sym}`}
                        className="h-9 rounded flex items-center justify-center text-base font-normal text-[#1E293B] dark:text-[#F1F5F9] bg-[#F8FAFC] dark:bg-[#1C273A] hover:bg-[#EFF5FF] dark:hover:bg-[#334155] border border-transparent hover:border-[#0F62FE]/40 transition-colors"
                      >
                        {sym}
                      </button>
                    ))}
                  </div>
                  <div className="border-t border-[#E0E4EC] dark:border-[#334155] p-1">
                    <button
                      type="button"
                      role="menuitem"
                      data-list-row-btn="true"
                      onMouseDown={keepFocus}
                      onClick={() => {
                        setOpenMenu(null);
                        setIsSymbolModalOpen(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded text-xs font-medium text-[#1E293B] dark:text-[#F1F5F9] hover:bg-[#EFF5FF] dark:hover:bg-[#334155]"
                    >
                      <span aria-hidden="true" className="text-sm font-serif leading-none">
                        Ω
                      </span>
                      <span>
                        <u className="underline underline-offset-2">M</u>ais Símbolos...
                      </span>
                    </button>
                  </div>
                </RibbonFloatingBox>
                </RibbonPopoverPortal>
              )}
            </div>
          </>
        )}

        {activeRibbon === 'historico' && (
          <>
            {/* Versões de Página */}
            <div className="relative shrink-0">
              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => {
                  const willOpen = openMenu !== 'histVersions';
                  if (willOpen) {
                    onPreparePageVersionsMenu?.();
                  }
                  setOpenMenu((m) => (m === 'histVersions' ? null : 'histVersions'));
                }}
                className={RIBBON_FLAT_BTN}
              >
                <Layers className="w-3.5 h-3.5 text-[#0F62FE]" />
                <span>Versões de Página</span>
                {activePageVersionCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-[#EFF5FF] dark:bg-[#0F62FE]/25 text-[#0F62FE] dark:text-[#7CC4FF] text-[11px] font-bold tabular-nums">
                    {activePageVersionCount}
                  </span>
                )}
                <ChevronDown className="w-3 h-3 text-slate-500 dark:text-slate-400" />
              </button>
              {openMenu === 'histVersions' && (
                <RibbonPopoverPortal>
                <RibbonFloatingBox
                  ariaLabel="Versões de Página"
                  className="bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#233046] rounded-lg shadow-xl py-1 w-80"
                >
                  <button
                    type="button"
                    role="menuitem"
                    data-list-row-btn="true"
                    disabled={activePageVersionCount === 0}
                    onClick={() => {
                      setOpenMenu(null);
                      onOpenPageVersions();
                    }}
                    className="w-full text-left px-3 py-1.5 text-xs text-[#1E293B] dark:text-slate-100 hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] disabled:text-slate-400 dark:disabled:text-slate-500 disabled:hover:bg-transparent disabled:cursor-default flex items-center justify-between gap-2 !opacity-100"
                  >
                    <span className="inline-flex items-center gap-2.5 min-w-0">
                      <Layers
                        className={`w-3.5 h-3.5 shrink-0 ${
                          activePageVersionCount === 0
                            ? 'text-slate-400 dark:text-slate-500'
                            : 'text-[#0F62FE]'
                        }`}
                      />
                      <span className="truncate">
                        <u>V</u>ersões de Página
                      </span>
                    </span>
                    {activePageVersionCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-[#EFF5FF] dark:bg-[#0F62FE]/25 text-[#0F62FE] dark:text-[#7CC4FF] text-[11px] font-bold tabular-nums shrink-0">
                        {activePageVersionCount}
                      </span>
                    )}
                  </button>

                  <div className="my-1 border-t border-[#E0E4EC] dark:border-[#233046]" />

                  <button
                    type="button"
                    role="menuitem"
                    data-list-row-btn="true"
                    disabled={sectionVersionCount === 0}
                    onClick={() => {
                      setOpenMenu(null);
                      onClearSectionVersions();
                    }}
                    className="w-full text-left px-3 py-1.5 text-xs text-[#1E293B] dark:text-slate-100 hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] disabled:text-slate-400 dark:disabled:text-slate-500 disabled:hover:bg-transparent disabled:cursor-default flex items-center justify-between gap-2 pl-9 !opacity-100"
                  >
                    <span className="truncate">
                      Excluir Todas as Ver<u>s</u>ões na Seção
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    data-list-row-btn="true"
                    disabled
                    className="w-full text-left px-3 py-1.5 text-xs text-[#1E293B] dark:text-slate-100 hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] disabled:text-slate-400 dark:disabled:text-slate-500 disabled:hover:bg-transparent disabled:cursor-default flex items-center justify-between gap-2 pl-9 !opacity-100"
                  >
                    <span className="truncate">
                      Excluir Todas as Versões no <u>G</u>rupo de Seção
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    data-list-row-btn="true"
                    disabled={notebookVersionCount === 0}
                    onClick={() => {
                      setOpenMenu(null);
                      onClearNotebookVersions();
                    }}
                    className="w-full text-left px-3 py-1.5 text-xs text-[#1E293B] dark:text-slate-100 hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] disabled:text-slate-400 dark:disabled:text-slate-500 disabled:hover:bg-transparent disabled:cursor-default flex items-center justify-between gap-2 pl-9 !opacity-100"
                  >
                    <span className="truncate">
                      Excluir Todas as Versões no <u>B</u>loco de Anotações
                    </span>
                  </button>

                  <div className="my-1 border-t border-[#E0E4EC] dark:border-[#233046]" />

                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={historyDisabled}
                    data-list-row-btn="true"
                    onClick={() => {
                      setOpenMenu(null);
                      onToggleHistoryDisabled();
                    }}
                    className="w-full text-left px-3 py-1.5 text-xs text-[#1E293B] dark:text-slate-100 hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] flex items-center justify-between gap-2 pl-9 !opacity-100"
                  >
                    <span className="truncate">
                      Desativar o <u>H</u>istórico para Este Notebook
                    </span>
                    {historyDisabled && <Check className="w-3.5 h-3.5 text-[#0F62FE] shrink-0" />}
                  </button>
                </RibbonFloatingBox>
                </RibbonPopoverPortal>
              )}
            </div>

            {/* Lixeira do Bloco de Anotações */}
            <div className="relative shrink-0">
              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => setOpenMenu((m) => (m === 'histTrash' ? null : 'histTrash'))}
                className={RIBBON_FLAT_BTN}
              >
                <Trash2 className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                <span>Lixeira do Bloco de Anotações</span>
                {(trashedPageCount > 0 || trashedNotebooks.length > 0) && (
                  <span className="px-1 rounded bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 text-[11px] font-bold tabular-nums">
                    {trashedPageCount + trashedNotebooks.length}
                  </span>
                )}
                <ChevronDown className="w-3 h-3 text-slate-500 dark:text-slate-400" />
              </button>
              {openMenu === 'histTrash' && (
                <RibbonPopoverPortal>
                <RibbonFloatingBox
                  ariaLabel="Lixeira do Bloco de Anotações"
                  className="bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#233046] rounded-lg shadow-xl py-1 w-72"
                >
                  <button
                    type="button"
                    role="menuitem"
                    data-list-row-btn="true"
                    onClick={() => {
                      setOpenMenu(null);
                      onOpenNotebookTrash();
                    }}
                    className="w-full text-left px-3 py-1.5 text-xs text-[#1E293B] dark:text-slate-100 hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] flex items-center gap-2"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-[#0F62FE]" />
                    <span>Lixeira do Bloco de Anotações</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    data-list-row-btn="true"
                    disabled={trashedPageCount === 0}
                    onClick={() => {
                      setOpenMenu(null);
                      onEmptyNotebookTrash();
                    }}
                    className="w-full text-left px-3 py-1.5 text-xs text-[#1E293B] dark:text-slate-100 hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] disabled:opacity-40 flex items-center gap-2"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                    <span>Esvaziar Lixeira</span>
                  </button>
                </RibbonFloatingBox>
                </RibbonPopoverPortal>
              )}
            </div>

            <div className="h-5 w-px bg-[#CBD5E1] dark:bg-slate-700 mx-0.5 shrink-0" />

            {/* Edições Recentes */}
            <div className="relative shrink-0">
              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => setOpenMenu((m) => (m === 'histRecent' ? null : 'histRecent'))}
                className={RIBBON_FLAT_BTN}
              >
                <History className="w-3.5 h-3.5 text-[#0F62FE]" />
                <span>Edições Recentes</span>
                <ChevronDown className="w-3 h-3 text-slate-500 dark:text-slate-400" />
              </button>
              {openMenu === 'histRecent' && (
                <RibbonPopoverPortal>
                <RibbonFloatingBox
                  ariaLabel="Edições Recentes"
                  className="bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#233046] rounded-lg shadow-xl py-1 w-72"
                >
                  {RECENT_EDIT_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      role="menuitem"
                      data-list-row-btn="true"
                      onClick={() => {
                        setOpenMenu(null);
                        onOpenRecentEdits(opt.id);
                      }}
                      className="w-full text-left px-3 py-1.5 text-xs text-[#1E293B] dark:text-slate-100 hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A]"
                    >
                      {opt.label}
                    </button>
                  ))}
                </RibbonFloatingBox>
                </RibbonPopoverPortal>
              )}
            </div>

            {/* Encontrar por Autor */}
            <button
              type="button"
              data-list-row-btn="true"
              onClick={() => {
                setOpenMenu(null);
                onOpenFindByAuthor();
              }}
              className={RIBBON_FLAT_BTN}
            >
              <UserSearch className="w-3.5 h-3.5 text-[#0F62FE]" />
              <span>Encontrar por Autor</span>
            </button>

            {/* Ocultar Autores */}
            <button
              type="button"
              data-list-row-btn="true"
              aria-pressed={!showAuthors}
              onClick={onToggleShowAuthors}
              className={!showAuthors ? RIBBON_FLAT_BTN_ACTIVE : RIBBON_FLAT_BTN}
            >
              <UserMinus className="w-3.5 h-3.5" />
              <span>Ocultar Autores</span>
            </button>

            <div className="h-5 w-px bg-[#CBD5E1] dark:bg-slate-700 mx-0.5 shrink-0" />

            {/* Marcar como Lida */}
            <div className="relative shrink-0">
              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => setOpenMenu((m) => (m === 'histUnread' ? null : 'histUnread'))}
                className={RIBBON_FLAT_BTN}
              >
                <CheckCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>Marcar como Lida</span>
                <ChevronDown className="w-3 h-3 text-slate-500 dark:text-slate-400" />
              </button>
              {openMenu === 'histUnread' && (
                <RibbonPopoverPortal>
                <RibbonFloatingBox
                  ariaLabel="Marcar como Lida"
                  className="bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#233046] rounded-lg shadow-xl py-1 w-80"
                >
                  <button
                    type="button"
                    role="menuitem"
                    data-list-row-btn="true"
                    onClick={() => {
                      setOpenMenu(null);
                      onToggleActivePageUnread();
                    }}
                    className="w-full text-left px-3 py-1.5 text-xs text-[#1E293B] dark:text-slate-100 hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] flex items-center gap-2"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#0F62FE]" />
                    <span>
                      {activePageIsUnread
                        ? 'Marcar como Lida (Ctrl+Q)'
                        : 'Marcar como Não Lida (Ctrl+Q)'}
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    data-list-row-btn="true"
                    disabled={unreadCount === 0}
                    onClick={() => {
                      setOpenMenu(null);
                      onMarkNotebookAsRead();
                    }}
                    className="w-full text-left px-3 py-1.5 text-xs text-[#1E293B] dark:text-slate-100 hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] disabled:opacity-40 flex items-center gap-2"
                  >
                    <CheckCheck className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Marcar Bloco de Anotações como Lido</span>
                  </button>
                  <div className="my-1 border-t border-[#E0E4EC] dark:border-[#233046]" />
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={showUnreadHighlights}
                    data-list-row-btn="true"
                    onClick={() => {
                      setOpenMenu(null);
                      onToggleShowUnreadHighlights();
                    }}
                    className="w-full text-left px-3 py-1.5 text-xs text-[#1E293B] dark:text-slate-100 hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] flex items-center gap-2"
                  >
                    <span className="w-4 h-4 inline-flex items-center justify-center">
                      {showUnreadHighlights && <Check className="w-3.5 h-3.5 text-[#0F62FE]" />}
                    </span>
                    <span>Mostrar Alterações Não Lidas deste Bloco de Anotações</span>
                  </button>
                </RibbonFloatingBox>
                </RibbonPopoverPortal>
              )}
            </div>
          </>
        )}

        {activeRibbon === 'revisao' && (
          <>
            {/* Ortografia */}
            <button
              type="button"
              data-list-row-btn="true"
              onMouseDown={keepFocus}
              onClick={() => {
                setOpenMenu(null);
                onOpenReviewPanel('spell');
              }}
              className={RIBBON_FLAT_BTN}
            >
              <SpellCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>Ortografia</span>
            </button>

            {/* Dicionário de Sinônimos */}
            <button
              type="button"
              data-list-row-btn="true"
              onMouseDown={keepFocus}
              onClick={() => {
                setOpenMenu(null);
                onOpenReviewPanel('thesaurus');
              }}
              className={RIBBON_FLAT_BTN}
            >
              <BookOpen className="w-3.5 h-3.5 text-[#0F62FE]" />
              <span>Dicionário de Sinônimos</span>
            </button>

            <div className="h-5 w-px bg-[#CBD5E1] dark:bg-slate-700 mx-0.5 shrink-0" />

            {/* Traduzir */}
            <div className="relative shrink-0">
              <button
                type="button"
                data-list-row-btn="true"
                onMouseDown={keepFocus}
                onClick={() => setOpenMenu((m) => (m === 'revTranslate' ? null : 'revTranslate'))}
                className={RIBBON_FLAT_BTN}
              >
                <Languages className="w-3.5 h-3.5 text-[#0F62FE]" />
                <span>Traduzir</span>
                <ChevronDown className="w-3 h-3 text-slate-500 dark:text-slate-400" />
              </button>
              {openMenu === 'revTranslate' && (
                <RibbonPopoverPortal>
                <RibbonFloatingBox
                  ariaLabel="Traduzir"
                  className="bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#233046] rounded-lg shadow-xl py-1 w-56"
                >
                  <button
                    type="button"
                    role="menuitem"
                    data-list-row-btn="true"
                    onMouseDown={keepFocus}
                    onClick={() => {
                      setOpenMenu(null);
                      onOpenReviewPanel('translate', 'selection');
                    }}
                    className="w-full text-left px-3 py-1.5 text-xs text-[#1E293B] dark:text-slate-100 hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A]"
                  >
                    Traduzir Texto Selecionado
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    data-list-row-btn="true"
                    onClick={() => {
                      setOpenMenu(null);
                      onOpenReviewPanel('translate', 'page');
                    }}
                    className="w-full text-left px-3 py-1.5 text-xs text-[#1E293B] dark:text-slate-100 hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A]"
                  >
                    Traduzir Página Inteira
                  </button>
                </RibbonFloatingBox>
                </RibbonPopoverPortal>
              )}
            </div>

            {/* Idioma */}
            <div className="relative shrink-0">
              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => setOpenMenu((m) => (m === 'revLanguage' ? null : 'revLanguage'))}
                className={RIBBON_FLAT_BTN}
              >
                <Languages className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                <span>Idioma</span>
                <span className="text-[11px] font-bold text-[#0F62FE]">
                  {SPELL_LANGUAGE_OPTIONS.find((l) => l.id === spellLanguage)?.short}
                </span>
                <ChevronDown className="w-3 h-3 text-slate-500 dark:text-slate-400" />
              </button>
              {openMenu === 'revLanguage' && (
                <RibbonPopoverPortal>
                <RibbonFloatingBox
                  ariaLabel="Idioma de revisão"
                  className="bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#233046] rounded-lg shadow-xl py-1 w-48"
                >
                  {SPELL_LANGUAGE_OPTIONS.map((lang) => (
                    <button
                      key={lang.id}
                      type="button"
                      role="menuitem"
                      data-list-row-btn="true"
                      onClick={() => {
                        onChangeSpellLanguage(lang.id);
                        setOpenMenu(null);
                      }}
                      className="w-full text-left px-3 py-1.5 text-xs text-[#1E293B] dark:text-slate-100 hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] flex items-center justify-between"
                    >
                      <span>{lang.label}</span>
                      {spellLanguage === lang.id && <Check className="w-3.5 h-3.5 text-[#0F62FE]" />}
                    </button>
                  ))}
                </RibbonFloatingBox>
                </RibbonPopoverPortal>
              )}
            </div>

            <div className="h-5 w-px bg-[#CBD5E1] dark:bg-slate-700 mx-0.5 shrink-0" />

            {/* Senha */}
            <button
              type="button"
              data-list-row-btn="true"
              aria-pressed={isSectionProtected}
              onClick={() => {
                setOpenMenu(null);
                onOpenSectionPasswordModal();
              }}
              className={isSectionProtected ? RIBBON_FLAT_BTN_ACTIVE : RIBBON_FLAT_BTN}
            >
              <Lock className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
              <span>Senha</span>
            </button>

            <div className="h-5 w-px bg-[#CBD5E1] dark:bg-slate-700 mx-0.5 shrink-0" />

            {/* Anotações Vinculadas */}
            <button
              type="button"
              data-list-row-btn="true"
              onClick={() => {
                setOpenMenu(null);
                onOpenReviewPanel('linked');
              }}
              className={RIBBON_FLAT_BTN}
            >
              <Link2 className="w-3.5 h-3.5 text-[#7719AA]" />
              <span>Anotações Vinculadas</span>
            </button>
          </>
        )}

        {activeRibbon === 'exibir' && (
          <>
            {/* Guias Layout */}
            <div className="relative shrink-0">
              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => setOpenMenu((m) => (m === 'viewLayout' ? null : 'viewLayout'))}
                className={RIBBON_FLAT_BTN}
              >
                <LayoutPanelLeft className="w-3.5 h-3.5 text-[#0F62FE]" />
                <span>Guias Layout</span>
                <ChevronDown className="w-3 h-3 text-slate-500 dark:text-slate-400" />
              </button>
              {openMenu === 'viewLayout' && (
                <RibbonPopoverPortal>
                <RibbonFloatingBox
                  ariaLabel="Layout das guias"
                  className="bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#233046] rounded-lg shadow-xl py-1 w-48"
                >
                  <button
                    type="button"
                    role="menuitem"
                    data-list-row-btn="true"
                    onClick={() => {
                      onChangeTabsLayout('vertical');
                      setOpenMenu(null);
                    }}
                    className="w-full text-left px-3 py-1.5 text-xs text-[#1E293B] dark:text-slate-100 hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] flex items-center justify-between gap-2"
                  >
                    <span className="inline-flex items-center gap-2">
                      <PanelLeft className="w-3.5 h-3.5 text-[#0F62FE]" />
                      <span>Guias Verticais</span>
                    </span>
                    {tabsLayout === 'vertical' && <Check className="w-3.5 h-3.5 text-[#0F62FE]" />}
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    data-list-row-btn="true"
                    onClick={() => {
                      onChangeTabsLayout('horizontal');
                      setOpenMenu(null);
                    }}
                    className="w-full text-left px-3 py-1.5 text-xs text-[#1E293B] dark:text-slate-100 hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] flex items-center justify-between gap-2"
                  >
                    <span className="inline-flex items-center gap-2">
                      <LayoutPanelLeft className="w-3.5 h-3.5 text-[#0F62FE]" />
                      <span>Guias Horizontais</span>
                    </span>
                    {tabsLayout === 'horizontal' && <Check className="w-3.5 h-3.5 text-[#0F62FE]" />}
                  </button>
                </RibbonFloatingBox>
                </RibbonPopoverPortal>
              )}
            </div>

            <div className="h-5 w-px bg-[#CBD5E1] dark:bg-slate-700 mx-0.5 shrink-0" />

            {/* Zoom group */}
            <div className="flex items-center gap-1 shrink-0">
              <span className="text-xs text-slate-600 dark:text-slate-300 font-medium px-0.5 whitespace-nowrap">
                Zoom:
              </span>
              <select
                aria-label="Nível de zoom"
                value={zoomPageWidth ? 'page-width' : String(zoomPercent)}
                onChange={(e) => {
                  if (e.target.value === 'page-width') {
                    onSetZoomPageWidth();
                  } else {
                    onSetZoomPercent(Number(e.target.value));
                  }
                }}
                className="h-7 rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#161F30] px-1.5 text-xs text-[#1E293B] dark:text-slate-100 focus:border-[#0F62FE] focus:outline-none"
              >
                {ZOOM_PRESETS.map((pct) => (
                  <option key={pct} value={String(pct)}>
                    {pct}%
                  </option>
                ))}
                <option value="page-width">Largura</option>
              </select>
              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => onSetZoomPercent(Math.min(200, zoomPercent + 15))}
                title="Aumentar zoom"
                aria-label="Aumentar zoom"
                className="p-1.5 rounded hover:bg-[#E2E8F0] dark:hover:bg-white/15 text-[#1E293B] dark:text-[#E2E8F0] transition-colors cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => onSetZoomPercent(Math.max(50, zoomPercent - 15))}
                title="Reduzir zoom"
                aria-label="Reduzir zoom"
                className="p-1.5 rounded hover:bg-[#E2E8F0] dark:hover:bg-white/15 text-[#1E293B] dark:text-[#E2E8F0] transition-colors cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => onSetZoomPercent(100)}
                title="Redefinir zoom para 100%"
                className={`${RIBBON_FLAT_BTN} tabular-nums`}
              >
                <FileText className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                <span>100%</span>
              </button>
            </div>

            <div className="h-5 w-px bg-[#CBD5E1] dark:bg-slate-700 mx-0.5 shrink-0" />

            {/* Linhas da Régua (matching screenshot) */}
            <div className="relative shrink-0">
              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => {
                  setShowRuleColorSubmenu(false);
                  setOpenMenu((m) => (m === 'viewRuleLines' ? null : 'viewRuleLines'));
                }}
                className={RIBBON_FLAT_BTN}
              >
                <Ruler className="w-3.5 h-3.5 text-[#0F62FE]" />
                <span>Linhas da Régua</span>
                <ChevronDown className="w-3 h-3 text-slate-500 dark:text-slate-400" />
              </button>
              {openMenu === 'viewRuleLines' && (
                <RibbonPopoverPortal>
                <RibbonFloatingBox
                  ariaLabel="Linhas da Régua"
                  constrainHeight={false}
                  className="bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#233046] rounded-lg shadow-xl p-2.5 w-64 space-y-2.5"
                >
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold text-[#003865] dark:text-[#7CC4FF]">
                      Linhas da Régua
                    </p>
                    <div className="grid grid-cols-5 gap-1.5">
                      {(
                        [
                          { id: 'none', label: 'Nenhum', step: 0 },
                          { id: 'ruled_narrow', label: 'Estreita', step: 5 },
                          { id: 'ruled_standard', label: 'Padrão', step: 7 },
                          { id: 'ruled_wide', label: 'Larga', step: 10 },
                          { id: 'ruled_college', label: 'Ampla', step: 13 },
                        ] as const
                      ).map((opt) => {
                        const isSel = activeRuleLines === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            role="menuitem"
                            data-list-row-btn="true"
                            title={opt.label}
                            onClick={() => {
                              onSetRuleLines(opt.id);
                              setOpenMenu(null);
                            }}
                            className={`h-10 rounded border flex items-center justify-center text-[11px] font-semibold overflow-hidden ${
                              isSel
                                ? 'border-[#0F62FE] ring-2 ring-[#0F62FE]/30 bg-[#EFF5FF] dark:bg-[#1E2E4A]'
                                : 'border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#111927] hover:border-[#0F62FE]'
                            }`}
                            style={
                              opt.step > 0
                                ? {
                                    backgroundImage: `linear-gradient(90deg, transparent 8px, rgba(225,29,72,0.5) 8px, rgba(225,29,72,0.5) 9px, transparent 9px), repeating-linear-gradient(to bottom, transparent 0, transparent ${
                                      opt.step - 1
                                    }px, rgba(59,130,246,0.55) ${opt.step - 1}px, rgba(59,130,246,0.55) ${
                                      opt.step
                                    }px)`,
                                  }
                                : undefined
                            }
                          >
                            {opt.step === 0 ? (
                              <span className="text-[11px] text-slate-600 dark:text-slate-300">
                                Nenhum
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold text-[#003865] dark:text-[#7CC4FF]">
                      Linhas de Grade
                    </p>
                    <div className="grid grid-cols-4 gap-1.5">
                      {(
                        [
                          { id: 'grid_sm', label: 'Grade Fina', step: 5 },
                          { id: 'grid_md', label: 'Grade Média', step: 8 },
                          { id: 'grid_lg', label: 'Grade Larga', step: 11 },
                          { id: 'grid_xl', label: 'Grade Ampla', step: 15 },
                        ] as const
                      ).map((opt) => {
                        const isSel = activeRuleLines === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            role="menuitem"
                            data-list-row-btn="true"
                            title={opt.label}
                            onClick={() => {
                              onSetRuleLines(opt.id);
                              setOpenMenu(null);
                            }}
                            className={`h-10 rounded border ${
                              isSel
                                ? 'border-[#0F62FE] ring-2 ring-[#0F62FE]/30'
                                : 'border-[#CBD5E1] dark:border-[#334155] hover:border-[#0F62FE]'
                            } bg-white dark:bg-[#111927]`}
                            style={{
                              backgroundImage:
                                'linear-gradient(to right, rgba(59,130,246,0.5) 1px, transparent 1px), linear-gradient(to bottom, rgba(59,130,246,0.5) 1px, transparent 1px)',
                              backgroundSize: `${opt.step}px ${opt.step}px`,
                            }}
                          />
                        );
                      })}
                    </div>
                  </div>

                  <div
                    ref={ruleColorSubmenuAnchorRef}
                    className="pt-1.5 border-t border-[#E0E4EC] dark:border-[#233046] space-y-1 relative"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      data-list-row-btn="true"
                      onMouseEnter={() => setShowRuleColorSubmenu(true)}
                      onClick={() => setShowRuleColorSubmenu((v) => !v)}
                      className="w-full text-left px-2 py-1.5 text-xs rounded text-[#1E293B] dark:text-slate-100 hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] flex items-center justify-between"
                    >
                      <span>Cor da Linha de Regra</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>

                    {showRuleColorSubmenu && (
                      <div
                        role="menu"
                        aria-label="Cor da Linha de Regra"
                        className={`sm:absolute sm:top-0 ${
                          ruleColorSubmenuSide === 'left'
                            ? 'sm:right-full sm:mr-1.5'
                            : 'sm:left-full sm:ml-1.5'
                        } z-[9999] bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#233046] rounded-lg shadow-xl py-1 w-48 max-w-[calc(100vw-24px)] max-h-72 overflow-y-auto`}
                      >
                        {RULE_LINE_COLORS.map((col) => {
                          const isColSel = activeRuleLineColor === col.id;
                          return (
                            <button
                              key={col.id}
                              type="button"
                              role="menuitem"
                              data-list-row-btn="true"
                              onClick={() => {
                                onSetRuleLineColor(col.id);
                                setShowRuleColorSubmenu(false);
                                setOpenMenu(null);
                              }}
                              className="w-full text-left px-2.5 py-1.5 text-xs text-[#1E293B] dark:text-slate-100 hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] flex items-center gap-2"
                            >
                              <span className="w-3.5 h-3.5 inline-flex items-center justify-center shrink-0">
                                {isColSel && <Check className="w-3 h-3 text-[#0F62FE]" />}
                              </span>
                              {col.swatch && (
                                <span
                                  className="w-3 h-3 rounded-xs border border-black/15 shrink-0"
                                  style={{ backgroundColor: col.swatch }}
                                />
                              )}
                              <span className="truncate">{col.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <button
                      type="button"
                      role="menuitemcheckbox"
                      aria-checked={alwaysCreateRuleLines}
                      data-list-row-btn="true"
                      onClick={() => {
                        onToggleAlwaysCreateRuleLines();
                        setOpenMenu(null);
                      }}
                      className="w-full text-left px-2 py-1.5 text-xs rounded text-[#1E293B] dark:text-slate-100 hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] flex items-center gap-2"
                    >
                      <span className="w-3.5 h-3.5 inline-flex items-center justify-center shrink-0">
                        {alwaysCreateRuleLines && <Check className="w-3.5 h-3.5 text-[#0F62FE]" />}
                      </span>
                      <span className="leading-tight">
                        Sempre Criar Páginas com Linhas de Regra
                      </span>
                    </button>
                  </div>
                </RibbonFloatingBox>
                </RibbonPopoverPortal>
              )}
            </div>

            {/* Cor da Página */}
            <div className="relative shrink-0">
              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => setOpenMenu((m) => (m === 'viewPageColor' ? null : 'viewPageColor'))}
                className={RIBBON_FLAT_BTN}
              >
                <PaintBucket className="w-3.5 h-3.5 text-[#0F62FE]" />
                <span>Cor da Página</span>
                <ChevronDown className="w-3 h-3 text-slate-500 dark:text-slate-400" />
              </button>
              {openMenu === 'viewPageColor' && (
                <RibbonPopoverPortal>
                <RibbonFloatingBox
                  ariaLabel="Cor da Página"
                  className="bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#233046] rounded-lg shadow-xl py-1 w-52"
                >
                  {PAGE_COLOR_OPTIONS.map((col) => {
                    const isSel = activePageColor === col.id;
                    return (
                      <button
                        key={col.id}
                        type="button"
                        role="menuitem"
                        data-list-row-btn="true"
                        onClick={() => {
                          onSetPageColor(col.id);
                          setOpenMenu(null);
                        }}
                        className="w-full text-left px-3 py-1.5 text-xs text-[#1E293B] dark:text-slate-100 hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] flex items-center justify-between gap-2"
                      >
                        <span className="inline-flex items-center gap-2">
                          <span
                            className="w-3.5 h-3.5 rounded-xs border border-slate-300 dark:border-slate-600 shrink-0"
                            style={{
                              backgroundColor: col.swatch === 'transparent' ? undefined : col.swatch,
                            }}
                          />
                          <span>{col.label}</span>
                        </span>
                        {isSel && <Check className="w-3.5 h-3.5 text-[#0F62FE]" />}
                      </button>
                    );
                  })}
                </RibbonFloatingBox>
                </RibbonPopoverPortal>
              )}
            </div>

            <div className="h-5 w-px bg-[#CBD5E1] dark:bg-slate-700 mx-0.5 shrink-0" />

            {/* Nova Anotação Rápida */}
            <button
              type="button"
              data-list-row-btn="true"
              onClick={() => {
                setOpenMenu(null);
                onOpenQuickStickyNote();
              }}
              className={RIBBON_FLAT_BTN}
            >
              <StickyNote className="w-3.5 h-3.5 text-amber-500" />
              <span>Nova Anotação Rápida</span>
            </button>
          </>
        )}

        <button
          type="button"
          data-list-row-btn="true"
          onMouseDown={keepFocus}
          onClick={() => {
            setOpenMenu(null);
            setIsRibbonExpanded(false);
            setRibbonDirection('none');
          }}
          title="Recolher faixa de opções (Esc)"
          aria-label="Recolher faixa de opções"
          className="ml-auto p-1 rounded text-slate-500 dark:text-slate-400 hover:text-[#003865] dark:hover:text-white hover:bg-[#E2E8F0] dark:hover:bg-white/15 transition-colors shrink-0 cursor-pointer"
        >
          <ChevronUp className="w-3.5 h-3.5" />
        </button>
      </div>
      </div>
      )}

      {/* Portal Notebook Switcher / Creator / 30-Day Recovery Trash */}
      {notebookMenuAnchor &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={notebookPortalRef}
            role="menu"
            aria-label="Gerenciar cadernos"
            style={{
              position: 'fixed',
              top: notebookMenuAnchor.top,
              left: notebookMenuAnchor.left,
            }}
            className="z-[9999] w-[340px] max-w-[calc(100vw-16px)] bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#233046] rounded-lg shadow-2xl p-3 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#E0E4EC] dark:border-[#233046] pb-2">
              <div className="flex items-center gap-1.5 font-bold text-[#003865] dark:text-[#7CC4FF]">
                <BookOpen className="w-3.5 h-3.5 text-[#0F62FE]" />
                <span>Meus Cadernos ({notebooks.length})</span>
              </div>
              {trashedNotebooks.length > 0 && (
                <button
                  type="button"
                  data-list-row-btn="true"
                  onClick={() => setShowTrashSection((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold transition-colors !opacity-100 ${
                    showTrashSection
                      ? 'bg-[#EFF5FF] text-[#0F62FE]'
                      : 'text-slate-500 hover:text-[#003865] hover:bg-slate-100'
                  }`}
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Lixeira ({trashedNotebooks.length})</span>
                </button>
              )}
            </div>

            {/* Active notebooks list */}
            <div className="max-h-52 overflow-y-auto space-y-1">
              {notebooks.length === 0 ? (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 py-2 text-center">
                  Nenhum caderno ativo. Crie um novo abaixo ou restaure da lixeira.
                </p>
              ) : (
                notebooks.map((nb) => {
                  const isActive = nb.id === activeNotebookId;
                  const isRenaming = renamingNotebookId === nb.id;
                  const isConfirmDelete = confirmDeleteNotebookId === nb.id;
                  const totalPages = nb.tabs.reduce((acc, t) => acc + t.pages.length, 0);

                  return (
                    <div
                      key={nb.id}
                      className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-md border transition-colors ${
                        isActive
                          ? 'bg-[#EFF5FF] dark:bg-[#1C273A] border-[#0F62FE]/40'
                          : 'bg-white dark:bg-[#111927] border-transparent hover:border-[#CBD5E1] dark:hover:border-[#334155] hover:bg-slate-50 dark:hover:bg-[#172133]'
                      }`}
                    >
                      {isRenaming ? (
                        <div className="flex-1 flex items-center gap-1">
                          <input
                            type="text"
                            autoFocus
                            value={renameNotebookDraft}
                            onChange={(e) => setRenameNotebookDraft(e.target.value)}
                            onBlur={() => commitRenameNotebookItem(nb.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitRenameNotebookItem(nb.id);
                              if (e.key === 'Escape') setRenamingNotebookId(null);
                            }}
                            aria-label="Novo nome do caderno"
                            className="flex-1 h-7 px-2 text-xs bg-white dark:bg-[#0F172A] border border-[#0F62FE] rounded text-[#1E293B] dark:text-slate-100 focus:outline-none"
                          />
                          <button
                            type="button"
                            data-list-row-btn="true"
                            onClick={() => commitRenameNotebookItem(nb.id)}
                            className="p-1 text-emerald-600 dark:text-emerald-400 !opacity-100"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : isConfirmDelete ? (
                        <div className="flex-1 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 truncate">
                            Mover para lixeira?
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              data-list-row-btn="true"
                              onClick={() => {
                                onDeleteNotebook(nb.id);
                                setConfirmDeleteNotebookId(null);
                              }}
                              className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold !opacity-100"
                            >
                              Excluir
                            </button>
                            <button
                              type="button"
                              data-list-row-btn="true"
                              onClick={() => setConfirmDeleteNotebookId(null)}
                              className="px-2 py-0.5 rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#1C273A] text-slate-600 dark:text-slate-200 text-[11px] !opacity-100"
                            >
                              Não
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            data-list-row-btn="true"
                            onClick={() => {
                              onSelectNotebook(nb.id);
                              setNotebookMenuAnchor(null);
                            }}
                            className="flex-1 text-left min-w-0 flex items-center gap-2 !opacity-100"
                          >
                            <span className="w-5 h-5 rounded bg-[#003865] dark:bg-[#0F62FE] text-white text-[11px] font-bold inline-flex items-center justify-center shrink-0">
                              B
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="font-semibold text-[#003865] dark:text-slate-100 truncate">
                                {nb.title}
                              </p>
                              <p className="text-[11px] text-slate-400 tabular-nums">
                                {nb.tabs.length} seção(ões) · {totalPages} página(s)
                              </p>
                            </div>
                            {isActive && <Check className="w-3.5 h-3.5 text-[#0F62FE] shrink-0" />}
                          </button>

                          <div className="flex items-center gap-0.5 shrink-0">
                            <button
                              type="button"
                              data-list-row-btn="true"
                              onClick={() => {
                                setRenamingNotebookId(nb.id);
                                setRenameNotebookDraft(nb.title);
                                setConfirmDeleteNotebookId(null);
                              }}
                              title="Renomear caderno"
                              aria-label={`Renomear caderno ${nb.title}`}
                              className="p-1 text-slate-400 hover:text-[#0F62FE] !opacity-100"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              data-list-row-btn="true"
                              onClick={() => setConfirmDeleteNotebookId(nb.id)}
                              title="Excluir caderno (recuperável por 30 dias)"
                              aria-label={`Excluir caderno ${nb.title}`}
                              className="p-1 text-slate-400 hover:text-rose-600 !opacity-100"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Create new notebook form */}
            <form
              onSubmit={handleCreateNotebookSubmit}
              className="pt-2 border-t border-[#E0E4EC] dark:border-[#233046] flex items-center gap-1.5"
            >
              <input
                type="text"
                value={newNotebookTitle}
                onChange={(e) => setNewNotebookTitle(e.target.value)}
                placeholder="Nome do novo caderno..."
                aria-label="Nome do novo caderno"
                className="flex-1 min-w-0 h-8 rounded border border-[#CBD5E1] bg-white dark:bg-[#111927] px-2.5 text-xs text-[#1E293B] dark:text-slate-100 focus:border-[#0F62FE] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!newNotebookTitle.trim()}
                className="inline-flex items-center gap-1 h-8 px-2.5 rounded text-xs font-semibold text-white bg-[#0F62FE] hover:bg-[#0043CE] disabled:bg-slate-300 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Criar</span>
              </button>
            </form>

            {/* 30-Day Recovery Trash Section */}
            {trashedNotebooks.length > 0 && (showTrashSection || notebooks.length === 0) && (
              <div className="pt-2 border-t border-[#E0E4EC] dark:border-[#233046] space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                    Lixeira (recuperação em até 30 dias)
                  </span>
                </div>
                <div className="max-h-40 overflow-y-auto space-y-1.5">
                  {trashedNotebooks.map((entry) => {
                    const daysLeft = getTrashDaysRemaining(entry.expiresAt);
                    return (
                      <div
                        key={entry.notebook.id}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-slate-50 dark:bg-[#111927] border border-[#E0E4EC] dark:border-[#233046]"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-700 dark:text-slate-200 truncate">
                            {entry.notebook.title}
                          </p>
                          <p className="text-[11px] text-amber-700 dark:text-amber-400">
                            Expira em {daysLeft} {daysLeft === 1 ? 'dia' : 'dias'}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            data-list-row-btn="true"
                            onClick={() => {
                              onRestoreNotebook(entry.notebook.id);
                              setNotebookMenuAnchor(null);
                            }}
                            title="Restaurar caderno"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#EFF5FF] text-[#0F62FE] hover:bg-[#DCE9FF] text-[11px] font-semibold !opacity-100"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Restaurar</span>
                          </button>
                          <button
                            type="button"
                            data-list-row-btn="true"
                            onClick={() => onPermanentDeleteNotebook(entry.notebook.id)}
                            title="Excluir definitivamente"
                            aria-label={`Excluir definitivamente ${entry.notebook.title}`}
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
          </div>,
          document.body
        )}

      <SymbolPickerModal
        isOpen={isSymbolModalOpen}
        recentSymbols={recentSymbols}
        onInsertSymbol={(sym, font) => handleInsertSymbolGlyph(sym, font)}
        onClose={() => setIsSymbolModalOpen(false)}
      />
    </div>
  );
});
