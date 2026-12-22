import React, { Suspense, lazy, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  ChevronDown,
  Edit3,
  Eraser,
  FileInput,
  FileText,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  CustomGeneralLogTemplate,
  GeneralLogId,
  GeneralLogValues,
  LogHistoryFormSnapshot,
} from '../types/sapLogs';
import {
  DEFAULT_GENERAL_LOG_VALUES,
  EXAMPLE_GENERAL_LOG_VALUES,
  GENERAL_LOG_TEMPLATES,
  GreetingShift,
  detectUnfilledPlaceholders,
  extractCustomTemplateVariables,
  filterAndSortGeneralTemplates,
  generateCustomGeneralLog,
  generateGeneralLog,
  getDatePlusDays,
  getDefaultPassword,
  getTimeOfDayGreeting,
} from '../utils/generalLogs';
import { copyTextToClipboard } from '../utils/clipboard';
import { clearDraft, DRAFT_KEYS, loadDraft, saveDraftDebounced } from '../utils/draftStorage';
import { LogConsole } from './LogConsole';
import { MiniCalendarPopover } from './MiniCalendarPopover';
import {
  PlaceholderWarningBanner,
  formatPlaceholderWarningDetails,
} from './PlaceholderWarningBanner';

const CustomGeneralLogModal = lazy(() =>
  import('./CustomGeneralLogModal').then((m) => ({ default: m.CustomGeneralLogModal }))
);

interface LogsGeraisViewProps {
  initialTemplateId: GeneralLogId;
  signature: string;
  customGeneralTemplates: CustomGeneralLogTemplate[];
  favoriteGeneralIds: string[];
  pendingOpenCreateCustom?: boolean;
  onConsumePendingOpenCreateCustom?: () => void;
  pendingHistoryRestore?: {
    templateId: GeneralLogId;
    greetingMode: 'auto' | GreetingShift;
    values?: GeneralLogValues;
    customFieldValues?: Record<string, string>;
    fromSnapshot: boolean;
  } | null;
  onConsumePendingHistoryRestore?: () => void;
  onToggleFavoriteGeneralLog: (templateId: GeneralLogId) => void;
  onSaveCustomGeneralLog: (draft: {
    id?: string;
    title: string;
    description: string;
    hasGreeting: boolean;
    bodyTemplate: string;
  }) => CustomGeneralLogTemplate;
  onDeleteCustomGeneralLog: (id: string) => void;
  onLogGenerated: (payload: {
    area: 'GERAIS';
    moduleLabel: string;
    actionLabel: string;
    chamado: string;
    solicitante: string;
    content: string;
    formSnapshot?: LogHistoryFormSnapshot;
  }) => void;
  onNotify: (type: 'success' | 'warning' | 'error' | 'info', title: string, description?: string) => void;
  onCloseToHub: () => void;
}

