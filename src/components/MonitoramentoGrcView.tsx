import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type * as XLSX from 'xlsx';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eraser,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Play,
  PlayCircle,
  Search,
  ShieldAlert,
  ShieldCheck,
  Table2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  MonitoringTestDefinition,
  MonitoringTestId,
  MonitoringTestResult,
} from '../types/monitoramentoGrc';
import {
  MONITORING_TESTS,
  MONITORING_TEST_BY_ID,
  exportMonitoringResultToExcel,
  getWorkbookSheetCompatibility,
  parseWorkbookFromArrayBuffer,
  runMonitoringTest,
} from '../utils/monitoramentoGrcEngine';
import { copyTextToClipboard } from '../utils/clipboard';
import { LogConsole } from './LogConsole';

interface LoadedWorkbookItem {
  id: string;
  fileName: string;
  fileSize: number;
  loadedAt: string;
  sheetNames: string[];
  workbook: XLSX.WorkBook;
}

interface MonitoramentoGrcViewProps {
  pendingTestSelection?: MonitoringTestId | null;
  onConsumePendingTestSelection?: () => void;
  onNotify: (
    type: 'success' | 'warning' | 'error' | 'info',
    title: string,
    description?: string
  ) => void;
  onCloseToHub: () => void;
}

type TestFilterScope = 'all' | 'configured' | 'pending';
type ResultViewMode = 'console' | 'table';

const MAX_RECENT_WORKBOOKS = 5;
const VALID_EXCEL_EXTS = ['.xlsx', '.xls', '.xlsm', '.xlsb'];
const MAX_EXCEL_FILE_BYTES = 80 * 1024 * 1024;
const NUMERIC_COLUMN_KEY_REGEX = /(dias|qtd|quant|total|count|num|valor|idade|prazo)/i;

function normalizeSearch(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatTimeShort(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '';
  }
}

function isNumericColumn(
  colKey: string,
  rows: Array<Record<string, string | number>>
): boolean {
  if (NUMERIC_COLUMN_KEY_REGEX.test(colKey)) return true;
  if (rows.length === 0) return false;
  const sample = rows.slice(0, 10);
  let sawValue = false;
  for (const row of sample) {
    const val = row[colKey];
    if (val === undefined || val === null || val === '') continue;
    sawValue = true;
    if (typeof val !== 'number' && !/^-?\d+([.,]\d+)?$/.test(String(val).trim())) {
      return false;
    }
  }
  return sawValue;
}

