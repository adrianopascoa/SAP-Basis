import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronDown,
  Eraser,
  Highlighter,
  Indent,
  List,
  ListOrdered,
  Outdent,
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

export interface SelectionToolbarRect {
  top: number;
  left: number;
  bottom: number;
  width: number;
}

interface SelectionMiniToolbarProps {
  rect: SelectionToolbarRect;
  onExecCommand: (command: string, value?: string) => void;
  onApplyStyleTag: (styleType: NoteStyleId) => void;
  onWrapOrInsertTask?: () => void;
  onApplyNoteTag: (tag: NotebookTagDefinition | CustomNotebookTag) => void;
  onRemoveNoteTag: () => void;
  onOpenCustomizeTags: () => void;
  customTags?: CustomNotebookTag[];
  personAName?: string;
  personBName?: string;
  onDeleteSelection: () => void;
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

export const SelectionMiniToolbar: React.FC<SelectionMiniToolbarProps> = ({
  rect,
  onExecCommand,
  onApplyStyleTag,
  onApplyNoteTag,
  onRemoveNoteTag,
  onOpenCustomizeTags,
  customTags,
  personAName,
  personBName,
  onDeleteSelection,
  onClose,
}) => {
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [openMenu, setOpenMenu] = useState<null | 'styles' | 'tags' | 'highlight' | 'textColor'>(
    null
  );
  const [lastHighlightColor, setLastHighlightColor] = useState('#FFFF00');
  const [lastTextColor, setLastTextColor] = useState('#FFFF00');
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
  }, [rect]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (openMenu) {
          setOpenMenu(null);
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
  }, [onClose, openMenu]);

  const keepFocus = (e: React.MouseEvent) => {
    e.preventDefault();
  };

  const runExec = (cmd: string, val?: string) => {
    onExecCommand(cmd, val);
    refreshCommandStates();
  };

  const toolbarWidth = 340;
  const toolbarHeight = 76;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;

  const centeredLeft = rect.left + rect.width / 2 - toolbarWidth / 2;
  const left = Math.min(Math.max(12, centeredLeft), Math.max(12, vw - toolbarWidth - 12));

  const preferredTop = rect.top - toolbarHeight - 10;
  const top =
    preferredTop >= 12
      ? preferredTop
      : Math.min(rect.bottom + 10, Math.max(12, vh - toolbarHeight - 12));

  const iconBtnBase =
    'h-7 w-7 rounded inline-flex items-center justify-center text-[#003865] dark:text-slate-200 hover:bg-[#E2E8F0] dark:hover:bg-white/14 active:bg-[#CBD5E1] dark:active:bg-white/22 transition-colors !opacity-100';

  const activeToggleCls =
    'bg-[#EFF5FF] dark:bg-white/18 border border-[#0F62FE]/50 dark:border-[#38BDF8]/60 text-[#0F62FE] dark:text-white';

  const content = (
    <div
      ref={toolbarRef}
      role="toolbar"
      aria-label="Formatação rápida de texto selecionado"
      style={{ top: `${top}px`, left: `${left}px` }}
      className="fixed z-[9998] rounded-lg bg-white dark:bg-[#161F30] text-[#1E293B] dark:text-slate-100 border border-[#CBD5E1] dark:border-[#334155] shadow-[0_12px_32px_rgba(15,23,42,0.18)] dark:shadow-[0_12px_32px_rgba(0,0,0,0.55)] p-1.5 select-none flex flex-col gap-1"
    >
      {/* Row 1: Font, Size, Styles, Outdent, Indent, Tags */}
      <div className="flex items-center gap-1">
        <select
          aria-label="Fonte do texto selecionado"
          defaultValue={MINI_FONT_FAMILIES[0].value}
          onChange={(e) => runExec('fontName', e.target.value)}
          className="h-7 w-[106px] rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0F172A] px-2 text-xs text-[#1E293B] dark:text-slate-100 hover:border-[#94A3B8] focus:border-[#0F62FE] focus:outline-none hover:!transform-none hover:!shadow-none !opacity-100"
        >
          {MINI_FONT_FAMILIES.map((f) => (
            <option key={f.label} value={f.value}>
              {f.label}
            </option>
          ))}
        </select>

        <select
          aria-label="Tamanho da fonte do texto selecionado"
          defaultValue="3"
          onChange={(e) => runExec('fontSize', e.target.value)}
          className="h-7 w-[54px] rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0F172A] px-1.5 text-xs text-[#1E293B] dark:text-slate-100 hover:border-[#94A3B8] focus:border-[#0F62FE] focus:outline-none hover:!transform-none hover:!shadow-none !opacity-100"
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
            onClick={() => setOpenMenu((m) => (m === 'styles' ? null : 'styles'))}
            title="Estilos de texto"
            className="h-7 px-1.5 rounded inline-flex items-center gap-0.5 text-[#003865] dark:text-slate-200 hover:bg-[#E2E8F0] dark:hover:bg-white/14 active:bg-[#CBD5E1] dark:active:bg-white/22 transition-colors !opacity-100"
          >
            <NoteStyleButtonIcon className="w-4 h-4 text-[#003865] dark:text-[#7CC4FF]" />
            <ChevronDown className="w-3 h-3 text-slate-500 dark:text-slate-400" />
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

        {/* Tag / Rótulos dropdown */}
        <div className="relative">
          <button
            type="button"
            data-list-row-btn="true"
            onMouseDown={keepFocus}
            onClick={() => setOpenMenu((m) => (m === 'tags' ? null : 'tags'))}
            title="Aplicar rótulo / marca"
            className="h-7 px-1.5 rounded inline-flex items-center gap-0.5 text-[#003865] dark:text-slate-200 hover:bg-[#E2E8F0] dark:hover:bg-white/14 active:bg-[#CBD5E1] dark:active:bg-white/22 transition-colors !opacity-100"
          >
            <NoteTagButtonIcon className="w-4 h-4 text-[#003865] dark:text-[#7CC4FF]" />
            <ChevronDown className="w-3 h-3 text-slate-500 dark:text-slate-400" />
          </button>
          {openMenu === 'tags' && (
            <NoteTagsDropdown
              align="right"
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
      </div>

      {/* Row 2: N, I, S, Highlight, Font Color, Bullets, Numbered, Clear Formatting, Delete */}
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

        {/* Highlight Color Split Button */}
        <div className="relative inline-flex items-center">
          <button
            type="button"
            data-list-row-btn="true"
            onMouseDown={keepFocus}
            onClick={() => runExec('hiliteColor', lastHighlightColor)}
            title="Realçar texto selecionado"
            className="h-7 px-1.5 rounded-l inline-flex flex-col items-center justify-center hover:bg-[#E2E8F0] dark:hover:bg-white/14 active:bg-[#CBD5E1] dark:active:bg-white/22 transition-colors !opacity-100"
          >
            <Highlighter className="w-3.5 h-3.5 text-slate-700 dark:text-slate-200" />
            <span
              className="w-4 h-1 rounded-xs mt-0.5 border border-slate-300/80 dark:border-slate-500/60"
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
            title="Escolher cor de realce"
            aria-label="Escolher cor de realce"
            className="h-7 px-0.5 rounded-r inline-flex items-center text-slate-500 dark:text-slate-400 hover:bg-[#E2E8F0] dark:hover:bg-white/14 hover:text-[#003865] dark:hover:text-white active:bg-[#CBD5E1] dark:active:bg-white/22 transition-colors !opacity-100"
          >
            <ChevronDown className="w-3 h-3" />
          </button>
          {openMenu === 'highlight' && (
            <HighlightColorDropdown
              activeColor={lastHighlightColor}
              onKeepFocus={keepFocus}
              onSelectColor={(color) => {
                setLastHighlightColor(color);
                runExec('hiliteColor', color);
                setOpenMenu(null);
              }}
            />
          )}
        </div>

        {/* Font Color Split Button */}
        <div className="relative inline-flex items-center">
          <button
            type="button"
            data-list-row-btn="true"
            onMouseDown={keepFocus}
            onClick={() => runExec('foreColor', lastTextColor)}
            title="Aplicar cor da fonte"
            className="h-7 px-1.5 rounded-l inline-flex flex-col items-center justify-center hover:bg-[#E2E8F0] dark:hover:bg-white/14 active:bg-[#CBD5E1] dark:active:bg-white/22 transition-colors !opacity-100"
          >
            <span className="text-xs font-bold leading-none text-[#003865] dark:text-slate-100">
              A
            </span>
            <span
              className="w-4 h-1 rounded-xs mt-0.5 border border-slate-300/80 dark:border-slate-500/60"
              style={{
                backgroundColor: lastTextColor === 'inherit' ? '#1E293B' : lastTextColor,
              }}
            />
          </button>
          <button
            type="button"
            data-list-row-btn="true"
            onMouseDown={keepFocus}
            onClick={() => setOpenMenu((m) => (m === 'textColor' ? null : 'textColor'))}
            title="Escolher cor da fonte"
            aria-label="Escolher cor da fonte"
            className="h-7 px-0.5 rounded-r inline-flex items-center text-slate-500 dark:text-slate-400 hover:bg-[#E2E8F0] dark:hover:bg-white/14 hover:text-[#003865] dark:hover:text-white active:bg-[#CBD5E1] dark:active:bg-white/22 transition-colors !opacity-100"
          >
            <ChevronDown className="w-3 h-3" />
          </button>
          {openMenu === 'textColor' && (
            <FontColorDropdown
              activeColor={lastTextColor}
              onKeepFocus={keepFocus}
              onSelectColor={(color) => {
                setLastTextColor(color);
                runExec('foreColor', color);
                setOpenMenu(null);
              }}
            />
          )}
        </div>

        {/* Bulleted list */}
        <button
          type="button"
          data-list-row-btn="true"
          onMouseDown={keepFocus}
          onClick={() => runExec('insertUnorderedList')}
          title="Marcadores"
          aria-pressed={activeState.unorderedList}
          className={`h-7 px-1.5 rounded inline-flex items-center gap-0.5 text-[#0F62FE] dark:text-[#60A5FA] hover:bg-[#E2E8F0] dark:hover:bg-white/14 active:bg-[#CBD5E1] dark:active:bg-white/22 transition-colors !opacity-100 ${
            activeState.unorderedList ? activeToggleCls : ''
          }`}
        >
          <List className="w-3.5 h-3.5" />
          <ChevronDown className="w-2.5 h-2.5 text-slate-500 dark:text-slate-400" />
        </button>

        {/* Numbered list */}
        <button
          type="button"
          data-list-row-btn="true"
          onMouseDown={keepFocus}
          onClick={() => runExec('insertOrderedList')}
          title="Numeração"
          aria-pressed={activeState.orderedList}
          className={`h-7 px-1.5 rounded inline-flex items-center gap-0.5 text-[#0F62FE] dark:text-[#60A5FA] hover:bg-[#E2E8F0] dark:hover:bg-white/14 active:bg-[#CBD5E1] dark:active:bg-white/22 transition-colors !opacity-100 ${
            activeState.orderedList ? activeToggleCls : ''
          }`}
        >
          <ListOrdered className="w-3.5 h-3.5" />
          <ChevronDown className="w-2.5 h-2.5 text-slate-500 dark:text-slate-400" />
        </button>

        {/* Clear formatting */}
        <button
          type="button"
          data-list-row-btn="true"
          onMouseDown={keepFocus}
          onClick={() => runExec('removeFormat')}
          title="Limpar toda a formatação"
          className={iconBtnBase}
        >
          <Eraser className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
        </button>

        {/* Delete selection */}
        <button
          type="button"
          data-list-row-btn="true"
          onMouseDown={keepFocus}
          onClick={onDeleteSelection}
          title="Excluir texto selecionado"
          className="h-7 w-7 rounded inline-flex items-center justify-center text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors !opacity-100"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(content, document.body);
};
