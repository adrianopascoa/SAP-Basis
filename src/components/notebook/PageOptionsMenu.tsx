import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ClipboardPaste,
  Copy,
  FilePlus2,
  FolderInput,
  History,
  Link2,
  MailOpen,
  PanelRightClose,
  PanelRightOpen,
  Pencil,
  Scissors,
  Trash2,
  X,
} from 'lucide-react';
import type { NotebookPage } from '../../types/notebook';

export interface PageMenuAnchor {
  pageId: string;
  top: number;
  left: number;
}

interface PageOptionsMenuProps {
  anchor: PageMenuAnchor;
  page: NotebookPage;
  pageIndex: number;
  totalPages: number;
  canPaste: boolean;
  canIncreasePanelWidth: boolean;
  canDecreasePanelWidth: boolean;
  onClose: () => void;
  onRename: () => void;
  onDelete: () => void;
  onCut: () => void;
  onCopy: () => void;
  onPaste: () => void;
  onCopyLink: () => void;
  onOpenMoveOrCopyModal: () => void;
  onNewPage: () => void;
  onMakeSubpage: () => void;
  onPromoteSubpage: () => void;
  onMovePage: (dir: -1 | 1) => void;
  onIncreasePanelWidth: () => void;
  onDecreasePanelWidth: () => void;
  onToggleUnread: () => void;
  onShowVersions: () => void;
}

