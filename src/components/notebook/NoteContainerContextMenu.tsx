import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDownAZ,
  ArrowDownZA,
  ArrowUpDown,
  BookPlus,
  Check,
  ChevronDown,
  ChevronRight,
  Columns3,
  Copy,
  Eraser,
  Grid3X3,
  Highlighter,
  Indent,
  Languages,
  Link2,
  List,
  ListOrdered,
  Mail,
  MessageSquare,
  Outdent,
  PaintBucket,
  Rows3,
  Scissors,
  Sparkles,
  SpellCheck,
  Square,
  Table,
  Trash2,
  User,
  X,
} from 'lucide-react';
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

export interface NoteContextMenuCoords {
  x: number;
  y: number;
  containerId: string;
}

interface NoteContainerContextMenuProps {
  coords: NoteContextMenuCoords;
  authorDisplayName: string;
  authorEmail?: string;
  timestampLabel: string;
  notebookTitle: string;
  pageTitle: string;
  selectedText?: string;
  onExecCommand: (cmd: string, val?: string) => void;
  onApplyStyleTag: (styleId: NoteStyleId) => void;
  onApplyNoteTag: (tag: NotebookTagDefinition | CustomNotebookTag) => void;
  onRemoveNoteTag: () => void;
  onOpenCustomizeTags: () => void;
  customTags?: CustomNotebookTag[];
  personAName?: string;
  personBName?: string;
  onWrapOrInsertTask?: () => void;
  onDeleteSelectionOrContainer: () => void;
  onIgnoreSpell: (word: string) => void;
  onAddToDictionary: (word: string) => void;
  onOpenSpellCheck: () => void;
  onOpenTranslate: () => void;
  onCut: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onLink: () => void;
  onCopyParagraphLink: () => void;
  onCopilotAction: (
    action: 'new-notebook' | 'notes' | 'summarize' | 'tasks' | 'rewrite' | 'highlight' | 'topics'
  ) => void;
  onTableAction: (action: string, param?: string) => void;
  onClose: () => void;
}

const MINI_FONT_FAMILIES = [
  { label: 'Calibri', value: '"Public Sans", Calibri, sans-serif' },
  { label: 'Plus Jakarta', value: '"Plus Jakarta Sans", sans-serif' },
  { label: 'Georgia', value: 'Georgia, serif' },
  { label: 'JetBrains Mono', value: '"JetBrains Mono", monospace' },
];

const MINI_FONT_SIZES = [
  { label: '11', execValue: '2' },
  { label: '14', execValue: '3' },
  { label: '16', execValue: '4' },
  { label: '20', execValue: '5' },
  { label: '24', execValue: '6' },
  { label: '32', execValue: '7' },
];

const TABLE_SHADING_COLORS = [
  { label: 'Amarelo', hex: '#FEF3C7', darkHex: '#78350F' },
  { label: 'Azul', hex: '#E0F2FE', darkHex: '#0369A1' },
  { label: 'Verde', hex: '#DCFCE7', darkHex: '#15803D' },
  { label: 'Laranja', hex: '#FFEDD5', darkHex: '#C2410C' },
  { label: 'Vermelho', hex: '#FEE2E2', darkHex: '#B91C1C' },
  { label: 'Roxo', hex: '#F3E8FF', darkHex: '#7E22CE' },
  { label: 'Cinza', hex: '#F1F5F9', darkHex: '#334155' },
  { label: 'Sem Preenchimento', hex: 'transparent', darkHex: 'transparent' },
];

