import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Eraser,
  ExternalLink,
  Globe,
  Link2,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { ImportantLinkItem } from '../types/sapLogs';
import { copyTextToClipboard } from '../utils/clipboard';
import { DEFAULT_IMPORTANT_LINKS } from '../utils/importantLinks';
import { sanitizeHttpUrl } from '../utils/storageValidation';
import { ConfirmActionModal } from './ConfirmActionModal';

interface LinksViewProps {
  customImportantLinks: ImportantLinkItem[];
  onAddImportantLink: (draft: { label: string; url: string }) => void;
  onUpdateImportantLink: (id: string, draft: { label: string; url: string }) => void;
  onDeleteImportantLink: (id: string) => void;
  onBackToHub: () => void;
}

function getDisplayHost(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    return parsed.hostname.replace(/^www\./i, '');
  } catch {
    return rawUrl;
  }
}

const inputClass =
  'w-full h-9 rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0F172A] px-3 text-sm text-[#1E293B] dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#0F62FE] focus:outline-none focus:ring-2 focus:ring-[#0F62FE]/20 transition-colors';

export const LinksView: React.FC<LinksViewProps> = ({
  customImportantLinks,
  onAddImportantLink,
  onUpdateImportantLink,
  onDeleteImportantLink,
}) => {
  const [newLabel, setNewLabel] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterScope, setFilterScope] = useState<'all' | 'custom' | 'default'>('all');

  const [pendingDeleteLink, setPendingDeleteLink] = useState<ImportantLinkItem | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copiedTimerRef = useRef<number | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [editUrl, setEditUrl] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
    };
  }, []);

  const combinedLinks = useMemo(
    () => [...DEFAULT_IMPORTANT_LINKS, ...customImportantLinks],
    [customImportantLinks]
  );

  const filteredLinks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return combinedLinks.filter((item) => {
      if (filterScope === 'custom' && !item.isCustom) return false;
      if (filterScope === 'default' && item.isCustom) return false;
      if (!q) return true;
      return (
        item.label.toLowerCase().includes(q) || item.url.toLowerCase().includes(q)
      );
    });
  }, [combinedLinks, searchQuery, filterScope]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanLabel = newLabel.trim();
    if (!cleanLabel) {
      setFormError('Informe o título do link.');
      return;
    }

    const safeUrl = sanitizeHttpUrl(newUrl);
    if (!safeUrl) {
      setFormError('Informe uma URL válida iniciada por http:// ou https:// (sem credenciais na URL).');
      return;
    }

    onAddImportantLink({ label: cleanLabel, url: safeUrl });
    setNewLabel('');
    setNewUrl('');
    setFormError(null);
  };

  const handleClearForm = () => {
    setNewLabel('');
    setNewUrl('');
    setFormError(null);
  };

  const handleCopyUrl = async (item: ImportantLinkItem) => {
    await copyTextToClipboard(item.url);
    setCopiedId(item.id);
    if (copiedTimerRef.current !== null) {
      window.clearTimeout(copiedTimerRef.current);
    }
    copiedTimerRef.current = window.setTimeout(() => {
      setCopiedId((current) => (current === item.id ? null : current));
    }, 2000);
  };

  const startEditing = (item: ImportantLinkItem) => {
    setPendingDeleteLink(null);
    setEditingId(item.id);
    setEditLabel(item.label);
    setEditUrl(item.url);
    setEditError(null);
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditLabel('');
    setEditUrl('');
    setEditError(null);
  };

  const handleSaveEdit = (e: React.FormEvent, id: string) => {
    e.preventDefault();
    const cleanLabel = editLabel.trim();
    if (!cleanLabel) {
      setEditError('Informe o título do link.');
      return;
    }
    const safeUrl = sanitizeHttpUrl(editUrl);
    if (!safeUrl) {
      setEditError('Informe uma URL válida iniciada por http:// ou https://.');
      return;
    }
    onUpdateImportantLink(id, { label: cleanLabel, url: safeUrl });
    cancelEditing();
  };

  const hasFormContent = Boolean(newLabel || newUrl || formError);

  return (
    <div className="space-y-6 max-w-5xl mx-auto w-full lg:space-y-0 lg:flex lg:flex-col lg:gap-4 lg:flex-1 lg:min-h-0">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E0E4EC] dark:border-[#233046] lg:shrink-0">
        <div>
          <h1 className="inline-flex items-center gap-2.5 text-xl sm:text-2xl font-bold tracking-tight text-[#003865] dark:text-[#F1F5F9]">
            <Link2
              className="w-5 h-5 sm:w-6 sm:h-6 text-[#0F62FE] dark:text-[#60A5FA] shrink-0"
              aria-hidden="true"
            />
            <span>Links Importantes</span>
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Acesse rapidamente portais SAP ou salve seus próprios atalhos corporativos.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-hidden">
        {/* Left: Add link */}
        <div className="lg:col-span-4 lg:min-h-0 lg:max-h-full lg:overflow-y-auto lg:overscroll-contain">
          <form
            autoComplete="off"
            onSubmit={handleAdd}
            noValidate
            className="bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#233046] rounded-lg p-5 space-y-4 shadow-[0_4px_14px_-2px_rgba(15,23,42,0.10),0_2px_6px_-1px_rgba(0,56,101,0.06)] dark:shadow-none"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E0E4EC] dark:border-[#233046]">
              <h2 className="text-sm font-semibold text-[#003865] dark:text-[#7CC4FF]">
                Adicionar Novo Link
              </h2>
              <button
                type="button"
                onClick={handleClearForm}
                disabled={!hasFormContent}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 bg-white dark:bg-[#1C273A] border border-[#CBD5E1] dark:border-[#334155] hover:bg-slate-50 dark:hover:bg-[#233046] disabled:opacity-45 disabled:cursor-not-allowed rounded transition-colors cursor-pointer"
              >
                <Eraser className="w-3 h-3" aria-hidden="true" />
                <span>Limpar</span>
              </button>
            </div>

            {formError && (
              <div
                role="alert"
                className="rounded border border-red-300 dark:border-rose-500/40 bg-red-50 dark:bg-rose-950/40 px-3 py-2 text-xs font-medium text-red-800 dark:text-rose-200"
              >
                {formError}
              </div>
            )}

            <div>
              <label
                htmlFor="link-label"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1"
              >
                Título do Link
              </label>
              <input
                id="link-label"
                type="text"
                autoComplete="off"
                placeholder="Ex.: Portal SAP Basis"
                value={newLabel}
                onChange={(e) => {
                  setNewLabel(e.target.value);
                  setFormError(null);
                }}
                className={inputClass}
              />
            </div>

            <div>
              <label
                htmlFor="link-url"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1"
              >
                URL (Endereço web)
              </label>
              <input
                id="link-url"
                type="url"
                autoComplete="off"
                placeholder="https://..."
                value={newUrl}
                onChange={(e) => {
                  setNewUrl(e.target.value);
                  setFormError(null);
                }}
                className={`${inputClass} font-mono`}
              />
            </div>

            <button
              type="submit"
              disabled={!newLabel.trim() || !newUrl.trim()}
              className="w-full inline-flex items-center justify-center gap-1.5 h-10 px-4 text-xs font-semibold text-white bg-[#0F62FE] hover:bg-[#0043CE] disabled:bg-slate-200 disabled:text-slate-500 dark:disabled:bg-[#233046] dark:disabled:text-slate-400 disabled:cursor-not-allowed rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Salvar Link</span>
            </button>
          </form>
        </div>

        {/* Right: Direct searchable list with 1-click access & inline editing */}
        <div className="lg:col-span-8 lg:min-h-0 lg:h-full lg:flex lg:flex-col lg:pb-1">
          <div className="bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#233046] rounded-lg shadow-[0_4px_14px_-2px_rgba(15,23,42,0.10),0_2px_6px_-1px_rgba(0,56,101,0.06)] dark:shadow-none overflow-hidden lg:flex lg:flex-col lg:max-h-full lg:min-h-0">
            <div className="p-5 pb-4 border-b border-[#E0E4EC] dark:border-[#233046] space-y-3 lg:shrink-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-[#003865] dark:text-[#7CC4FF]">
                    Atalhos Disponíveis ({filteredLinks.length}
                    {filteredLinks.length !== combinedLinks.length
                      ? ` de ${combinedLinks.length}`
                      : ''}
                    )
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Clique em qualquer atalho para abrir em uma nova aba.
                  </p>
                </div>

                {customImportantLinks.length > 0 && (
                  <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-[#0F172A] border border-transparent dark:border-[#233046] rounded-md">
                    {(
                      [
                        { id: 'all', label: 'Todos' },
                        { id: 'default', label: 'Padrão' },
                        { id: 'custom', label: `Personalizados (${customImportantLinks.length})` },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setFilterScope(tab.id)}
                        aria-pressed={filterScope === tab.id}
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
                          filterScope === tab.id
                            ? 'bg-white dark:bg-[#1C273A] text-[#003865] dark:text-[#7CC4FF] shadow-2xs'
                            : 'text-slate-600 dark:text-slate-300 hover:text-[#003865] dark:hover:text-white'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="relative">
                <Search
                  className="w-4 h-4 text-slate-400 dark:text-slate-500 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  id="links-search-input"
                  type="text"
                  autoComplete="off"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar por nome ou endereço do link..."
                  aria-label="Buscar links importantes"
                  className="w-full h-9 pl-9 pr-8 rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0F172A] text-xs sm:text-sm text-[#1E293B] dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#0F62FE] focus:outline-none focus:ring-2 focus:ring-[#0F62FE]/20 transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Limpar busca de links"
                    className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 absolute right-1.5 top-1/2 -translate-y-1/2 rounded cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {filteredLinks.length === 0 ? (
              <div className="px-5 py-10 text-center space-y-2 lg:flex-1 lg:min-h-0 lg:overflow-y-auto bg-white dark:bg-[#161F30]">
                <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                  Nenhum link encontrado para este filtro.
                </p>
                {(searchQuery || filterScope !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setFilterScope('all');
                    }}
                    className="px-3 py-1.5 text-xs font-semibold text-[#0F62FE] dark:text-[#60A5FA] hover:underline cursor-pointer"
                  >
                    Limpar filtros
                  </button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-[#E0E4EC] dark:divide-[#233046] lg:flex-1 lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain">
                {filteredLinks.map((item) => {
                  const isEditing = editingId === item.id;
                  const isCopied = copiedId === item.id;

                  if (isEditing) {
                    return (
                      <form
                        key={item.id}
                        autoComplete="off"
                        onSubmit={(e) => handleSaveEdit(e, item.id)}
                        className="p-4 bg-[#F8FAFC] dark:bg-[#111927] space-y-2.5"
                      >
                        {editError && (
                          <p role="alert" className="text-xs font-medium text-[#DA1E28] dark:text-rose-300">
                            {editError}
                          </p>
                        )}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label
                              htmlFor={`edit-link-label-${item.id}`}
                              className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1"
                            >
                              Título
                            </label>
                            <input
                              id={`edit-link-label-${item.id}`}
                              type="text"
                              autoComplete="off"
                              value={editLabel}
                              onChange={(e) => {
                                setEditLabel(e.target.value);
                                setEditError(null);
                              }}
                              className="w-full h-8 rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0F172A] px-2.5 text-xs text-[#1E293B] dark:text-slate-100 focus:border-[#0F62FE] focus:outline-none focus:ring-2 focus:ring-[#0F62FE]/20"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor={`edit-link-url-${item.id}`}
                              className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1"
                            >
                              URL
                            </label>
                            <input
                              id={`edit-link-url-${item.id}`}
                              type="url"
                              autoComplete="off"
                              value={editUrl}
                              onChange={(e) => {
                                setEditUrl(e.target.value);
                                setEditError(null);
                              }}
                              className="w-full h-8 rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0F172A] px-2.5 text-xs font-mono text-[#1E293B] dark:text-slate-100 focus:border-[#0F62FE] focus:outline-none focus:ring-2 focus:ring-[#0F62FE]/20"
                            />
                          </div>
                        </div>
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={cancelEditing}
                            className="px-3 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-[#1C273A] border border-[#CBD5E1] dark:border-[#334155] hover:bg-slate-50 dark:hover:bg-[#233046] rounded transition-colors cursor-pointer"
                          >
                            Cancelar
                          </button>
                          <button
                            type="submit"
                            className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-white bg-[#0F62FE] hover:bg-[#0043CE] rounded transition-colors cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Salvar alterações</span>
                          </button>
                        </div>
                      </form>
                    );
                  }

                  return (
                    <div
                      key={item.id}
                      className="group flex items-center bg-white dark:bg-[#161F30] hover:bg-[#EFF5FF]/70 dark:hover:bg-[#1E2E4A]/50 transition-colors"
                    >
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 flex items-center justify-between gap-3 px-4 py-3 text-sm font-medium text-[#1E293B] dark:text-slate-100 group-hover:text-[#003865] dark:group-hover:text-white min-w-0"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-8 h-8 rounded-md bg-[#EFF5FF] dark:bg-[#17263E] border border-[#BFDBFE]/60 dark:border-[#27416B] text-[#0F62FE] dark:text-[#7CC4FF] flex items-center justify-center shrink-0">
                            <Globe className="w-4 h-4" aria-hidden="true" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="truncate font-semibold text-sm text-[#1E293B] dark:text-slate-100">
                                {item.label}
                              </span>
                              {item.isCustom && (
                                <span className="shrink-0 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[#EFF5FF] dark:bg-[#17263E] text-[#0F62FE] dark:text-[#93C5FD] border border-[#BFDBFE] dark:border-[#27416B]">
                                  Personalizado
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                              <span className="font-mono truncate">{getDisplayHost(item.url)}</span>
                            </div>
                          </div>
                        </div>
                        <ExternalLink
                          className="w-4 h-4 text-slate-400 dark:text-slate-500 group-hover:text-[#0F62FE] dark:group-hover:text-[#60A5FA] shrink-0"
                          aria-hidden="true"
                        />
                      </a>

                      <div className="flex items-center gap-0.5 pr-2.5 pl-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleCopyUrl(item);
                          }}
                          aria-label={`Copiar URL de ${item.label}`}
                          title={isCopied ? 'URL copiada' : 'Copiar URL'}
                          className={`p-2 rounded transition-colors cursor-pointer ${
                            isCopied
                              ? 'text-[#198038] dark:text-emerald-400'
                              : 'text-slate-400 dark:text-slate-500 hover:text-[#0F62FE] dark:hover:text-[#60A5FA]'
                          }`}
                        >
                          {isCopied ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>

                        {item.isCustom && (
                          <>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                startEditing(item);
                              }}
                              aria-label={`Editar link ${item.label}`}
                              title="Editar link"
                              className="p-2 text-slate-400 dark:text-slate-500 hover:text-[#0F62FE] dark:hover:text-[#60A5FA] rounded transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingId(null);
                                setPendingDeleteLink(item);
                              }}
                              aria-label={`Remover link ${item.label}`}
                              title="Remover link personalizado"
                              className="p-2 text-slate-400 dark:text-slate-500 hover:text-[#DA1E28] dark:hover:text-rose-400 rounded transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <ConfirmActionModal
        isOpen={Boolean(pendingDeleteLink)}
        title="Remover link personalizado?"
        description={
          pendingDeleteLink
            ? `O atalho "${pendingDeleteLink.label}" será removido da sua lista de links.`
            : ''
        }
        confirmLabel="Remover"
        variant="danger"
        icon="trash"
        onConfirm={() => {
          if (pendingDeleteLink) {
            onDeleteImportantLink(pendingDeleteLink.id);
          }
          setPendingDeleteLink(null);
        }}
        onCancel={() => setPendingDeleteLink(null)}
      />
    </div>
  );
};
