import React, { useState } from 'react';
import { ExternalLink, Globe, Plus, Trash2, X } from 'lucide-react';
import { ImportantLinkItem } from '../types/sapLogs';

interface LinksViewProps {
  customImportantLinks: ImportantLinkItem[];
  onAddImportantLink: (draft: { label: string; url: string }) => void;
  onDeleteImportantLink: (id: string) => void;
  onBackToHub: () => void;
}

const DEFAULT_IMPORTANT_LINKS: ImportantLinkItem[] = [
  { id: '1', label: 'ServiceNow (Hypera)', url: 'https://hypera.service-now.com/' },
  { id: '2', label: 'SAP Solman GRC AC', url: 'https://grc.hypera.com.br/' },
  { id: '3', label: 'SAP Basis Portal', url: 'https://basis.hypera.com.br/' },
  { id: '4', label: 'Extrator SU53', url: 'https://extrator-su53.vercel.app/' },
];

export const LinksView: React.FC<LinksViewProps> = ({
  customImportantLinks,
  onAddImportantLink,
  onDeleteImportantLink,
  onBackToHub,
}) => {
  const [newLabel, setNewLabel] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const combinedLinks = [...DEFAULT_IMPORTANT_LINKS, ...customImportantLinks];

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim() || !newUrl.trim()) return;
    onAddImportantLink({ label: newLabel.trim(), url: newUrl.trim() });
    setNewLabel('');
    setNewUrl('');
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E0E4EC]">
        <div>
          <p className="text-xs text-slate-500">Painel / Links</p>
          <h1 className="text-xl sm:text-2xl font-semibold text-[#003865] mt-0.5">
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
            className="bg-white border border-[#E0E4EC] rounded-lg p-5 space-y-4"
          >
            <h2 className="text-sm font-semibold text-[#003865] pb-2 border-b border-[#E0E4EC]">
              Adicionar Novo Link
            </h2>

            <div>
              <label htmlFor="link-label" className="block text-xs font-semibold text-slate-700 mb-1">
                Título do Link
              </label>
              <input
                id="link-label"
                type="text"
                placeholder="Ex.: Portal SAP Basis"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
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
                onChange={(e) => setNewUrl(e.target.value)}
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

        {/* Right: Links list */}
        <div className="md:col-span-7">
          <div className="bg-white border border-[#E0E4EC] rounded-lg p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[#003865] pb-2 border-b border-[#E0E4EC]">
              Atalhos Disponíveis ({combinedLinks.length})
            </h2>

            <div className="divide-y divide-[#E0E4EC]">
              {combinedLinks.map((item) => (
                <div key={item.id} className="py-3 flex items-center justify-between gap-3 first:pt-0 last:pb-0">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded bg-[#EFF5FF] text-[#0F62FE] flex items-center justify-center shrink-0">
                      <Globe className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#003865] truncate">{item.label}</p>
                      <p className="text-xs font-mono text-slate-500 truncate">{item.url}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#003865] bg-white border border-[#CBD5E1] hover:bg-[#EFF5FF] hover:border-[#0F62FE] rounded transition-colors whitespace-nowrap"
                    >
                      <span>Acessar</span>
                      <ExternalLink className="w-3 h-3 text-slate-400" />
                    </a>

                    {item.isCustom && (
                      confirmDeleteId === item.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteImportantLink(item.id);
                              setConfirmDeleteId(null);
                            }}
                            className="px-2 py-1 text-[11px] font-semibold text-white bg-red-600 hover:bg-red-700 rounded transition-colors"
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 text-[11px] font-medium text-slate-600 rounded"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          aria-label={`Remover link ${item.label}`}
                          className="p-1.5 text-slate-400 hover:text-red-600 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
