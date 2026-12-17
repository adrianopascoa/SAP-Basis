import React, { useMemo, useState } from 'react';
import {
  Check,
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
import { DEFAULT_IMPORTANT_LINKS } from '../utils/importantLinks';
import { sanitizeHttpUrl } from '../utils/storageValidation';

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

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [editUrl, setEditUrl] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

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

  const startEditing = (item: ImportantLinkItem) => {
    setConfirmDeleteId(null);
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
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-hidden">
        {/* Left: Add link */}
        <div className="lg:col-span-4 lg:min-h-0 lg:max-h-full lg:overflow-y-auto lg:overscroll-contain">
          <form
            autoComplete="off"
            onSubmit={handleAdd}
            noValidate
            className="bg-white border border-[#CBD5E1] rounded-lg p-5 space-y-4 shadow-[0_4px_14px_-2px_rgba(15,23,42,0.10),0_2px_6px_-1px_rgba(0,56,101,0.06)] dark:shadow-none"
          >
            <h2 className="text-sm font-semibold text-[#003865] pb-2 border-b border-[#E0E4EC]">
              Adicionar Novo Link
            </h2>

            {formError && (
              <div
                role="alert"
                className="rounded border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
              >
                {formError}
              </div>
            )}

            <div>
              <label htmlFor="link-label" className="block text-xs font-semibold text-slate-700 mb-1">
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
                className="w-full h-9 rounded border border-[#CBD5E1] px-3 text-sm text-[#1E293B] focus:border-[#0F62FE] focus:outline-none focus:ring-2 focus:ring-[#0F62FE]/20"
              />
            </div>

            <div>
              <label htmlFor="link-url" className="block text-xs font-semibold text-slate-700 mb-1">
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
                className="w-full h-9 rounded border border-[#CBD5E1] px-3 text-sm font-mono text-[#1E293B] focus:border-[#0F62FE] focus:outline-none focus:ring-2 focus:ring-[#0F62FE]/20"
              />
            </div>

            <button
              type="submit"
              disabled={!newLabel.trim() || !newUrl.trim()}
              className="w-full inline-flex items-center justify-center gap-1.5 h-10 px-4 text-xs font-semibold text-white bg-[#0F62FE] hover:bg-[#0043CE] disabled:bg-slate-300 disabled:cursor-not-allowed rounded transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Salvar Link</span>
            </button>
          </form>
        </div>

        {/* Right: Direct searchable list with 1-click access & inline editing */}
        <div className="lg:col-span-8 lg:min-h-0 lg:h-full lg:flex lg:flex-col lg:pb-1">
          <div className="bg-white border border-[#CBD5E1] rounded-lg shadow-[0_4px_14px_-2px_rgba(15,23,42,0.10),0_2px_6px_-1px_rgba(0,56,101,0.06)] dark:shadow-none overflow-hidden lg:flex lg:flex-col lg:max-h-full lg:min-h-0">
            <div className="p-5 pb-4 border-b border-[#E0E4EC] space-y-3 lg:shrink-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-[#003865]">
                    Atalhos Disponíveis ({filteredLinks.length}
                    {filteredLinks.length !== combinedLinks.length
                      ? ` de ${combinedLinks.length}`
                      : ''}
                    )
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Clique em qualquer atalho para abrir em uma nova aba.
                  </p>
                </div>

                {customImportantLinks.length > 0 && (
                  <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-[#1C273A] rounded-md">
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
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded transition-colors whitespace-nowrap ${
                          filterScope === tab.id
                            ? 'bg-white dark:bg-[#111927] text-[#003865] dark:text-[#7CC4FF] shadow-2xs'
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
                  className="w-4 h-4 text-slate-400 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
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
                  className="w-full h-9 pl-9 pr-8 rounded border border-[#CBD5E1] bg-white text-xs sm:text-sm text-[#1E293B] focus:border-[#0F62FE] focus:outline-none focus:ring-2 focus:ring-[#0F62FE]/20"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Limpar busca de links"
                    className="p-1 text-slate-400 hover:text-slate-700 absolute right-1.5 top-1/2 -translate-y-1/2 rounded"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {filteredLinks.length === 0 ? (
              <div className="px-5 py-10 text-center space-y-2 lg:flex-1 lg:min-h-0 lg:overflow-y-auto">
                <p className="text-sm font-medium text-slate-600">
                  Nenhum link encontrado para este filtro.
                </p>
                {(searchQuery || filterScope !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setFilterScope('all');
                    }}
                    className="px-3 py-1.5 text-xs font-semibold text-[#0F62FE] hover:underline"
                  >
                    Limpar filtros
                  </button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-[#E0E4EC] lg:flex-1 lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain">
                {filteredLinks.map((item) => {
                  const isEditing = editingId === item.id;

                  if (isEditing) {
                    return (
                      <form
                        key={item.id}
                        autoComplete="off"
                        onSubmit={(e) => handleSaveEdit(e, item.id)}
                        className="p-4 bg-[#F8FAFC] dark:bg-[#111927] space-y-2.5"
                      >
                        {editError && (
                          <p role="alert" className="text-xs font-medium text-[#DA1E28]">
                            {editError}
                          </p>
                        )}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label
                              htmlFor={`edit-link-label-${item.id}`}
                              className="block text-[11px] font-semibold text-slate-600 mb-1"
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
                              className="w-full h-8 rounded border border-[#CBD5E1] bg-white px-2.5 text-xs text-[#1E293B] focus:border-[#0F62FE] focus:outline-none"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor={`edit-link-url-${item.id}`}
                              className="block text-[11px] font-semibold text-slate-600 mb-1"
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
                              className="w-full h-8 rounded border border-[#CBD5E1] bg-white px-2.5 text-xs font-mono text-[#1E293B] focus:border-[#0F62FE] focus:outline-none"
                            />
                          </div>
                        </div>
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={cancelEditing}
                            className="px-3 py-1 text-xs font-medium text-slate-600 bg-white border border-[#CBD5E1] hover:bg-slate-50 rounded transition-colors"
                          >
                            Cancelar
                          </button>
                          <button
                            type="submit"
                            className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-white bg-[#0F62FE] hover:bg-[#0043CE] rounded transition-colors"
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
                      className="group flex items-center hover:bg-[#EFF5FF]/70 dark:hover:bg-[#1E2E4A]/50 transition-colors"
                    >
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 flex items-center justify-between gap-3 px-4 py-3 text-sm font-medium text-[#1E293B] group-hover:text-[#003865] min-w-0"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-8 h-8 rounded-md bg-[#EFF5FF] dark:bg-[#1E2E4A] text-[#0F62FE] dark:text-[#7CC4FF] flex items-center justify-center shrink-0">
                            <Globe className="w-4 h-4" aria-hidden="true" />
                          </div>
                          <div className="min-w-0">
                            <span className="block truncate font-semibold text-sm">
                              {item.label}
                            </span>
                            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-0.5 truncate">
                              <span className="font-mono truncate">{getDisplayHost(item.url)}</span>
                              {item.isCustom && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>Personalizado</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                        <ExternalLink
                          className="w-4 h-4 text-slate-400 group-hover:text-[#0F62FE] shrink-0"
                          aria-hidden="true"
                        />
                      </a>

                      {item.isCustom &&
                        (confirmDeleteId === item.id ? (
                          <div className="flex items-center gap-1 pr-3 pl-1 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteImportantLink(item.id);
                                setConfirmDeleteId(null);
                              }}
                              className="px-2 py-1 text-[11px] font-semibold text-white bg-[#DA1E28] hover:bg-red-700 rounded transition-colors"
                            >
                              Confirmar
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmDeleteId(null);
                              }}
                              className="px-2 py-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 bg-white border border-[#CBD5E1] rounded transition-colors"
                            >
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-0.5 pr-2.5 pl-1 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                startEditing(item);
                              }}
                              aria-label={`Editar link ${item.label}`}
                              title="Editar link"
                              className="p-2 text-slate-400 hover:text-[#0F62FE] rounded transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingId(null);
                                setConfirmDeleteId(item.id);
                              }}
                              aria-label={`Remover link ${item.label}`}
                              title="Remover link personalizado"
                              className="p-2 text-slate-400 hover:text-red-600 rounded transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