export const NoteContainerContextMenu: React.FC<NoteContainerContextMenuProps> = ({
  coords,
  authorDisplayName,
  authorEmail,
  timestampLabel,
  notebookTitle,
  pageTitle,
  selectedText = '',
  onExecCommand,
  onApplyStyleTag,
  onApplyNoteTag,
  onRemoveNoteTag,
  onOpenCustomizeTags,
  customTags,
  personAName,
  personBName,
  onWrapOrInsertTask,
  onDeleteSelectionOrContainer,
  onIgnoreSpell,
  onAddToDictionary,
  onOpenSpellCheck,
  onOpenTranslate,
  onCut,
  onCopy,
  onPaste,
  onLink,
  onCopyParagraphLink,
  onCopilotAction,
  onTableAction,
  onClose,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const [openMiniMenu, setOpenMiniMenu] = useState<
    null | 'styles' | 'tags' | 'highlight' | 'textColor'
  >(null);
  const [activeSubmenu, setActiveSubmenu] = useState<string | null>(null);
  const submenuTimerRef = useRef<number | null>(null);

  const [lastHighlightColor, setLastHighlightColor] = useState('#FFFF00');
  const [lastTextColor, setLastTextColor] = useState('#FFFF00');
  const [isContactCardOpen, setIsContactCardOpen] = useState(false);
  const [copiedEmailToast, setCopiedEmailToast] = useState(false);

  const [activeState, setActiveState] = useState({
    bold: false,
    italic: false,
    underline: false,
    unorderedList: false,
    orderedList: false,
  });

  const refreshCommandStates = () => {
    try {
      setActiveState({
        bold: document.queryCommandState('bold'),
        italic: document.queryCommandState('italic'),
        underline: document.queryCommandState('underline'),
        unorderedList: document.queryCommandState('insertUnorderedList'),
        orderedList: document.queryCommandState('insertOrderedList'),
      });
    } catch {
      // Ignore unsupported queryCommandState
    }
  };

  useEffect(() => {
    refreshCommandStates();
  }, [coords]);

  // Click outside and ESC handlers
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isContactCardOpen) {
          setIsContactCardOpen(false);
        } else if (activeSubmenu) {
          setActiveSubmenu(null);
        } else if (openMiniMenu) {
          setOpenMiniMenu(null);
        } else {
          onClose();
        }
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [activeSubmenu, isContactCardOpen, onClose, openMiniMenu]);

  const keepFocus = (e: React.MouseEvent) => {
    e.preventDefault();
  };

  const runExec = (cmd: string, val?: string) => {
    onExecCommand(cmd, val);
    refreshCommandStates();
  };

  const clearSubmenuTimer = () => {
    if (submenuTimerRef.current) {
      window.clearTimeout(submenuTimerRef.current);
      submenuTimerRef.current = null;
    }
  };

  const scheduleOpenSubmenu = (menuKey: 'copilot' | 'table') => {
    clearSubmenuTimer();
    setActiveSubmenu(menuKey);
  };

  const scheduleCloseSubmenu = () => {
    clearSubmenuTimer();
    submenuTimerRef.current = window.setTimeout(() => {
      setActiveSubmenu(null);
    }, 280);
  };

  // Viewport-bounded placement math
  const menuWidth = 310;
  const menuHeight = 560;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;

  const left = Math.min(Math.max(12, coords.x), Math.max(12, vw - menuWidth - 260));
  const top = Math.min(Math.max(12, coords.y - 40), Math.max(12, vh - menuHeight - 16));

  const targetWord = selectedText.trim() || 'palavra';

  const iconBtnBase =
    'h-7 w-7 rounded inline-flex items-center justify-center text-[#003865] dark:text-slate-200 hover:bg-[#E2E8F0] dark:hover:bg-white/14 active:bg-[#CBD5E1] dark:active:bg-white/22 transition-colors !opacity-100';

  const activeToggleCls =
    'bg-[#EFF5FF] dark:bg-white/18 border border-[#0F62FE]/50 dark:border-[#38BDF8]/60 text-[#0F62FE] dark:text-white';

  const menuItemCls =
    'w-full px-3 py-1.5 text-left text-[13px] text-[#1E293B] dark:text-[#F1F5F9] hover:bg-[#E2E8F0] dark:hover:bg-[#2C3647] flex items-center justify-between gap-2 transition-colors cursor-pointer select-none disabled:opacity-40 disabled:cursor-not-allowed !opacity-100';

  const content = (
    <div
      ref={menuRef}
      role="menu"
      aria-label="Menu de opções da caixa de anotação"
      style={{ top: `${top}px`, left: `${left}px` }}
      className="fixed z-[9999] rounded-lg bg-white dark:bg-[#1E2430] text-[#1E293B] dark:text-slate-100 border border-[#CBD5E1] dark:border-[#3B4252] shadow-[0_16px_44px_rgba(15,23,42,0.24)] dark:shadow-[0_20px_48px_rgba(0,0,0,0.7)] select-none flex flex-col font-sans"
    >
      {/* 1. DOCKED TOP MINI FORMATTING TOOLBAR */}
      <div className="p-1.5 border-b border-[#CBD5E1] dark:border-[#333E50] bg-[#F8FAFC] dark:bg-[#161D2A] rounded-t-lg flex flex-col gap-1">
        {/* Row 1: Font, Size, Style, Outdent, Indent, Task, Tag */}
        <div className="flex items-center gap-1">
          <select
            aria-label="Fonte do texto"
            defaultValue={MINI_FONT_FAMILIES[0].value}
            onChange={(e) => runExec('fontName', e.target.value)}
            className="h-7 w-[98px] rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0F172A] px-1.5 text-xs text-[#1E293B] dark:text-slate-100 focus:outline-none !opacity-100"
          >
            {MINI_FONT_FAMILIES.map((f) => (
              <option key={f.label} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Tamanho da fonte"
            defaultValue="2"
            onChange={(e) => runExec('fontSize', e.target.value)}
            className="h-7 w-[48px] rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0F172A] px-1 text-xs text-[#1E293B] dark:text-slate-100 focus:outline-none !opacity-100"
          >
            {MINI_FONT_SIZES.map((s) => (
              <option key={s.label} value={s.execValue}>
                {s.label}
              </option>
            ))}
          </select>

          {/* Styles dropdown */}
          <div className="relative">
            <button
              type="button"
              data-list-row-btn="true"
              onMouseDown={keepFocus}
              onClick={() => setOpenMiniMenu((m) => (m === 'styles' ? null : 'styles'))}
              title="Estilos de texto"
              className="h-7 px-1 rounded inline-flex items-center gap-0.5 text-[#003865] dark:text-slate-200 hover:bg-[#E2E8F0] dark:hover:bg-white/14 transition-colors !opacity-100"
            >
              <NoteStyleButtonIcon className="w-3.5 h-3.5 text-[#003865] dark:text-[#7CC4FF]" />
              <ChevronDown className="w-2.5 h-2.5 text-slate-400" />
            </button>
            {openMiniMenu === 'styles' && (
              <NoteStylesDropdown
                onKeepFocus={keepFocus}
                onSelectStyle={(styleId) => {
                  onApplyStyleTag(styleId);
                  setOpenMiniMenu(null);
                }}
              />
            )}
          </div>

          <button
            type="button"
            data-list-row-btn="true"
            onMouseDown={keepFocus}
            onClick={() => runExec('outdent')}
            title="Diminuir recuo"
            className={iconBtnBase}
          >
            <Outdent className="w-3.5 h-3.5 text-[#0F62FE] dark:text-[#60A5FA]" />
          </button>

          <button
            type="button"
            data-list-row-btn="true"
            onMouseDown={keepFocus}
            onClick={() => runExec('indent')}
            title="Aumentar recuo"
            className={iconBtnBase}
          >
            <Indent className="w-3.5 h-3.5 text-[#0F62FE] dark:text-[#60A5FA]" />
          </button>

          {/* Inline task badge */}
          <button
            type="button"
            data-list-row-btn="true"
            onMouseDown={keepFocus}
            onClick={() => {
              onWrapOrInsertTask?.();
              onClose();
            }}
            title="Inserir tarefa pendente"
            className="h-7 w-7 rounded inline-flex items-center justify-center text-purple-600 dark:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-950/40 transition-colors !opacity-100"
          >
            <div className="w-4 h-4 rounded-full bg-purple-600 text-white flex items-center justify-center text-[10px] font-bold">
              ✓
            </div>
          </button>

          {/* Tags dropdown */}
          <div className="relative">
            <button
              type="button"
              data-list-row-btn="true"
              onMouseDown={keepFocus}
              onClick={() => setOpenMiniMenu((m) => (m === 'tags' ? null : 'tags'))}
              title="Marcas e rótulos"
              className="h-7 px-1 rounded inline-flex items-center gap-0.5 text-[#003865] dark:text-slate-200 hover:bg-[#E2E8F0] dark:hover:bg-white/14 transition-colors !opacity-100"
            >
              <NoteTagButtonIcon className="w-3.5 h-3.5 text-[#003865] dark:text-[#7CC4FF]" />
              <ChevronDown className="w-2.5 h-2.5 text-slate-400" />
            </button>
            {openMiniMenu === 'tags' && (
              <NoteTagsDropdown
                align="right"
                customTags={customTags}
                personAName={personAName}
                personBName={personBName}
                onKeepFocus={keepFocus}
                onSelectTag={(tag) => {
                  onApplyNoteTag(tag);
                  setOpenMiniMenu(null);
                  onClose();
                }}
                onSelectCustomTag={(ct) => {
                  onApplyNoteTag(ct);
                  setOpenMiniMenu(null);
                  onClose();
                }}
                onOpenCustomize={() => {
                  setOpenMiniMenu(null);
                  onClose();
                  onOpenCustomizeTags();
                }}
                onRemoveTag={() => {
                  onRemoveNoteTag();
                  setOpenMiniMenu(null);
                  onClose();
                }}
              />
            )}
          </div>
        </div>

        {/* Row 2: N, I, S, Highlight, Font Color, Bullets, Numbers, Eraser, Clear */}
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            data-list-row-btn="true"
            onMouseDown={keepFocus}
            onClick={() => runExec('bold')}
            title="Negrito (Ctrl+B)"
            aria-pressed={activeState.bold}
            className={`${iconBtnBase} font-extrabold text-xs ${
              activeState.bold ? activeToggleCls : ''
            }`}
          >
            N
          </button>

          <button
            type="button"
            data-list-row-btn="true"
            onMouseDown={keepFocus}
            onClick={() => runExec('italic')}
            title="Itálico (Ctrl+I)"
            aria-pressed={activeState.italic}
            className={`${iconBtnBase} font-serif italic text-sm ${
              activeState.italic ? activeToggleCls : ''
            }`}
          >
            I
          </button>

          <button
            type="button"
            data-list-row-btn="true"
            onMouseDown={keepFocus}
            onClick={() => runExec('underline')}
            title="Sublinhado (Ctrl+U)"
            aria-pressed={activeState.underline}
            className={`${iconBtnBase} underline text-xs font-medium ${
              activeState.underline ? activeToggleCls : ''
            }`}
          >
            S
          </button>

          {/* Highlight Color Split */}
          <div className="relative inline-flex items-center">
            <button
              type="button"
              data-list-row-btn="true"
              onMouseDown={keepFocus}
              onClick={() => runExec('hiliteColor', lastHighlightColor)}
              title="Realçar texto selecionado"
              className="h-7 px-1.5 rounded-l inline-flex flex-col items-center justify-center hover:bg-[#E2E8F0] dark:hover:bg-white/14 transition-colors !opacity-100"
            >
              <Highlighter className="w-3.5 h-3.5 text-slate-700 dark:text-slate-200" />
              <span
                className="w-3.5 h-1 rounded-xs mt-0.5 border border-slate-300 dark:border-slate-500"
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
              onClick={() => setOpenMiniMenu((m) => (m === 'highlight' ? null : 'highlight'))}
              title="Opções de realce"
              className="h-7 px-0.5 rounded-r inline-flex items-center text-slate-500 hover:bg-[#E2E8F0] dark:hover:bg-white/14 transition-colors !opacity-100"
            >
              <ChevronDown className="w-2.5 h-2.5" />
            </button>
            {openMiniMenu === 'highlight' && (
              <HighlightColorDropdown
                activeColor={lastHighlightColor}
                onKeepFocus={keepFocus}
                onSelectColor={(color) => {
                  setLastHighlightColor(color);
                  runExec('hiliteColor', color);
                  setOpenMiniMenu(null);
                }}
              />
            )}
          </div>

          {/* Font Color Split */}
          <div className="relative inline-flex items-center">
            <button
              type="button"
              data-list-row-btn="true"
              onMouseDown={keepFocus}
              onClick={() => runExec('foreColor', lastTextColor)}
              title="Aplicar cor da fonte"
              className="h-7 px-1.5 rounded-l inline-flex flex-col items-center justify-center hover:bg-[#E2E8F0] dark:hover:bg-white/14 transition-colors !opacity-100"
            >
              <span className="text-xs font-bold leading-none text-[#003865] dark:text-slate-100">
                A
              </span>
              <span
                className="w-3.5 h-1 rounded-xs mt-0.5 border border-slate-300 dark:border-slate-500"
                style={{
                  backgroundColor: lastTextColor === 'inherit' ? '#1E293B' : lastTextColor,
                }}
              />
            </button>
            <button
              type="button"
              data-list-row-btn="true"
              onMouseDown={keepFocus}
              onClick={() => setOpenMiniMenu((m) => (m === 'textColor' ? null : 'textColor'))}
              title="Opções de cor da fonte"
              className="h-7 px-0.5 rounded-r inline-flex items-center text-slate-500 hover:bg-[#E2E8F0] dark:hover:bg-white/14 transition-colors !opacity-100"
            >
              <ChevronDown className="w-2.5 h-2.5" />
            </button>
            {openMiniMenu === 'textColor' && (
              <FontColorDropdown
                activeColor={lastTextColor}
                onKeepFocus={keepFocus}
                onSelectColor={(color) => {
                  setLastTextColor(color);
                  runExec('foreColor', color);
                  setOpenMiniMenu(null);
                }}
              />
            )}
          </div>

          {/* Bullets */}
          <button
            type="button"
            data-list-row-btn="true"
            onMouseDown={keepFocus}
            onClick={() => runExec('insertUnorderedList')}
            title="Marcadores"
            className={`${iconBtnBase} ${activeState.unorderedList ? activeToggleCls : ''}`}
          >
            <List className="w-3.5 h-3.5 text-[#0F62FE] dark:text-[#60A5FA]" />
          </button>

          {/* Numbered list */}
          <button
            type="button"
            data-list-row-btn="true"
            onMouseDown={keepFocus}
            onClick={() => runExec('insertOrderedList')}
            title="Numeração"
            className={`${iconBtnBase} ${activeState.orderedList ? activeToggleCls : ''}`}
          >
            <ListOrdered className="w-3.5 h-3.5 text-[#0F62FE] dark:text-[#60A5FA]" />
          </button>

          {/* Format Painter */}
          <button
            type="button"
            data-list-row-btn="true"
            onMouseDown={keepFocus}
            onClick={() => {
              runExec('formatBlock', '<p>');
            }}
            title="Pincel de formatação"
            className={iconBtnBase}
          >
            <PaintBucket className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
          </button>

          {/* Clear formatting */}
          <button
            type="button"
            data-list-row-btn="true"
            onMouseDown={keepFocus}
            onClick={() => runExec('removeFormat')}
            title="Limpar formatação"
            className={iconBtnBase}
          >
            <Eraser className="w-3.5 h-3.5 text-slate-500" />
          </button>

          {/* Delete */}
          <button
            type="button"
            data-list-row-btn="true"
            onMouseDown={keepFocus}
            onClick={() => {
              onDeleteSelectionOrContainer();
              onClose();
            }}
            title="Excluir seleção ou caixa"
            className="h-7 w-7 rounded inline-flex items-center justify-center text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors !opacity-100"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 2. ONENOTE CONTEXT MENU BODY (Matches image_59c8ac46.png & image_7600f888.png) */}
      <div className="py-1 min-w-[290px] max-w-[320px] text-xs">
        {/* Spelling / Dictionary */}
        <button
          type="button"
          data-list-row-btn="true"
          onClick={() => {
            onIgnoreSpell(targetWord);
            onClose();
          }}
          className={menuItemCls}
        >
          <span>
            Ignor<span className="underline decoration-1 underline-offset-2">a</span>r
          </span>
        </button>

        <button
          type="button"
          data-list-row-btn="true"
          onClick={() => {
            onAddToDictionary(targetWord);
            onClose();
          }}
          className={menuItemCls}
        >
          <span>
            <span className="underline decoration-1 underline-offset-2">A</span>dicionar ao
            dicionário
          </span>
        </button>

        <div className="my-1 border-b border-[#E2E8F0] dark:border-[#333E50]" />

        {/* Check Spelling */}
        <button
          type="button"
          data-list-row-btn="true"
          onClick={() => {
            onOpenSpellCheck();
            onClose();
          }}
          className={menuItemCls}
        >
          <div className="flex items-center gap-2.5">
            <SpellCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>
              <span className="underline decoration-1 underline-offset-2">V</span>erificar
              Ortografia...
            </span>
          </div>
        </button>

        <div className="my-1 border-b border-[#E2E8F0] dark:border-[#333E50]" />

        {/* Copilot Note items */}
        <button
          type="button"
          data-list-row-btn="true"
          onClick={() => {
            onCopilotAction('new-notebook');
            onClose();
          }}
          className={menuItemCls}
        >
          <div className="flex items-center gap-2.5">
            <BookPlus className="w-4 h-4 text-slate-500 dark:text-slate-300 shrink-0" />
            <span>
              <span className="underline decoration-1 underline-offset-2">A</span>dicionar ao
              Novo Bloco de Notas do Copilot
            </span>
          </div>
        </button>

        <button
          type="button"
          data-list-row-btn="true"
          onClick={() => {
            onCopilotAction('notes');
            onClose();
          }}
          className={menuItemCls}
        >
          <div className="flex items-center gap-2.5">
            <MessageSquare className="w-4 h-4 text-slate-500 dark:text-slate-300 shrink-0" />
            <span>
              Fazer <span className="underline decoration-1 underline-offset-2">a</span>notações
              com o Copilot
            </span>
          </div>
        </button>

        {/* Copilot Submenu Trigger */}
        <div
          className="relative"
          onMouseEnter={() => scheduleOpenSubmenu('copilot')}
          onMouseLeave={scheduleCloseSubmenu}
        >
          <button
            type="button"
            data-list-row-btn="true"
            onClick={() => setActiveSubmenu((m) => (m === 'copilot' ? null : 'copilot'))}
            className={menuItemCls}
          >
            <div className="flex items-center gap-2.5">
              <Sparkles className="w-4 h-4 text-amber-500 dark:text-amber-400 shrink-0" />
              <span>
                <span className="underline decoration-1 underline-offset-2">C</span>opilot
              </span>
            </div>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          </button>

          {/* Copilot Submenu */}
          {activeSubmenu === 'copilot' && (
            <div
              onMouseEnter={clearSubmenuTimer}
              onMouseLeave={scheduleCloseSubmenu}
              className="absolute left-[98%] top-0 min-w-[220px] rounded-md bg-white dark:bg-[#1E2430] border border-[#CBD5E1] dark:border-[#3B4252] shadow-xl py-1 z-50"
            >
              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => {
                  onCopilotAction('summarize');
                  onClose();
                }}
                className={menuItemCls}
              >
                <span>Resumir anotações</span>
              </button>
              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => {
                  onCopilotAction('tasks');
                  onClose();
                }}
                className={menuItemCls}
              >
                <span>Criar lista de tarefas</span>
              </button>
              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => {
                  onCopilotAction('rewrite');
                  onClose();
                }}
                className={menuItemCls}
              >
                <span>Reescrever com clareza</span>
              </button>
              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => {
                  onCopilotAction('highlight');
                  onClose();
                }}
                className={menuItemCls}
              >
                <span>Destacar pontos-chave</span>
              </button>
              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => {
                  onCopilotAction('topics');
                  onClose();
                }}
                className={menuItemCls}
              >
                <span>Gerar tópicos de estudo</span>
              </button>
            </div>
          )}
        </div>

        <div className="my-1 border-b border-[#E2E8F0] dark:border-[#333E50]" />

        {/* Cut / Copy */}
        <button
          type="button"
          data-list-row-btn="true"
          onClick={() => {
            onCut();
            onClose();
          }}
          className={menuItemCls}
        >
          <div className="flex items-center gap-2.5">
            <Scissors className="w-4 h-4 text-slate-500 dark:text-slate-300 shrink-0" />
            <span>
              <span className="underline decoration-1 underline-offset-2">R</span>ecortar
            </span>
          </div>
          <span className="text-[11px] text-slate-400">Ctrl+X</span>
        </button>

        <button
          type="button"
          data-list-row-btn="true"
          onClick={() => {
            onCopy();
            onClose();
          }}
          className={menuItemCls}
        >
          <div className="flex items-center gap-2.5">
            <Copy className="w-4 h-4 text-slate-500 dark:text-slate-300 shrink-0" />
            <span>
              Copia<span className="underline decoration-1 underline-offset-2">r</span>
            </span>
          </div>
          <span className="text-[11px] text-slate-400">Ctrl+C</span>
        </button>

        {/* Opções de Colagem */}
        <div className="px-3 pt-2 pb-1">
          <p className="text-[12px] font-semibold text-[#1E293B] dark:text-[#F1F5F9] mb-1.5 flex items-center gap-1.5">
            <span className="text-amber-600 dark:text-amber-400 font-bold">📋</span>
            <span>Opções de Colagem:</span>
          </p>
          <button
            type="button"
            data-list-row-btn="true"
            onClick={() => {
              onPaste();
              onClose();
            }}
            title="Manter Formatação Original (Ctrl+V)"
            className="w-10 h-10 rounded border border-[#CBD5E1] dark:border-[#3B4252] bg-[#F8FAFC] dark:bg-[#161D2A] hover:bg-[#EFF5FF] dark:hover:bg-[#2C3647] hover:border-[#0F62FE] dark:hover:border-[#7CC4FF] inline-flex flex-col items-center justify-center transition-all shadow-xs !opacity-100"
          >
            <div className="relative">
              <span className="text-sm">📋</span>
              <span className="absolute -bottom-1 -right-1 text-[9px]">🖼</span>
            </div>
          </button>
        </div>

        <div className="my-1 border-b border-[#E2E8F0] dark:border-[#333E50]" />

        {/* Links & Translate */}
        <button
          type="button"
          data-list-row-btn="true"
          onClick={() => {
            onLink();
            onClose();
          }}
          className={menuItemCls}
        >
          <div className="flex items-center gap-2.5">
            <Link2 className="w-4 h-4 text-slate-500 dark:text-slate-300 shrink-0" />
            <span>
              <span className="underline decoration-1 underline-offset-2">V</span>incular... (Ctrl+K)
            </span>
          </div>
        </button>

        <button
          type="button"
          data-list-row-btn="true"
          onClick={() => {
            onCopyParagraphLink();
            onClose();
          }}
          className={menuItemCls}
        >
          <div className="flex items-center gap-2.5">
            <Link2 className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
            <span>
              Copiar Link no{' '}
              <span className="underline decoration-1 underline-offset-2">P</span>arágrafo
            </span>
          </div>
        </button>

        <button
          type="button"
          data-list-row-btn="true"
          onClick={() => {
            onOpenTranslate();
            onClose();
          }}
          className={menuItemCls}
        >
          <div className="flex items-center gap-2.5">
            <Languages className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span>
              Tradu<span className="underline decoration-1 underline-offset-2">z</span>ir
            </span>
          </div>
        </button>

        {/* Tabela Submenu Trigger (Matches image_7600f888.png) */}
        <div
          className="relative"
          onMouseEnter={() => scheduleOpenSubmenu('table')}
          onMouseLeave={scheduleCloseSubmenu}
        >
          <button
            type="button"
            data-list-row-btn="true"
            onClick={() => setActiveSubmenu((m) => (m === 'table' ? null : 'table'))}
            className={menuItemCls}
          >
            <div className="flex items-center gap-2.5">
              <Table className="w-4 h-4 text-slate-500 dark:text-slate-300 shrink-0" />
              <span>
                <span className="underline decoration-1 underline-offset-2">T</span>abela
              </span>
            </div>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          </button>

          {/* Tabela Cascading Submenu */}
          {activeSubmenu === 'table' && (
            <div
              onMouseEnter={clearSubmenuTimer}
              onMouseLeave={scheduleCloseSubmenu}
              className="absolute left-[98%] -top-24 min-w-[240px] max-h-[480px] overflow-y-auto rounded-md bg-white dark:bg-[#1E2430] border border-[#CBD5E1] dark:border-[#3B4252] shadow-2xl py-1 z-50 text-xs"
            >
              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => {
                  onTableAction('insert-table');
                  onClose();
                }}
                className={menuItemCls}
              >
                <div className="flex items-center gap-2">
                  <Table className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span>
                    <span className="underline decoration-1 underline-offset-2">I</span>nserir
                    tabela...
                  </span>
                </div>
              </button>

              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => {
                  onTableAction('insert-col-left');
                  onClose();
                }}
                className={menuItemCls}
              >
                <div className="flex items-center gap-2">
                  <Columns3 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>Inserir Coluna à Esquerda</span>
                </div>
              </button>

              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => {
                  onTableAction('insert-col-right');
                  onClose();
                }}
                className={menuItemCls}
              >
                <div className="flex items-center gap-2">
                  <Columns3 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>Inserir Coluna à Direita</span>
                </div>
              </button>

              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => {
                  onTableAction('insert-row-above');
                  onClose();
                }}
                className={menuItemCls}
              >
                <div className="flex items-center gap-2">
                  <Rows3 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>Inserir Linha Acima</span>
                </div>
              </button>

              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => {
                  onTableAction('insert-row-below');
                  onClose();
                }}
                className={menuItemCls}
              >
                <div className="flex items-center gap-2">
                  <Rows3 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>Inserir Linha Abaixo</span>
                </div>
              </button>

              <div className="my-1 border-b border-[#E2E8F0] dark:border-[#333E50]" />

              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => {
                  onTableAction('delete-table');
                  onClose();
                }}
                className={menuItemCls}
              >
                <div className="flex items-center gap-2">
                  <Trash2 className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                  <span>
                    Excluir <span className="underline decoration-1 underline-offset-2">T</span>abela
                  </span>
                </div>
              </button>

              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => {
                  onTableAction('delete-col');
                  onClose();
                }}
                className={menuItemCls}
              >
                <div className="flex items-center gap-2">
                  <Columns3 className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                  <span>
                    Excluir <span className="underline decoration-1 underline-offset-2">C</span>olunas
                  </span>
                </div>
              </button>

              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => {
                  onTableAction('delete-row');
                  onClose();
                }}
                className={menuItemCls}
              >
                <div className="flex items-center gap-2">
                  <Rows3 className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                  <span>
                    Excluir <span className="underline decoration-1 underline-offset-2">L</span>inhas
                  </span>
                </div>
              </button>

              <div className="my-1 border-b border-[#E2E8F0] dark:border-[#333E50]" />

              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => {
                  onTableAction('merge-cells');
                  onClose();
                }}
                className={menuItemCls}
              >
                <div className="flex items-center gap-2">
                  <Square className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>
                    Mesclar Cél<span className="underline decoration-1 underline-offset-2">u</span>las
                  </span>
                </div>
              </button>

              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => {
                  onTableAction('split-cells');
                  onClose();
                }}
                className={menuItemCls}
              >
                <div className="flex items-center gap-2">
                  <Grid3X3 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>Dividir Células...</span>
                </div>
              </button>

              <div className="my-1 border-b border-[#E2E8F0] dark:border-[#333E50]" />

              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => {
                  onTableAction('select-table');
                  onClose();
                }}
                className={menuItemCls}
              >
                <div className="flex items-center gap-2">
                  <Table className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>Selecionar Tabela</span>
                </div>
              </button>

              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => {
                  onTableAction('select-cols');
                  onClose();
                }}
                className={menuItemCls}
              >
                <div className="flex items-center gap-2">
                  <Columns3 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>
                    Selecionar Col<span className="underline decoration-1 underline-offset-2">u</span>nas
                  </span>
                </div>
              </button>

              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => {
                  onTableAction('select-rows');
                  onClose();
                }}
                className={menuItemCls}
              >
                <div className="flex items-center gap-2">
                  <Rows3 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>Selecionar Linhas</span>
                </div>
              </button>

              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => {
                  onTableAction('select-cell');
                  onClose();
                }}
                className={menuItemCls}
              >
                <div className="flex items-center gap-2">
                  <Square className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>Selecionar Célula</span>
                </div>
              </button>

              <div className="my-1 border-b border-[#E2E8F0] dark:border-[#333E50]" />

              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => {
                  onTableAction('toggle-borders');
                  onClose();
                }}
                className={menuItemCls}
              >
                <div className="flex items-center gap-2">
                  <Square className="w-3.5 h-3.5 text-slate-400 border border-dashed rounded-xs shrink-0" />
                  <span>Ocultar Bordas</span>
                </div>
              </button>

              {/* Shading Sub-submenu */}
              <div
                className="relative"
                onMouseEnter={() => setActiveSubmenu('shading')}
              >
                <button
                  type="button"
                  data-list-row-btn="true"
                  className={menuItemCls}
                >
                  <div className="flex items-center gap-2">
                    <PaintBucket className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    <span>Sombreamento</span>
                  </div>
                  <ChevronRight className="w-3 h-3 text-slate-400" />
                </button>

                {(activeSubmenu as string) === 'shading' && (
                  <div className="absolute left-[98%] top-0 min-w-[180px] rounded-md bg-white dark:bg-[#1E2430] border border-[#CBD5E1] dark:border-[#3B4252] shadow-xl py-1 z-50">
                    {TABLE_SHADING_COLORS.map((c) => (
                      <button
                        key={c.label}
                        type="button"
                        data-list-row-btn="true"
                        onClick={() => {
                          onTableAction('shading', c.hex);
                          onClose();
                        }}
                        className={menuItemCls}
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="w-3.5 h-3.5 rounded-xs border border-slate-300 dark:border-slate-600"
                            style={{ backgroundColor: c.hex }}
                          />
                          <span>{c.label}</span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="my-1 border-b border-[#E2E8F0] dark:border-[#333E50]" />

              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => {
                  onTableAction('sort-asc');
                  onClose();
                }}
                className={menuItemCls}
              >
                <div className="flex items-center gap-2">
                  <ArrowDownAZ className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>Classificação Crescente</span>
                </div>
              </button>

              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => {
                  onTableAction('sort-desc');
                  onClose();
                }}
                className={menuItemCls}
              >
                <div className="flex items-center gap-2">
                  <ArrowDownZA className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>Classificação Decrescente</span>
                </div>
              </button>

              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => {
                  onTableAction('sort-selected');
                  onClose();
                }}
                className={menuItemCls}
              >
                <div className="flex items-center gap-2">
                  <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>
                    Classificar Lin<span className="underline decoration-1 underline-offset-2">h</span>as
                    Selecionadas...
                  </span>
                </div>
              </button>

              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => {
                  onTableAction('toggle-header');
                  onClose();
                }}
                className={menuItemCls}
              >
                <div className="flex items-center gap-2">
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>
                    Linh<span className="underline decoration-1 underline-offset-2">a</span> de
                    Cabeçalho
                  </span>
                </div>
              </button>
            </div>
          )}
        </div>

        <div className="my-1 border-b border-[#E2E8F0] dark:border-[#333E50]" />

        {/* Author Metadata line: e.g. "Adriano Pascoa em 12/12/2026 09:50" */}
        <div className="px-3 py-1.5 text-[11px] text-slate-400 dark:text-slate-400 flex items-center gap-2 select-text">
          <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span className="truncate">
            {authorDisplayName} em {timestampLabel}
          </span>
        </div>

        {/* Open Contact Card */}
        <button
          type="button"
          data-list-row-btn="true"
          onClick={() => {
            setIsContactCardOpen(true);
          }}
          className={menuItemCls}
        >
          <span className="pl-6">
            Abrir Cartão de{' '}
            <span className="underline decoration-1 underline-offset-2">V</span>isita
          </span>
        </button>
      </div>

      {/* 3. BUSINESS / CONTACT CARD MODAL */}
      {isContactCardOpen && (
        <div
          role="dialog"
          aria-label="Cartão de Visita do Usuário"
          className="fixed inset-0 z-[10000] bg-black/40 flex items-center justify-center p-4"
          onClick={() => setIsContactCardOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-xl bg-white dark:bg-[#1E2430] border border-[#CBD5E1] dark:border-[#3B4252] shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          >
            {/* Header banner */}
            <div className="h-20 bg-gradient-to-r from-[#003865] to-[#0F62FE] dark:from-[#0B1326] dark:to-[#1E2E4A] p-3 flex items-start justify-end">
              <button
                type="button"
                onClick={() => setIsContactCardOpen(false)}
                className="p-1 rounded-full text-white/80 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Profile Avatar & Info */}
            <div className="px-5 pt-0 pb-5 -mt-10 space-y-3">
              <div className="flex items-end justify-between">
                <div className="w-16 h-16 rounded-full border-4 border-white dark:border-[#1E2430] bg-[#003865] dark:bg-[#0F62FE] text-white flex items-center justify-center text-xl font-bold shadow-md">
                  {authorDisplayName.slice(0, 2).toUpperCase()}
                </div>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  Disponível
                </span>
              </div>

              <div>
                <h3 className="text-base font-bold text-[#003865] dark:text-[#F1F5F9]">
                  {authorDisplayName}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Especialista SAP BASIS · Administrador de Sistemas
                </p>
              </div>

              <div className="space-y-2 text-xs border-t border-[#E2E8F0] dark:border-[#333E50] pt-3">
                <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                  <Mail className="w-4 h-4 text-[#0F62FE] shrink-0" />
                  <span className="truncate">{authorEmail || 'adrianoiuris@gmail.com'}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                  <Table className="w-4 h-4 text-[#0F62FE] shrink-0" />
                  <span className="truncate">Caderno: {notebookTitle}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                  <Sparkles className="w-4 h-4 text-[#0F62FE] shrink-0" />
                  <span className="truncate">Página: {pageTitle}</span>
                </div>
              </div>

              <div className="pt-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (typeof navigator !== 'undefined') {
                      navigator.clipboard.writeText(authorEmail || 'adrianoiuris@gmail.com');
                      setCopiedEmailToast(true);
                      window.setTimeout(() => setCopiedEmailToast(false), 2000);
                    }
                  }}
                  className="flex-1 py-1.5 px-3 rounded text-xs font-semibold bg-[#0F62FE] text-white hover:bg-[#0043CE] transition-colors"
                >
                  {copiedEmailToast ? 'Copiado!' : 'Copiar E-mail'}
                </button>
                <button
                  type="button"
                  onClick={() => setIsContactCardOpen(false)}
                  className="py-1.5 px-3 rounded text-xs font-medium border border-[#CBD5E1] dark:border-[#3B4252] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(content, document.body);
};