export const LogsGeraisView: React.FC<LogsGeraisViewProps> = ({
  initialTemplateId,
  signature,
  customGeneralTemplates,
  favoriteGeneralIds,
  pendingOpenCreateCustom = false,
  onConsumePendingOpenCreateCustom,
  pendingHistoryRestore,
  onConsumePendingHistoryRestore,
  onToggleFavoriteGeneralLog,
  onSaveCustomGeneralLog,
  onDeleteCustomGeneralLog,
  onLogGenerated,
  onNotify,
}) => {
  const buildDefaultValues = (): GeneralLogValues => ({
    ...DEFAULT_GENERAL_LOG_VALUES,
    senha: getDefaultPassword(),
    dataLimiteAprovacao: getDatePlusDays(8),
  });

  const [initialDraft] = useState(() =>
    loadDraft(DRAFT_KEYS.LOGS_GERAIS, {
      values: buildDefaultValues(),
      customFieldValues: {} as Record<string, Record<string, string>>,
      greetingMode: 'auto' as 'auto' | GreetingShift,
    })
  );

  const [templateId, setTemplateId] = useState<GeneralLogId>(initialTemplateId);
  const [values, setValues] = useState<GeneralLogValues>(() => ({
    ...buildDefaultValues(),
    ...(initialDraft.values || {}),
  }));
  const [customFieldValues, setCustomFieldValues] = useState<
    Record<string, Record<string, string>>
  >(() => initialDraft.customFieldValues || {});
  const [greetingMode, setGreetingMode] = useState<'auto' | GreetingShift>(
    () => initialDraft.greetingMode || 'auto'
  );
  const [manualOutput, setManualOutput] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [isCustomModalOpen, setIsCustomModalOpen] = useState(false);
  const [editingCustomTemplate, setEditingCustomTemplate] =
    useState<CustomGeneralLogTemplate | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [isLoadExampleConfirmOpen, setIsLoadExampleConfirmOpen] = useState(false);
  const [isTemplateMenuOpen, setIsTemplateMenuOpen] = useState(false);

  const dateContainerRef = useRef<HTMLDivElement>(null);
  const templateMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isTemplateMenuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (templateMenuRef.current && !templateMenuRef.current.contains(event.target as Node)) {
        setIsTemplateMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsTemplateMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isTemplateMenuOpen]);

  useEffect(() => {
    if (!isLoadExampleConfirmOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsLoadExampleConfirmOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isLoadExampleConfirmOpen]);

  useEffect(() => {
    saveDraftDebounced(DRAFT_KEYS.LOGS_GERAIS, {
      values,
      customFieldValues,
      greetingMode,
    });
  }, [values, customFieldValues, greetingMode]);

  useEffect(() => {
    setTemplateId(initialTemplateId);
    setManualOutput(null);
    setConfirmDeleteId(null);
  }, [initialTemplateId]);

  useEffect(() => {
    if (pendingOpenCreateCustom) {
      setEditingCustomTemplate(null);
      setIsCustomModalOpen(true);
      onConsumePendingOpenCreateCustom?.();
    }
  }, [pendingOpenCreateCustom, onConsumePendingOpenCreateCustom]);

  useEffect(() => {
    if (!pendingHistoryRestore) return;
    setTemplateId(pendingHistoryRestore.templateId);
    setGreetingMode(pendingHistoryRestore.greetingMode);
    if (pendingHistoryRestore.values) {
      setValues({ ...buildDefaultValues(), ...pendingHistoryRestore.values });
    }
    if (pendingHistoryRestore.customFieldValues) {
      setCustomFieldValues((prev) => ({
        ...prev,
        [pendingHistoryRestore.templateId]: { ...pendingHistoryRestore.customFieldValues },
      }));
    }
    setManualOutput(null);
    setConfirmDeleteId(null);
    onNotify(
      'info',
      'Modelo carregado do histórico',
      pendingHistoryRestore.fromSnapshot
        ? 'Campos e modelo restaurados em Logs Gerais.'
        : 'Modelo selecionado. Preencha ou ajuste os campos antes de copiar.'
    );
    onConsumePendingHistoryRestore?.();
  }, [pendingHistoryRestore, onConsumePendingHistoryRestore, onNotify]);

  const allTemplateItems = useMemo(
    () => [
      ...GENERAL_LOG_TEMPLATES.map((tpl) => ({
        id: tpl.id as GeneralLogId,
        title: tpl.title,
        description: tpl.description,
        isCustom: false,
      })),
      ...customGeneralTemplates.map((tpl) => ({
        id: tpl.id as GeneralLogId,
        title: tpl.title,
        description: tpl.description,
        isCustom: true,
      })),
    ],
    [customGeneralTemplates]
  );

  const favoriteSet = useMemo(() => new Set(favoriteGeneralIds), [favoriteGeneralIds]);

  const filteredTemplates = useMemo(
    () => filterAndSortGeneralTemplates(allTemplateItems, searchQuery, favoriteGeneralIds),
    [allTemplateItems, searchQuery, favoriteGeneralIds]
  );

  const activeCustom = useMemo(
    () => customGeneralTemplates.find((t) => t.id === templateId) || null,
    [customGeneralTemplates, templateId]
  );

  const activeBuiltIn = useMemo(
    () =>
      activeCustom
        ? null
        : GENERAL_LOG_TEMPLATES.find((t) => t.id === templateId) || GENERAL_LOG_TEMPLATES[0],
    [activeCustom, templateId]
  );

  const activeTitle = activeCustom ? activeCustom.title : activeBuiltIn!.title;
  const activeDescription = activeCustom
    ? activeCustom.description || 'Modelo personalizado salvo localmente.'
    : activeBuiltIn!.description;
  const activeHasGreeting = activeCustom ? activeCustom.hasGreeting : activeBuiltIn!.hasGreeting;

  const customVariables = useMemo(
    () => (activeCustom ? extractCustomTemplateVariables(activeCustom.bodyTemplate) : []),
    [activeCustom]
  );

  const autoGreeting = getTimeOfDayGreeting();
  const generatedPreview = activeCustom
    ? generateCustomGeneralLog(
        activeCustom,
        customFieldValues[activeCustom.id] || {},
        signature,
        { greetingOverride: greetingMode }
      )
    : generateGeneralLog(activeBuiltIn!.id, values, signature, {
        greetingOverride: greetingMode,
      });

  const displayOutput = manualOutput !== null ? manualOutput : generatedPreview;
  const deferredDisplayOutput = useDeferredValue(displayOutput);

  const emptyFieldLabels = useMemo(() => {
    if (activeCustom) {
      const currentMap = customFieldValues[activeCustom.id] || {};
      return customVariables.filter((varName) => !(currentMap[varName] || '').trim());
    }
    return activeBuiltIn!.fields
      .filter((field) => !values[field.key].trim())
      .map((field) => field.label);
  }, [activeCustom, activeBuiltIn, customFieldValues, customVariables, values]);

  const placeholderCheck = useMemo(
    () => detectUnfilledPlaceholders(deferredDisplayOutput, signature, emptyFieldLabels),
    [deferredDisplayOutput, signature, emptyFieldLabels]
  );

  const hasPlaceholderWarning =
    placeholderCheck.tokens.length > 0 || placeholderCheck.missingFields.length > 0;

  const buildWarningDetails = () => formatPlaceholderWarningDetails(placeholderCheck);

  const updateField = <K extends keyof GeneralLogValues>(key: K, val: string) => {
    setValues((prev) => ({ ...prev, [key]: val }));
    setManualOutput(null);
  };

  const updateCustomField = (varName: string, val: string) => {
    if (!activeCustom) return;
    setCustomFieldValues((prev) => ({
      ...prev,
      [activeCustom.id]: {
        ...(prev[activeCustom.id] || {}),
        [varName]: val,
      },
    }));
    setManualOutput(null);
  };

  const handleTemplateChange = (nextId: GeneralLogId) => {
    setTemplateId(nextId);
    setManualOutput(null);
    setIsCalendarOpen(false);
    setConfirmDeleteId(null);
    setIsTemplateMenuOpen(false);
  };

  const handleSearchChange = (nextQuery: string) => {
    setSearchQuery(nextQuery);
    const nextFiltered = filterAndSortGeneralTemplates(
      allTemplateItems,
      nextQuery,
      favoriteGeneralIds
    );
    if (nextFiltered.length > 0 && !nextFiltered.some((item) => item.id === templateId)) {
      handleTemplateChange(nextFiltered[0].id);
    }
  };

  const handleGenerateAndSave = async () => {
    const finalOutput = displayOutput;
    setManualOutput(null);

    const activeCustomMap = activeCustom ? customFieldValues[activeCustom.id] || {} : {};
    const firstCustomVal =
      Object.values(activeCustomMap).find((val) => val.trim().length > 0) || '-';

    onLogGenerated({
      area: 'GERAIS',
      moduleLabel: 'Logs Gerais',
      actionLabel: activeTitle,
      chamado: activeCustom
        ? firstCustomVal
        : values.solicitacao || values.perfil || values.usuario || '-',
      solicitante: activeCustom
        ? firstCustomVal
        : values.solicitante ||
          values.colaborador ||
          values.donoPerfil ||
          values.aprovador1 ||
          '-',
      content: finalOutput,
      formSnapshot: {
        area: 'GERAIS',
        templateId: activeCustom ? activeCustom.id : activeBuiltIn!.id,
        greetingMode,
        ...(activeCustom
          ? { customFieldValues: { ...activeCustomMap } }
          : { values: { ...values } }),
      },
    });

    const copied = await copyTextToClipboard(finalOutput);

    if (hasPlaceholderWarning) {
      onNotify(
        'warning',
        copied
          ? 'Log salvo e copiado com placeholders em aberto'
          : 'Log salvo com placeholders em aberto',
        `${buildWarningDetails()}. Revise antes de enviar.`
      );
    } else if (copied) {
      onNotify(
        'success',
        'Log gerado e copiado',
        `${activeTitle} copiado automaticamente para a área de transferência.`
      );
    } else {
      onNotify('success', 'Log gerado', `${activeTitle} pronto para cópia.`);
    }
  };

  const handleCopyConsole = () => {
    if (hasPlaceholderWarning) {
      onNotify(
        'warning',
        'Atenção: log copiado com placeholders em aberto',
        `${buildWarningDetails()}. Confira antes de colar no ServiceNow ou Outlook.`
      );
      return;
    }
    onNotify('success', 'Log copiado', 'Conteúdo copiado para a área de transferência.');
  };

  const handleClear = () => {
    clearDraft(DRAFT_KEYS.LOGS_GERAIS);
    setValues(buildDefaultValues());
    if (activeCustom) {
      setCustomFieldValues((prev) => ({
        ...prev,
        [activeCustom.id]: {},
      }));
    } else {
      setCustomFieldValues({});
    }
    setGreetingMode('auto');
    setManualOutput(null);
    setIsCalendarOpen(false);
    setConfirmClear(false);
    onNotify('info', 'Campos limpos', 'Valores e rascunho de Logs Gerais reiniciados.');
  };

  const handleLoadExample = () => {
    setValues({
      ...EXAMPLE_GENERAL_LOG_VALUES,
      senha: getDefaultPassword(),
      dataLimiteAprovacao: getDatePlusDays(8),
    });
    if (activeCustom && customVariables.length > 0) {
      const sampleMap: Record<string, string> = {};
      customVariables.forEach((varName, index) => {
        sampleMap[varName] = `Exemplo ${varName} ${index + 1}`;
      });
      setCustomFieldValues((prev) => ({
        ...prev,
        [activeCustom.id]: sampleMap,
      }));
    }
    setManualOutput(null);
    setConfirmClear(false);
    setIsLoadExampleConfirmOpen(false);
    onNotify('info', 'Exemplo carregado', 'Campos preenchidos para conferência.');
  };

  const isCurrentFavorite = favoriteSet.has(activeCustom ? activeCustom.id : activeBuiltIn!.id);

  return (
    <div className="space-y-5 xl:space-y-0 xl:flex xl:flex-col xl:gap-4 xl:flex-1 xl:min-h-0">
      {/* Sub-header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E0E4EC] dark:border-[#233046] xl:shrink-0">
        <div>
          <h1 className="inline-flex items-center gap-2.5 text-xl sm:text-2xl font-bold tracking-tight text-[#003865] dark:text-[#F1F5F9]">
            <FileText
              className="w-5 h-5 sm:w-6 sm:h-6 text-[#0F62FE] dark:text-[#60A5FA] shrink-0"
              aria-hidden="true"
            />
            <span>Logs Gerais</span>
          </h1>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            id="general-log-new-btn"
            type="button"
            onClick={() => {
              setEditingCustomTemplate(null);
              setIsCustomModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F62FE] hover:bg-[#0043CE] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Novo Modelo</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setConfirmClear(false);
              setIsLoadExampleConfirmOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#003865] dark:text-slate-200 bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#2D3B52] hover:bg-slate-50 dark:hover:bg-[#1E2E4A] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileInput className="w-3.5 h-3.5 text-[#0F62FE] dark:text-[#60A5FA]" />
            <span>Carregar Exemplo</span>
          </button>

          {confirmClear ? (
            <div className="inline-flex items-center gap-1.5 rounded-md border border-[#DA1E28]/40 bg-red-50 dark:bg-rose-950/35 px-2.5 py-1">
              <span className="text-xs font-medium text-[#DA1E28] dark:text-rose-300 whitespace-nowrap">
                Limpar campos?
              </span>
              <button
                type="button"
                onClick={handleClear}
                className="px-2.5 py-1 text-xs font-semibold text-white bg-[#DA1E28] hover:bg-red-700 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Confirmar
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-2 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#334155] rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#2D3B52] hover:bg-slate-50 dark:hover:bg-[#1E2E4A] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>Limpar</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start xl:items-stretch xl:flex-1 xl:min-h-0 xl:overflow-hidden">
        {/* Left: Template selection & dynamic parameters */}
        <div className="xl:col-span-5 space-y-5 xl:min-h-0 xl:h-full xl:overflow-y-auto xl:overscroll-contain xl:pr-1.5 xl:pb-2">
          <section className="bg-white border border-[#CBD5E1] rounded-lg p-5 space-y-4 shadow-[0_4px_14px_-2px_rgba(15,23,42,0.10),0_2px_6px_-1px_rgba(0,56,101,0.06)] dark:shadow-none">
            {/* Search filter */}
            <div>
              <label
                htmlFor="general-log-search"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Filtrar modelos
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute left-2.5 top-2.5" />
                <input
                  id="general-log-search"
                  type="text"
                  autoComplete="off"
                  value={searchQuery}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  placeholder="Digite SU53, senha, aprovadores..."
                  className="w-full h-9 rounded border border-[#CBD5E1] bg-white pl-8 pr-8 text-xs text-[#1E293B] focus:border-[#0F62FE] focus:outline-none focus:ring-2 focus:ring-[#0F62FE]/20"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => handleSearchChange('')}
                    aria-label="Limpar filtro de modelos"
                    className="p-1 text-slate-400 hover:text-slate-700 absolute right-1.5 top-1.5"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="general-log-select"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Modelo de Log Geral
                </label>
                {activeCustom && (
                  <span className="text-[11px] font-medium text-[#003865]">
                    Modelo personalizado
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <div ref={templateMenuRef} className="relative flex-1 min-w-0">
                  <button
                    id="general-log-select"
                    type="button"
                    aria-haspopup="listbox"
                    aria-expanded={isTemplateMenuOpen}
                    onClick={() => setIsTemplateMenuOpen((prev) => !prev)}
                    className="w-full h-9 rounded border border-[#CBD5E1] bg-white px-2.5 text-sm font-medium text-[#003865] dark:!text-white !opacity-100 focus:border-[#0F62FE] focus:outline-none focus:ring-2 focus:ring-[#0F62FE]/20 flex items-center justify-between gap-2 text-left"
                  >
                    <span className="truncate">
                      {isCurrentFavorite ? `★ ${activeTitle}` : activeTitle}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 text-slate-500 dark:text-slate-300 transition-transform ${
                        isTemplateMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {isTemplateMenuOpen && (
                    <div
                      role="listbox"
                      aria-label="Modelo de Log Geral"
                      className="absolute left-0 right-0 z-30 mt-1 max-h-72 overflow-y-auto rounded border border-[#CBD5E1] bg-white shadow-lg divide-y divide-[#E0E4EC]"
                    >
                      {filteredTemplates.length === 0 ? (
                        <div className="px-3.5 py-3 text-xs text-slate-500">
                          Nenhum modelo encontrado.
                        </div>
                      ) : (
                        filteredTemplates.map((tpl) => {
                          const activeId = activeCustom ? activeCustom.id : activeBuiltIn!.id;
                          const isSelected = tpl.id === activeId;
                          return (
                            <button
                              key={tpl.id}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              data-list-row-btn="true"
                              onClick={() => handleTemplateChange(tpl.id)}
                              className={`group w-full text-left px-3.5 py-2.5 text-sm font-medium flex items-center justify-between gap-3 transition-colors !opacity-100 hover:bg-[#E8F0FE] ${
                                isSelected ? 'bg-[#EFF5FF]' : ''
                              }`}
                            >
                              <span
                                className={`truncate ${
                                  isSelected
                                    ? 'text-[#003865] dark:!text-[#BAE6FD]'
                                    : 'text-[#1E293B] dark:!text-white group-hover:text-[#003865] dark:group-hover:!text-[#BAE6FD]'
                                }`}
                              >
                                {favoriteSet.has(tpl.id) ? `★ ${tpl.title}` : tpl.title}
                              </span>
                              {isSelected ? (
                                <Check className="w-3.5 h-3.5 text-[#0F62FE] shrink-0" />
                              ) : (
                                <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#0F62FE] shrink-0" />
                              )}
                            </button>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>

                <button
                  id="general-log-favorite-btn"
                  type="button"
                  onClick={() =>
                    onToggleFavoriteGeneralLog(activeCustom ? activeCustom.id : activeBuiltIn!.id)
                  }
                  aria-label={isCurrentFavorite ? 'Desafixar modelo' : 'Fixar modelo'}
                  aria-pressed={isCurrentFavorite}
                  title={isCurrentFavorite ? 'Remover dos fixados' : 'Fixar no topo da lista'}
                  className={`h-9 w-9 inline-flex items-center justify-center rounded border transition-colors shrink-0 ${
                    isCurrentFavorite
                      ? 'border-amber-300 dark:border-amber-500/40 bg-amber-50 text-amber-500 hover:bg-amber-100 dark:hover:bg-amber-500/25'
                      : 'border-[#CBD5E1] bg-white text-slate-400 hover:text-amber-500 hover:bg-slate-50'
                  }`}
                >
                  <Star className="w-4 h-4" fill={isCurrentFavorite ? 'currentColor' : 'none'} />
                </button>
              </div>

              <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">{activeDescription}</p>

              {activeCustom && (
                <div className="flex flex-wrap items-center gap-2 mt-2.5">
                  <button
                    id="general-log-edit-btn"
                    type="button"
                    onClick={() => {
                      setEditingCustomTemplate(activeCustom);
                      setIsCustomModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#003865] bg-white border border-[#CBD5E1] hover:bg-slate-50 rounded transition-colors"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>Editar Modelo</span>
                  </button>

                  {confirmDeleteId === activeCustom.id ? (
                    <>
                      <button
                        id="general-log-confirm-delete-btn"
                        type="button"
                        onClick={() => {
                          onDeleteCustomGeneralLog(activeCustom.id);
                          setConfirmDeleteId(null);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded transition-colors"
                      >
                        <span>Confirmar exclusão</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="inline-flex items-center px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 rounded"
                      >
                        <span>Cancelar</span>
                      </button>
                    </>
                  ) : (
                    <button
                      id="general-log-delete-btn"
                      type="button"
                      onClick={() => setConfirmDeleteId(activeCustom.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded transition-colors"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Excluir</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {activeHasGreeting && (
              <div className="pt-3 border-t border-[#E0E4EC]">
                <label
                  htmlFor="general-log-greeting"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Saudação por turno
                </label>
                <select
                  id="general-log-greeting"
                  value={greetingMode}
                  onChange={(e) => {
                    setGreetingMode(e.target.value as 'auto' | GreetingShift);
                    setManualOutput(null);
                  }}
                  className="w-full h-9 rounded border border-[#CBD5E1] bg-white px-2.5 text-sm text-[#1E293B] focus:border-[#0F62FE] focus:outline-none focus:ring-2 focus:ring-[#0F62FE]/20"
                >
                  <option value="auto">Automático ({autoGreeting})</option>
                  <option value="Bom dia">Bom dia</option>
                  <option value="Boa tarde">Boa tarde</option>
                  <option value="Boa noite">Boa noite</option>
                </select>
              </div>
            )}

            {activeCustom ? (
              customVariables.length > 0 ? (
                <div className="pt-3 border-t border-[#E0E4EC] space-y-3.5">
                  {customVariables.map((varName) => {
                    const inputId = `custom-var-${varName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
                    const currentVal = (customFieldValues[activeCustom.id] || {})[varName] || '';
                    return (
                      <div key={varName}>
                        <label
                          htmlFor={inputId}
                          className="block text-xs font-semibold text-slate-700 mb-1"
                        >
                          {varName}
                        </label>
                        <input
                          id={inputId}
                          type="text"
                          placeholder={`Informe ${varName}`}
                          value={currentVal}
                          onChange={(e) => updateCustomField(varName, e.target.value)}
                          className="w-full h-9 rounded border border-[#CBD5E1] bg-white px-3 text-sm text-[#1E293B] focus:border-[#0F62FE] focus:outline-none focus:ring-2 focus:ring-[#0F62FE]/20"
                        />
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-slate-500 pt-3 border-t border-[#E0E4EC] leading-relaxed">
                  Modelo personalizado sem variáveis dinâmicas. Edite o texto para incluir campos
                  com {'{{Campo}}'}, se desejar.
                </p>
              )
            ) : activeBuiltIn!.fields.length > 0 ? (
              <div className="pt-3 border-t border-[#E0E4EC] space-y-3.5">
                {activeBuiltIn!.fields.map((field) => {
                  const inputId = `general-field-${field.key}`;
                  if (field.isDate) {
                    return (
                      <div key={field.key} ref={dateContainerRef} className="relative">
                        <label
                          htmlFor={inputId}
                          className="block text-xs font-semibold text-slate-700 mb-1"
                        >
                          {field.label}
                        </label>
                        <input
                          id={inputId}
                          type="text"
                          autoComplete="off"
                          aria-autocomplete="none"
                          placeholder={field.placeholder}
                          value={values[field.key]}
                          onClick={() => setIsCalendarOpen(true)}
                          onFocus={() => setIsCalendarOpen(true)}
                          onChange={(e) => updateField(field.key, e.target.value)}
                          className="w-full h-9 rounded border border-[#CBD5E1] bg-white pl-3 pr-8 text-sm font-mono tabular-nums cursor-pointer focus:border-[#0F62FE] focus:outline-none focus:ring-2 focus:ring-[#0F62FE]/20"
                        />
                        <Calendar className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5 top-[29px]" />
                        {isCalendarOpen && (
                          <MiniCalendarPopover
                            value={values[field.key]}
                            onSelect={(next) => updateField(field.key, next)}
                            onClose={() => setIsCalendarOpen(false)}
                            containerRef={dateContainerRef}
                            align="left"
                          />
                        )}
                      </div>
                    );
                  }

                  if (field.isTextarea) {
                    const isDonosRisco = field.key === 'donosRisco';
                    let hasDuplicate = false;
                    if (isDonosRisco) {
                      const split = (values.donosRisco || '')
                        .split(/[\/\,\;\-\|]/)
                        .map((s) => s.trim().toUpperCase())
                        .filter(Boolean);
                      hasDuplicate = new Set(split).size !== split.length;
                    }
                    return (
                      <div key={field.key}>
                        <label
                          htmlFor={inputId}
                          className="block text-xs font-semibold text-slate-700 mb-1"
                        >
                          {field.label}
                        </label>
                        <textarea
                          id={inputId}
                          rows={3}
                          placeholder={field.placeholder}
                          value={values[field.key]}
                          onChange={(e) => updateField(field.key, e.target.value)}
                          className={`w-full rounded border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#1E293B] focus:border-[#0F62FE] focus:outline-none focus:ring-2 focus:ring-[#0F62FE]/20 ${
                            field.isMono ? 'font-mono' : ''
                          }`}
                        />
                        {isDonosRisco && hasDuplicate && (
                          <p className="text-[11px] font-medium text-amber-600 dark:text-amber-400 mt-1">
                            Atenção: Há nomes duplicados na lista de donos do risco.
                          </p>
                        )}
                      </div>
                    );
                  }

                  return (
                    <div key={field.key}>
                      <label
                        htmlFor={inputId}
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        {field.label}
                      </label>
                      <input
                        id={inputId}
                        type="text"
                        autoComplete="off"
                        placeholder={field.placeholder}
                        value={values[field.key]}
                        onChange={(e) => updateField(field.key, e.target.value)}
                        className={`w-full h-9 rounded border border-[#CBD5E1] bg-white px-3 text-sm text-[#1E293B] focus:border-[#0F62FE] focus:outline-none focus:ring-2 focus:ring-[#0F62FE]/20 ${
                          field.isMono ? 'font-mono' : ''
                        }`}
                      />
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-slate-500 pt-3 border-t border-[#E0E4EC] leading-relaxed">
                Este modelo não requer preenchimento adicional. A saudação automática do turno e a
                assinatura corporativa já estão aplicadas no console ao lado.
              </p>
            )}

            <button
              type="button"
              onClick={handleGenerateAndSave}
              className="w-full inline-flex items-center justify-center gap-1.5 h-10 px-4 text-xs font-semibold text-white bg-[#0F62FE] hover:bg-[#0043CE] rounded transition-colors whitespace-nowrap shrink-0"
            >
              <FileText className="w-4 h-4" />
              <span>Gerar e Salvar no Histórico</span>
            </button>
          </section>
        </div>

        {/* Right: Placeholder alert + Dark Log Console */}
        <div className="xl:col-span-7 space-y-3 xl:space-y-0 xl:flex xl:flex-col xl:gap-3 xl:min-h-0 xl:h-full xl:pb-1">
          <PlaceholderWarningBanner check={placeholderCheck} />

          <LogConsole
            title="Saída — Logs Gerais"
            actionLabel={activeTitle}
            value={displayOutput}
            onChange={(next) => setManualOutput(next)}
            onCopy={handleCopyConsole}
            highlightPlaceholders
            signatureToIgnore={signature}
            fillHeight
          />
        </div>
      </div>

      {isCustomModalOpen && (
        <Suspense fallback={null}>
          <CustomGeneralLogModal
            isOpen={isCustomModalOpen}
            editingTemplate={editingCustomTemplate}
            onSave={(draft) => {
              const saved = onSaveCustomGeneralLog(draft);
              setTemplateId(saved.id);
              setManualOutput(null);
            }}
            onClose={() => setIsCustomModalOpen(false)}
          />
        </Suspense>
      )}

      {isLoadExampleConfirmOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="logs-gerais-load-example-confirm-title"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setIsLoadExampleConfirmOpen(false);
            }
          }}
        >
          <div className="w-full max-w-md bg-[#FFFFFF] dark:bg-[#161F30] border border-[#94A3B8] dark:border-[#334155] ring-1 ring-slate-900/10 dark:ring-white/10 rounded-xl shadow-[0_24px_48px_-12px_rgba(15,23,42,0.32)] dark:shadow-[0_24px_54px_-12px_rgba(0,0,0,0.78)] overflow-hidden">
            <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[#E0E4EC] dark:border-[#233046]">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#EFF5FF] dark:bg-[#17263E] border border-[#BFDBFE] dark:border-[#27416B] flex items-center justify-center text-[#0F62FE] dark:text-[#60A5FA] shrink-0">
                  <FileInput className="w-4 h-4" aria-hidden="true" />
                </div>
                <h2
                  id="logs-gerais-load-example-confirm-title"
                  className="text-sm font-semibold text-[#003865] dark:text-slate-100"
                >
                  Confirmar carregamento de exemplo
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsLoadExampleConfirmOpen(false)}
                aria-label="Fechar confirmação"
                className="p-1 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 rounded transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 py-4">
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Tem certeza que deseja carregar os dados fictícios de exemplo? Os campos preenchidos atualmente em Logs Gerais serão substituídos.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 px-5 py-3.5 bg-[#F8FAFC] dark:bg-[#111927] border-t border-[#E0E4EC] dark:border-[#233046]">
              <button
                type="button"
                onClick={() => setIsLoadExampleConfirmOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-[#003865] dark:text-slate-200 bg-white dark:bg-[#1C273A] border border-[#CBD5E1] dark:border-[#334155] hover:bg-slate-50 dark:hover:bg-[#233046] rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleLoadExample}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F62FE] hover:bg-[#0043CE] rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileInput className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sim, carregar exemplo</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
