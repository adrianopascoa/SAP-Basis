import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ExternalLink, Globe, Plus, Trash2, X } from 'lucide-react';
import { ImportantLinkItem } from '../types/sapLogs';
import { DEFAULT_IMPORTANT_LINKS } from '../utils/importantLinks';
import { sanitizeHttpUrl } from '../utils/storageValidation';

interface LinksViewProps {
  customImportantLinks: ImportantLinkItem[];
  onAddImportantLink: (draft: { label: string; url: string }) => void;
  onDeleteImportantLink: (id: string) => void;
  onBackToHub: () => void;
}

export const LinksView: React.FC<LinksViewProps> = ({
  customImportantLinks,
  onAddImportantLink,
  onDeleteImportantLink,
  onBackToHub,
}) => {
  const [newLabel, setNewLabel] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isLinksMenuOpen, setIsLinksMenuOpen] = useState(false);
  const linksMenuRef = useRef<HTMLDivElement>(null);

  const combinedLinks = [...DEFAULT_IMPORTANT_LINKS, ...customImportantLinks];

  useEffect(() => {
    if (!isLinksMenuOpen) return;

    const handleMouseDown = (event: MouseEvent) => {
      if (linksMenuRef.current && !linksMenuRef.current.contains(event.target as Node)) {
        setIsLinksMenuOpen(false);
        setConfirmDeleteId(null);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsLinksMenuOpen(false);
        setConfirmDeleteId(null);
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isLinksMenuOpen]);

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

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E0E4EC]">
        <div>
          <p className="text-xs text-slate-500">Painel / Links</p>
          <h1 className="text-xl sm:text-2xl font-bold text-[#003865] mt-0.5">
            Links Importantes
          </h1>
        </div>
        <button
          type="button"
          onClick={onBackToHub}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#003865] bg-white border border-[#CBD5E1] hover:bg-slate-50 rounded transition-colors whitespace-nowrap shrink-0"
        >
          <X className="w-3.5 h-3.5" />
          <span>Voltar ao Painel</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        {/* Left: Add link */}
        <div className="md:col-span-5">
          <form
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

        {/* Right: Links dropdown menu */}
        <div className="md:col-span-7">
          <div className="bg-white border border-[#CBD5E1] rounded-lg p-5 space-y-4 shadow-[0_4px_14px_-2px_rgba(15,23,42,0.10),0_2px_6px_-1px_rgba(0,56,101,0.06)] dark:shadow-none">
            <div className="flex items-center justify-between gap-3 pb-2 border-b border-[#E0E4EC]">
              <h2 className="text-sm font-semibold text-[#003865]">
                Atalhos Disponíveis ({combinedLinks.length})
              </h2>
              <span className="text-xs text-slate-500">Abre em nova aba</span>
            </div>

            <div ref={linksMenuRef} className="relative">
              <button
                id="links-view-menu-button"
                type="button"
                aria-haspopup="menu"
                aria-expanded={isLinksMenuOpen}
                onClick={() =>
                  setIsLinksMenuOpen((prev) => {
                    if (prev) setConfirmDeleteId(null);
                    return !prev;
                  })
                }
                className="w-full inline-flex items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-white bg-[#003865] hover:bg-[#002241] rounded transition-colors"
              >
                <span>Selecione um link</span>
                <ChevronDown
                  className={`w-4 h-4 shrink-0 transition-transform ${
                    isLinksMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {isLinksMenuOpen && (
                <div
                  role="menu"
                  aria-label="Links Importantes"
                  className="mt-2 w-full rounded border border-[#CBD5E1] bg-white shadow-lg overflow-hidden divide-y divide-[#E0E4EC] max-h-80 overflow-y-auto"
                >
                  {combinedLinks.map((item) => (
                    <div
                      key={item.id}
                      className="group flex items-center hover:bg-[#E8F0FE] transition-colors"
                    >
                      <a
                        role="menuitem"
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setIsLinksMenuOpen(false)}
                        className="flex-1 flex items-center justify-between gap-3 px-4 py-2.5 text-sm font-medium text-[#1E293B] group-hover:text-[#003865] min-w-0"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-7 h-7 rounded bg-[#EFF5FF] text-[#0F62FE] flex items-center justify-center shrink-0">
                            <Globe className="w-3.5 h-3.5" />
                          </div>
                          <div className="min-w-0">
                            <span className="block truncate">{item.label}</span>
                            {item.isCustom && (
                              <span className="text-[11px] text-slate-500 block">Personalizado</span>
                            )}
                          </div>
                        </div>
                        <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#0F62FE] shrink-0" />
                      </a>

                      {item.isCustom &&
                        (confirmDeleteId === item.id ? (
                          <div className="flex items-center gap-1 pr-2.5 pl-1 shrink-0">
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
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmDeleteId(item.id);
                            }}
                            aria-label={`Remover link ${item.label}`}
                            title="Remover link personalizado"
                            className="pr-3 pl-1.5 py-2.5 text-slate-400 hover:text-red-600 transition-colors shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        ))}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
