import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Download,
  FileJson,
  Upload,
  X,
} from 'lucide-react';
import { getThemeLabel, type ThemeMode } from '../hooks/useTheme';
import type {
  CustomGeneralLogTemplate,
  ImportantLinkItem,
  LogHistoryEntry,
} from '../types/sapLogs';
import { loadNotebookWorkspaceForUser } from '../utils/notebookStorage';
import {
  buildFullBackupJson,
  parseFullBackupJson,
  summarizeFullBackup,
  type FullBackupPayload,
  type FullBackupSummary,
} from '../utils/fullBackup';

interface FullBackupModalProps {
  isOpen: boolean;
  onClose: () => void;
  userKey: string;
  history: LogHistoryEntry[];
  customImportantLinks: ImportantLinkItem[];
  customGeneralTemplates: CustomGeneralLogTemplate[];
  favoriteGeneralIds: string[];
  signature: string;
  theme: ThemeMode;
  onRestoreBackup: (payload: FullBackupPayload) => Promise<void>;
  onNotify: (
    type: 'success' | 'error' | 'info' | 'warning',
    title: string,
    description?: string
  ) => void;
}

function formatDateBr(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const FullBackupModal: React.FC<FullBackupModalProps> = ({
  isOpen,
  onClose,
  userKey,
  history,
  customImportantLinks,
  customGeneralTemplates,
  favoriteGeneralIds,
  signature,
  theme,
  onRestoreBackup,
  onNotify,
}) => {
  const [exportSummary, setExportSummary] = useState<{
    notebooksCount: number;
    pagesCount: number;
  } | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [pendingPayload, setPendingPayload] = useState<FullBackupPayload | null>(null);
  const [pendingSummary, setPendingSummary] = useState<FullBackupSummary | null>(null);
  const [pendingFileName, setPendingFileName] = useState<string>('');
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setPendingPayload(null);
    setPendingSummary(null);
    setPendingFileName('');
    setImportError(null);

    let cancelled = false;
    void loadNotebookWorkspaceForUser(userKey)
      .then((ws) => {
        if (cancelled) return;
        let pagesCount = 0;
        for (const nb of ws.notebooks) {
          for (const tab of nb.tabs) {
            pagesCount += tab.pages.length;
          }
        }
        setExportSummary({
          notebooksCount: ws.notebooks.length,
          pagesCount,
        });
      })
      .catch(() => {
        if (!cancelled) {
          setExportSummary({ notebooksCount: 0, pagesCount: 0 });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, userKey]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isRestoring && !isExporting) {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isRestoring, isExporting, onClose]);

  if (!isOpen) return null;

  const handleExport = async () => {
    setIsExporting(true);
    try {
      const workspace = await loadNotebookWorkspaceForUser(userKey);
      const json = buildFullBackupJson({
        notebookWorkspace: workspace,
        history,
        customImportantLinks,
        customGeneralTemplates,
        favoriteGeneralIds,
        signature,
        theme,
      });

      const dateSlug = new Date().toISOString().slice(0, 10);
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `basis-backup-completo-${dateSlug}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);

      onNotify(
        'success',
        'Backup completo exportado',
        `Arquivo basis-backup-completo-${dateSlug}.json baixado com sucesso.`
      );
    } catch {
      onNotify(
        'error',
        'Falha ao exportar backup',
        'Não foi possível gerar o arquivo de backup completo.'
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setImportError(null);
    setPendingPayload(null);
    setPendingSummary(null);
    setPendingFileName(file.name);

    try {
      const text = await file.text();
      const parsed = parseFullBackupJson(text);
      if (!parsed) {
        setImportError(
          'Arquivo inválido ou incompatível. Selecione um backup completo (.json) gerado por este sistema.'
        );
        return;
      }
      setPendingPayload(parsed);
      setPendingSummary(summarizeFullBackup(parsed));
    } catch {
      setImportError('Não foi possível ler o arquivo selecionado.');
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingPayload) return;
    setIsRestoring(true);
    try {
      await onRestoreBackup(pendingPayload);
      onClose();
    } catch {
      setImportError('Ocorreu um erro ao restaurar o backup. Tente novamente.');
    } finally {
      setIsRestoring(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Backup completo do sistema"
      onClick={() => {
        if (!isRestoring && !isExporting) onClose();
      }}
      className="modal-backdrop-enter fixed inset-0 z-[80] bg-slate-950/60 flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="modal-panel-enter w-full max-w-xl rounded-xl bg-[#FFFFFF] dark:bg-[#161F30] border border-[#94A3B8] dark:border-[#334155] ring-1 ring-slate-900/10 dark:ring-white/10 shadow-surface-modal overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#E0E4EC] dark:border-[#233046] bg-[#F8FAFC] dark:bg-[#111927]">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-[#EFF5FF] dark:bg-[#1E2E4A] border border-[#BFDBFE] dark:border-[#2D466E] flex items-center justify-center shrink-0">
              <Archive className="w-4 h-4 text-[#0F62FE] dark:text-[#60A5FA]" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[#1E293B] dark:text-[#F1F5F9]">
                Backup Completo
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Exporte ou restaure todos os dados do sistema em um único arquivo .json
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isRestoring || isExporting}
            aria-label="Fechar backup completo"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1E2E4A] disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Export section */}
          <section className="p-4 rounded-xl bg-[#F8FAFC] dark:bg-[#111927] border border-[#CBD5E1] dark:border-[#233046] space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-xs font-semibold text-[#1E293B] dark:text-[#F1F5F9]">
                  Exportar Backup Completo
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Inclui BasisNote, histórico de logs, links personalizados, modelos, favoritos, assinatura e tema.
                </p>
              </div>
              <FileJson className="w-4 h-4 text-[#0F62FE] dark:text-[#60A5FA] shrink-0 mt-0.5" aria-hidden="true" />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
              <div className="px-2.5 py-2 rounded-lg bg-white dark:bg-[#161F30] border border-[#E0E4EC] dark:border-[#233046]">
                <span className="text-slate-500 dark:text-slate-400 block">Cadernos</span>
                <strong className="text-xs font-semibold text-[#1E293B] dark:text-[#F1F5F9] tabular-nums">
                  {exportSummary ? exportSummary.notebooksCount : '...'}
                </strong>
              </div>
              <div className="px-2.5 py-2 rounded-lg bg-white dark:bg-[#161F30] border border-[#E0E4EC] dark:border-[#233046]">
                <span className="text-slate-500 dark:text-slate-400 block">Páginas</span>
                <strong className="text-xs font-semibold text-[#1E293B] dark:text-[#F1F5F9] tabular-nums">
                  {exportSummary ? exportSummary.pagesCount : '...'}
                </strong>
              </div>
              <div className="px-2.5 py-2 rounded-lg bg-white dark:bg-[#161F30] border border-[#E0E4EC] dark:border-[#233046]">
                <span className="text-slate-500 dark:text-slate-400 block">Histórico</span>
                <strong className="text-xs font-semibold text-[#1E293B] dark:text-[#F1F5F9] tabular-nums">
                  {history.length}
                </strong>
              </div>
              <div className="px-2.5 py-2 rounded-lg bg-white dark:bg-[#161F30] border border-[#E0E4EC] dark:border-[#233046]">
                <span className="text-slate-500 dark:text-slate-400 block">Links / Modelos</span>
                <strong className="text-xs font-semibold text-[#1E293B] dark:text-[#F1F5F9] tabular-nums">
                  {customImportantLinks.length} / {customGeneralTemplates.length}
                </strong>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Favoritos: <strong className="text-[#1E293B] dark:text-slate-200">{favoriteGeneralIds.length}</strong>
                {' · '}Tema: <strong className="text-[#1E293B] dark:text-slate-200">{getThemeLabel(theme)}</strong>
              </span>
              <button
                type="button"
                onClick={() => void handleExport()}
                disabled={isExporting || isRestoring}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#0F62FE] hover:bg-[#0050E6] text-white text-xs font-semibold transition-colors disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isExporting ? 'Exportando...' : 'Baixar backup (.json)'}</span>
              </button>
            </div>
          </section>

          {/* Import section */}
          <section className="p-4 rounded-xl bg-[#F8FAFC] dark:bg-[#111927] border border-[#CBD5E1] dark:border-[#233046] space-y-3">
            <div>
              <h3 className="text-xs font-semibold text-[#1E293B] dark:text-[#F1F5F9]">
                Importar Backup Completo
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Selecione um arquivo gerado anteriormente para visualizar o conteúdo antes de restaurar.
              </p>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isRestoring || isExporting}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#334155] hover:bg-slate-50 dark:hover:bg-[#1E2E4A] text-[#1E293B] dark:text-[#F1F5F9] text-xs font-semibold transition-colors disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5 text-[#0F62FE] dark:text-[#60A5FA]" aria-hidden="true" />
              <span>Selecionar arquivo .json</span>
            </button>

            {importError && (
              <div className="flex items-start gap-2 p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-[11px] text-rose-700 dark:text-rose-200">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{importError}</span>
              </div>
            )}

            {pendingSummary && pendingPayload && (
              <div className="p-3.5 rounded-lg bg-white dark:bg-[#161F30] border border-emerald-300 dark:border-emerald-700/70 space-y-2.5">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#1E293B] dark:text-[#F1F5F9] truncate">
                      {pendingFileName || 'Backup validado'}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Exportado em {formatDateBr(pendingSummary.exportedAt)}
                    </p>
                  </div>
                </div>

                <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300 pt-1">
                  <li>BasisNote: <strong>{pendingSummary.notebooksCount}</strong> caderno(s), <strong>{pendingSummary.pagesCount}</strong> página(s)</li>
                  <li>Histórico: <strong>{pendingSummary.historyCount}</strong> registro(s)</li>
                  <li>Links personalizados: <strong>{pendingSummary.linksCount}</strong></li>
                  <li>Modelos personalizados: <strong>{pendingSummary.templatesCount}</strong></li>
                  <li>Favoritos: <strong>{pendingSummary.favoritesCount}</strong></li>
                  <li>Assinatura: <strong>{pendingSummary.hasSignature ? 'Incluída' : 'Vazia'}</strong> · {getThemeLabel(pendingSummary.theme)}</li>
                </ul>

                <div className="flex items-start gap-2 p-2.5 rounded-md bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-[11px] text-amber-800 dark:text-amber-200">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    Ao confirmar, os dados atuais serão substituídos pelos dados deste arquivo.
                  </span>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setPendingPayload(null);
                      setPendingSummary(null);
                      setPendingFileName('');
                    }}
                    disabled={isRestoring}
                    className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] dark:border-[#334155] text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#1E2E4A] disabled:opacity-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleConfirmRestore()}
                    disabled={isRestoring}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors disabled:opacity-50"
                  >
                    <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{isRestoring ? 'Restaurando...' : 'Restaurar Backup Completo'}</span>
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
