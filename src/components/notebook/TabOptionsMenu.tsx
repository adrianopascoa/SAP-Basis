import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  ChevronRight,
  Download,
  FilePlus2,
  FolderInput,
  GitMerge,
  Link2,
  Lock,
  MoveLeft,
  MoveRight,
  Palette,
  Pencil,
  Trash2,
  Unlock,
} from 'lucide-react';
import type { NotebookTab, NotebookTabColor } from '../../types/notebook';
import { TAB_COLOR_MAP, TAB_COLOR_ORDER } from '../../utils/notebookStorage';

export interface TabMenuAnchor {
  tabId: string;
  top: number;
  left: number;
}

interface TabOptionsMenuProps {
  anchor: TabMenuAnchor;
  tab: NotebookTab;
  tabIndex: number;
  totalTabs: number;
  isUnlocked: boolean;
  onClose: () => void;
  onRename: () => void;
  onOpenExportModal: () => void;
  onDelete: () => void;
  onOpenMoveOrCopyModal: () => void;
  onOpenMergeModal: () => void;
  onCopyLink: () => void;
  onNewSection: () => void;
  onOpenPasswordModal: () => void;
  onLockNow: () => void;
  onChangeColor: (color: NotebookTabColor) => void;
  onMove: (dir: -1 | 1) => void;
}

