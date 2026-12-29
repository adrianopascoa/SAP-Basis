import React from 'react';
import {
  FolderInput,
  History,
  Plus,
  RotateCcw,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import type {
  NotebookItem,
  NotebookPage,
  NotebookTab,
  NotebookWorkspaceState,
} from '../../types/notebook';
import {
  formatPtBrPageTimestamp,
  generateNotebookId,
} from '../../utils/notebookStorage';
import {
  getCombinedPageHtml,
  sanitizeRichNoteHtml,
} from '../../utils/notebookEditor';
import { type CustomNotebookTag } from './NoteTagsMenu';
import {
  CUSTOM_TAG_COLOR_PRESETS,
  type NoteTagPreferences,
} from './workspaceHelpers';

interface ContextLinkModalProps {
  isOpen: boolean;
  url: string;
  error: string;
  onChangeUrl: (next: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
}

export const ContextLinkModal: React.FC<ContextLinkModalProps> = ({
  isOpen,
  url,
  error,
  onChangeUrl,
  onSubmit,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="context-link-modal-title"
      onClick={onClose}
      className="modal-backdrop-enter fixed inset-0 z-[70] bg-slate-950/60 flex items-center justify-center p-4"
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={onSubmit}
        className="modal-panel-enter w-full max-w-md rounded-xl bg-[#FFFFFF] dark:bg-[#161F30] border border-[#94A3B8] dark:border-[#334155] ring-1 ring-slate-900/10 dark:ring-white/10 shadow-surface-modal p-5 space-y-4"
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
            onClick={onClose}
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
            value={url}
            onChange={(e) => onChangeUrl(e.target.value)}
            className="w-full h-9 rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0D131D] px-3 text-xs text-[#1E293B] dark:text-[#F1F5F9]"
          />
          {error && (
            <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
              {error}
            </p>
          )}
        </div>
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E0E4EC] dark:border-[#233046]">
          <button
            type="button"
            onClick={onClose}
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
  );
};

interface MoveCopyPageModalProps {
  page: NotebookPage;
  workspace: NotebookWorkspaceState;
  activeNotebook: NotebookItem;
  activeTab: NotebookTab;
  targetNotebookId: string;
  targetTabId: string;
  onChangeTargetNotebookId: (nextNbId: string, preferredTabId: string) => void;
  onChangeTargetTabId: (nextTabId: string) => void;
  onConfirm: (pageId: string, targetNbId: string, targetTabId: string, mode: 'copy' | 'move') => void;
  onClose: () => void;
}

export const MoveCopyPageModal: React.FC<MoveCopyPageModalProps> = ({
  page,
  workspace,
  activeNotebook,
  activeTab,
  targetNotebookId,
  targetTabId,
  onChangeTargetNotebookId,
  onChangeTargetTabId,
  onConfirm,
  onClose,
}) => {
  const targetNb =
    workspace.notebooks.find((n) => n.id === targetNotebookId) || activeNotebook;
  const targetTabs = targetNb.tabs;
  const effectiveTargetTabId = targetTabs.some((t) => t.id === targetTabId)
    ? targetTabId
    : targetTabs[0]?.id || '';
  const isSameSection =
    targetNb.id === activeNotebook.id && effectiveTargetTabId === activeTab.id;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="move-copy-page-title"
      className="modal-backdrop-enter fixed inset-0 z-[60] bg-slate-950/60 flex items-center justify-center p-4"
    >
      <div className="modal-panel-enter bg-[#FFFFFF] dark:bg-[#161F30] border border-[#94A3B8] dark:border-[#334155] ring-1 ring-slate-900/10 dark:ring-white/10 rounded-xl shadow-surface-modal w-full max-w-md p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-[#E0E4EC] dark:border-[#233046] pb-3">
          <h3
            id="move-copy-page-title"
            className="text-sm font-bold text-[#003865] dark:text-[#E2E8F0] inline-flex items-center gap-2 truncate"
          >
            <FolderInput className="w-4 h-4 text-[#0F62FE] shrink-0" />
            <span className="truncate">
              Mover ou Copiar: {page.title || 'Página sem título'}
            </span>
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

        <div className="space-y-3 text-xs">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Caderno de destino
            </label>
            <select
              value={targetNb.id}
              onChange={(e) => {
                const nextNbId = e.target.value;
                const nextNb = workspace.notebooks.find((n) => n.id === nextNbId);
                const preferredTab = nextNb
                  ? nextNb.tabs.find((t) => t.id !== activeTab.id) || nextNb.tabs[0]
                  : undefined;
                onChangeTargetNotebookId(nextNbId, preferredTab?.id || '');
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
              onChange={(e) => onChangeTargetTabId(e.target.value)}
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
            onClick={onClose}
            className="px-3 py-1.5 text-xs rounded border border-[#CBD5E1] dark:border-[#233046] text-slate-600 dark:text-slate-300"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!effectiveTargetTabId}
            onClick={() => onConfirm(page.id, targetNb.id, effectiveTargetTabId, 'copy')}
            className="px-3.5 py-1.5 text-xs font-semibold rounded border border-[#0F62FE] text-[#0F62FE] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] disabled:opacity-40"
          >
            Copiar
          </button>
          <button
            type="button"
            disabled={!effectiveTargetTabId || isSameSection}
            onClick={() => onConfirm(page.id, targetNb.id, effectiveTargetTabId, 'move')}
            className="px-4 py-1.5 text-xs font-semibold rounded text-white bg-[#0F62FE] hover:bg-[#0043CE] disabled:bg-slate-300 dark:disabled:bg-slate-700"
          >
            Mover
          </button>
        </div>
      </div>
    </div>
  );
};

interface PageVersionsModalProps {
  page: NotebookPage;
  historyDisabled?: boolean;
  selectedVersionId: string | null;
  onSelectVersion: (versionId: string) => void;
  onRestoreVersion: (pageId: string, versionId: string) => void;
  onClose: () => void;
}

export const PageVersionsModal: React.FC<PageVersionsModalProps> = ({
  page,
  historyDisabled,
  selectedVersionId,
  onSelectVersion,
  onRestoreVersion,
  onClose,
}) => {
  const versions = page.versions || [];
  const activeVersion =
    versions.find((v) => v.id === selectedVersionId) || versions[0] || null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="page-versions-title"
      className="modal-backdrop-enter fixed inset-0 z-[60] bg-slate-950/60 flex items-center justify-center p-4"
    >
      <div className="modal-panel-enter bg-[#FFFFFF] dark:bg-[#161F30] border border-[#94A3B8] dark:border-[#334155] ring-1 ring-slate-900/10 dark:ring-white/10 rounded-xl shadow-surface-modal w-full max-w-2xl p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-[#E0E4EC] dark:border-[#233046] pb-3">
          <h3
            id="page-versions-title"
            className="text-sm font-bold text-[#003865] dark:text-[#E2E8F0] inline-flex items-center gap-2 truncate"
          >
            <History className="w-4 h-4 text-[#0F62FE] shrink-0" />
            <span className="truncate">
              Versões da Página: {page.title || 'Página sem título'}
            </span>
          </h3>
          <div className="flex items-center gap-2">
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

        {versions.length === 0 ? (
          <div className="py-10 text-center space-y-2 text-xs text-slate-500 dark:text-slate-400">
            <History className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600" />
            <p className="font-semibold text-slate-700 dark:text-slate-300">
              Nenhuma versão anterior registrada ainda.
            </p>
            <p>
              {historyDisabled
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
                    onClick={() => onSelectVersion(ver.id)}
                    className={`w-full text-left px-3 py-2 text-xs transition-colors !opacity-100 ${
                      isSel
                        ? 'bg-[#EFF5FF] dark:bg-[#1E2E4A] text-[#003865] dark:text-white font-semibold'
                        : 'hover:bg-slate-50 dark:hover:bg-[#1B263B] text-[#1E293B] dark:text-[#CBD5E1]'
                    }`}
                  >
                    <p className="truncate">{ver.title || 'Página sem título'}</p>
                    <p className="text-[11px] text-slate-400 tabular-nums mt-0.5 truncate">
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
                      onClick={() => onRestoreVersion(page.id, activeVersion.id)}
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

interface CustomizeTagsModalProps {
  isOpen: boolean;
  tagPrefs: NoteTagPreferences;
  newCustomTagSymbol: string;
  newCustomTagLabel: string;
  newCustomTagColorIdx: number;
  newCustomTagMode: 'badge' | 'task';
  onUpdateTagPrefs: React.Dispatch<React.SetStateAction<NoteTagPreferences>>;
  onChangeSymbol: (value: string) => void;
  onChangeLabel: (value: string) => void;
  onChangeColorIdx: (idx: number) => void;
  onChangeMode: (mode: 'badge' | 'task') => void;
  onClose: () => void;
}

export const CustomizeTagsModal: React.FC<CustomizeTagsModalProps> = ({
  isOpen,
  tagPrefs,
  newCustomTagSymbol,
  newCustomTagLabel,
  newCustomTagColorIdx,
  newCustomTagMode,
  onUpdateTagPrefs,
  onChangeSymbol,
  onChangeLabel,
  onChangeColorIdx,
  onChangeMode,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="customize-tags-title"
      className="modal-backdrop-enter fixed inset-0 z-[60] bg-slate-950/60 flex items-center justify-center p-4"
    >
      <div className="modal-panel-enter bg-[#FFFFFF] dark:bg-[#161F30] border border-[#94A3B8] dark:border-[#334155] ring-1 ring-slate-900/10 dark:ring-white/10 rounded-xl shadow-surface-modal w-full max-w-md p-5 space-y-4">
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
            onClick={onClose}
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
                  onUpdateTagPrefs((prev) => ({ ...prev, personAName: e.target.value }))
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
                  onUpdateTagPrefs((prev) => ({ ...prev, personBName: e.target.value }))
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
                onChange={(e) => onChangeSymbol(e.target.value.slice(0, 2))}
                placeholder="★"
                aria-label="Símbolo da marca"
                className="w-12 h-8 text-center rounded border border-[#CBD5E1] dark:border-[#233046] bg-white dark:bg-[#0D131D] text-xs text-[#1E293B] dark:text-[#F1F5F9]"
              />
              <input
                type="text"
                value={newCustomTagLabel}
                onChange={(e) => onChangeLabel(e.target.value)}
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
                    onClick={() => onChangeColorIdx(idx)}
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
                  onChangeMode(e.target.value === 'task' ? 'task' : 'badge')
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
                onUpdateTagPrefs((prev) => ({
                  ...prev,
                  customTags: [...prev.customTags, nextTag],
                }));
                onChangeLabel('');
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
                      onUpdateTagPrefs((prev) => ({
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
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-semibold rounded bg-[#003865] hover:bg-[#002849] text-white"
          >
            Concluído
          </button>
        </div>
      </div>
    </div>
  );
};