export const MonitoramentoGrcView: React.FC<MonitoramentoGrcViewProps> = ({
  pendingTestSelection,
  onConsumePendingTestSelection,
  onNotify,
}) => {
  const [selectedTestId, setSelectedTestId] = useState<MonitoringTestId | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterScope, setFilterScope] = useState<TestFilterScope>('all');

  const [workbooks, setWorkbooks] = useState<LoadedWorkbookItem[]>([]);
  const [activeWorkbookId, setActiveWorkbookId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isReadingFile, setIsReadingFile] = useState(false);
  const [isRunning, setIsRunning] = useState(false);

  const [resultsByTestId, setResultsByTestId] = useState<
    Partial<Record<MonitoringTestId, MonitoringTestResult>>
  >({});
  const [editedTextByTestId, setEditedTextByTestId] = useState<
    Partial<Record<MonitoringTestId, string>>
  >({});
  const [errorByTestId, setErrorByTestId] = useState<
    Partial<Record<MonitoringTestId, string>>
  >({});

  const [viewMode, setViewMode] = useState<ResultViewMode>('console');
  const [tableSearch, setTableSearch] = useState('');
  const [showColumnsSpec, setShowColumnsSpec] = useState(false);
  const [confirmClearResults, setConfirmClearResults] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const catalogListRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!pendingTestSelection) return;
    const targetDef = MONITORING_TEST_BY_ID[pendingTestSelection];
    if (!targetDef) {
      onConsumePendingTestSelection?.();
      return;
    }

    setSelectedTestId(pendingTestSelection);
    setTableSearch('');
    setSearchQuery('');
    if (
      (filterScope === 'configured' && !targetDef.configured) ||
      (filterScope === 'pending' && targetDef.configured)
    ) {
      setFilterScope('all');
    }
    onConsumePendingTestSelection?.();

    window.requestAnimationFrame(() => {
      const targetBtn = catalogListRef.current?.querySelector<HTMLElement>(
        `[data-monitoring-test-id="${pendingTestSelection}"]`
      );
      targetBtn?.scrollIntoView({ block: 'nearest' });
    });
  }, [pendingTestSelection, filterScope, onConsumePendingTestSelection]);

  const selectedTest: MonitoringTestDefinition | null = selectedTestId
    ? MONITORING_TEST_BY_ID[selectedTestId]
    : null;

  const activeWorkbook = useMemo(
    () => workbooks.find((wb) => wb.id === activeWorkbookId) ?? null,
    [workbooks, activeWorkbookId]
  );

  const activeSheetSet = useMemo(
    () => new Set((activeWorkbook?.sheetNames ?? []).map((name) => name.trim().toLowerCase())),
    [activeWorkbook]
  );

  const configuredCount = useMemo(
    () => MONITORING_TESTS.filter((t) => t.configured).length,
    []
  );
  const pendingCount = MONITORING_TESTS.length - configuredCount;
  const executedCount = useMemo(
    () => Object.keys(resultsByTestId).length,
    [resultsByTestId]
  );
  const firstConfiguredTest = useMemo(
    () => MONITORING_TESTS.find((t) => t.configured) ?? MONITORING_TESTS[0],
    []
  );

  const filteredTests = useMemo(() => {
    const clean = normalizeSearch(searchQuery.trim());
    return MONITORING_TESTS.filter((test) => {
      if (filterScope === 'configured' && !test.configured) return false;
      if (filterScope === 'pending' && test.configured) return false;
      if (!clean) return true;
      const haystack = normalizeSearch(
        `${test.code} ${test.title} ${test.description} ${test.requiredSheets.join(' ')}`
      );
      return haystack.includes(clean);
    });
  }, [searchQuery, filterScope]);

  const selectedCompatibility = useMemo(() => {
    if (!activeWorkbook || !selectedTest) return null;
    return getWorkbookSheetCompatibility(activeWorkbook.sheetNames, selectedTest);
  }, [activeWorkbook, selectedTest]);

  const compatibleTestsForActiveWorkbook = useMemo(() => {
    if (!activeWorkbook) return [];
    return MONITORING_TESTS.filter(
      (t) => getWorkbookSheetCompatibility(activeWorkbook.sheetNames, t).compatible
    );
  }, [activeWorkbook]);

  const currentResult = selectedTestId ? resultsByTestId[selectedTestId] ?? null : null;
  const currentConsoleText = selectedTestId
    ? editedTextByTestId[selectedTestId] ?? currentResult?.text ?? ''
    : '';
  const currentError = selectedTestId ? errorByTestId[selectedTestId] ?? null : null;

  const filteredTableRows = useMemo(() => {
    if (!currentResult || currentResult.rows.length === 0) return [];
    const q = normalizeSearch(tableSearch.trim());
    if (!q) return currentResult.rows;
    return currentResult.rows.filter((row) =>
      Object.values(row).some((val) => normalizeSearch(String(val ?? '')).includes(q))
    );
  }, [currentResult, tableSearch]);

  const numericColumnKeys = useMemo(() => {
    if (!currentResult) return new Set<string>();
    const set = new Set<string>();
    for (const col of currentResult.columns) {
      if (isNumericColumn(col.key, currentResult.rows)) {
        set.add(col.key);
      }
    }
    return set;
  }, [currentResult]);

  const handleLoadExcelFile = useCallback(
    async (file: File) => {
      const lowerName = file.name.toLowerCase();
      if (!VALID_EXCEL_EXTS.some((ext) => lowerName.endsWith(ext))) {
        onNotify(
          'warning',
          'Formato não suportado',
          'Selecione uma planilha Excel (.xlsx, .xls, .xlsm ou .xlsb).'
        );
        return;
      }

      if (file.size > MAX_EXCEL_FILE_BYTES) {
        onNotify(
          'error',
          'Arquivo muito grande',
          `O limite máximo por planilha é ${formatFileSize(MAX_EXCEL_FILE_BYTES)}.`
        );
        return;
      }

      setIsReadingFile(true);
      if (selectedTestId) {
        setErrorByTestId((prev) => {
          if (!prev[selectedTestId]) return prev;
          const next = { ...prev };
          delete next[selectedTestId];
          return next;
        });
      }

      try {
        const buffer = await file.arrayBuffer();
        const workbook = parseWorkbookFromArrayBuffer(buffer);
        const sheetNames = [...workbook.SheetNames];

        if (sheetNames.length === 0) {
          throw new Error('A planilha selecionada não possui nenhuma aba válida.');
        }

        const item: LoadedWorkbookItem = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          fileName: file.name,
          fileSize: file.size,
          loadedAt: new Date().toISOString(),
          sheetNames,
          workbook,
        };

        setWorkbooks((prev) => {
          const withoutSameName = prev.filter((w) => w.fileName !== item.fileName);
          return [item, ...withoutSameName].slice(0, MAX_RECENT_WORKBOOKS);
        });
        setActiveWorkbookId(item.id);

        const compatibleTests = MONITORING_TESTS.filter(
          (t) => getWorkbookSheetCompatibility(sheetNames, t).compatible
        );

        if (!selectedTestId) {
          const autoTarget = compatibleTests[0] ?? firstConfiguredTest;
          if (autoTarget) {
            setSelectedTestId(autoTarget.id);
          }
        }

        onNotify(
          'success',
          'Planilha carregada',
          `${file.name} · ${sheetNames.length} aba(s) (${compatibleTests.length} teste(s) compatíveis).`
        );
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Não foi possível ler a planilha Excel.';
        if (selectedTestId) {
          setErrorByTestId((prev) => ({ ...prev, [selectedTestId]: msg }));
        }
        onNotify('error', 'Erro ao ler planilha', msg);
      } finally {
        setIsReadingFile(false);
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
      }
    },
    [firstConfiguredTest, onNotify, selectedTestId]
  );

  const handleFileInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      void handleLoadExcelFile(file);
    }
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void handleLoadExcelFile(file);
    }
  };

  const handleExecuteSelected = useCallback(() => {
    if (!selectedTest || !selectedTestId) {
      onNotify('info', 'Selecione um teste', 'Escolha um teste na lista ao lado antes de executar.');
      return;
    }

    if (!selectedTest.configured) {
      const result = runMonitoringTest(
        selectedTestId,
        activeWorkbook?.workbook ?? ({ SheetNames: [], Sheets: {} } as XLSX.WorkBook),
        activeWorkbook?.fileName ?? '-'
      );
      setResultsByTestId((prev) => ({ ...prev, [selectedTestId]: result }));
      setEditedTextByTestId((prev) => {
        const next = { ...prev };
        delete next[selectedTestId];
        return next;
      });
      onNotify('info', selectedTest.code, 'Este teste ainda não foi configurado.');
      return;
    }

    if (!activeWorkbook) {
      onNotify('warning', 'Selecione uma planilha', 'Carregue um arquivo Excel antes de executar.');
      return;
    }

    setIsRunning(true);
    setConfirmClearResults(false);
    setErrorByTestId((prev) => {
      const next = { ...prev };
      delete next[selectedTestId];
      return next;
    });

    window.setTimeout(() => {
      try {
        const result = runMonitoringTest(
          selectedTestId,
          activeWorkbook.workbook,
          activeWorkbook.fileName
        );
        setResultsByTestId((prev) => ({ ...prev, [selectedTestId]: result }));
        setEditedTextByTestId((prev) => {
          const next = { ...prev };
          delete next[selectedTestId];
          return next;
        });
        setTableSearch('');

        if (result.findingsCount === 0) {
          onNotify(
            'success',
            `${selectedTest.code} concluído`,
            'Nenhuma inconsistência encontrada.'
          );
        } else {
          onNotify(
            'warning',
            `${selectedTest.code} concluído`,
            `${result.findingsCount} registro(s) encontrado(s).`
          );
        }
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Erro inesperado ao processar o teste.';
        setErrorByTestId((prev) => ({ ...prev, [selectedTestId]: message }));
        onNotify('error', `Erro no ${selectedTest.code}`, message);
      } finally {
        setIsRunning(false);
      }
    }, 15);
  }, [activeWorkbook, onNotify, selectedTest, selectedTestId]);

  const handleExecuteAllCompatible = useCallback(() => {
    if (!activeWorkbook || compatibleTestsForActiveWorkbook.length === 0) return;

    setIsRunning(true);
    setConfirmClearResults(false);
    window.setTimeout(() => {
      const nextResults: Partial<Record<MonitoringTestId, MonitoringTestResult>> = {};
      const nextErrors: Partial<Record<MonitoringTestId, string>> = {};
      let successRuns = 0;
      let withFindings = 0;
      let failedRuns = 0;

      for (const testDef of compatibleTestsForActiveWorkbook) {
        try {
          const res = runMonitoringTest(
            testDef.id,
            activeWorkbook.workbook,
            activeWorkbook.fileName
          );
          nextResults[testDef.id] = res;
          successRuns += 1;
          if (res.findingsCount > 0) withFindings += 1;
        } catch (err) {
          failedRuns += 1;
          nextErrors[testDef.id] =
            err instanceof Error ? err.message : 'Erro ao executar teste.';
        }
      }

      setResultsByTestId((prev) => ({ ...prev, ...nextResults }));
      setEditedTextByTestId((prev) => {
        const next = { ...prev };
        for (const id of Object.keys(nextResults) as MonitoringTestId[]) {
          delete next[id];
        }
        return next;
      });
      setErrorByTestId((prev) => {
        const next = { ...prev };
        for (const id of Object.keys(nextResults) as MonitoringTestId[]) {
          delete next[id];
        }
        return { ...next, ...nextErrors };
      });
      setIsRunning(false);

      const details = [
        `${successRuns} executado(s)`,
        withFindings > 0 ? `${withFindings} com achados` : 'nenhuma inconsistência',
        failedRuns > 0 ? `${failedRuns} com erro de colunas` : null,
      ]
        .filter(Boolean)
        .join(' · ');

      onNotify(
        failedRuns > 0 ? 'warning' : withFindings > 0 ? 'info' : 'success',
        'Execução em lote concluída',
        details
      );
    }, 20);
  }, [activeWorkbook, compatibleTestsForActiveWorkbook, onNotify]);

  const handleRemoveWorkbook = (id: string) => {
    setWorkbooks((prev) => {
      const remaining = prev.filter((w) => w.id !== id);
      if (activeWorkbookId === id) {
        setActiveWorkbookId(remaining[0]?.id ?? null);
      }
      return remaining;
    });
  };

  const handleClearSessionResults = () => {
    setResultsByTestId({});
    setEditedTextByTestId({});
    setErrorByTestId({});
    setTableSearch('');
    setConfirmClearResults(false);
    onNotify('info', 'Resultados limpos', 'Os resultados desta sessão foram zerados.');
  };

  const handleCopyConsole = async () => {
    if (!currentConsoleText.trim() || !selectedTest) return;
    await copyTextToClipboard(currentConsoleText);
    onNotify('success', 'Relatório copiado', selectedTest.fullTitle);
  };

  const handleExportExcel = () => {
    if (!currentResult || !selectedTest) return;
    try {
      exportMonitoringResultToExcel(selectedTest, currentResult);
      onNotify(
        'success',
        'Planilha exportada',
        `Resultado do ${selectedTest.code} baixado em .xlsx.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao gerar arquivo Excel.';
      onNotify('error', 'Erro ao exportar Excel', msg);
    }
  };

  return (
    <div className="space-y-5 xl:space-y-0 xl:flex xl:flex-col xl:gap-4 xl:flex-1 xl:min-h-0">
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.xlsm,.xlsb"
        onChange={handleFileInputChange}
        className="hidden"
      />

      {/* Sub-header — standardized with ARM, BRM, Logs Gerais & Histórico */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E0E4EC] dark:border-[#233046] xl:shrink-0">
        <div className="min-w-0 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 className="inline-flex items-center gap-2.5 text-xl sm:text-2xl font-bold tracking-tight text-[#003865] dark:text-[#F1F5F9]">
            <ShieldCheck
              className="w-5 h-5 sm:w-6 sm:h-6 text-[#0F62FE] dark:text-[#60A5FA] shrink-0"
              aria-hidden="true"
            />
            <span>Monitoramento GRC</span>
          </h1>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {configuredCount} ativos · {pendingCount} pendentes
            {executedCount > 0 && (
              <>
                {' · '}
                <strong className="font-semibold text-[#003865] dark:text-[#7CC4FF]">
                  {executedCount} executado{executedCount === 1 ? '' : 's'}
                </strong>
              </>
            )}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isReadingFile}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#003865] dark:text-slate-200 bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#2D3B52] hover:bg-slate-50 dark:hover:bg-[#1E2E4A] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <FolderOpen className="w-3.5 h-3.5 text-[#0F62FE] dark:text-[#60A5FA]" aria-hidden="true" />
            <span>{activeWorkbook ? 'Trocar Planilha' : 'Carregar Planilha'}</span>
          </button>

          {executedCount > 0 &&
            (confirmClearResults ? (
              <div className="inline-flex items-center gap-1.5 rounded-md border border-[#DA1E28]/40 bg-red-50 dark:bg-rose-950/35 px-2.5 py-1">
                <span className="text-xs font-medium text-[#DA1E28] dark:text-rose-300 whitespace-nowrap">
                  Limpar resultados?
                </span>
                <button
                  type="button"
                  onClick={handleClearSessionResults}
                  className="px-2.5 py-1 text-xs font-semibold text-white bg-[#DA1E28] hover:bg-red-700 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Confirmar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearResults(false)}
                  className="px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#334155] rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClearResults(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#2D3B52] hover:bg-slate-50 dark:hover:bg-[#1E2E4A] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Eraser className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Limpar Resultados</span>
              </button>
            ))}
        </div>
      </div>

      {/* Main 2-column Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start xl:items-stretch xl:flex-1 xl:min-h-0 xl:overflow-hidden">
        {/* Left Column: Catalog of 19 Tests */}
        <aside className="xl:col-span-4 xl:min-h-0 xl:flex xl:flex-col bg-white dark:bg-[#111927] border border-[#CBD5E1] dark:border-[#233046] rounded-lg shadow-[0_4px_14px_-2px_rgba(15,23,42,0.10),0_2px_6px_-1px_rgba(0,56,101,0.06)] dark:shadow-none overflow-hidden">
          <div className="p-3.5 border-b border-[#E0E4EC] dark:border-[#233046] space-y-2.5 shrink-0">
            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                autoComplete="off"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar teste, título ou aba (ex.: ZBO108, SAP_ALL)..."
                aria-label="Filtrar testes de monitoramento"
                className="w-full h-9 rounded border border-[#CBD5E1] dark:border-[#2B3B54] bg-white dark:bg-[#0D1420] pl-8 pr-8 text-xs text-[#1E293B] dark:text-slate-100 placeholder:text-slate-400 focus:border-[#0F62FE] focus:outline-none focus:ring-2 focus:ring-[#0F62FE]/20"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Limpar busca"
                  className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1 bg-[#F1F5F9] dark:bg-[#182234] p-1 rounded-md border border-[#E0E4EC] dark:border-[#233046]">
              {(
                [
                  { id: 'all', label: `Todos (${MONITORING_TESTS.length})` },
                  { id: 'configured', label: `Ativos (${configuredCount})` },
                  { id: 'pending', label: `Pendentes (${pendingCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  data-list-row-btn="true"
                  onClick={() => setFilterScope(tab.id)}
                  className={`flex-1 py-1 px-2 rounded text-[11px] font-semibold transition-all cursor-pointer tabular-nums whitespace-nowrap ${
                    filterScope === tab.id
                      ? 'bg-white dark:bg-[#111927] text-[#003865] dark:text-[#7CC4FF] shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-[#003865] dark:hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div
            ref={catalogListRef}
            className="max-h-[420px] xl:max-h-none xl:flex-1 overflow-y-auto overscroll-contain divide-y divide-[#EEF2F6] dark:divide-[#1D293D]"
          >
            {filteredTests.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                Nenhum teste encontrado para "{searchQuery}".
              </div>
            ) : (
              filteredTests.map((test) => {
                const isSelected = test.id === selectedTestId;
                const result = resultsByTestId[test.id];
                const hasError = Boolean(errorByTestId[test.id]);

                return (
                  <button
                    key={test.id}
                    type="button"
                    data-list-row-btn="true"
                    data-monitoring-test-id={test.id}
                    aria-current={isSelected ? 'true' : undefined}
                    onClick={() => {
                      setSelectedTestId(test.id);
                      setTableSearch('');
                    }}
                    className={`w-full text-left px-4 py-3 transition-colors cursor-pointer space-y-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0F62FE] ${
                      isSelected
                        ? 'bg-[#EFF5FF] dark:bg-[#17263E]'
                        : 'hover:bg-slate-50 dark:hover:bg-[#172133]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-mono text-[11px] font-bold uppercase tracking-wide tabular-nums ${
                          isSelected
                            ? 'text-[#0F62FE] dark:text-[#60A5FA]'
                            : test.configured
                              ? 'text-[#003865] dark:text-slate-300'
                              : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {test.code}
                      </span>

                      <div className="shrink-0">
                        {!test.configured ? (
                          <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                            Pendente
                          </span>
                        ) : hasError ? (
                          <span
                            title="Erro na última execução"
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#DA1E28] dark:text-rose-400"
                          >
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>Erro</span>
                          </span>
                        ) : result ? (
                          result.findingsCount === 0 ? (
                            <span
                              title="Nenhuma inconsistência encontrada"
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#198038] dark:text-emerald-400"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>OK</span>
                            </span>
                          ) : (
                            <span
                              title={`${result.findingsCount} registro(s) encontrado(s)`}
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 dark:text-amber-300 tabular-nums"
                            >
                              <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>{result.findingsCount}</span>
                            </span>
                          )
                        ) : null}
                      </div>
                    </div>

                    <p
                      className={`text-xs leading-snug line-clamp-2 ${
                        isSelected
                          ? 'font-semibold text-[#003865] dark:text-white'
                          : test.configured
                            ? 'font-medium text-[#1E293B] dark:text-slate-200'
                            : 'font-normal text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {test.title}
                    </p>

                    {test.requiredSheets.length > 0 && (
                      <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                        {test.requiredSheets.map((sheet, index) => {
                          const isPresentInActive =
                            isSelected &&
                            Boolean(activeWorkbook) &&
                            (selectedCompatibility?.presentSheets.includes(sheet) ??
                              activeSheetSet.has(sheet.trim().toLowerCase()));
                          return (
                            <React.Fragment key={sheet}>
                              {index > 0 && (
                                <span
                                  className="mx-1 text-slate-300 dark:text-slate-600"
                                  aria-hidden="true"
                                >
                                  ·
                                </span>
                              )}
                              <span
                                className={
                                  isPresentInActive
                                    ? 'text-[#198038] dark:text-emerald-400 font-medium'
                                    : undefined
                                }
                              >
                                {sheet}
                              </span>
                            </React.Fragment>
                          );
                        })}
                      </p>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Column: Runner & Results */}
        <section className="xl:col-span-8 xl:min-h-0 xl:h-full xl:overflow-y-auto xl:overscroll-contain xl:pr-1.5 xl:pb-2 xl:flex xl:flex-col gap-4 space-y-4 xl:space-y-0">
          {!selectedTest || !selectedTestId ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsDragging(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsDragging(false);
              }}
              onDrop={handleDrop}
              className={`bg-white dark:bg-[#111927] border rounded-lg p-8 sm:p-12 flex flex-col items-center justify-center text-center gap-4 shadow-[0_4px_14px_-2px_rgba(15,23,42,0.10),0_2px_6px_-1px_rgba(0,56,101,0.06)] dark:shadow-none xl:flex-1 transition-colors ${
                isDragging
                  ? 'border-[#0F62FE] bg-[#EFF5FF]/60 dark:bg-[#17263E]'
                  : 'border-[#CBD5E1] dark:border-[#233046]'
              }`}
            >
              <div className="w-11 h-11 rounded-lg bg-[#EFF5FF] dark:bg-[#17263E] border border-[#BFDBFE] dark:border-[#27416B] flex items-center justify-center">
                <ShieldCheck
                  className="w-5 h-5 text-[#0F62FE] dark:text-[#60A5FA]"
                  aria-hidden="true"
                />
              </div>
              <div className="space-y-1.5 max-w-md">
                <h2 className="text-base sm:text-lg font-bold text-[#003865] dark:text-[#F1F5F9]">
                  {isDragging
                    ? 'Solte a planilha Excel para iniciar'
                    : 'Escolha um teste ou carregue sua planilha'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Selecione um teste no catálogo à esquerda para conferir as abas exigidas ou
                  carregue um arquivo Excel para identificar automaticamente os testes compatíveis.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isReadingFile}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-semibold text-white bg-[#0F62FE] hover:bg-[#0043CE] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isReadingFile ? 'Lendo planilha...' : 'Carregar Planilha Excel'}</span>
                </button>
                {firstConfiguredTest && (
                  <button
                    type="button"
                    onClick={() => setSelectedTestId(firstConfiguredTest.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold text-[#003865] dark:text-slate-200 bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#2D3B52] hover:bg-slate-50 dark:hover:bg-[#1E2E4A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Abrir {firstConfiguredTest.code}</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Test Details + File Upload Card */}
              <div className="bg-white dark:bg-[#111927] border border-[#CBD5E1] dark:border-[#233046] rounded-lg p-4 sm:p-5 space-y-4 shadow-[0_4px_14px_-2px_rgba(15,23,42,0.10),0_2px_6px_-1px_rgba(0,56,101,0.06)] dark:shadow-none shrink-0">
                {/* Test Title & Description */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="font-mono text-xs font-bold uppercase tracking-wide text-[#0F62FE] dark:text-[#60A5FA] tabular-nums shrink-0">
                        {selectedTest.code}
                      </span>
                      <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <h2 className="text-base sm:text-lg font-bold text-[#003865] dark:text-[#F1F5F9]">
                        {selectedTest.title}
                      </h2>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {selectedTest.description}
                    </p>
                    {selectedTest.rulesSummary && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                        <strong className="font-semibold text-slate-600 dark:text-slate-300">
                          Regras aplicadas:
                        </strong>{' '}
                        {selectedTest.rulesSummary}
                      </p>
                    )}
                  </div>

                  {selectedTest.configured && (
                    <button
                      type="button"
                      aria-expanded={showColumnsSpec}
                      onClick={() => setShowColumnsSpec((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-[#003865] dark:text-slate-200 bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#2D3B52] hover:bg-slate-50 dark:hover:bg-[#1E2E4A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>Abas e colunas</span>
                      {showColumnsSpec ? (
                        <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </button>
                  )}
                </div>

                {/* Required Sheets — Clean Inline Metadata */}
                {selectedTest.configured && selectedTest.requiredSheets.length > 0 && (
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                    <span className="font-semibold text-slate-500 dark:text-slate-400">
                      Abas exigidas:
                    </span>
                    {selectedTest.requiredSheets.map((sheet, index) => {
                      const present = selectedCompatibility?.presentSheets.includes(sheet);
                      const missing = selectedCompatibility?.missingSheets.includes(sheet);
                      return (
                        <React.Fragment key={sheet}>
                          {index > 0 && (
                            <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                              ·
                            </span>
                          )}
                          <span
                            className={`inline-flex items-center gap-1 font-mono text-[11.5px] font-semibold ${
                              present
                                ? 'text-[#198038] dark:text-emerald-400'
                                : missing
                                  ? 'text-amber-700 dark:text-amber-300'
                                  : 'text-[#1E293B] dark:text-slate-200'
                            }`}
                          >
                            {present && (
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            )}
                            {missing && (
                              <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            )}
                            <span>{sheet}</span>
                          </span>
                        </React.Fragment>
                      );
                    })}
                  </div>
                )}

                {/* Collapsible Columns Specification */}
                {showColumnsSpec && selectedTest.configured && (
                  <div className="rounded-md border border-[#E0E4EC] dark:border-[#233046] bg-[#F8FAFC] dark:bg-[#0D1420] px-3.5 py-3 space-y-2 text-xs">
                    {Object.entries(selectedTest.requiredColumnsBySheet).map(([sheet, cols]) => (
                      <div
                        key={sheet}
                        className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-3"
                      >
                        <span className="font-mono font-bold text-[#003865] dark:text-[#7CC4FF] sm:w-28 shrink-0">
                          {sheet}
                        </span>
                        <span className="text-slate-600 dark:text-slate-300 leading-relaxed">
                          {cols.join(' · ')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* File Upload & Action Controls */}
                {!selectedTest.configured ? (
                  <div className="rounded-lg border border-dashed border-[#CBD5E1] dark:border-[#2D3B52] bg-[#F8FAFC] dark:bg-[#0D1420] p-4 flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
                    <ShieldAlert className="w-5 h-5 text-slate-400 shrink-0" aria-hidden="true" />
                    <div>
                      <p className="font-semibold text-[#1E293B] dark:text-slate-200">
                        Este teste ainda não foi configurado.
                      </p>
                      <p className="mt-0.5">
                        Mantido no catálogo para corresponder à numeração original do Monitoramento
                        GRC.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setIsDragging(true);
                      }}
                      onDragLeave={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setIsDragging(false);
                      }}
                      onDrop={handleDrop}
                      className={`rounded-lg border border-dashed p-3.5 transition-colors ${
                        isDragging
                          ? 'border-[#0F62FE] bg-[#EFF5FF] dark:bg-[#17263E]'
                          : activeWorkbook
                            ? 'border-[#CBD5E1] dark:border-[#2B3B54] bg-[#F8FAFC] dark:bg-[#0D1420]'
                            : 'border-[#CBD5E1] dark:border-[#2B3B54] bg-[#F8FAFC]/80 dark:bg-[#0D1420] hover:border-[#0F62FE]/70'
                      }`}
                    >
                      {activeWorkbook ? (
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <div className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center shrink-0">
                              <FileSpreadsheet
                                className="w-4 h-4 text-[#198038] dark:text-emerald-400"
                                aria-hidden="true"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-[#1E293B] dark:text-slate-100 truncate">
                                {activeWorkbook.fileName}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                                {formatFileSize(activeWorkbook.fileSize)} ·{' '}
                                {activeWorkbook.sheetNames.length} aba(s):{' '}
                                {activeWorkbook.sheetNames.slice(0, 6).join(', ')}
                                {activeWorkbook.sheetNames.length > 6
                                  ? ` +${activeWorkbook.sheetNames.length - 6}`
                                  : ''}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => fileInputRef.current?.click()}
                              disabled={isReadingFile}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold text-[#003865] dark:text-slate-200 bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#2D3B52] hover:bg-slate-50 dark:hover:bg-[#1E2E4A] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                            >
                              <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Trocar</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveWorkbook(activeWorkbook.id)}
                              aria-label="Remover planilha carregada"
                              title="Remover planilha carregada"
                              className="p-1.5 rounded-md text-slate-400 hover:text-[#DA1E28] hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={isReadingFile}
                          className="w-full flex flex-col sm:flex-row items-center justify-center gap-3 py-2 text-center sm:text-left rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F62FE] cursor-pointer"
                        >
                          <div className="w-9 h-9 rounded-lg bg-[#EFF5FF] dark:bg-[#17263E] border border-[#BFDBFE] dark:border-[#27416B] flex items-center justify-center shrink-0">
                            <Upload
                              className="w-4 h-4 text-[#0F62FE] dark:text-[#60A5FA]"
                              aria-hidden="true"
                            />
                          </div>
                          <div>
                            <p className="text-xs font-semibold text-[#003865] dark:text-slate-100">
                              {isReadingFile
                                ? 'Lendo planilha Excel...'
                                : 'Arraste a planilha Excel aqui ou clique para selecionar'}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              Aceita arquivos .xlsx, .xls, .xlsm e .xlsb · processamento local no
                              navegador
                            </p>
                          </div>
                        </button>
                      )}

                      {/* Quick Switcher for Recently Loaded Workbooks in Session */}
                      {workbooks.length > 1 && (
                        <div className="mt-3 pt-2.5 border-t border-[#E0E4EC] dark:border-[#233046] flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mr-1">
                            Planilhas na sessão:
                          </span>
                          {workbooks.map((wb) => (
                            <button
                              key={wb.id}
                              type="button"
                              data-list-row-btn="true"
                              onClick={() => setActiveWorkbookId(wb.id)}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                wb.id === activeWorkbookId
                                  ? 'bg-[#0F62FE] text-white'
                                  : 'bg-white dark:bg-[#161F30] text-slate-600 dark:text-slate-300 border border-[#CBD5E1] dark:border-[#2D3B52] hover:border-[#0F62FE]'
                              }`}
                            >
                              <FileSpreadsheet className="w-3 h-3 shrink-0" aria-hidden="true" />
                              <span className="max-w-[160px] truncate">{wb.fileName}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Action Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={handleExecuteSelected}
                          disabled={!activeWorkbook || isRunning || isReadingFile}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-md text-xs font-semibold text-white bg-[#0F62FE] hover:bg-[#0043CE] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 disabled:pointer-events-none"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                          <span>
                            {isRunning ? 'Processando...' : `Executar ${selectedTest.code}`}
                          </span>
                        </button>

                        {activeWorkbook && compatibleTestsForActiveWorkbook.length > 1 && (
                          <button
                            type="button"
                            onClick={handleExecuteAllCompatible}
                            disabled={isRunning || isReadingFile}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold text-[#003865] dark:text-slate-200 bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#2D3B52] hover:bg-slate-50 dark:hover:bg-[#1E2E4A] transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums disabled:opacity-45 disabled:pointer-events-none"
                          >
                            <PlayCircle
                              className="w-3.5 h-3.5 text-[#0F62FE] dark:text-[#60A5FA]"
                              aria-hidden="true"
                            />
                            <span>
                              Executar compatíveis ({compatibleTestsForActiveWorkbook.length})
                            </span>
                          </button>
                        )}
                      </div>

                      {selectedCompatibility && !selectedCompatibility.compatible && (
                        <span className="text-xs font-medium text-amber-700 dark:text-amber-300 inline-flex items-center gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>
                            Falta(m) aba(s): {selectedCompatibility.missingSheets.join(', ')}
                          </span>
                        </span>
                      )}
                    </div>

                    {/* Inline Error Alert */}
                    {currentError && (
                      <div
                        role="alert"
                        className="rounded-lg border border-rose-300 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200"
                      >
                        <AlertCircle
                          className="w-4 h-4 text-[#DA1E28] dark:text-rose-400 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold">
                            Não foi possível concluir o {selectedTest.code}
                          </p>
                          <p className="mt-0.5 break-words">{currentError}</p>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Result Area (Console + Table Switcher) */}
              <div
                className={`flex flex-col gap-3 xl:flex-1 ${
                  currentResult ? 'xl:min-h-[460px]' : 'xl:min-h-[300px]'
                }`}
              >
                {currentResult && (
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-lg bg-white dark:bg-[#111927] border border-[#CBD5E1] dark:border-[#233046] shadow-[0_4px_14px_-2px_rgba(15,23,42,0.06)] dark:shadow-none shrink-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs min-w-0">
                      {currentResult.findingsCount === 0 ? (
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#198038] dark:text-emerald-400">
                          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>Sem inconsistências</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                          <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>
                            {currentResult.findingsCount} registro
                            {currentResult.findingsCount === 1 ? '' : 's'} encontrado
                            {currentResult.findingsCount === 1 ? '' : 's'}
                          </span>
                        </span>
                      )}

                      {typeof currentResult.totalAnalyzed === 'number' && (
                        <>
                          <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                            Analisados:{' '}
                            <strong className="font-semibold text-[#1E293B] dark:text-slate-200">
                              {currentResult.totalAnalyzed}
                            </strong>
                          </span>
                        </>
                      )}

                      <span className="text-[11px] text-slate-400 dark:text-slate-500 hidden sm:inline truncate max-w-[260px]">
                        · {currentResult.fileName} · {formatTimeShort(currentResult.executedAt)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="inline-flex items-center p-0.5 rounded-md bg-[#F1F5F9] dark:bg-[#182234] border border-[#E0E4EC] dark:border-[#233046]">
                        <button
                          type="button"
                          data-list-row-btn="true"
                          onClick={() => setViewMode('console')}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                            viewMode === 'console'
                              ? 'bg-white dark:bg-[#111927] text-[#003865] dark:text-[#7CC4FF] shadow-xs'
                              : 'text-slate-600 dark:text-slate-400 hover:text-[#003865] dark:hover:text-slate-200'
                          }`}
                        >
                          <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Console</span>
                        </button>
                        <button
                          type="button"
                          data-list-row-btn="true"
                          onClick={() => setViewMode('table')}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                            viewMode === 'table'
                              ? 'bg-white dark:bg-[#111927] text-[#003865] dark:text-[#7CC4FF] shadow-xs'
                              : 'text-slate-600 dark:text-slate-400 hover:text-[#003865] dark:hover:text-slate-200'
                          }`}
                        >
                          <Table2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Tabela ({currentResult.rows.length})</span>
                        </button>
                      </div>

                      {currentResult.configured && (
                        <button
                          type="button"
                          onClick={handleExportExcel}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-[#198038] dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-950/80 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Exportar .xlsx</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {viewMode === 'table' && currentResult ? (
                  <div className="flex flex-col rounded-lg border border-[#CBD5E1] dark:border-[#233046] bg-white dark:bg-[#111927] shadow-[0_4px_14px_-2px_rgba(15,23,42,0.10),0_2px_6px_-1px_rgba(0,56,101,0.06)] dark:shadow-none overflow-hidden xl:flex-1 xl:min-h-0">
                    {currentResult.rows.length > 0 && (
                      <div className="p-3 border-b border-[#E0E4EC] dark:border-[#233046] flex flex-wrap items-center justify-between gap-2 shrink-0 bg-[#F8FAFC] dark:bg-[#0D1420]">
                        <div className="relative flex-1 min-w-[200px] max-w-sm">
                          <Search
                            className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                            aria-hidden="true"
                          />
                          <input
                            type="text"
                            autoComplete="off"
                            value={tableSearch}
                            onChange={(e) => setTableSearch(e.target.value)}
                            placeholder="Filtrar linhas na tabela..."
                            aria-label="Filtrar linhas na tabela"
                            className="w-full h-9 pl-8 pr-8 text-xs rounded border border-[#CBD5E1] dark:border-[#2B3B54] bg-white dark:bg-[#111927] text-[#1E293B] dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0F62FE]/20 focus:border-[#0F62FE]"
                          />
                          {tableSearch && (
                            <button
                              type="button"
                              onClick={() => setTableSearch('')}
                              aria-label="Limpar filtro da tabela"
                              className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                          Exibindo {filteredTableRows.length} de {currentResult.rows.length}
                        </span>
                      </div>
                    )}

                    <div className="overflow-auto overscroll-contain min-h-[260px] max-h-[420px] xl:min-h-0 xl:max-h-none xl:flex-1">
                      {currentResult.rows.length === 0 ? (
                        <div className="h-[260px] xl:h-full flex flex-col items-center justify-center p-6 text-center gap-2">
                          <CheckCircle2
                            className="w-8 h-8 text-[#198038] dark:text-emerald-400"
                            aria-hidden="true"
                          />
                          <p className="text-sm font-semibold text-[#003865] dark:text-slate-100">
                            {currentResult.text}
                          </p>
                        </div>
                      ) : filteredTableRows.length === 0 ? (
                        <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                          Nenhum registro corresponde ao filtro "{tableSearch}".
                        </div>
                      ) : (
                        <table className="w-full text-left border-collapse text-xs">
                          <thead className="sticky top-0 z-10 bg-[#F8FAFC] dark:bg-[#162032] border-b border-[#CBD5E1] dark:border-[#233046]">
                            <tr>
                              <th className="py-2.5 px-3 font-semibold text-slate-500 dark:text-slate-400 text-[11px] w-10 text-right tabular-nums">
                                #
                              </th>
                              {currentResult.columns.map((col) => {
                                const isNumeric = numericColumnKeys.has(col.key);
                                return (
                                  <th
                                    key={col.key}
                                    className={`py-2.5 px-3 font-semibold text-[#003865] dark:text-slate-200 whitespace-nowrap ${
                                      isNumeric ? 'text-right' : 'text-left'
                                    }`}
                                  >
                                    {col.label}
                                  </th>
                                );
                              })}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#EEF2F6] dark:divide-[#1D293D]">
                            {filteredTableRows.map((row, idx) => (
                              <tr
                                key={idx}
                                className="hover:bg-[#F8FAFC] dark:hover:bg-[#172133] transition-colors"
                              >
                                <td className="py-2 px-3 text-right text-[11px] text-slate-400 tabular-nums">
                                  {idx + 1}
                                </td>
                                {currentResult.columns.map((col) => {
                                  const isNumeric = numericColumnKeys.has(col.key);
                                  return (
                                    <td
                                      key={col.key}
                                      className={`py-2 px-3 text-[#1E293B] dark:text-slate-200 whitespace-nowrap font-mono text-[11.5px] ${
                                        isNumeric ? 'text-right tabular-nums' : 'text-left'
                                      }`}
                                    >
                                      {String(row[col.key] ?? '')}
                                    </td>
                                  );
                                })}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </div>
                  </div>
                ) : (
                  <LogConsole
                    title={`Resultado · ${selectedTest.code}`}
                    actionLabel={selectedTest.title}
                    value={currentConsoleText}
                    onChange={(next) =>
                      setEditedTextByTestId((prev) => ({ ...prev, [selectedTestId]: next }))
                    }
                    onCopy={handleCopyConsole}
                    downloadFileName={`${selectedTest.code} - ${selectedTest.title}`}
                    emptyHint={
                      selectedTest.configured
                        ? `Carregue uma planilha Excel contendo a(s) aba(s) ${selectedTest.requiredSheets.join(', ')} e clique em "Executar ${selectedTest.code}" para gerar o relatório.`
                        : 'Este teste ainda não foi configurado.'
                    }
                    fillHeight
                  />
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
};
