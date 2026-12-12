import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Accessibility,
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bell,
  Bold,
  BookOpen,
  BookOpenCheck,
  CalendarClock,
  Captions,
  Check,
  CheckCheck,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Columns2,
  Copy,
  Eraser,
  ExternalLink,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  FileX2,
  Grid3x3,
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
  Maximize2,
  MoonStar,
  Outdent,
  PaintBucket,
  PanelLeft,
  Paperclip,
  Pencil,
  Pin,
  Plus,
  Redo2,
  RotateCcw,
  Ruler,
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
import { NOTEBOOK_PAGE_TEMPLATES, type NotebookPageTemplate } from '../../utils/notebookEditor';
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
import type { CloudSyncStatus } from '../../utils/notebookCloudSync';

export type RibbonSection =
  | 'arquivo'
  | 'inicio'
  | 'inserir'
  | 'historico'
  | 'revisao'
  | 'exibir'
  | 'checklist'
  | 'lembretes';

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
  pendingReminderCount: number;
  overdueReminderCount: number;
  saveStatus: 'saved' | 'saving';
  cloudStatus?: CloudSyncStatus;
  onExecCommand: (command: string, value?: string) => void;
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
  onImportSpreadsheet: (file: File) => void;
  onInsertImageFile: (file: File) => void;
  onInsertImageUrl: (url: string) => void;
  onApplyPageTemplate: (tpl: NotebookPageTemplate) => void;
  onOpenNewReminder: () => void;
  onToggleChecklistPanel: () => void;
  isChecklistOpen: boolean;
  onToggleGlobalSearch: () => void;
  onCopyPageText: () => void;
  onShowPageDetails: () => void;
  // Histórico props
  activePageVersionCount: number;
  activePageIsUnread: boolean;
  unreadCount: number;
  trashedPageCount: number;
  historyDisabled: boolean;
  showAuthors: boolean;
  showUnreadHighlights: boolean;
  onOpenPageVersions: () => void;
  onSavePageVersionNow: () => void;
  onClearPageVersions: () => void;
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
  onToggleCanvasTheme: () => void;
  onOpenNewDockedWindow: () => void;
  onOpenNewBrowserWindow: () => void;
  onOpenQuickStickyNote: () => void;
  onToggleKeepAlwaysVisible: () => void;
}

const FONT_FAMILIES = [
  { label: 'Calibri / Sans', value: '"Public Sans", Calibri, sans-serif' },
  { label: 'Plus Jakarta', value: '"Plus Jakarta Sans", sans-serif' },
  { label: 'Serifada (Georgia)', value: 'Georgia, serif' },
  { label: 'Monoespaçada', value: '"JetBrains Mono", monospace' },
];

const FONT_SIZES = [
  { label: '12', execValue: '2' },
  { label: '14', execValue: '3' },
  { label: '16', execValue: '4' },
  { label: '20', execValue: '5' },
  { label: '24', execValue: '6' },
  { label: '32', execValue: '7' },
];