export const TabOptionsMenu: React.FC<TabOptionsMenuProps> = ({
  anchor,
  tab,
  tabIndex,
  totalTabs,
  isUnlocked,
  onClose,
  onRename,
  onOpenExportModal,
  onDelete,
  onOpenMoveOrCopyModal,
  onOpenMergeModal,
  onCopyLink,
  onNewSection,
  onOpenPasswordModal,
  onLockNow,
  onChangeColor,
  onMove,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showColors, setShowColors] = useState(false);

  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const handleScroll = () => {
      onClose();
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleEsc);
    window.addEventListener('resize', handleScroll);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleEsc);
      window.removeEventListener('resize', handleScroll);
    };
  }, [onClose]);

  const menuWidth = 264;
  const maxLeft =
    typeof window !== 'undefined' ? Math.max(12, window.innerWidth - menuWidth - 12) : anchor.left;
  const left = Math.min(Math.max(12, anchor.left), maxLeft);
  const maxTop =
    typeof window !== 'undefined' ? Math.max(12, window.innerHeight - 430) : anchor.top;
  const top = Math.min(anchor.top, maxTop);

  const canDelete = totalTabs > 1;
  const canMerge = totalTabs > 1;
  const canMoveLeft = tabIndex > 0;
  const canMoveRight = tabIndex < totalTabs - 1;

  const content = (
    <div
      ref={menuRef}
      role="menu"
      aria-label={`Opções da aba ${tab.name}`}
      style={{ top: `${top}px`, left: `${left}px`, width: `${menuWidth}px` }}
      className="fixed z-[9999] bg-white dark:bg-[#1E2530] border border-[#CBD5E1] dark:border-[#233046] rounded-lg shadow-2xl py-1.5 text-xs select-none"
    >
      <button
        type="button"
        role="menuitem"
        data-list-row-btn="true"
        onClick={() => {
          onRename();
          onClose();
        }}
        className="w-full text-left px-3 py-1.5 text-[#1E293B] dark:text-[#F1F5F9] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] flex items-center gap-2.5 !opacity-100"
      >
        <Pencil className="w-3.5 h-3.5 text-[#0F62FE] shrink-0" />
        <span>Renomear</span>
      </button>

      <button
        type="button"
        role="menuitem"
        data-list-row-btn="true"
        onClick={() => {
          onOpenExportModal();
          onClose();
        }}
        className="w-full text-left px-3 py-1.5 text-[#1E293B] dark:text-[#F1F5F9] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] flex items-center gap-2.5 !opacity-100"
      >
        <Download className="w-3.5 h-3.5 text-[#0F62FE] shrink-0" />
        <span>Exportar...</span>
      </button>

      {confirmDelete ? (
        <div className="px-3 py-1.5 bg-rose-50 dark:bg-rose-950/40 flex items-center justify-between gap-1.5 my-0.5">
          <span className="text-[11px] font-semibold text-rose-700 dark:text-rose-400">Excluir aba?</span>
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
          disabled={!canDelete}
          onClick={() => setConfirmDelete(true)}
          className="w-full text-left px-3 py-1.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:text-slate-400 dark:disabled:text-slate-600 disabled:hover:bg-transparent flex items-center gap-2.5 !opacity-100"
        >
          <Trash2 className="w-3.5 h-3.5 shrink-0" />
          <span>Excluir</span>
        </button>
      )}

      <button
        type="button"
        role="menuitem"
        data-list-row-btn="true"
        onClick={() => {
          onOpenMoveOrCopyModal();
          onClose();
        }}
        className="w-full text-left px-3 py-1.5 text-[#1E293B] dark:text-[#F1F5F9] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] flex items-center gap-2.5 !opacity-100"
      >
        <FolderInput className="w-3.5 h-3.5 text-[#0F62FE] shrink-0" />
        <span>Mover ou Copiar...</span>
      </button>

      <button
        type="button"
        role="menuitem"
        data-list-row-btn="true"
        disabled={!canMerge}
        onClick={() => {
          onOpenMergeModal();
          onClose();
        }}
        className="w-full text-left px-3 py-1.5 text-[#1E293B] dark:text-[#F1F5F9] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] disabled:text-slate-400 dark:disabled:text-slate-600 disabled:hover:bg-transparent flex items-center gap-2.5 !opacity-100"
      >
        <GitMerge className="w-3.5 h-3.5 text-[#0F62FE] shrink-0" />
        <span>Mesclar em Outra Seção...</span>
      </button>

      <div className="my-1 border-t border-[#E0E4EC] dark:border-[#233046]" />

      <button
        type="button"
        role="menuitem"
        data-list-row-btn="true"
        onClick={() => {
          onCopyLink();
          onClose();
        }}
        className="w-full text-left px-3 py-1.5 text-[#1E293B] dark:text-[#F1F5F9] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] flex items-center gap-2.5 !opacity-100"
      >
        <Link2 className="w-3.5 h-3.5 text-[#0F62FE] shrink-0" />
        <span>Copiar Link da Seção</span>
      </button>

      <button
        type="button"
        role="menuitem"
        data-list-row-btn="true"
        onClick={() => {
          onNewSection();
          onClose();
        }}
        className="w-full text-left px-3 py-1.5 text-[#1E293B] dark:text-[#F1F5F9] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] flex items-center gap-2.5 !opacity-100"
      >
        <FilePlus2 className="w-3.5 h-3.5 text-[#0F62FE] shrink-0" />
        <span>Nova Seção</span>
      </button>

      <div className="my-1 border-t border-[#E0E4EC] dark:border-[#233046]" />

      <button
        type="button"
        role="menuitem"
        data-list-row-btn="true"
        onClick={() => {
          onOpenPasswordModal();
          onClose();
        }}
        className="w-full text-left px-3 py-1.5 text-[#1E293B] dark:text-[#F1F5F9] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] flex items-center gap-2.5 !opacity-100"
      >
        <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
        <span>
          {tab.passwordHash ? 'Gerenciar Senha da Seção...' : 'Proteger Esta Seção por Senha...'}
        </span>
      </button>

      {tab.passwordHash && isUnlocked && (
        <button
          type="button"
          role="menuitem"
          data-list-row-btn="true"
          onClick={() => {
            onLockNow();
            onClose();
          }}
          className="w-full text-left px-3 py-1.5 text-[#1E293B] dark:text-[#F1F5F9] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] flex items-center gap-2.5 !opacity-100"
        >
          <Unlock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <span>Bloquear Seção Agora</span>
        </button>
      )}

      {/* Section color flyout / expandable submenu */}
      <div
        className="relative"
        onMouseEnter={() => setShowColors(true)}
        onMouseLeave={() => setShowColors(false)}
      >
        <button
          type="button"
          role="menuitem"
          aria-expanded={showColors}
          aria-haspopup="menu"
          data-list-row-btn="true"
          onClick={() => setShowColors((prev) => !prev)}
          className={`w-full text-left px-3 py-1.5 flex items-center justify-between gap-2 transition-colors !opacity-100 ${
            showColors
              ? 'bg-[#EFF5FF] dark:bg-[#1E2E4A] text-[#0F62FE] dark:text-[#38BDF8]'
              : 'text-[#1E293B] dark:text-[#F1F5F9] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A]'
          }`}
        >
          <span className="inline-flex items-center gap-2.5">
            <Palette className="w-3.5 h-3.5 text-[#0F62FE] shrink-0" />
            <span>
              <u>C</u>or da Seção
            </span>
          </span>
          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
        </button>

        {showColors && (
          <div
            role="menu"
            aria-label="Cores da seção"
            className="sm:absolute sm:left-full sm:top-[-6px] sm:ml-1 w-52 bg-white dark:bg-[#1E2530] border border-[#CBD5E1] dark:border-[#233046] rounded-md shadow-2xl py-1 z-[10000] max-h-[440px] overflow-y-auto"
            style={{
              ...(typeof window !== 'undefined' && left + menuWidth + 210 > window.innerWidth
                ? { left: 'auto', right: '100%', marginRight: '4px', marginLeft: 0 }
                : {}),
            }}
          >
            {TAB_COLOR_ORDER.map((col) => {
              const cfg = TAB_COLOR_MAP[col];
              if (!cfg) return null;
              const isSelected =
                tab.color === col ||
                (col === 'verde' && tab.color === 'emerald') ||
                (col === 'azul' && tab.color === 'blue') ||
                (col === 'roxo' && tab.color === 'purple') ||
                (col === 'vermelho' && tab.color === 'red') ||
                (col === 'azul_petroleo' && tab.color === 'teal') ||
                (col === 'amarelo' && tab.color === 'amber') ||
                (col === 'nevoa_lilas' && tab.color === 'indigo') ||
                (col === 'prateado' && tab.color === 'slate');

              return (
                <React.Fragment key={col}>
                  {cfg.isNone && (
                    <div className="my-1 border-t border-[#E0E4EC] dark:border-[#233046]" />
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    data-list-row-btn="true"
                    onClick={() => {
                      onChangeColor(col);
                      onClose();
                    }}
                    className={`w-full text-left px-3 py-1.5 text-xs flex items-center justify-between gap-2 hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] transition-colors !opacity-100 ${
                      isSelected
                        ? 'text-[#0F62FE] dark:text-[#38BDF8] font-semibold'
                        : 'text-[#1E293B] dark:text-[#F1F5F9]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5 truncate">
                      {cfg.isNone ? (
                        <span className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <span
                          className={`w-3.5 h-3.5 rounded-[2px] shrink-0 ${
                            cfg.isSilver
                              ? 'border border-slate-400 dark:border-white shadow-xs'
                              : 'border border-black/10 dark:border-white/10'
                          }`}
                          style={{ backgroundColor: cfg.dot }}
                        />
                      )}
                      <span className="truncate">
                        {cfg.beforeKey}
                        <u>{cfg.keyChar}</u>
                        {cfg.afterKey}
                      </span>
                    </span>

                    {isSelected && (
                      <Check className="w-3.5 h-3.5 text-[#0F62FE] dark:text-[#38BDF8] shrink-0" />
                    )}
                  </button>
                </React.Fragment>
              );
            })}
          </div>
        )}
      </div>

      <button
        type="button"
        role="menuitem"
        data-list-row-btn="true"
        disabled={!canMoveLeft}
        onClick={() => {
          onMove(-1);
          onClose();
        }}
        className="w-full text-left px-3 py-1.5 text-[#1E293B] hover:bg-[#EFF5FF] disabled:text-slate-400 disabled:hover:bg-transparent flex items-center gap-2.5 !opacity-100"
      >
        <MoveLeft className="w-3.5 h-3.5 text-[#0F62FE] shrink-0" />
        <span>Mover para a Esquerda</span>
      </button>

      <button
        type="button"
        role="menuitem"
        data-list-row-btn="true"
        disabled={!canMoveRight}
        onClick={() => {
          onMove(1);
          onClose();
        }}
        className="w-full text-left px-3 py-1.5 text-[#1E293B] hover:bg-[#EFF5FF] disabled:text-slate-400 disabled:hover:bg-transparent flex items-center gap-2.5 !opacity-100"
      >
        <MoveRight className="w-3.5 h-3.5 text-[#0F62FE] shrink-0" />
        <span>Mover para a Direita</span>
      </button>
    </div>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(content, document.body);
};
