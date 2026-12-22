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
  X,
} from 'lucide-react';
import { LogHistoryEntry } from '../types/sapLogs';
import { MAX_HISTORY_ENTRIES, parseImportedHistoryBackup } from '../utils/storageValidation';
import { ConfirmActionModal } from './ConfirmActionModal';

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

function getModuleBadgeMeta(area: LogHistoryEntry['area']): {
  label: string;
  className: string;
  viewerClassName: string;
} {
  switch (area) {
    case 'ARM':
      return {
        label: 'ARM',
        className:
          'bg-[#EFF5FF] dark:bg-[#17263E] text-[#0F62FE] dark:text-[#93C5FD] border border-[#BFDBFE] dark:border-[#27416B]',
        viewerClassName:
          'bg-[#17263E] text-[#93C5FD] border border-[#27416B]',
      };
    case 'BRM':
      return {
        label: 'BRM',
        className:
          'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/70',
        viewerClassName:
          'bg-amber-950/60 text-amber-300 border border-amber-800/70',
      };
    case 'GERAIS':
    default:
      return {
        label: 'Logs Gerais',
        className:
          'bg-emerald-50 dark:bg-emerald-950/50 text-[#198038] dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70',
        viewerClassName:
          'bg-emerald-950/60 text-emerald-300 border border-emerald-800/70',
      };
  }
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
  const [pendingDeleteEntry, setPendingDeleteEntry] = useState<LogHistoryEntry | null>(null);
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

  const activeBadge = activeEntry ? getModuleBadgeMeta(activeEntry.area) : null;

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
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Consulte, filtre, reabra no formulário ou faça backup dos logs salvos localmente.
          </p>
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

          {entries.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmClearAll(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#DA1E28] dark:text-rose-300 bg-white dark:bg-[#161F30] border border-[#DA1E28]/60 dark:border-rose-500/40 hover:bg-[#DA1E28] hover:text-white dark:hover:bg-rose-600 dark:hover:text-white rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Limpar Histórico</span>
            </button>
          )}
        </div>
      </div>

      <div className="bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#233046] rounded-lg p-4 flex flex-wrap items-center justify-between gap-4 shadow-[0_4px_14px_-2px_rgba(15,23,42,0.10),0_2px_6px_-1px_rgba(0,56,101,0.06)] dark:shadow-none lg:shrink-0">
        <div className="relative flex-1 min-w-[240px]">
          <Search
            className="w-4 h-4 text-slate-400 dark:text-slate-500 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="text"
            autoComplete="off"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filtrar por chamado, solicitante ou conteúdo..."
            aria-label="Filtrar histórico de logs"
            className="w-full h-9 pl-9 pr-8 text-sm bg-white dark:bg-[#0F172A] border border-[#CBD5E1] dark:border-[#334155] text-[#1E293B] dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded focus:border-[#0F62FE] focus:outline-none focus:ring-2 focus:ring-[#0F62FE]/20 transition-colors"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Limpar busca no histórico"
              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 absolute right-1.5 top-1/2 -translate-y-1/2 rounded cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-[#0F172A] border border-transparent dark:border-[#233046] rounded-md">
          {(['ALL', 'ARM', 'BRM', 'GERAIS'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setAreaFilter(tab)}
              aria-pressed={areaFilter === tab}
              className={`px-3 py-1.5 text-xs font-semibold rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                areaFilter === tab
                  ? 'bg-white dark:bg-[#1C273A] text-[#003865] dark:text-[#7CC4FF] shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-[#161F30] hover:text-[#003865] dark:hover:text-white'
              }`}
            >
              {tab === 'ALL' ? 'Todos' : tab === 'GERAIS' ? 'Logs Gerais' : tab}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#233046] rounded-lg p-12 text-center shadow-[0_4px_14px_-2px_rgba(15,23,42,0.10),0_2px_6px_-1px_rgba(0,56,101,0.06)] dark:shadow-none">
          <h2 className="text-base font-semibold text-[#1E293B] dark:text-slate-100">
            Nenhum log registrado no histórico
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5 max-w-md mx-auto">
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
          <div className="lg:col-span-6 bg-white dark:bg-[#111927] border border-[#CBD5E1] dark:border-[#233046] rounded-lg overflow-hidden shadow-[0_4px_14px_-2px_rgba(15,23,42,0.10),0_2px_6px_-1px_rgba(0,56,101,0.06)] dark:shadow-none lg:flex lg:flex-col lg:min-h-0 lg:h-full">
            <div className="px-4 py-3 border-b border-[#E0E4EC] dark:border-[#233046] bg-[#F8FAFC] dark:bg-[#161F30] flex items-center justify-between gap-2 lg:shrink-0">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                Registros ({filtered.length})
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                Armazenados: {entries.length}/{MAX_HISTORY_ENTRIES}
              </span>
            </div>
            <div className="divide-y divide-[#E0E4EC] dark:divide-[#1D293D] max-h-[480px] lg:max-h-none lg:flex-1 lg:min-h-0 overflow-auto lg:overscroll-contain">
              {paginatedEntries.map((entry) => {
                const isActive = activeEntry?.id === entry.id;
                const badge = getModuleBadgeMeta(entry.area);
                return (
                  <div
                    key={entry.id}
                    className={`px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
                      isActive
                        ? 'bg-[#EFF5FF] dark:bg-[#17263E]'
                        : 'bg-white dark:bg-[#111927] hover:bg-slate-50 dark:hover:bg-[#172133]'
                    }`}
                  >
                    <button
                      type="button"
                      data-list-row-btn="true"
                      onClick={() => setSelectedId(entry.id)}
                      className="text-left flex-1 min-w-0 cursor-pointer"
                    >
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                        <span
                          className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold leading-none ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                        <span className="font-mono text-[#1E293B] dark:text-slate-200">
                          {entry.chamado || 'Sem chamado'}
                        </span>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                          ·
                        </span>
                        <span className="tabular-nums">
                          {HISTORY_DATE_FORMATTER.format(new Date(entry.createdAt))}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-[#1E293B] dark:text-slate-100 truncate mt-1">
                        {entry.actionLabel} — {entry.solicitante || 'Não informado'}
                      </p>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onReopenEntry(entry)}
                        title="Carregar no formulário"
                        aria-label={`Carregar log ${entry.chamado || entry.actionLabel} no formulário`}
                        className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-[#0F62FE] dark:hover:text-[#60A5FA] rounded transition-colors cursor-pointer"
                      >
                        <FileInput className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onCopyEntry(entry)}
                        title="Copiar log"
                        aria-label={`Copiar log ${entry.chamado}`}
                        className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-[#0F62FE] dark:hover:text-[#60A5FA] rounded transition-colors cursor-pointer"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDeleteEntry(entry)}
                        title="Remover do histórico"
                        aria-label={`Remover log ${entry.chamado}`}
                        className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-[#DA1E28] dark:hover:text-rose-400 rounded transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            {totalPages > 1 && (
              <div className="px-4 py-2.5 border-t border-[#E0E4EC] dark:border-[#233046] bg-[#F8FAFC] dark:bg-[#161F30] flex items-center justify-between gap-3 lg:shrink-0">
                <span className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                  Página {currentPage} de {totalPages}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage <= 1}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#003865] dark:text-slate-200 bg-white dark:bg-[#1C273A] border border-[#CBD5E1] dark:border-[#334155] hover:bg-slate-50 dark:hover:bg-[#233046] rounded disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Anterior</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage >= totalPages}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#003865] dark:text-slate-200 bg-white dark:bg-[#1C273A] border border-[#CBD5E1] dark:border-[#334155] hover:bg-slate-50 dark:hover:bg-[#233046] rounded disabled:opacity-40 disabled:pointer-events-none cursor-pointer"
                  >
                    <span>Próxima</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-6 bg-[#0F172A] border border-[#1E293B] rounded-lg overflow-hidden lg:flex lg:flex-col lg:min-h-0 lg:h-full">
            {activeEntry && activeBadge && (
              <>
                <div className="px-4 py-3 border-b border-slate-800 bg-[#0B1120] flex flex-wrap items-center justify-between gap-3 lg:shrink-0">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`shrink-0 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold leading-none ${activeBadge.viewerClassName}`}
                      >
                        {activeBadge.label}
                      </span>
                      <p className="text-xs font-semibold text-slate-200 truncate">
                        {activeEntry.actionLabel}
                      </p>
                    </div>
                    <p className="text-[11px] text-slate-400 truncate mt-1">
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

      <ConfirmActionModal
        isOpen={confirmClearAll}
        title="Limpar todo o histórico?"
        description={`Todos os ${entries.length} registros salvos localmente serão removidos permanentemente. Considere exportar um backup antes de continuar.`}
        confirmLabel="Limpar Histórico"
        variant="danger"
        icon="trash"
        onConfirm={() => {
          onClearAll();
          setConfirmClearAll(false);
        }}
        onCancel={() => setConfirmClearAll(false)}
      />

      <ConfirmActionModal
        isOpen={Boolean(pendingDeleteEntry)}
        title="Remover registro do histórico?"
        description={
          pendingDeleteEntry
            ? `O log "${pendingDeleteEntry.chamado || pendingDeleteEntry.actionLabel}" será excluído permanentemente do histórico local.`
            : ''
        }
        confirmLabel="Remover"
        variant="danger"
        icon="trash"
        onConfirm={() => {
          if (pendingDeleteEntry) {
            onDeleteEntry(pendingDeleteEntry.id);
          }
          setPendingDeleteEntry(null);
        }}
        onCancel={() => setPendingDeleteEntry(null)}
      />
    </div>
  );
};