export const NotebookRibbon: React.FC<NotebookRibbonProps> = ({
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
  pendingReminderCount,
  overdueReminderCount,
  saveStatus,
  cloudStatus,
  onExecCommand,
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
  onImportSpreadsheet,
  onInsertImageFile,
  onInsertImageUrl,
  onApplyPageTemplate,
  onOpenNewReminder,
  onToggleChecklistPanel,
  isChecklistOpen,
  onToggleGlobalSearch,
  onCopyPageText,
  onShowPageDetails,
  activePageVersionCount,
  activePageIsUnread,
  unreadCount,
  trashedPageCount,
  historyDisabled,
  showAuthors,
  showUnreadHighlights,
  onOpenPageVersions,
  onSavePageVersionNow,
  onClearPageVersions,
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
  onToggleCanvasTheme,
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
    | 'styles'
    | 'tags'
    | 'table'
    | 'image'
    | 'templates'
    | 'link'
    | 'datetime'
    | 'histVersions'
    | 'histTrash'
    | 'histRecent'
    | 'histUnread'
    | 'revTranslate'
    | 'revLanguage'
    | 'viewLayout'
    | 'viewRuleLines'
    | 'viewPageColor'
  >(null);
  const [showRuleColorSubmenu, setShowRuleColorSubmenu] = useState(false);

  const [hoverTable, setHoverTable] = useState<{ r: number; c: number }>({ r: 3, c: 3 });
  const [lastTextColor, setLastTextColor] = useState('#FFFF00');
  const [lastHighlightColor, setLastHighlightColor] = useState('#FFFF00');
  const [linkText, setLinkText] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [imageUrlInput, setImageUrlInput] = useState('');

  const ribbonRef = useRef<HTMLDivElement>(null);
  const notebookBtnRef = useRef<HTMLButtonElement>(null);
  const notebookPortalRef = useRef<HTMLDivElement>(null);
  const attachInputRef = useRef<HTMLInputElement>(null);
  const spreadsheetInputRef = useRef<HTMLInputElement>(null);
  const imageFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setTitleDraft(notebookTitle);
  }, [notebookTitle]);

  useEffect(() => {
    if (!openMenu && !notebookMenuAnchor) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const inRibbon = ribbonRef.current?.contains(target);
      const inNbPortal = notebookPortalRef.current?.contains(target);
      if (!inRibbon && !inNbPortal) {
        setOpenMenu(null);
        setNotebookMenuAnchor(null);
        setConfirmDeleteNotebookId(null);
        setRenamingNotebookId(null);
      } else if (openMenu && !inRibbon) {
        setOpenMenu(null);
      } else if (notebookMenuAnchor && !inNbPortal && !notebookBtnRef.current?.contains(target)) {
        setNotebookMenuAnchor(null);
        setConfirmDeleteNotebookId(null);
        setRenamingNotebookId(null);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
        setNotebookMenuAnchor(null);
        setConfirmDeleteNotebookId(null);
        setRenamingNotebookId(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [notebookMenuAnchor, openMenu]);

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

  const handleInsertLinkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUrl = linkUrl.trim();
    if (!/^https?:\/\//i.test(cleanUrl)) return;
    const label = (linkText.trim() || cleanUrl)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    const safeHref = cleanUrl.replace(/"/g, '&quot;');
    onInsertHtml(`<a href="${safeHref}" target="_blank" rel="noopener noreferrer">${label}</a> `);
    setLinkText('');
    setLinkUrl('');
    setOpenMenu(null);
  };

  const handleInsertImageUrlSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = imageUrlInput.trim();
    if (!/^https:\/\//i.test(clean)) return;
    onInsertImageUrl(clean);
    setImageUrlInput('');
    setOpenMenu(null);
  };

  return (
    <div ref={ribbonRef} className="border-b border-[#E0E4EC] bg-[#F8FAFC] select-none">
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

      {/* Row 1: All on the SAME single line: [B] Caderno | Ribbon Tabs | BasisNote (centered) | Utilities */}
      <div className="px-3 sm:px-4 h-12 flex items-center justify-between gap-2 border-b border-[#E0E4EC] dark:border-[#233046] bg-white dark:bg-[#161F30] relative whitespace-nowrap overflow-hidden [&_button]:transition-opacity [&_button]:duration-150 [&_button:hover]:opacity-70 [&_button:active]:opacity-50">
        {/* Left: Notebook Switcher + Ribbon Tabs */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 z-10 shrink">
          {/* Notebook name & selector */}
          <div className="flex items-center gap-1.5 shrink-0">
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
                className="h-7 px-2 text-xs sm:text-sm font-bold text-[#003865] bg-white border border-[#0F62FE] rounded focus:outline-none"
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
                className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-[#003865] dark:text-[#7CC4FF] hover:text-[#0F62FE] hover:opacity-70 active:opacity-50 transition-opacity max-w-[120px] sm:max-w-[160px] cursor-pointer"
              >
                <span className="truncate">{hasActiveNotebook ? notebookTitle : 'Sem caderno ativo'}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                    notebookMenuAnchor ? 'rotate-180' : ''
                  }`}
                />
              </button>
            )}
          </div>

          <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 shrink-0 hidden sm:block" />

          {/* Ribbon section navigation tabs */}
          <nav
            aria-label="Faixa de opções do Bloco de Notas"
            className="flex items-center gap-0.5 overflow-x-auto min-w-0"
          >
            {(
              [
                { id: 'arquivo', label: 'Arquivo' },
                { id: 'inicio', label: 'Página Inicial' },
                { id: 'inserir', label: 'Inserir' },
                { id: 'historico', label: 'Histórico' },
                { id: 'revisao', label: 'Revisão' },
                { id: 'exibir', label: 'Exibir' },
                { id: 'checklist', label: 'Checklist' },
                { id: 'lembretes', label: 'Lembretes' },
              ] as const
            ).map((tab) => {
              const isActive = activeRibbon === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-list-row-btn="true"
                  onClick={() => {
                    setOpenMenu(null);
                    onSelectRibbon(tab.id);
                  }}
                  className={`px-2 sm:px-2.5 py-1 text-xs font-semibold rounded transition-all whitespace-nowrap shrink-0 inline-flex items-center gap-1 hover:opacity-70 active:opacity-50 cursor-pointer ${
                    isActive
                      ? 'bg-[#EFF5FF] dark:bg-[#1C273A] text-[#003865] dark:text-[#7CC4FF] font-bold shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-[#003865] dark:hover:text-white hover:bg-slate-50 dark:hover:bg-[#1E293B]'
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.id === 'lembretes' && pendingReminderCount > 0 && (
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold tabular-nums ${
                        overdueReminderCount > 0
                          ? 'bg-rose-600 text-white'
                          : 'bg-[#0F62FE] text-white'
                      }`}
                    >
                      {pendingReminderCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Center: Program Title BasisNote in the exact style of the attachment */}
        <div className="absolute left-1/2 -translate-x-1/2 pointer-events-none flex items-center justify-center z-0">
          <h1 className="text-xs font-bold text-[#003865] dark:text-[#7CC4FF] tracking-tight whitespace-nowrap">
            BasisNote
          </h1>
        </div>

        {/* Right: utilities (Save status, Search, Bell) */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 z-10">
          <span
            className="text-[11px] text-slate-400 tabular-nums hidden xl:inline"
            title={
              cloudStatus === 'table_missing'
                ? 'Aguardando criação da tabela no Supabase pelo administrador'
                : cloudStatus === 'offline'
                  ? 'Sem conexão com a nuvem — salvo no navegador'
                  : undefined
            }
          >
            {saveStatus === 'saving' || cloudStatus === 'syncing'
              ? 'Sincronizando...'
              : cloudStatus === 'cloud'
                ? 'Salvo na nuvem'
                : cloudStatus === 'offline'
                  ? 'Salvo localmente (offline)'
                  : 'Salvo localmente'}
          </span>
          <button
            type="button"
            data-list-row-btn="true"
            onClick={onToggleGlobalSearch}
            title="Buscar em todas as abas e páginas"
            className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 text-xs font-medium text-[#003865] dark:text-slate-200 bg-slate-100 dark:bg-[#1E293B] hover:bg-[#EFF5FF] dark:hover:bg-[#233046] hover:opacity-70 active:opacity-50 rounded transition-all cursor-pointer"
          >
            <Search className="w-3.5 h-3.5 text-[#0F62FE]" />
            <span className="hidden sm:inline">Buscar</span>
          </button>
          <button
            type="button"
            data-list-row-btn="true"
            onClick={() => onSelectRibbon('lembretes')}
            title="Abrir lembretes agendados"
            className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 text-xs font-semibold rounded transition-all hover:opacity-70 active:opacity-50 cursor-pointer ${
              overdueReminderCount > 0
                ? 'bg-rose-50 text-rose-700 border border-rose-200'
                : 'bg-slate-100 dark:bg-[#1E293B] text-[#003865] dark:text-slate-200 hover:bg-[#EFF5FF]'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            <span>{pendingReminderCount}</span>
          </button>
        </div>
      </div>

      {/* Row 2: Active Ribbon Commands (hidden when Arquivo Backstage is open) */}
      {activeRibbon !== 'arquivo' && (
      <div className="nb-ribbon-row2 px-3 py-2 flex flex-wrap items-center gap-1.5 min-h-[46px]">
        {activeRibbon === 'inicio' && (
          <>
            {/* Undo / Redo / Clear formatting */}
            <div className="flex items-center gap-0.5 pr-1.5 border-r border-[#CBD5E1]">
              <button
                type="button"
                data-list-row-btn="true"
                onMouseDown={keepFocus}
                onClick={() => onExecCommand('undo')}
                title="Desfazer (Ctrl+Z)"
                className="p-1.5 rounded hover:bg-white text-slate-700"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-list-row-btn="true"
                onMouseDown={keepFocus}
                onClick={() => onExecCommand('redo')}
                title="Refazer (Ctrl+Y)"
                className="p-1.5 rounded hover:bg-white text-slate-700"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-list-row-btn="true"
                onMouseDown={keepFocus}
                onClick={() => onExecCommand('removeFormat')}
                title="Limpar formatação"
                className="p-1.5 rounded hover:bg-white text-slate-700"
              >
                <Eraser className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Font family & size */}
            <div className="flex items-center gap-1 pr-1.5 border-r border-[#CBD5E1]">
              <select
                aria-label="Fonte"
                defaultValue={FONT_FAMILIES[0].value}
                onChange={(e) => onExecCommand('fontName', e.target.value)}
                className="h-7 rounded border border-[#CBD5E1] bg-white px-2 text-xs text-[#1E293B] focus:border-[#0F62FE] focus:outline-none"
              >
                {FONT_FAMILIES.map((f) => (
                  <option key={f.label} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Tamanho da fonte"
                defaultValue="3"
                onChange={(e) => onExecCommand('fontSize', e.target.value)}
                className="h-7 rounded border border-[#CBD5E1] bg-white px-1.5 text-xs text-[#1E293B] focus:border-[#0F62FE] focus:outline-none"
              >
                {FONT_SIZES.map((s) => (
                  <option key={s.label} value={s.execValue}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            {/* B / I / U / S */}
            <div className="flex items-center gap-0.5 pr-1.5 border-r border-[#CBD5E1]">
              <button
                type="button"
                data-list-row-btn="true"
                onMouseDown={keepFocus}
                onClick={() => onExecCommand('bold')}
                title="Negrito (Ctrl+B)"
                className="p-1.5 rounded hover:bg-white text-slate-700"
              >
                <Bold className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-list-row-btn="true"
                onMouseDown={keepFocus}
                onClick={() => onExecCommand('italic')}
                title="Itálico (Ctrl+I)"
                className="p-1.5 rounded hover:bg-white text-slate-700"
              >
                <Italic className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-list-row-btn="true"
                onMouseDown={keepFocus}
                onClick={() => onExecCommand('underline')}
                title="Sublinhado (Ctrl+U)"
                className="p-1.5 rounded hover:bg-white text-slate-700"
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
                  className="inline-flex flex-col items-center justify-center px-1.5 py-1 rounded-l hover:bg-white text-slate-700"
                >
                  <Highlighter className="w-3.5 h-3.5 text-slate-700" />
                  <span
                    className="w-4 h-1 rounded-[1px] mt-0.5 border border-slate-300/60"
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
                  className="inline-flex items-center px-0.5 py-1.5 rounded-r hover:bg-white text-slate-600"
                >
                  <ChevronDown className="w-3 h-3" />
                </button>
                {openMenu === 'highlight' && (
                  <HighlightColorDropdown
                    activeColor={lastHighlightColor}
                    onKeepFocus={keepFocus}
                    onSelectColor={(color) => {
                      setLastHighlightColor(color);
                      onExecCommand('hiliteColor', color);
                      setOpenMenu(null);
                    }}
                  />
                )}
              </div>
            </div>

            {/* Lists, indent & alignment */}
            <div className="flex items-center gap-0.5 pr-1.5 border-r border-[#CBD5E1]">

              <button
                type="button"
                data-list-row-btn="true"
                onMouseDown={keepFocus}
                onClick={() => onExecCommand('insertOrderedList')}
                title="Numeração"
                className="p-1.5 rounded hover:bg-white text-slate-700"
              >
                <ListOrdered className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-list-row-btn="true"
                onMouseDown={keepFocus}
                onClick={() => onExecCommand('outdent')}
                title="Diminuir recuo"
                className="p-1.5 rounded hover:bg-white text-slate-700"
              >
                <Outdent className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-list-row-btn="true"
                onMouseDown={keepFocus}
                onClick={() => onExecCommand('indent')}
                title="Aumentar recuo"
                className="p-1.5 rounded hover:bg-white text-slate-700"
              >
                <Indent className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-list-row-btn="true"
                onMouseDown={keepFocus}
                onClick={() => onExecCommand('justifyLeft')}
                title="Alinhar à esquerda"
                className="p-1.5 rounded hover:bg-white text-slate-700"
              >
                <AlignLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-list-row-btn="true"
                onMouseDown={keepFocus}
                onClick={() => onExecCommand('justifyCenter')}
                title="Centralizar"
                className="p-1.5 rounded hover:bg-white text-slate-700"
              >
                <AlignCenter className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-list-row-btn="true"
                onMouseDown={keepFocus}
                onClick={() => onExecCommand('justifyRight')}
                title="Alinhar à direita"
                className="p-1.5 rounded hover:bg-white text-slate-700"
              >
                <AlignRight className="w-3.5 h-3.5" />
              </button>

            </div>

            {/* Tags & Styles */}
            <div className="flex items-center gap-1 pr-1.5 border-r border-[#CBD5E1]">
              <button
                type="button"
                data-list-row-btn="true"
                onMouseDown={keepFocus}
                onClick={onInsertInlineTask}
                title="Inserir caixa de seleção (Pendência) no texto"
                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-[#003865] bg-white border border-[#CBD5E1] hover:border-[#0F62FE] rounded"
              >
                <CheckSquare className="w-3.5 h-3.5 text-[#0F62FE]" />
                <span>Pendente</span>
              </button>

              <div className="relative">
                <button
                  type="button"
                  data-list-row-btn="true"
                  onMouseDown={keepFocus}
                  onClick={() => setOpenMenu((m) => (m === 'tags' ? null : 'tags'))}
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-[#003865] bg-white border border-[#CBD5E1] hover:border-[#0F62FE] rounded"
                >
                  <NoteTagButtonIcon className="w-4 h-4 text-[#003865] dark:text-[#7CC4FF]" />
                  <span>Rótulos</span>
                  <ChevronDown className="w-3 h-3" />
                </button>
                {openMenu === 'tags' && (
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
                )}
              </div>

              <div className="relative">
                <button
                  type="button"
                  data-list-row-btn="true"
                  onMouseDown={keepFocus}
                  onClick={() => setOpenMenu((m) => (m === 'styles' ? null : 'styles'))}
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-[#003865] bg-white border border-[#CBD5E1] hover:border-[#0F62FE] rounded"
                >
                  <NoteStyleButtonIcon className="w-4 h-4 text-[#003865] dark:text-[#7CC4FF]" />
                  <span>Estilos</span>
                  <ChevronDown className="w-3 h-3" />
                </button>
                {openMenu === 'styles' && (
                  <NoteStylesDropdown
                    onKeepFocus={keepFocus}
                    onSelectStyle={(styleId) => {
                      onApplyStyleTag(styleId);
                      setOpenMenu(null);
                    }}
                  />
                )}
              </div>
            </div>

            {/* Copy & Page details */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                data-list-row-btn="true"
                onClick={onCopyPageText}
                title="Copiar texto da página"
                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-[#003865] hover:bg-white rounded"
              >
                <Copy className="w-3.5 h-3.5 text-[#0F62FE]" />
                <span>Copiar</span>
              </button>
              <button
                type="button"
                data-list-row-btn="true"
                onClick={onShowPageDetails}
                title="Detalhes da página"
                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-[#003865] hover:bg-white rounded"
              >
                <Info className="w-3.5 h-3.5 text-[#0F62FE]" />
                <span>Detalhes</span>
              </button>
            </div>
          </>
        )}

        {activeRibbon === 'inserir' && (
          <>
            {/* Table grid picker */}
            <div className="relative">
              <button
                type="button"
                data-list-row-btn="true"
                onMouseDown={keepFocus}
                onClick={() => setOpenMenu((m) => (m === 'table' ? null : 'table'))}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#003865] bg-white border border-[#CBD5E1] hover:border-[#0F62FE] rounded"
              >
                <Table2 className="w-3.5 h-3.5 text-[#0F62FE]" />
                <span>Tabela</span>
                <ChevronDown className="w-3 h-3" />
              </button>
              {openMenu === 'table' && (
                <div className="absolute left-0 mt-1.5 z-40 bg-white border border-[#CBD5E1] rounded-lg shadow-lg p-3 w-48">
                  <p className="text-[11px] font-semibold text-[#003865] mb-2">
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
                                : 'bg-slate-50 border-[#CBD5E1]'
                            }`}
                          />
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Insert Space / Divider */}
            <button
              type="button"
              data-list-row-btn="true"
              onMouseDown={keepFocus}
              onClick={() => onInsertHtml('<hr /><p><br></p>')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#003865] bg-white border border-[#CBD5E1] hover:border-[#0F62FE] rounded"
            >
              <SeparatorHorizontal className="w-3.5 h-3.5 text-[#0F62FE]" />
              <span>Inserir Espaço / Divisor</span>
            </button>

            {/* File Attachment */}
            <button
              type="button"
              data-list-row-btn="true"
              onClick={() => attachInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#003865] bg-white border border-[#CBD5E1] hover:border-[#0F62FE] rounded"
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
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#003865] bg-white border border-[#CBD5E1] hover:border-[#0F62FE] rounded"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>Planilha</span>
            </button>

            {/* Images */}
            <div className="relative">
              <button
                type="button"
                data-list-row-btn="true"
                onMouseDown={keepFocus}
                onClick={() => setOpenMenu((m) => (m === 'image' ? null : 'image'))}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#003865] bg-white border border-[#CBD5E1] hover:border-[#0F62FE] rounded"
              >
                <ImageIcon className="w-3.5 h-3.5 text-[#0F62FE]" />
                <span>Imagens</span>
                <ChevronDown className="w-3 h-3" />
              </button>
              {openMenu === 'image' && (
                <div className="absolute left-0 mt-1.5 z-40 bg-white border border-[#CBD5E1] rounded-lg shadow-lg p-3 w-72 space-y-2.5">
                  <button
                    type="button"
                    data-list-row-btn="true"
                    onClick={() => {
                      setOpenMenu(null);
                      imageFileInputRef.current?.click();
                    }}
                    className="w-full px-3 py-2 text-xs font-semibold text-[#003865] bg-[#EFF5FF] hover:bg-[#DCE9FF] rounded text-left"
                  >
                    Carregar imagem do computador...
                  </button>
                  <form onSubmit={handleInsertImageUrlSubmit} className="space-y-1.5 pt-1 border-t border-[#E0E4EC]">
                    <label className="block text-[11px] font-medium text-slate-500">
                      Ou inserir por URL (HTTPS):
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="url"
                        value={imageUrlInput}
                        onChange={(e) => setImageUrlInput(e.target.value)}
                        placeholder="https://..."
                        className="flex-1 h-7 rounded border border-[#CBD5E1] px-2 text-xs text-[#1E293B]"
                      />
                      <button
                        type="submit"
                        className="px-2.5 h-7 text-xs font-semibold text-white bg-[#0F62FE] rounded"
                      >
                        OK
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>

            {/* Page Templates */}
            <div className="relative">
              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => setOpenMenu((m) => (m === 'templates' ? null : 'templates'))}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#003865] bg-white border border-[#CBD5E1] hover:border-[#0F62FE] rounded"
              >
                <FileText className="w-3.5 h-3.5 text-[#7719AA]" />
                <span>Modelos de Página</span>
                <ChevronDown className="w-3 h-3" />
              </button>
              {openMenu === 'templates' && (
                <div className="absolute left-0 mt-1.5 z-40 bg-white border border-[#CBD5E1] rounded-lg shadow-lg py-1 w-72">
                  {NOTEBOOK_PAGE_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      data-list-row-btn="true"
                      onClick={() => {
                        onApplyPageTemplate(tpl);
                        setOpenMenu(null);
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-[#EFF5FF]"
                    >
                      <p className="text-xs font-semibold text-[#003865]">{tpl.name}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">{tpl.description}</p>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Link */}
            <div className="relative">
              <button
                type="button"
                data-list-row-btn="true"
                onMouseDown={keepFocus}
                onClick={() => setOpenMenu((m) => (m === 'link' ? null : 'link'))}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#003865] bg-white border border-[#CBD5E1] hover:border-[#0F62FE] rounded"
              >
                <Link2 className="w-3.5 h-3.5 text-[#0F62FE]" />
                <span>Link</span>
              </button>
              {openMenu === 'link' && (
                <form
                  onSubmit={handleInsertLinkSubmit}
                  className="absolute left-0 mt-1.5 z-40 bg-white border border-[#CBD5E1] rounded-lg shadow-lg p-3 w-72 space-y-2"
                >
                  <input
                    type="text"
                    value={linkText}
                    onChange={(e) => setLinkText(e.target.value)}
                    placeholder="Texto de exibição"
                    className="w-full h-8 rounded border border-[#CBD5E1] px-2.5 text-xs text-[#1E293B]"
                  />
                  <input
                    type="url"
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    placeholder="https://..."
                    required
                    className="w-full h-8 rounded border border-[#CBD5E1] px-2.5 text-xs font-mono text-[#1E293B]"
                  />
                  <div className="flex justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setOpenMenu(null)}
                      className="px-2.5 py-1 text-xs text-slate-600 rounded border border-[#CBD5E1]"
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
                </form>
              )}
            </div>

            {/* Date & Time */}
            <div className="relative">
              <button
                type="button"
                data-list-row-btn="true"
                onMouseDown={keepFocus}
                onClick={() => setOpenMenu((m) => (m === 'datetime' ? null : 'datetime'))}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#003865] bg-white border border-[#CBD5E1] hover:border-[#0F62FE] rounded"
              >
                <CalendarClock className="w-3.5 h-3.5 text-[#0F62FE]" />
                <span>Data e Hora</span>
                <ChevronDown className="w-3 h-3" />
              </button>
              {openMenu === 'datetime' && (
                <div className="absolute left-0 mt-1.5 z-40 bg-white border border-[#CBD5E1] rounded-lg shadow-lg py-1 w-44">
                  <button
                    type="button"
                    data-list-row-btn="true"
                    onMouseDown={keepFocus}
                    onClick={() => insertFormattedDateTime('date')}
                    className="w-full text-left px-3 py-1.5 text-xs text-[#1E293B] hover:bg-[#EFF5FF]"
                  >
                    Somente Data
                  </button>
                  <button
                    type="button"
                    data-list-row-btn="true"
                    onMouseDown={keepFocus}
                    onClick={() => insertFormattedDateTime('time')}
                    className="w-full text-left px-3 py-1.5 text-xs text-[#1E293B] hover:bg-[#EFF5FF]"
                  >
                    Somente Hora
                  </button>
                  <button
                    type="button"
                    data-list-row-btn="true"
                    onMouseDown={keepFocus}
                    onClick={() => insertFormattedDateTime('both')}
                    className="w-full text-left px-3 py-1.5 text-xs text-[#1E293B] hover:bg-[#EFF5FF]"
                  >
                    Data e Hora
                  </button>
                </div>
              )}
            </div>

            {/* Quick schedule reminder */}
            <button
              type="button"
              data-list-row-btn="true"
              onClick={onOpenNewReminder}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-[#003865] bg-[#EFF5FF] border border-[#0F62FE]/40 hover:border-[#0F62FE] rounded"
            >
              <Bell className="w-3.5 h-3.5 text-[#0F62FE]" />
              <span>Agendar Lembrete</span>
            </button>
          </>
        )}

        {activeRibbon === 'historico' && (
          <>
            {/* Versões de Página */}
            <div className="relative">
              <button
                type="button"
                data-list-row-btn="true"
                onClick={() =>
                  setOpenMenu((m) => (m === 'histVersions' ? null : 'histVersions'))
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#003865] bg-white border border-[#CBD5E1] hover:border-[#0F62FE] rounded"
              >
                <Layers className="w-3.5 h-3.5 text-[#0F62FE]" />
                <span>Versões de Página</span>
                {activePageVersionCount > 0 && (
                  <span className="px-1 rounded bg-[#EFF5FF] text-[#0F62FE] text-[10px] font-bold tabular-nums">
                    {activePageVersionCount}
                  </span>
                )}
                <ChevronDown className="w-3 h-3" />
              </button>
              {openMenu === 'histVersions' && (
                <div
                  role="menu"
                  className="absolute left-0 mt-1.5 z-40 bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#233046] rounded-lg shadow-xl py-1 w-64"
                >
                  <button
                    type="button"
                    role="menuitem"
                    data-list-row-btn="true"
                    onClick={() => {
                      setOpenMenu(null);
                      onOpenPageVersions();
                    }}
                    className="w-full text-left px-3 py-1.5 text-xs text-[#1E293B] dark:text-slate-100 hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] flex items-center gap-2"
                  >
                    <History className="w-3.5 h-3.5 text-[#0F62FE]" />
                    <span>Abrir Versões de Página...</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    data-list-row-btn="true"
                    onClick={() => {
                      setOpenMenu(null);
                      onSavePageVersionNow();
                    }}
                    className="w-full text-left px-3 py-1.5 text-xs text-[#1E293B] dark:text-slate-100 hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] flex items-center gap-2"
                  >
                    <FileCheck2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Salvar Versão Atual Agora</span>
                  </button>
                  <div className="my-1 border-t border-[#E0E4EC] dark:border-[#233046]" />
                  <button
                    type="button"
                    role="menuitem"
                    data-list-row-btn="true"
                    disabled={activePageVersionCount === 0}
                    onClick={() => {
                      setOpenMenu(null);
                      onClearPageVersions();
                    }}
                    className="w-full text-left px-3 py-1.5 text-xs text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-40 flex items-center gap-2"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Excluir Versões desta Página</span>
                  </button>
                </div>
              )}
            </div>

            {/* Lixeira do Bloco de Anotações */}
            <div className="relative">
              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => setOpenMenu((m) => (m === 'histTrash' ? null : 'histTrash'))}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#003865] bg-white border border-[#CBD5E1] hover:border-[#0F62FE] rounded"
              >
                <Trash2 className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                <span>Lixeira do Bloco de Anotações</span>
                {(trashedPageCount > 0 || trashedNotebooks.length > 0) && (
                  <span className="px-1 rounded bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 text-[10px] font-bold tabular-nums">
                    {trashedPageCount + trashedNotebooks.length}
                  </span>
                )}
                <ChevronDown className="w-3 h-3" />
              </button>
              {openMenu === 'histTrash' && (
                <div
                  role="menu"
                  className="absolute left-0 mt-1.5 z-40 bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#233046] rounded-lg shadow-xl py-1 w-72"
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
                  <div className="my-1 border-t border-[#E0E4EC] dark:border-[#233046]" />
                  <button
                    type="button"
                    role="menuitem"
                    data-list-row-btn="true"
                    onClick={() => {
                      setOpenMenu(null);
                      onToggleHistoryDisabled();
                    }}
                    className="w-full text-left px-3 py-1.5 text-xs text-[#1E293B] dark:text-slate-100 hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] flex items-center justify-between gap-2"
                  >
                    <span>Desativar o Histórico para Este Notebook</span>
                    {historyDisabled && <Check className="w-3.5 h-3.5 text-[#0F62FE] shrink-0" />}
                  </button>
                </div>
              )}
            </div>

            <div className="h-5 w-px bg-[#CBD5E1] dark:bg-slate-700 mx-0.5" />

            {/* Edições Recentes */}
            <div className="relative">
              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => setOpenMenu((m) => (m === 'histRecent' ? null : 'histRecent'))}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#003865] bg-white border border-[#CBD5E1] hover:border-[#0F62FE] rounded"
              >
                <History className="w-3.5 h-3.5 text-[#0F62FE]" />
                <span>Edições Recentes</span>
                <ChevronDown className="w-3 h-3" />
              </button>
              {openMenu === 'histRecent' && (
                <div
                  role="menu"
                  className="absolute left-0 mt-1.5 z-40 bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#233046] rounded-lg shadow-xl py-1 w-72"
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
                </div>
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
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#003865] bg-white border border-[#CBD5E1] hover:border-[#0F62FE] rounded"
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
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border ${
                !showAuthors
                  ? 'bg-[#0F62FE] text-white border-[#0F62FE]'
                  : 'bg-white text-[#003865] border-[#CBD5E1] hover:border-[#0F62FE]'
              }`}
            >
              <UserMinus className="w-3.5 h-3.5" />
              <span>Ocultar Autores</span>
            </button>

            <div className="h-5 w-px bg-[#CBD5E1] dark:bg-slate-700 mx-0.5" />

            {/* Marcar como Lida */}
            <div className="relative">
              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => setOpenMenu((m) => (m === 'histUnread' ? null : 'histUnread'))}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#003865] bg-white border border-[#CBD5E1] hover:border-[#0F62FE] rounded"
              >
                <CheckCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>Marcar como Lida</span>
                <ChevronDown className="w-3 h-3" />
              </button>
              {openMenu === 'histUnread' && (
                <div
                  role="menu"
                  className="absolute left-0 mt-1.5 z-40 bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#233046] rounded-lg shadow-xl py-1 w-80"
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
                </div>
              )}
            </div>

            {/* Próxima Não Lida */}
            <button
              type="button"
              data-list-row-btn="true"
              disabled={unreadCount === 0}
              onClick={onGoToNextUnread}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#003865] bg-white border border-[#CBD5E1] hover:border-[#0F62FE] disabled:opacity-40 rounded"
            >
              <FileText className="w-3.5 h-3.5 text-[#0F62FE]" />
              <span>Próxima Não Lida</span>
              {unreadCount > 0 && (
                <span className="px-1 rounded bg-[#0F62FE] text-white text-[10px] font-bold tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>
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
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#003865] bg-white border border-[#CBD5E1] hover:border-[#0F62FE] rounded"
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
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#003865] bg-white border border-[#CBD5E1] hover:border-[#0F62FE] rounded"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#0F62FE]" />
              <span>Dicionário de Sinônimos</span>
            </button>

            <div className="h-5 w-px bg-[#CBD5E1] dark:bg-slate-700 mx-0.5" />

            {/* Verificar Acessibilidade */}
            <button
              type="button"
              data-list-row-btn="true"
              onClick={() => {
                setOpenMenu(null);
                onOpenReviewPanel('accessibility');
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#003865] bg-white border border-[#CBD5E1] hover:border-[#0F62FE] rounded"
            >
              <Accessibility className="w-3.5 h-3.5 text-[#0F62FE]" />
              <span>Verificar Acessibilidade</span>
            </button>

            <div className="h-5 w-px bg-[#CBD5E1] dark:bg-slate-700 mx-0.5" />

            {/* Traduzir */}
            <div className="relative">
              <button
                type="button"
                data-list-row-btn="true"
                onMouseDown={keepFocus}
                onClick={() => setOpenMenu((m) => (m === 'revTranslate' ? null : 'revTranslate'))}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#003865] bg-white border border-[#CBD5E1] hover:border-[#0F62FE] rounded"
              >
                <Languages className="w-3.5 h-3.5 text-[#0F62FE]" />
                <span>Traduzir</span>
                <ChevronDown className="w-3 h-3" />
              </button>
              {openMenu === 'revTranslate' && (
                <div
                  role="menu"
                  className="absolute left-0 mt-1.5 z-40 bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#233046] rounded-lg shadow-xl py-1 w-56"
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
                </div>
              )}
            </div>

            {/* Idioma */}
            <div className="relative">
              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => setOpenMenu((m) => (m === 'revLanguage' ? null : 'revLanguage'))}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#003865] bg-white border border-[#CBD5E1] hover:border-[#0F62FE] rounded"
              >
                <Languages className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                <span>Idioma</span>
                <span className="text-[10px] font-bold text-[#0F62FE]">
                  {SPELL_LANGUAGE_OPTIONS.find((l) => l.id === spellLanguage)?.short}
                </span>
                <ChevronDown className="w-3 h-3" />
              </button>
              {openMenu === 'revLanguage' && (
                <div
                  role="menu"
                  className="absolute left-0 mt-1.5 z-40 bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#233046] rounded-lg shadow-xl py-1 w-48"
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
                </div>
              )}
            </div>

            <div className="h-5 w-px bg-[#CBD5E1] dark:bg-slate-700 mx-0.5" />

            {/* Senha */}
            <button
              type="button"
              data-list-row-btn="true"
              aria-pressed={isSectionProtected}
              onClick={() => {
                setOpenMenu(null);
                onOpenSectionPasswordModal();
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border ${
                isSectionProtected
                  ? 'bg-[#EFF5FF] text-[#003865] border-[#0F62FE]/50'
                  : 'bg-white text-[#003865] border-[#CBD5E1] hover:border-[#0F62FE]'
              }`}
            >
              <Lock className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
              <span>Senha</span>
            </button>

            <div className="h-5 w-px bg-[#CBD5E1] dark:bg-slate-700 mx-0.5" />

            {/* Anotações Vinculadas */}
            <button
              type="button"
              data-list-row-btn="true"
              onClick={() => {
                setOpenMenu(null);
                onOpenReviewPanel('linked');
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#003865] bg-white border border-[#CBD5E1] hover:border-[#0F62FE] rounded"
            >
              <Link2 className="w-3.5 h-3.5 text-[#7719AA]" />
              <span>Anotações Vinculadas</span>
            </button>
          </>
        )}

        {activeRibbon === 'exibir' && (
          <>
            {/* Encaixar na Área de Trabalho */}
            <button
              type="button"
              data-list-row-btn="true"
              aria-pressed={isDockedMode}
              onClick={onToggleDockedMode}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border ${
                isDockedMode
                  ? 'bg-[#0F62FE] text-white border-[#0F62FE]'
                  : 'bg-white text-[#003865] border-[#CBD5E1] hover:border-[#0F62FE]'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span>Encaixar na Área de Trabalho</span>
            </button>

            {/* Modo de Página Inteira */}
            <button
              type="button"
              data-list-row-btn="true"
              aria-pressed={isFullPageMode}
              onClick={onToggleFullPageMode}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border ${
                isFullPageMode
                  ? 'bg-[#0F62FE] text-white border-[#0F62FE]'
                  : 'bg-white text-[#003865] border-[#CBD5E1] hover:border-[#0F62FE]'
              }`}
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Modo de Página Inteira</span>
            </button>

            <div className="h-5 w-px bg-[#CBD5E1] dark:bg-slate-700 mx-0.5" />

            {/* Guias Layout */}
            <div className="relative">
              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => setOpenMenu((m) => (m === 'viewLayout' ? null : 'viewLayout'))}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#003865] bg-white border border-[#CBD5E1] hover:border-[#0F62FE] rounded"
              >
                <LayoutPanelLeft className="w-3.5 h-3.5 text-[#0F62FE]" />
                <span>Guias Layout</span>
                <ChevronDown className="w-3 h-3" />
              </button>
              {openMenu === 'viewLayout' && (
                <div
                  role="menu"
                  className="absolute left-0 mt-1.5 z-40 bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#233046] rounded-lg shadow-xl py-1 w-48"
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
                </div>
              )}
            </div>

            {/* Leitura Avançada */}
            <button
              type="button"
              data-list-row-btn="true"
              onClick={() => {
                setOpenMenu(null);
                onOpenImmersiveReader();
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#003865] bg-white border border-[#CBD5E1] hover:border-[#0F62FE] rounded"
            >
              <BookOpenCheck className="w-3.5 h-3.5 text-[#0F62FE]" />
              <span>Leitura Avançada</span>
            </button>

            {/* Legendas ao Vivo */}
            <button
              type="button"
              data-list-row-btn="true"
              aria-pressed={isLiveCaptionsOpen}
              onClick={onToggleLiveCaptions}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border ${
                isLiveCaptionsOpen
                  ? 'bg-[#0F62FE] text-white border-[#0F62FE]'
                  : 'bg-white text-[#003865] border-[#CBD5E1] hover:border-[#0F62FE]'
              }`}
            >
              <Captions className="w-3.5 h-3.5" />
              <span>Legendas ao Vivo</span>
            </button>

            <div className="h-5 w-px bg-[#CBD5E1] dark:bg-slate-700 mx-0.5" />

            {/* Zoom group */}
            <div className="flex items-center gap-1">
              <span className="text-xs text-slate-600 dark:text-slate-300 font-medium px-0.5">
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
                className="h-7 rounded border border-[#CBD5E1] bg-white px-1.5 text-xs text-[#1E293B] focus:border-[#0F62FE] focus:outline-none"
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
                className="p-1.5 rounded hover:bg-white text-slate-700"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => onSetZoomPercent(Math.max(50, zoomPercent - 15))}
                title="Reduzir zoom"
                aria-label="Reduzir zoom"
                className="p-1.5 rounded hover:bg-white text-slate-700"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => onSetZoomPercent(100)}
                title="Redefinir zoom para 100%"
                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-[#003865] hover:bg-white rounded tabular-nums"
              >
                <FileText className="w-3.5 h-3.5 text-slate-500" />
                <span>100%</span>
              </button>
            </div>

            <div className="h-5 w-px bg-[#CBD5E1] dark:bg-slate-700 mx-0.5" />

            {/* Linhas da Régua (matching screenshot) */}
            <div className="relative">
              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => {
                  setShowRuleColorSubmenu(false);
                  setOpenMenu((m) => (m === 'viewRuleLines' ? null : 'viewRuleLines'));
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#003865] bg-white border border-[#CBD5E1] hover:border-[#0F62FE] rounded"
              >
                <Ruler className="w-3.5 h-3.5 text-[#0F62FE]" />
                <span>Linhas da Régua</span>
                <ChevronDown className="w-3 h-3" />
              </button>
              {openMenu === 'viewRuleLines' && (
                <div
                  role="menu"
                  className="absolute left-0 mt-1.5 z-40 bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#233046] rounded-lg shadow-xl p-2.5 w-64 space-y-2.5"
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
                            className={`h-10 rounded border flex items-center justify-center text-[10px] font-semibold overflow-hidden ${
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
                              <span className="text-[9px] text-slate-600 dark:text-slate-300">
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

                  <div className="pt-1.5 border-t border-[#E0E4EC] dark:border-[#233046] space-y-1 relative">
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
                        className="sm:absolute sm:left-full sm:top-0 sm:ml-1.5 z-50 bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#233046] rounded-lg shadow-xl py-1 w-48 max-h-72 overflow-y-auto"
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
                </div>
              )}
            </div>

            {/* Cor da Página */}
            <div className="relative">
              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => setOpenMenu((m) => (m === 'viewPageColor' ? null : 'viewPageColor'))}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#003865] bg-white border border-[#CBD5E1] hover:border-[#0F62FE] rounded"
              >
                <PaintBucket className="w-3.5 h-3.5 text-[#0F62FE]" />
                <span>Cor da Página</span>
                <ChevronDown className="w-3 h-3" />
              </button>
              {openMenu === 'viewPageColor' && (
                <div
                  role="menu"
                  className="absolute left-0 mt-1.5 z-40 bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#233046] rounded-lg shadow-xl py-1 w-52"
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
                </div>
              )}
            </div>

            {/* Ocultar Título da Página */}
            <button
              type="button"
              data-list-row-btn="true"
              aria-pressed={activePageHideTitle}
              onClick={onToggleHidePageTitle}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border ${
                activePageHideTitle
                  ? 'bg-[#0F62FE] text-white border-[#0F62FE]'
                  : 'bg-white text-[#003865] border-[#CBD5E1] hover:border-[#0F62FE]'
              }`}
            >
              <FileX2 className="w-3.5 h-3.5" />
              <span>Ocultar Título da Página</span>
            </button>

            <div className="h-5 w-px bg-[#CBD5E1] dark:bg-slate-700 mx-0.5" />

            {/* Modo de Exibição Normal */}
            <button
              type="button"
              data-list-row-btn="true"
              onClick={() => {
                setOpenMenu(null);
                onResetNormalView();
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#003865] bg-white border border-[#CBD5E1] hover:border-[#0F62FE] rounded"
            >
              <LayoutPanelLeft className="w-3.5 h-3.5 text-[#0F62FE]" />
              <span>Modo de Exibição Normal</span>
            </button>

            {/* Largura da Página */}
            <button
              type="button"
              data-list-row-btn="true"
              aria-pressed={zoomPageWidth}
              onClick={() => {
                setOpenMenu(null);
                onSetZoomPageWidth();
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border ${
                zoomPageWidth
                  ? 'bg-[#0F62FE] text-white border-[#0F62FE]'
                  : 'bg-white text-[#003865] border-[#CBD5E1] hover:border-[#0F62FE]'
              }`}
            >
              <Grid3x3 className={`w-3.5 h-3.5 ${zoomPageWidth ? 'text-white' : 'text-[#0F62FE]'}`} />
              <span>Largura da Página</span>
            </button>

            <div className="h-5 w-px bg-[#CBD5E1] dark:bg-slate-700 mx-0.5" />

            {/* Tamanho do Papel... */}
            <button
              type="button"
              data-list-row-btn="true"
              onClick={() => {
                setOpenMenu(null);
                onOpenPaperSizeModal();
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#003865] bg-white border border-[#CBD5E1] hover:border-[#0F62FE] rounded"
            >
              <FileText className="w-3.5 h-3.5 text-[#0F62FE]" />
              <span>Tamanho do Papel...</span>
            </button>

            {/* Alternar tela de fundo */}
            <button
              type="button"
              data-list-row-btn="true"
              onClick={() => {
                setOpenMenu(null);
                onToggleCanvasTheme();
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#003865] bg-white border border-[#CBD5E1] hover:border-[#0F62FE] rounded"
            >
              <MoonStar className="w-3.5 h-3.5 text-[#0F62FE]" />
              <span>Alternar tela de fundo</span>
            </button>

            <div className="h-5 w-px bg-[#CBD5E1] dark:bg-slate-700 mx-0.5" />

            {/* Nova Janela Encaixada */}
            <button
              type="button"
              data-list-row-btn="true"
              onClick={() => {
                setOpenMenu(null);
                onOpenNewDockedWindow();
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#003865] bg-white border border-[#CBD5E1] hover:border-[#0F62FE] rounded"
            >
              <Columns2 className="w-3.5 h-3.5 text-[#0F62FE]" />
              <span>Nova Janela Encaixada</span>
            </button>

            {/* Nova Janela */}
            <button
              type="button"
              data-list-row-btn="true"
              onClick={() => {
                setOpenMenu(null);
                onOpenNewBrowserWindow();
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#003865] bg-white border border-[#CBD5E1] hover:border-[#0F62FE] rounded"
            >
              <ExternalLink className="w-3.5 h-3.5 text-[#0F62FE]" />
              <span>Nova Janela</span>
            </button>

            {/* Nova Anotação Rápida */}
            <button
              type="button"
              data-list-row-btn="true"
              onClick={() => {
                setOpenMenu(null);
                onOpenQuickStickyNote();
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#003865] bg-white border border-[#CBD5E1] hover:border-[#0F62FE] rounded"
            >
              <StickyNote className="w-3.5 h-3.5 text-amber-500" />
              <span>Nova Anotação Rápida</span>
            </button>

            {/* Manter Visível */}
            <button
              type="button"
              data-list-row-btn="true"
              aria-pressed={keepAlwaysVisible}
              onClick={() => {
                setOpenMenu(null);
                onToggleKeepAlwaysVisible();
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border ${
                keepAlwaysVisible
                  ? 'bg-[#0F62FE] text-white border-[#0F62FE]'
                  : 'bg-white text-[#003865] border-[#CBD5E1] hover:border-[#0F62FE]'
              }`}
            >
              <Pin className={`w-3.5 h-3.5 ${keepAlwaysVisible ? 'text-white' : 'text-[#0F62FE]'}`} />
              <span>Manter Visível</span>
            </button>
          </>
        )}

        {activeRibbon === 'checklist' && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-list-row-btn="true"
              onClick={onToggleChecklistPanel}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded border ${
                isChecklistOpen
                  ? 'bg-[#0F62FE] text-white border-[#0F62FE]'
                  : 'bg-white text-[#003865] border-[#CBD5E1] hover:border-[#0F62FE]'
              }`}
            >
              <CheckSquare className="w-3.5 h-3.5" />
              <span>{isChecklistOpen ? 'Ocultar Checklist da Página' : 'Exibir Checklist da Página'}</span>
            </button>
            <button
              type="button"
              data-list-row-btn="true"
              onMouseDown={keepFocus}
              onClick={onInsertInlineTask}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#003865] bg-white border border-[#CBD5E1] hover:border-[#0F62FE] rounded"
            >
              <CheckSquare className="w-3.5 h-3.5 text-[#0F62FE]" />
              <span>Inserir Checkbox no Texto</span>
            </button>
          </div>
        )}

        {activeRibbon === 'lembretes' && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-list-row-btn="true"
              onClick={onOpenNewReminder}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F62FE] hover:bg-[#0043CE] rounded"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>Novo Lembrete Agendado</span>
            </button>
            <span className="text-xs text-slate-500">
              Gerencie os lembretes pendentes, atrasados e concluídos no painel abaixo.
            </span>
          </div>
        )}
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
            className="z-[90] w-[340px] max-w-[calc(100vw-16px)] bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#233046] rounded-lg shadow-2xl p-3 space-y-3 text-xs"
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
                <p className="text-[11px] text-slate-500 py-2 text-center">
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
                          : 'bg-white dark:bg-[#111927] border-transparent hover:border-[#CBD5E1] hover:bg-slate-50'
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
                            className="flex-1 h-7 px-2 text-xs bg-white border border-[#0F62FE] rounded text-[#1E293B] focus:outline-none"
                          />
                          <button
                            type="button"
                            data-list-row-btn="true"
                            onClick={() => commitRenameNotebookItem(nb.id)}
                            className="p-1 text-emerald-600 !opacity-100"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : isConfirmDelete ? (
                        <div className="flex-1 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-rose-600 truncate">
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
                              className="px-2 py-0.5 rounded bg-rose-600 text-white text-[11px] font-semibold !opacity-100"
                            >
                              Excluir
                            </button>
                            <button
                              type="button"
                              data-list-row-btn="true"
                              onClick={() => setConfirmDeleteNotebookId(null)}
                              className="px-2 py-0.5 rounded border border-[#CBD5E1] text-slate-600 text-[11px] !opacity-100"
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
                            <span className="w-5 h-5 rounded bg-[#003865] dark:bg-[#0F62FE] text-white text-[10px] font-bold inline-flex items-center justify-center shrink-0">
                              B
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="font-semibold text-[#003865] dark:text-slate-100 truncate">
                                {nb.title}
                              </p>
                              <p className="text-[10px] text-slate-400 tabular-nums">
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
                          <p className="text-[10px] text-amber-700 dark:text-amber-400">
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
    </div>
  );
};
