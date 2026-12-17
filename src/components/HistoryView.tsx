import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileInput,
  History,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { LogHistoryEntry } from '../types/sapLogs';
import { copyTextToClipboard } from '../utils/clipboard';
import { MAX_HISTORY_ENTRIES, parseImportedHistoryBackup } from '../utils/storageValidation';

const ITEMS_PER_PAGE = 25;
const MAX_BACKUP_FILE_BYTES = 5 * 1024 * 1024;
const HISTORY_DATE_FORMATTER = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
});

interface HistoryViewProps {
  entries: LogHistoryEntry[];
  onCopyEntry: (entry: LogHistoryEntry) => void;
  onReopenEntry: (entry: LogHistoryEntry) => void;
  onDeleteEntry: (id: string) => void;
  onImportHistory: (entries: LogHistoryEntry[], skippedCount: number) => void;
  onClearAll: () => void;
  onBackToHub: () => void;
  onNotify?: (type: 'success' | 'warning' | 'error' | 'info', title: string, description?: string) => void;
}

export function buildHistoryBackupJson(
  entries: LogHistoryEntry[],
  exportedAt: Date = new Date()
): string {
  return JSON.stringify(
    {
      exportedAt: exportedAt.toISOString(),
      totalEntries: entries.length,
      entries,
    },
    null,
    2
  );
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  entries,
  onCopyEntry,
  onReopenEntry,
  onDeleteEntry,
  onImportHistory,
  onClearAll,
  onBackToHub,
  onNotify,
}) => {
  const [query, setQuery] = useState('');
  const [areaFilter, setAreaFilter] = useState<'ALL' | 'ARM' | 'BRM' | 'GERAIS'>('ALL');
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(
    entries.length > 0 ? entries[0].id : null
  );
  const fileInputRef = useRef<HTMLInputElement>(null);

  const deferredQuery = useDeferredValue(query);

  const filtered = useMemo(() => {
    const trimmed = deferredQuery.trim().toLowerCase();
    return entries.filter((item) => {
      if (areaFilter !== 'ALL' && item.area !== areaFilter) return false;
      if (!trimmed) return true;
      return (
        item.chamado.toLowerCase().includes(trimmed) ||
        item.solicitante.toLowerCase().includes(trimmed) ||
        item.actionLabel.toLowerCase().includes(trimmed) ||
        item.content.toLowerCase().includes(trimmed)
      );
    });
  }, [entries, areaFilter, deferredQuery]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / ITEMS_PER_PAGE));

  useEffect(() => {
    setCurrentPage(1);
  }, [query, areaFilter]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const paginatedEntries = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filtered.slice(start, start + ITEMS_PER_PAGE);
  }, [filtered, currentPage]);

  const activeEntry =
    filtered.find((e) => e.id === selectedId) ||
    (paginatedEntries.length > 0 ? paginatedEntries[0] : filtered.length > 0 ? filtered[0] : null);

  const handleExportHistory = () => {
    if (entries.length === 0) return;
    const now = new Date();
    const json = buildHistoryBackupJson(entries, now);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `sap-basis-historico-${now.toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onNotify?.(
      'success',
      'Histórico exportado',
      `${entries.length} ${entries.length === 1 ? 'registro salvo' : 'registros salvos'} no arquivo de backup.`
    );
  };

  const handleImportFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (file.size > MAX_BACKUP_FILE_BYTES) {
      onNotify?.(
        'error',
        'Arquivo muito grande',
        'O backup JSON excede o limite de 5 MB permitido.'
      );
      return;
    }

    try {
      const rawText = await file.text();
      const result = parseImportedHistoryBackup(rawText);
      if (result.error) {
        onNotify?.('error', 'Falha ao importar backup', result.error);
        return;
      }
      onImportHistory(result.entries, result.skippedCount);
      setCurrentPage(1);
    } catch {
      onNotify?.(
        'error',
        'Erro ao ler arquivo',
        'Não foi possível ler o arquivo JSON selecionado.'
      );
    }
  };

  return (
    <div className="space-y-5 lg:space-y-0 lg:flex lg:flex-col lg:gap-4 lg:flex-1 lg:min-h-0">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E0E4EC] dark:border-[#233046] lg:shrink-0">
        <div>
          <h1 className="inline-flex items-center gap-2.5 text-xl sm:text-2xl font-bold tracking-tight text-[#003865] dark:text-[#F1F5F9]">
            <History
              className="w-5 h-5 sm:w-6 sm:h-6 text-[#0F62FE] dark:text-[#60A5FA] shrink-0"
              aria-hidden="true"
            />
            <span>Histórico de Logs Gerados</span>
          </h1>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <input
            ref={fileInputRef}
            id="import-history-input"
            type="file"
            accept=".json,application/json"
            onChange={handleImportFileChange}
            className="hidden"
            aria-hidden="true"
          />

          <button
            id="import-history-btn"
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#003865] dark:text-slate-200 bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#2D3B52] hover:bg-slate-50 dark:hover:bg-[#1E2E4A] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-[#0F62FE] dark:text-[#60A5FA]" />
            <span>Importar Backup</span>
          </button>

          <button
            id="export-history-btn"
            type="button"
            onClick={handleExportHistory}
            disabled={entries.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#003865] dark:text-slate-200 bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#2D3B52] hover:bg-slate-50 dark:hover:bg-[#1E2E4A] rounded-md transition-colors disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#0F62FE] dark:text-[#60A5FA]" />
            <span>Exportar Histórico</span>
          </button>

          {entries.length > 0 &&
            (confirmClearAll ? (
              <div className="inline-flex items-center gap-1.5 rounded-md border border-[#DA1E28]/40 bg-red-50 dark:bg-rose-950/35 px-2.5 py-1">
                <span className="text-xs font-medium text-[#DA1E28] dark:text-rose-300 whitespace-nowrap tabular-nums">
                  Limpar todos ({entries.length})?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onClearAll();
                    setConfirmClearAll(false);
                  }}
                  className="px-2.5 py-1 text-xs font-semibold text-white bg-[#DA1E28] hover:bg-red-700 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Confirmar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="px-2 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#334155] rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#DA1E28] dark:text-rose-300 bg-white dark:bg-[#161F30] border border-[#DA1E28]/60 dark:border-rose-500/40 hover:bg-[#DA1E28] hover:text-white dark:hover:bg-rose-600 dark:hover:text-white rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Limpar Histórico</span>
              </button>
            ))}
        </div>
      </div>

      <div className="bg-white border border-[#CBD5E1] rounded-lg p-4 flex flex-wrap items-center justify-between gap-4 shadow-[0_4px_14px_-2px_rgba(15,23,42,0.10),0_2px_6px_-1px_rgba(0,56,101,0.06)] dark:shadow-none lg:shrink-0">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            autoComplete="off"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filtrar por chamado, solicitante ou conteúdo..."
            aria-label="Filtrar histórico de logs"
            className="w-full h-9 pl-9 pr-3 text-sm bg-white border border-[#CBD5E1] rounded focus:border-[#0F62FE] focus:outline-none focus:ring-2 focus:ring-[#0F62FE]/20"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
          {(['ALL', 'ARM', 'BRM', 'GERAIS'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setAreaFilter(tab)}
              aria-pressed={areaFilter === tab}
              className={`px-3 py-1.5 text-xs font-semibold rounded whitespace-nowrap shrink-0 ${
                areaFilter === tab
                  ? 'bg-white text-[#003865] shadow-xs'
                  : 'text-slate-600 hover:bg-white/70 hover:text-[#003865]'
              }`}
            >
              {tab === 'ALL' ? 'Todos' : tab === 'GERAIS' ? 'Logs Gerais' : tab}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white border border-[#CBD5E1] rounded-lg p-12 text-center shadow-[0_4px_14px_-2px_rgba(15,23,42,0.10),0_2px_6px_-1px_rgba(0,56,101,0.06)] dark:shadow-none">
          <h2 className="text-base font-semibold text-[#1E293B]">
            Nenhum log registrado no histórico
          </h2>
          <p className="text-sm text-slate-500 mt-1.5 max-w-md mx-auto">
            Os logs gerados e copiados nas telas de ARM, BRM e Logs Gerais ficam armazenados aqui para consulta rápida.
          </p>
          <button
            type="button"
            onClick={onBackToHub}
            className="mt-5 px-4 py-2 text-xs font-semibold text-white bg-[#0F62FE] hover:bg-[#0043CE] rounded-md transition-colors cursor-pointer"
          >
            Ir para o BasisNote
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-hidden lg:pb-1">
          <div className="lg:col-span-6 bg-white border border-[#CBD5E1] rounded-lg overflow-hidden shadow-[0_4px_14px_-2px_rgba(15,23,42,0.10),0_2px_6px_-1px_rgba(0,56,101,0.06)] dark:shadow-none lg:flex lg:flex-col lg:min-h-0 lg:h-full">
            <div className="px-4 py-3 border-b border-[#E0E4EC] flex items-center justify-between gap-2 lg:shrink-0">
              <span className="text-xs font-semibold text-slate-700 tabular-nums">
                Registros ({filtered.length})
              </span>
              <span className="text-[11px] text-slate-500 tabular-nums">
                Armazenados: {entries.length}/{MAX_HISTORY_ENTRIES}
              </span>
            </div>
            <div className="divide-y divide-[#E0E4EC] max-h-[480px] lg:max-h-none lg:flex-1 lg:min-h-0 overflow-auto lg:overscroll-contain">
              {paginatedEntries.map((entry) => {
                const isActive = activeEntry?.id === entry.id;
                return (
                  <div
                    key={entry.id}
                    className={`px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
                      isActive ? 'bg-[#F0F4FF]' : 'hover:bg-slate-50'
                    }`}
                  >
                    <button
                      type="button"
                      data-list-row-btn="true"
                      onClick={() => setSelectedId(entry.id)}
                      className="text-left flex-1 min-w-0"
                    >
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span className="font-semibold text-[#003865]">{entry.area}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-[#1E293B]">{entry.chamado || 'Sem chamado'}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {HISTORY_DATE_FORMATTER.format(new Date(entry.createdAt))}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-[#1E293B] truncate mt-0.5">
                        {entry.actionLabel} — {entry.solicitante || 'Não informado'}
                      </p>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onReopenEntry(entry)}
                        title="Carregar no formulário"
                        aria-label={`Carregar log ${entry.chamado || entry.actionLabel} no formulário`}
                        className="p-1.5 text-slate-500 hover:text-[#0F62FE] rounded transition-colors cursor-pointer"
                      >
                        <FileInput className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onCopyEntry(entry)}
                        title="Copiar log"
                        aria-label={`Copiar log ${entry.chamado}`}
                        className="p-1.5 text-slate-500 hover:text-[#0F62FE] rounded transition-colors cursor-pointer"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteEntry(entry.id)}
                        title="Remover do histórico"
                        aria-label={`Remover log ${entry.chamado}`}
                        className="p-1.5 text-slate-400 hover:text-[#DA1E28] rounded transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            {totalPages > 1 && (
              <div className="px-4 py-2.5 border-t border-[#E0E4EC] bg-[#F8FAFC] flex items-center justify-between gap-3 lg:shrink-0">
                <span className="text-xs text-slate-600 tabular-nums">
                  Página {currentPage} de {totalPages}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage <= 1}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#003865] bg-white border border-[#CBD5E1] hover:bg-slate-50 rounded disabled:opacity-40 disabled:pointer-events-none"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Anterior</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage >= totalPages}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#003865] bg-white border border-[#CBD5E1] hover:bg-slate-50 rounded disabled:opacity-40 disabled:pointer-events-none"
                  >
                    <span>Próxima</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-6 bg-[#0F172A] border border-[#1E293B] rounded-lg overflow-hidden lg:flex lg:flex-col lg:min-h-0 lg:h-full">
            {activeEntry && (
              <>
                <div className="px-4 py-3 border-b border-slate-800 bg-[#0B1120] flex items-center justify-between gap-3 lg:shrink-0">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-200 truncate">
                      {activeEntry.moduleLabel} — {activeEntry.actionLabel}
                    </p>
                    <p className="text-[11px] text-slate-400 truncate mt-0.5">
                      Chamado: {activeEntry.chamado || '-'} · Solicitante: {activeEntry.solicitante || '-'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onReopenEntry(activeEntry)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-100 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <FileInput className="w-3.5 h-3.5 text-[#60A5FA]" />
                      <span>Carregar no formulário</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onCopyEntry(activeEntry)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0F62FE] hover:bg-[#0043CE] rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar</span>
                    </button>
                  </div>
                </div>
                <pre className="p-4 text-[12.5px] font-mono leading-[1.6] text-slate-100 whitespace-pre-wrap break-words max-h-[440px] lg:max-h-none lg:flex-1 lg:min-h-0 overflow-auto lg:overscroll-contain">
                  {activeEntry.content}
                </pre>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