export const PageOptionsMenu: React.FC<PageOptionsMenuProps> = ({
  anchor,
  page,
  pageIndex,
  totalPages,
  canPaste,
  canIncreasePanelWidth,
  canDecreasePanelWidth,
  onClose,
  onRename,
  onDelete,
  onCut,
  onCopy,
  onPaste,
  onCopyLink,
  onOpenMoveOrCopyModal,
  onNewPage,
  onMakeSubpage,
  onPromoteSubpage,
  onMovePage,
  onIncreasePanelWidth,
  onDecreasePanelWidth,
  onToggleUnread,
  onShowVersions,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const handleResize = () => {
      onClose();
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleEsc);
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleEsc);
      window.removeEventListener('resize', handleResize);
    };
  }, [onClose]);

  const indentLevel = page.indentLevel || 0;
  const canMakeSubpage = indentLevel < 2;
  const canPromoteSubpage = indentLevel > 0;
  const canMoveUp = pageIndex > 0;
  const canMoveDown = pageIndex < totalPages - 1;
  const versionCount = page.versions?.length || 0;

  const menuWidth = 316;
  const estimatedHeight = 520;
  const maxLeft =
    typeof window !== 'undefined' ? Math.max(12, window.innerWidth - menuWidth - 12) : anchor.left;
  const left = Math.min(Math.max(12, anchor.left), maxLeft);
  const maxTop =
    typeof window !== 'undefined' ? Math.max(12, window.innerHeight - estimatedHeight) : anchor.top;
  const top = Math.min(Math.max(12, anchor.top), maxTop);

  const itemClass =
    'w-full text-left px-3 py-1.5 text-[#1E293B] dark:text-[#F1F5F9] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] disabled:text-slate-400 dark:disabled:text-slate-600 disabled:hover:bg-transparent flex items-center justify-between gap-3 transition-colors !opacity-100';

  const content = (
    <div
      ref={menuRef}
      role="menu"
      aria-label={`Opções da página ${page.title || 'Página sem título'}`}
      style={{ top: `${top}px`, left: `${left}px`, width: `${menuWidth}px` }}
      className="fixed z-[9999] bg-white dark:bg-[#1E2530] border border-[#CBD5E1] dark:border-[#233046] rounded-lg shadow-2xl py-1.5 text-xs select-none max-h-[calc(100vh-24px)] overflow-y-auto"
    >
      <button
        type="button"
        role="menuitem"
        data-list-row-btn="true"
        onClick={() => {
          onRename();
          onClose();
        }}
        className={itemClass}
      >
        <span className="inline-flex items-center gap-2.5">
          <Pencil className="w-3.5 h-3.5 text-[#0F62FE] shrink-0" />
          <span>
            <u>R</u>enomear
          </span>
        </span>
      </button>

      {confirmDelete ? (
        <div className="px-3 py-1.5 bg-rose-50 dark:bg-rose-950/40 flex items-center justify-between gap-2 my-0.5">
          <span className="text-[11px] font-semibold text-rose-700 dark:text-rose-400">
            Excluir página?
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              data-list-row-btn="true"
              onClick={() => {
                onDelete();
                onClose();
              }}
              className="px-2 py-0.5 text-[11px] font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded !opacity-100"
            >
              Sim
            </button>
            <button
              type="button"
              data-list-row-btn="true"
              onClick={() => setConfirmDelete(false)}
              className="px-2 py-0.5 text-[11px] text-slate-600 dark:text-slate-300 bg-white dark:bg-[#111927] border border-[#CBD5E1] dark:border-[#233046] rounded !opacity-100"
            >
              Não
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          role="menuitem"
          data-list-row-btn="true"
          onClick={() => setConfirmDelete(true)}
          className="w-full text-left px-3 py-1.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center gap-2.5 transition-colors !opacity-100"
        >
          <X className="w-3.5 h-3.5 shrink-0" />
          <span>
            <u>E</u>xcluir
          </span>
        </button>
      )}

      <div className="my-1 border-t border-[#E0E4EC] dark:border-[#233046]" />

      <button
        type="button"
        role="menuitem"
        data-list-row-btn="true"
        onClick={() => {
          onCut();
          onClose();
        }}
        className={itemClass}
      >
        <span className="inline-flex items-center gap-2.5">
          <Scissors className="w-3.5 h-3.5 text-[#0F62FE] shrink-0" />
          <span>
            <u>R</u>ecortar
          </span>
        </span>
      </button>

      <button
        type="button"
        role="menuitem"
        data-list-row-btn="true"
        onClick={() => {
          onCopy();
          onClose();
        }}
        className={itemClass}
      >
        <span className="inline-flex items-center gap-2.5">
          <Copy className="w-3.5 h-3.5 text-[#0F62FE] shrink-0" />
          <span>
            <u>C</u>opiar
          </span>
        </span>
      </button>

      <button
        type="button"
        role="menuitem"
        data-list-row-btn="true"
        disabled={!canPaste}
        onClick={() => {
          onPaste();
          onClose();
        }}
        className={itemClass}
      >
        <span className="inline-flex items-center gap-2.5">
          <ClipboardPaste className="w-3.5 h-3.5 text-[#0F62FE] shrink-0" />
          <span>
            Co<u>l</u>ar
          </span>
        </span>
      </button>

      <button
        type="button"
        role="menuitem"
        data-list-row-btn="true"
        onClick={() => {
          onCopyLink();
          onClose();
        }}
        className={itemClass}
      >
        <span className="inline-flex items-center gap-2.5">
          <Link2 className="w-3.5 h-3.5 text-[#0F62FE] shrink-0" />
          <span>
            Copiar Lin<u>k</u> para Página
          </span>
        </span>
      </button>

      <div className="my-1 border-t border-[#E0E4EC] dark:border-[#233046]" />

      <button
        type="button"
        role="menuitem"
        data-list-row-btn="true"
        onClick={() => {
          onOpenMoveOrCopyModal();
          onClose();
        }}
        className={itemClass}
      >
        <span className="inline-flex items-center gap-2.5">
          <FolderInput className="w-3.5 h-3.5 text-[#0F62FE] shrink-0" />
          <span>
            <u>M</u>over ou Copiar...
          </span>
        </span>
        <span className="text-[10px] text-slate-400 font-mono shrink-0">Ctrl+Alt+M</span>
      </button>

      <button
        type="button"
        role="menuitem"
        data-list-row-btn="true"
        onClick={() => {
          onNewPage();
          onClose();
        }}
        className={itemClass}
      >
        <span className="inline-flex items-center gap-2.5">
          <FilePlus2 className="w-3.5 h-3.5 text-[#0F62FE] shrink-0" />
          <span>
            Nova Pág<u>i</u>na
          </span>
        </span>
        <span className="text-[10px] text-slate-400 font-mono shrink-0">Ctrl+O</span>
      </button>

      <button
        type="button"
        role="menuitem"
        data-list-row-btn="true"
        disabled={!canMakeSubpage}
        onClick={() => {
          onMakeSubpage();
          onClose();
        }}
        className={itemClass}
      >
        <span className="inline-flex items-center gap-2.5">
          <ArrowRight className="w-3.5 h-3.5 text-[#0F62FE] shrink-0" />
          <span>
            <u>C</u>riar Subpágina
          </span>
        </span>
      </button>

      <button
        type="button"
        role="menuitem"
        data-list-row-btn="true"
        disabled={!canPromoteSubpage}
        onClick={() => {
          onPromoteSubpage();
          onClose();
        }}
        className={itemClass}
      >
        <span className="inline-flex items-center gap-2.5">
          <ArrowLeft className="w-3.5 h-3.5 text-[#0F62FE] shrink-0" />
          <span>
            <u>P</u>romover Subpágina
          </span>
        </span>
      </button>

      <div className="my-1 border-t border-[#E0E4EC] dark:border-[#233046]" />

      <button
        type="button"
        role="menuitem"
        data-list-row-btn="true"
        disabled={!canMoveUp}
        onClick={() => {
          onMovePage(-1);
          onClose();
        }}
        className={itemClass}
      >
        <span className="inline-flex items-center gap-2.5">
          <ArrowUp className="w-3.5 h-3.5 text-[#0F62FE] shrink-0" />
          <span>
            Mover Para <u>C</u>ima
          </span>
        </span>
      </button>

      <button
        type="button"
        role="menuitem"
        data-list-row-btn="true"
        disabled={!canMoveDown}
        onClick={() => {
          onMovePage(1);
          onClose();
        }}
        className={itemClass}
      >
        <span className="inline-flex items-center gap-2.5">
          <ArrowDown className="w-3.5 h-3.5 text-[#0F62FE] shrink-0" />
          <span>
            Mover para <u>B</u>aixo
          </span>
        </span>
      </button>

      <div className="my-1 border-t border-[#E0E4EC] dark:border-[#233046]" />

      <button
        type="button"
        role="menuitem"
        data-list-row-btn="true"
        disabled={!canIncreasePanelWidth}
        onClick={() => {
          onIncreasePanelWidth();
          onClose();
        }}
        className={itemClass}
      >
        <span className="inline-flex items-center gap-2.5">
          <PanelRightOpen className="w-3.5 h-3.5 text-[#0F62FE] shrink-0" />
          <span>
            <u>A</u>umentar Largura do Painel de Navegação
          </span>
        </span>
      </button>

      <button
        type="button"
        role="menuitem"
        data-list-row-btn="true"
        disabled={!canDecreasePanelWidth}
        onClick={() => {
          onDecreasePanelWidth();
          onClose();
        }}
        className={itemClass}
      >
        <span className="inline-flex items-center gap-2.5">
          <PanelRightClose className="w-3.5 h-3.5 text-[#0F62FE] shrink-0" />
          <span>
            <u>D</u>iminuir Largura do Painel de Navegação
          </span>
        </span>
      </button>

      <div className="my-1 border-t border-[#E0E4EC] dark:border-[#233046]" />

      <button
        type="button"
        role="menuitem"
        data-list-row-btn="true"
        onClick={() => {
          onToggleUnread();
          onClose();
        }}
        className={itemClass}
      >
        <span className="inline-flex items-center gap-2.5">
          <MailOpen className="w-3.5 h-3.5 text-[#0F62FE] shrink-0" />
          <span>
            {page.isUnread ? (
              <>
                Marcar como Lida
              </>
            ) : (
              <>
                Marcar como <u>N</u>ão Lida
              </>
            )}
          </span>
        </span>
        <span className="text-[10px] text-slate-400 font-mono shrink-0">Ctrl+Q</span>
      </button>

      <button
        type="button"
        role="menuitem"
        data-list-row-btn="true"
        onClick={() => {
          onShowVersions();
          onClose();
        }}
        className={itemClass}
      >
        <span className="inline-flex items-center gap-2.5">
          <History className="w-3.5 h-3.5 text-[#0F62FE] shrink-0" />
          <span>
            Mostrar <u>V</u>ersões de Página
          </span>
        </span>
        {versionCount > 0 && (
          <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-[#EFF5FF] dark:bg-[#1C273A] text-[#0F62FE] tabular-nums">
            {versionCount}
          </span>
        )}
      </button>
    </div>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(content, document.body);
};
