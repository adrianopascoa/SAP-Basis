import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  ChevronDown,
  Eraser,
  FileInput,
  FileText,
  History,
  KeyRound,
  Layers,
  Plus,
  Send,
  Server,
  X,
} from 'lucide-react';
import { ArmFormState, ArmRequestType, LogHistoryFormSnapshot } from '../types/sapLogs';
import {
  ARM_EXAMPLE_STATE,
  DEFAULT_ARM_STATE,
  generateArmLog,
  generateArmLogAnexo,
  generateArmLogEncerramento,
  generateArmLogServNow,
  generateSncString,
  validateArmForm,
} from '../utils/logGenerators';
import { detectUnfilledPlaceholders } from '../utils/generalLogs';
import { copyTextToClipboard } from '../utils/clipboard';
import { clearDraft, DRAFT_KEYS, loadDraft, saveDraftDebounced } from '../utils/draftStorage';
import {
  clearAmbienteHistory,
  loadAmbienteHistory,
  removeAmbienteFromHistory,
  saveAmbienteToHistory,
} from '../utils/ambienteHistory';
import { LogConsole } from './LogConsole';
import { MiniCalendarPopover } from './MiniCalendarPopover';
import {
  PlaceholderWarningBanner,
  formatPlaceholderWarningDetails,
} from './PlaceholderWarningBanner';

interface ArmGrcViewProps {
  signature: string;
  pendingHistoryRestore?: { form: ArmFormState; fromSnapshot: boolean } | null;
  onConsumePendingHistoryRestore?: () => void;
  onLogGenerated: (payload: {
    area: 'ARM';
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

const REQUEST_TYPES: ArmRequestType[] = [
  'Criação de usuário',
  'Troca de perfil',
  'Delegação de aprovações',
  'Prorrogação de acesso',
  'Atribuição de perfil',
  'Remoção de perfil',
];

function parseArmBrDate(raw: string): Date | null {
  const match = raw.trim().match(/^(\d{2})[./-](\d{2})[./-](\d{4})$/);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const dt = new Date(year, month - 1, day);
  if (dt.getFullYear() !== year || dt.getMonth() !== month - 1 || dt.getDate() !== day) {
    return null;
  }
  return dt;
}

export const ArmGrcView: React.FC<ArmGrcViewProps> = ({
  signature,
  pendingHistoryRestore,
  onConsumePendingHistoryRestore,
  onLogGenerated,
  onNotify,
}) => {
  const [form, setForm] = useState<ArmFormState>(() =>
    loadDraft(DRAFT_KEYS.ARM_GRC, DEFAULT_ARM_STATE)
  );
  const [output, setOutput] = useState('');
  const [lastActionLabel, setLastActionLabel] = useState<string | undefined>(undefined);
  const [lastActionMode, setLastActionMode] = useState<
    'log' | 'anexo' | 'servnow' | 'encerramento' | 'snc' | null
  >(null);
  const [missingFields, setMissingFields] = useState<string[]>([]);
  const [activeCalendar, setActiveCalendar] = useState<'de' | 'ate' | null>(null);
  const [isClearMenuOpen, setIsClearMenuOpen] = useState(false);
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);
  const [isLoadExampleConfirmOpen, setIsLoadExampleConfirmOpen] = useState(false);
  const [ambienteHistory, setAmbienteHistory] = useState<string[]>(() =>
    loadAmbienteHistory()
  );
  const [isAmbienteDropdownOpen, setIsAmbienteDropdownOpen] = useState(false);
  const [highlightedAmbienteIndex, setHighlightedAmbienteIndex] = useState(-1);
  const deContainerRef = useRef<HTMLDivElement>(null);
  const ateContainerRef = useRef<HTMLDivElement>(null);
  const clearMenuRef = useRef<HTMLDivElement>(null);
  const ambienteContainerRef = useRef<HTMLDivElement>(null);
  const ambienteInputRef = useRef<HTMLInputElement>(null);

  const getArmIncompleteFields = (
    currentForm: ArmFormState,
    mode: 'log' | 'anexo' | 'servnow' | 'encerramento' | 'snc' | null
  ): string[] => {
    if (!mode || mode === 'snc') return [];
    const missing: string[] = [];

    if (mode === 'servnow' && currentForm.requestType !== 'Delegação de aprovações') {
      if (!currentForm.aprovador1.trim()) missing.push('1º Aprovador');
      if (!currentForm.aprovador2.trim()) missing.push('2º Aprovador');
    }

    if (mode === 'log' || mode === 'anexo' || mode === 'servnow') {
      if (currentForm.requestType === 'Delegação de aprovações') {
        if (!currentForm.nomeAtualAprovadorCargo.trim()) missing.push('Nome Atual aprovador/Cargo');
        if (!currentForm.nomeNovoAprovadorCargo.trim()) missing.push('Nome Novo aprovador/cargo');
      } else {
        if (!currentForm.cargo.trim()) missing.push('Cargo');
        if (!currentForm.departamento.trim()) missing.push('Departamento');
        if (currentForm.requestType === 'Criação de usuário' && !currentForm.usuarioCopiaSap.trim()) {
          missing.push('Usuário Copia SAP');
        }
      }

      if (currentForm.requestType !== 'Remoção de perfil') {
        if (currentForm.porData && (!currentForm.dataDe.trim() || !currentForm.dataAte.trim())) {
          missing.push('Período (De/Até)');
        }
        if (currentForm.emDias && !currentForm.dias.trim()) {
          missing.push('Dias');
        }
      }
    }

    return missing;
  };

  const deferredOutput = useDeferredValue(output);

  const placeholderCheck = useMemo(() => {
    if (!deferredOutput.trim()) {
      return { tokens: [], missingFields: [] };
    }
    return detectUnfilledPlaceholders(
      deferredOutput,
      signature,
      getArmIncompleteFields(form, lastActionMode)
    );
  }, [deferredOutput, signature, form, lastActionMode]);

  const hasPlaceholderWarning =
    placeholderCheck.tokens.length > 0 || placeholderCheck.missingFields.length > 0;

  useEffect(() => {
    saveDraftDebounced(DRAFT_KEYS.ARM_GRC, form);
  }, [form]);

  useEffect(() => {
    if (!pendingHistoryRestore) return;
    clearDraft(DRAFT_KEYS.ARM_GRC);
    setForm({ ...DEFAULT_ARM_STATE, ...pendingHistoryRestore.form });
    setOutput('');
    setLastActionLabel(undefined);
    setLastActionMode(null);
    setMissingFields([]);
    onNotify(
      'info',
      'Chamado carregado no formulário',
      pendingHistoryRestore.fromSnapshot
        ? 'Dados do histórico preenchidos no ARM. Ajuste o que precisar e gere o log.'
        : 'Campos extraídos do log salvo no histórico. Confira antes de gerar.'
    );
    onConsumePendingHistoryRestore?.();
  }, [pendingHistoryRestore, onConsumePendingHistoryRestore, onNotify]);

  const updateField = <K extends keyof ArmFormState>(key: K, value: ArmFormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (missingFields.includes(key)) {
      setMissingFields((prev) => prev.filter((f) => f !== key));
    }
  };

  useEffect(() => {
    if (!isClearMenuOpen) return;
    const handleMouseDown = (event: MouseEvent) => {
      if (clearMenuRef.current && !clearMenuRef.current.contains(event.target as Node)) {
        setIsClearMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsClearMenuOpen(false);
    };
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isClearMenuOpen]);

  useEffect(() => {
    if (!isClearConfirmOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsClearConfirmOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isClearConfirmOpen]);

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
    if (!isAmbienteDropdownOpen) return;
    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      if (
        ambienteContainerRef.current &&
        !ambienteContainerRef.current.contains(event.target as Node)
      ) {
        setIsAmbienteDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, [isAmbienteDropdownOpen]);

  const filteredAmbienteOptions = useMemo(() => {
    const trimmed = form.ambiente.trim().toLowerCase();
    if (!trimmed) return ambienteHistory;
    const matches: string[] = [];
    const others: string[] = [];
    for (const opt of ambienteHistory) {
      if (opt.toLowerCase().includes(trimmed)) {
        matches.push(opt);
      } else {
        others.push(opt);
      }
    }
    return [...matches, ...others];
  }, [ambienteHistory, form.ambiente]);

  const handleSelectAmbiente = (chosen: string) => {
    updateField('ambiente', chosen);
    const next = saveAmbienteToHistory(chosen);
    setAmbienteHistory(next);
    setIsAmbienteDropdownOpen(false);
    ambienteInputRef.current?.focus();
  };

  const handleAmbienteKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isAmbienteDropdownOpen) {
        setIsAmbienteDropdownOpen(true);
        setHighlightedAmbienteIndex(0);
        return;
      }
      setHighlightedAmbienteIndex((prev) =>
        prev < filteredAmbienteOptions.length - 1 ? prev + 1 : 0
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!isAmbienteDropdownOpen) {
        setIsAmbienteDropdownOpen(true);
        setHighlightedAmbienteIndex(filteredAmbienteOptions.length - 1);
        return;
      }
      setHighlightedAmbienteIndex((prev) =>
        prev > 0 ? prev - 1 : filteredAmbienteOptions.length - 1
      );
    } else if (e.key === 'Enter') {
      if (
        isAmbienteDropdownOpen &&
        highlightedAmbienteIndex >= 0 &&
        highlightedAmbienteIndex < filteredAmbienteOptions.length
      ) {
        e.preventDefault();
        handleSelectAmbiente(filteredAmbienteOptions[highlightedAmbienteIndex]);
      }
    } else if (e.key === 'Escape') {
      if (isAmbienteDropdownOpen) {
        e.preventDefault();
        setIsAmbienteDropdownOpen(false);
      }
    }
  };

  const showValidityOptions =
    form.requestType !== 'Remoção de perfil' &&
    (form.terceiro ||
      form.temporario ||
      form.requestType === 'Delegação de aprovações' ||
      form.requestType === 'Prorrogação de acesso');

  const isDateRangeInvalid = useMemo(() => {
    if (!showValidityOptions || !form.porData) return false;
    const start = parseArmBrDate(form.dataDe);
    const end = parseArmBrDate(form.dataAte);
    if (!start || !end) return false;
    return end.getTime() < start.getTime();
  }, [showValidityOptions, form.porData, form.dataDe, form.dataAte]);

  const isUsuarioSapTooLong = form.usuarioSap.trim().length > 12;

  const hasError = (field: string) => missingFields.includes(field);

  const inputClass = (field: string) =>
    `w-full h-9 rounded border px-3 text-sm text-[#1E293B] bg-white focus:outline-none focus:ring-2 ${
      hasError(field)
        ? 'border-[#DA1E28] focus:border-[#DA1E28] focus:ring-[#DA1E28]/20'
        : 'border-[#CBD5E1] focus:border-[#0F62FE] focus:ring-[#0F62FE]/20'
    }`;

  const handleGenerate = async (mode: 'log' | 'anexo' | 'servnow' | 'encerramento' | 'snc') => {
    if (mode !== 'snc' && isDateRangeInvalid) {
      onNotify(
        'error',
        'Período de vigência inválido',
        'A data "Até" não pode ser anterior à data "De". Corrija o período antes de gerar.'
      );
      return;
    }

    const missing = validateArmForm(form, mode);
    if (missing.length > 0) {
      setMissingFields(missing);
      onNotify(
        'error',
        'Campos obrigatórios pendentes',
        'Preencha os campos destacados em vermelho antes de gerar este log.'
      );
      return;
    }

    setMissingFields([]);
    let generated = '';
    let label = '';

    if (mode === 'anexo') {
      generated = generateArmLogAnexo(form);
      label = 'Log Anexo';
    } else if (mode === 'log') {
      generated = generateArmLog(form);
      label = 'Log ARM';
    } else if (mode === 'servnow') {
      generated = generateArmLogServNow(form, signature);
      label = 'Log ServiceNow';
    } else if (mode === 'encerramento') {
      generated = generateArmLogEncerramento(form, signature);
      label = 'Log Encerramento';
    } else if (mode === 'snc') {
      generated = generateSncString(form.usuarioAd, form.adDomain);
      label = 'SNC Gerado';
    }

    setOutput(generated);
    setLastActionLabel(label);
    setLastActionMode(mode);

    if (form.ambiente.trim()) {
      const nextAmbientes = saveAmbienteToHistory(form.ambiente);
      setAmbienteHistory(nextAmbientes);
    }

    onLogGenerated({
      area: 'ARM',
      moduleLabel: `ARM · ${form.requestType}`,
      actionLabel: label,
      chamado: form.chamado || form.usuarioAd || '-',
      solicitante: form.abertoPor || form.nomeCompleto || form.usuarioAd || '-',
      content: generated,
      formSnapshot: {
        area: 'ARM',
        mode,
        form: { ...form },
      },
    });

    const immediateCheck = detectUnfilledPlaceholders(
      generated,
      signature,
      getArmIncompleteFields(form, mode)
    );
    const hasImmediateWarning =
      immediateCheck.tokens.length > 0 || immediateCheck.missingFields.length > 0;

    const copied = await copyTextToClipboard(generated);
    if (hasImmediateWarning) {
      onNotify(
        'warning',
        copied
          ? `${label} copiado com placeholders em aberto`
          : `${label} gerado com placeholders em aberto`,
        `${formatPlaceholderWarningDetails(immediateCheck)}. Revise antes de enviar.`
      );
      return;
    }

    if (copied) {
      onNotify(
        'success',
        `${label} gerado e copiado`,
        'Copiado automaticamente para a área de transferência.'
      );
      return;
    }

    onNotify('success', `${label} gerado`, 'Pronto para visualização e cópia.');
  };

  const handleCopyConsole = () => {
    if (hasPlaceholderWarning) {
      onNotify(
        'warning',
        'Atenção: log copiado com placeholders em aberto',
        `${formatPlaceholderWarningDetails(placeholderCheck)}. Confira antes de colar no ServiceNow ou Outlook.`
      );
      return;
    }
    onNotify('success', 'Log copiado', 'Conteúdo copiado para a área de transferência.');
  };

  const handleClear = () => {
    clearDraft(DRAFT_KEYS.ARM_GRC);
    setForm((prev) => ({
      ...DEFAULT_ARM_STATE,
      requestType: prev.requestType,
    }));
    setOutput('');
    setLastActionLabel(undefined);
    setLastActionMode(null);
    setMissingFields([]);
    setIsClearMenuOpen(false);
    setIsClearConfirmOpen(false);
    onNotify('info', 'Campos limpos', 'Formulário e rascunho ARM reiniciados.');
  };

  const handleClearKeepingTicket = () => {
    setForm((prev) => ({
      ...DEFAULT_ARM_STATE,
      requestType: prev.requestType,
      chamado: prev.chamado,
      abertoPor: prev.abertoPor,
      cargoSolicitante: prev.cargoSolicitante,
      deptSolicitante: prev.deptSolicitante,
      aprovador1: prev.aprovador1,
      aprovador2: prev.aprovador2,
      ambiente: prev.ambiente,
      adDomain: prev.adDomain,
    }));
    setOutput('');
    setLastActionLabel(undefined);
    setLastActionMode(null);
    setMissingFields([]);
    setIsClearMenuOpen(false);
    onNotify(
      'info',
      'Campos do usuário limpos',
      'Chamado, solicitante, aprovadores e ambiente foram mantidos.'
    );
  };

  const handleLoadExample = () => {
    setForm((prev) => ({
      ...ARM_EXAMPLE_STATE,
      requestType: prev.requestType,
      dePerfil: prev.requestType === 'Troca de perfil' ? 'Z:EXEMPLO_PERFIL_ATUAL' : '',
      paraPerfil: prev.requestType === 'Troca de perfil' ? 'Z:EXEMPLO_PERFIL_NOVO' : '',
      prorrogarPerfil:
        prev.requestType === 'Prorrogação de acesso' ? 'Z:EXEMPLO_PERFIL_01' : '',
      nomeAtualAprovadorCargo:
        prev.requestType === 'Delegação de aprovações' ? 'João Exemplo / Gerente' : '',
      usuarioAtualAprovador:
        prev.requestType === 'Delegação de aprovações' ? 'APROVADOR_ATUAL' : '',
      nomeNovoAprovadorCargo:
        prev.requestType === 'Delegação de aprovações' ? 'Maria Exemplo / Coordenadora' : '',
      usuarioNovoAprovador:
        prev.requestType === 'Delegação de aprovações' ? 'APROVADOR_NOVO' : '',
      delegarPerfil:
        prev.requestType === 'Delegação de aprovações' ? 'Z:EXEMPLO_APROVADOR_MM' : '',
    }));
    setOutput('');
    setLastActionLabel(undefined);
    setLastActionMode(null);
    setMissingFields([]);
    setIsLoadExampleConfirmOpen(false);
    onNotify('info', 'Exemplo carregado', 'Dados fictícios preenchidos para teste rápido.');
  };

  return (
    <div className="space-y-5 xl:space-y-0 xl:flex xl:flex-col xl:gap-4 xl:flex-1 xl:min-h-0">
      {/* Sub-header */}
      <div className="xl:shrink-0 flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E0E4EC] dark:border-[#233046]">
        <div>
          <h1 className="inline-flex items-center gap-2.5 text-xl sm:text-2xl font-bold tracking-tight text-[#003865] dark:text-[#F1F5F9]">
            <Layers
              className="w-5 h-5 sm:w-6 sm:h-6 text-[#0F62FE] dark:text-[#60A5FA] shrink-0"
              aria-hidden="true"
            />
            <span>Solicitação de Acesso (ARM — GRC AC)</span>
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setIsClearMenuOpen(false);
              setIsLoadExampleConfirmOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#003865] dark:text-slate-200 bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#2D3B52] hover:bg-slate-50 dark:hover:bg-[#1E2E4A] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileInput className="w-3.5 h-3.5 text-[#0F62FE] dark:text-[#60A5FA]" />
            <span>Carregar Exemplo</span>
          </button>

          <div ref={clearMenuRef} className="relative inline-flex">
            <button
              type="button"
              onClick={() => {
                setIsClearMenuOpen(false);
                setIsClearConfirmOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#2D3B52] hover:bg-slate-50 dark:hover:bg-[#1E2E4A] rounded-l-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>Limpar</span>
            </button>
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={isClearMenuOpen}
              aria-label="Mais opções de limpeza"
              onClick={() => setIsClearMenuOpen((prev) => !prev)}
              className="inline-flex items-center justify-center px-2 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 bg-white dark:bg-[#161F30] border border-l-0 border-[#CBD5E1] dark:border-[#2D3B52] hover:bg-slate-50 dark:hover:bg-[#1E2E4A] rounded-r-md transition-colors shrink-0 cursor-pointer"
            >
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${
                  isClearMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {isClearMenuOpen && (
              <div
                role="menu"
                aria-label="Opções de limpeza"
                className="absolute right-0 top-full mt-1.5 w-64 rounded-lg bg-[#FFFFFF] dark:bg-[#161F30] border border-[#94A3B8] dark:border-[#334155] shadow-lg py-1 z-30"
              >
                <button
                  type="button"
                  role="menuitem"
                  data-list-row-btn="true"
                  onClick={() => {
                    setIsClearMenuOpen(false);
                    setIsClearConfirmOpen(true);
                  }}
                  className="w-full text-left px-3 py-2 text-xs font-medium text-[#1E293B] dark:text-[#F1F5F9] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] transition-colors cursor-pointer !opacity-100"
                >
                  <span className="block font-semibold">Limpar tudo</span>
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                    Reinicia todos os campos do formulário
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  data-list-row-btn="true"
                  onClick={handleClearKeepingTicket}
                  className="w-full text-left px-3 py-2 text-xs font-medium text-[#1E293B] dark:text-[#F1F5F9] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] transition-colors cursor-pointer !opacity-100"
                >
                  <span className="block font-semibold">Manter chamado e solicitante</span>
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                    Limpa usuário, perfil e vigência para novo pedido
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main 12-column enterprise workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start xl:items-stretch xl:flex-1 xl:min-h-0 xl:overflow-hidden">
        {/* Column 1 (3 cols): Tipo de solicitação, Opções temporárias & SNC */}
        <div className="xl:col-span-3 space-y-5 xl:min-h-0 xl:h-full xl:overflow-y-auto xl:overscroll-contain xl:pr-1.5 xl:pb-2">
          <section className="bg-white border border-[#CBD5E1] rounded-lg p-5 space-y-4 shadow-[0_4px_14px_-2px_rgba(15,23,42,0.10),0_2px_6px_-1px_rgba(0,56,101,0.06)] dark:shadow-none">
            <h2 className="text-sm font-semibold text-[#003865] pb-2.5 border-b border-[#E0E4EC]">
              Tipo de Solicitação
            </h2>

            <fieldset className="space-y-2.5">
              <legend className="sr-only">Selecione o tipo de solicitação ARM</legend>
              {REQUEST_TYPES.map((type) => {
                const checked = form.requestType === type;
                return (
                  <label
                    key={type}
                    className={`flex items-center gap-2.5 px-3 py-2 rounded border text-sm cursor-pointer transition-colors ${
                      checked
                        ? 'bg-[#EFF5FF] border-[#0F62FE] text-[#003865] font-medium'
                        : 'bg-white border-[#E0E4EC] text-[#1E293B] hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="arm-request-type"
                      value={type}
                      checked={checked}
                      onChange={() => {
                        updateField('requestType', type);
                        setOutput('');
                        setLastActionLabel(undefined);
                        setLastActionMode(null);
                        setMissingFields([]);
                      }}
                      className="w-4 h-4 accent-[#0F62FE]"
                    />
                    <span className="leading-snug">{type}</span>
                  </label>
                );
              })}
            </fieldset>

            <div className="pt-3 border-t border-[#E0E4EC] space-y-3">
              <label className="flex items-center gap-2.5 text-sm text-[#1E293B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.terceiro}
                  onChange={(e) => updateField('terceiro', e.target.checked)}
                  className="w-4 h-4 rounded accent-[#0F62FE]"
                />
                <span>Terceiro</span>
              </label>

              {form.requestType === 'Atribuição de perfil' && (
                <label className="flex items-center gap-2.5 text-sm text-[#1E293B] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.temporario}
                    onChange={(e) => updateField('temporario', e.target.checked)}
                    className="w-4 h-4 rounded accent-[#0F62FE]"
                  />
                  <span>Temporário</span>
                </label>
              )}

              {showValidityOptions && (
                <div className="pl-2 space-y-3 pt-1">
                  <div className="flex items-center gap-5">
                    <label className="flex items-center gap-2 text-sm text-[#1E293B] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.porData}
                        onChange={(e) => {
                          const next = e.target.checked;
                          setForm((prev) => ({
                            ...prev,
                            porData: next,
                            emDias: next ? false : prev.emDias,
                          }));
                        }}
                        className="w-4 h-4 rounded accent-[#0F62FE]"
                      />
                      <span>Por data</span>
                    </label>

                    <label className="flex items-center gap-2 text-sm text-[#1E293B] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.emDias}
                        onChange={(e) => {
                          const next = e.target.checked;
                          setForm((prev) => ({
                            ...prev,
                            emDias: next,
                            porData: next ? false : prev.porData,
                          }));
                        }}
                        className="w-4 h-4 rounded accent-[#0F62FE]"
                      />
                      <span>Em dias</span>
                    </label>
                  </div>

                  {form.porData && (
                    <div className="grid grid-cols-2 gap-2.5">
                      <div ref={deContainerRef} className="relative">
                        <label
                          htmlFor="arm-data-de"
                          className="block text-xs font-medium text-slate-600 mb-1"
                        >
                          De
                        </label>
                        <input
                          id="arm-data-de"
                          type="text"
                          autoComplete="off"
                          aria-autocomplete="none"
                          placeholder="20.11.2026"
                          value={form.dataDe}
                          onClick={() => setActiveCalendar('de')}
                          onFocus={() => setActiveCalendar('de')}
                          onChange={(e) => updateField('dataDe', e.target.value)}
                          className="w-full h-9 rounded border border-[#CBD5E1] pl-2.5 pr-7 text-sm font-mono tabular-nums cursor-pointer focus:border-[#0F62FE] focus:outline-none focus:ring-2 focus:ring-[#0F62FE]/20"
                        />
                        <Calendar className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2 top-[29px]" />
                        {activeCalendar === 'de' && (
                          <MiniCalendarPopover
                            value={form.dataDe}
                            onSelect={(next) => updateField('dataDe', next)}
                            onClose={() => setActiveCalendar(null)}
                            containerRef={deContainerRef}
                            align="left"
                          />
                        )}
                      </div>
                      <div ref={ateContainerRef} className="relative">
                        <label
                          htmlFor="arm-data-ate"
                          className="block text-xs font-medium text-slate-600 mb-1"
                        >
                          Até
                        </label>
                        <input
                          id="arm-data-ate"
                          type="text"
                          autoComplete="off"
                          aria-autocomplete="none"
                          aria-invalid={isDateRangeInvalid}
                          placeholder="31.12.2026"
                          value={form.dataAte}
                          onClick={() => setActiveCalendar('ate')}
                          onFocus={() => setActiveCalendar('ate')}
                          onChange={(e) => updateField('dataAte', e.target.value)}
                          className={`w-full h-9 rounded border pl-2.5 pr-7 text-sm font-mono tabular-nums cursor-pointer focus:outline-none focus:ring-2 ${
                            isDateRangeInvalid
                              ? 'border-[#DA1E28] focus:border-[#DA1E28] focus:ring-[#DA1E28]/20'
                              : 'border-[#CBD5E1] focus:border-[#0F62FE] focus:ring-[#0F62FE]/20'
                          }`}
                        />
                        <Calendar className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2 top-[29px]" />
                        {activeCalendar === 'ate' && (
                          <MiniCalendarPopover
                            value={form.dataAte}
                            fallbackMonthValue={form.dataDe}
                            onSelect={(next) => updateField('dataAte', next)}
                            onClose={() => setActiveCalendar(null)}
                            containerRef={ateContainerRef}
                            align="right"
                          />
                        )}
                      </div>
                      {isDateRangeInvalid && (
                        <div
                          role="alert"
                          className="col-span-2 flex items-start gap-1.5 rounded border border-red-300 dark:border-rose-500/40 bg-red-50 dark:bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-medium text-red-800 dark:text-rose-200"
                        >
                          <AlertTriangle className="w-3.5 h-3.5 text-red-600 dark:text-rose-400 shrink-0 mt-0.5" />
                          <span>A data &quot;Até&quot; não pode ser anterior à data &quot;De&quot;.</span>
                        </div>
                      )}
                    </div>
                  )}

                  {form.emDias && (
                    <div>
                      <label
                        htmlFor="arm-dias"
                        className="block text-xs font-medium text-slate-600 mb-1"
                      >
                        Dias
                      </label>
                      <input
                        id="arm-dias"
                        type="number"
                        autoComplete="off"
                        min={1}
                        placeholder="30"
                        value={form.dias}
                        onChange={(e) => updateField('dias', e.target.value)}
                        className="w-28 h-9 rounded border border-[#CBD5E1] px-2.5 text-sm font-mono tabular-nums focus:border-[#0F62FE] focus:outline-none focus:ring-2 focus:ring-[#0F62FE]/20"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* Gerador SNC */}
          <section className="bg-white border border-[#CBD5E1] rounded-lg p-5 space-y-3.5 shadow-[0_4px_14px_-2px_rgba(15,23,42,0.10),0_2px_6px_-1px_rgba(0,56,101,0.06)] dark:shadow-none">
            <h2 className="text-sm font-semibold text-[#003865] pb-2 border-b border-[#E0E4EC]">
              Gerador SNC (AD)
            </h2>

            <div>
              <label
                htmlFor="arm-usuario-ad"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Usuário AD
              </label>
              <input
                id="arm-usuario-ad"
                type="text"
                placeholder="JOAO.EXEMPLO"
                value={form.usuarioAd}
                onChange={(e) => updateField('usuarioAd', e.target.value)}
                className={inputClass('usuarioAd')}
              />
              {hasError('usuarioAd') && (
                <p className="text-xs text-[#DA1E28] mt-1">Informe o Usuário AD.</p>
              )}
            </div>

            <div>
              <label
                htmlFor="arm-ad-domain"
                className="block text-xs font-medium text-slate-600 mb-1"
              >
                Domínio padrão (quando omitido)
              </label>
              <input
                id="arm-ad-domain"
                type="text"
                value={form.adDomain}
                onChange={(e) => updateField('adDomain', e.target.value)}
                className="w-full h-9 rounded border border-[#CBD5E1] px-3 text-xs font-mono text-slate-700 bg-slate-50 focus:border-[#0F62FE] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F62FE]/20"
              />
            </div>

            <button
              type="button"
              onClick={() => handleGenerate('snc')}
              className="w-full inline-flex items-center justify-center gap-2 h-9 px-4 text-xs font-semibold text-[#003865] bg-white border border-[#003865] hover:bg-[#003865] hover:text-white rounded transition-colors whitespace-nowrap shrink-0"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>Gerar SNC</span>
            </button>
          </section>

          {/* Aprovadores (Serv. Now) */}
          {form.requestType !== 'Delegação de aprovações' && (
            <section className="bg-white border border-[#CBD5E1] rounded-lg p-5 space-y-3.5 shadow-[0_4px_14px_-2px_rgba(15,23,42,0.10),0_2px_6px_-1px_rgba(0,56,101,0.06)] dark:shadow-none">
              <h2 className="text-sm font-semibold text-[#003865] pb-2 border-b border-[#E0E4EC]">
                Aprovadores (Serv. Now)
              </h2>

              <div>
                <label
                  htmlFor="arm-aprovador-1"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  1º Aprovador
                </label>
                <input
                  id="arm-aprovador-1"
                  type="text"
                  placeholder="NOME"
                  value={form.aprovador1}
                  onChange={(e) => updateField('aprovador1', e.target.value)}
                  className={inputClass('aprovador1')}
                />
              </div>

              <div>
                <label
                  htmlFor="arm-aprovador-2"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  2º Aprovador
                </label>
                <input
                  id="arm-aprovador-2"
                  type="text"
                  placeholder="NOME"
                  value={form.aprovador2}
                  onChange={(e) => updateField('aprovador2', e.target.value)}
                  className={inputClass('aprovador2')}
                />
              </div>
            </section>
          )}
        </div>

        {/* Column 2 (4 cols): Dados do Solicitante, Chamado & Usuário */}
        <div className="xl:col-span-4 space-y-5 xl:min-h-0 xl:h-full xl:overflow-y-auto xl:overscroll-contain xl:pr-1.5 xl:pb-2">
          <section className="bg-white border border-[#CBD5E1] rounded-lg p-5 space-y-4 shadow-[0_4px_14px_-2px_rgba(15,23,42,0.10),0_2px_6px_-1px_rgba(0,56,101,0.06)] dark:shadow-none">
            <h2 className="text-sm font-semibold text-[#003865] pb-2.5 border-b border-[#E0E4EC]">
              Dados do Solicitante e Chamado
            </h2>

            <div>
              <label
                htmlFor="arm-aberto-por"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Aberto Por:
              </label>
              <input
                id="arm-aberto-por"
                type="text"
                autoComplete="off"
                placeholder="Nome completo de quem abriu o chamado"
                value={form.abertoPor}
                onChange={(e) => updateField('abertoPor', e.target.value)}
                className={inputClass('abertoPor')}
              />
              {hasError('abertoPor') && (
                <p className="text-xs text-[#DA1E28] mt-1">Informe quem abriu o chamado.</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="arm-cargo-solicitante"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Cargo Solicitante:
                </label>
                <input
                  id="arm-cargo-solicitante"
                  type="text"
                  autoComplete="off"
                  placeholder="Ex.: Coordenador"
                  value={form.cargoSolicitante}
                  onChange={(e) => updateField('cargoSolicitante', e.target.value)}
                  className={inputClass('cargoSolicitante')}
                />
              </div>

              <div>
                <label
                  htmlFor="arm-dept-solicitante"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Dept. Solicitante:
                </label>
                <input
                  id="arm-dept-solicitante"
                  type="text"
                  autoComplete="off"
                  placeholder="Ex.: Controladoria"
                  value={form.deptSolicitante}
                  onChange={(e) => updateField('deptSolicitante', e.target.value)}
                  className={inputClass('deptSolicitante')}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="arm-chamado"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Chamado
                </label>
                <input
                  id="arm-chamado"
                  type="text"
                  placeholder="Ex.: RITM0000123"
                  value={form.chamado}
                  onChange={(e) => updateField('chamado', e.target.value)}
                  className={`${inputClass('chamado')} font-mono`}
                />
                {hasError('chamado') && (
                  <p className="text-xs text-[#DA1E28] mt-1">Número do chamado obrigatório.</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="arm-grc-number"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Nº solicitação GRC
                </label>
                <input
                  id="arm-grc-number"
                  type="text"
                  placeholder="Ex.: 1234"
                  value={form.grcRequestNumber}
                  onChange={(e) => updateField('grcRequestNumber', e.target.value)}
                  className={`${inputClass('grcRequestNumber')} font-mono tabular-nums`}
                />
                {hasError('grcRequestNumber') && (
                  <p className="text-xs text-[#DA1E28] mt-1">Obrigatório para Log Serv. Now.</p>
                )}
              </div>
            </div>

            <div className="pt-2 border-t border-[#E0E4EC] space-y-3.5">
              {form.requestType === 'Delegação de aprovações' ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="arm-atual-aprovador"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Usuário do Atual aprovador
                      </label>
                      <input
                        id="arm-atual-aprovador"
                        type="text"
                        placeholder="USER_ATUAL"
                        value={form.usuarioAtualAprovador}
                        onChange={(e) => updateField('usuarioAtualAprovador', e.target.value)}
                        className={`${inputClass('usuarioAtualAprovador')} font-mono`}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="arm-novo-aprovador"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Usuário do Novo aprovador
                      </label>
                      <input
                        id="arm-novo-aprovador"
                        type="text"
                        placeholder="USER_NOVO"
                        value={form.usuarioNovoAprovador}
                        onChange={(e) => updateField('usuarioNovoAprovador', e.target.value)}
                        className={`${inputClass('usuarioNovoAprovador')} font-mono`}
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="arm-nome-atual-cargo"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Nome Atual aprovador/Cargo
                    </label>
                    <input
                      id="arm-nome-atual-cargo"
                      type="text"
                      placeholder="Nome / Cargo atual"
                      value={form.nomeAtualAprovadorCargo}
                      onChange={(e) => updateField('nomeAtualAprovadorCargo', e.target.value)}
                      className={inputClass('nomeAtualAprovadorCargo')}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="arm-nome-novo-cargo"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Nome Novo aprovador/cargo
                    </label>
                    <input
                      id="arm-nome-novo-cargo"
                      type="text"
                      placeholder="Nome / Cargo novo"
                      value={form.nomeNovoAprovadorCargo}
                      onChange={(e) => updateField('nomeNovoAprovadorCargo', e.target.value)}
                      className={inputClass('nomeNovoAprovadorCargo')}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="arm-delegar-perfil"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Delegar perfil
                    </label>
                    <textarea
                      id="arm-delegar-perfil"
                      rows={3}
                      placeholder="Perfil / função de aprovação"
                      value={form.delegarPerfil}
                      onChange={(e) => updateField('delegarPerfil', e.target.value)}
                      className={`w-full rounded border px-3 py-2 text-sm font-mono text-[#1E293B] bg-white focus:outline-none focus:ring-2 resize-y ${
                        hasError('delegarPerfil')
                          ? 'border-[#DA1E28] focus:border-[#DA1E28] focus:ring-[#DA1E28]/20'
                          : 'border-[#CBD5E1] focus:border-[#0F62FE] focus:ring-[#0F62FE]/20'
                      }`}
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="arm-usuario-copia"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Usuário Copia SAP
                      </label>
                      <input
                        id="arm-usuario-copia"
                        type="text"
                        placeholder="Ex.: USRCOPIA01"
                        value={form.usuarioCopiaSap}
                        onChange={(e) => updateField('usuarioCopiaSap', e.target.value)}
                        className={`${inputClass('usuarioCopiaSap')} font-mono`}
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="arm-usuario-sap"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Usuário SAP
                      </label>
                      <input
                        id="arm-usuario-sap"
                        type="text"
                        placeholder="Ex.: USREXEMPLO01"
                        value={form.usuarioSap}
                        onChange={(e) => {
                          const next = e.target.value;
                          if (form.usuarioSap.trim().length <= 12 && next.trim().length > 12) {
                            onNotify(
                              'warning',
                              'Usuário SAP acima de 12 caracteres',
                              'O ID de usuário no SAP possui no máximo 12 caracteres.'
                            );
                          }
                          updateField('usuarioSap', next);
                        }}
                        aria-invalid={hasError('usuarioSap') || isUsuarioSapTooLong || undefined}
                        className={`${
                          isUsuarioSapTooLong
                            ? 'w-full h-9 rounded border px-3 text-sm text-[#1E293B] bg-white focus:outline-none focus:ring-2 border-[#DA1E28] focus:border-[#DA1E28] focus:ring-[#DA1E28]/20'
                            : inputClass('usuarioSap')
                        } font-mono`}
                      />
                      {hasError('usuarioSap') && (
                        <p className="text-xs text-[#DA1E28] mt-1">Informe o Usuário SAP.</p>
                      )}
                    </div>

                    {isUsuarioSapTooLong && (
                      <div
                        role="alert"
                        className="sm:col-span-2 flex items-start gap-1.5 rounded border border-red-300 dark:border-rose-500/40 bg-red-50 dark:bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-medium text-red-800 dark:text-rose-200"
                      >
                        <AlertTriangle className="w-3.5 h-3.5 text-red-600 dark:text-rose-400 shrink-0 mt-0.5" />
                        <span>
                          Usuário SAP com {form.usuarioSap.trim().length} caracteres (o padrão SAP permite no máximo 12 caracteres).
                        </span>
                      </div>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="arm-nome-completo"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      Nome completo
                    </label>
                    <input
                      id="arm-nome-completo"
                      type="text"
                      placeholder="Nome completo do colaborador"
                      value={form.nomeCompleto}
                      onChange={(e) => updateField('nomeCompleto', e.target.value)}
                      className={inputClass('nomeCompleto')}
                    />
                    {hasError('nomeCompleto') && (
                      <p className="text-xs text-[#DA1E28] mt-1">Informe o nome completo.</p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="arm-cargo"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Cargo
                      </label>
                      <input
                        id="arm-cargo"
                        type="text"
                        placeholder="Cargo do colaborador"
                        value={form.cargo}
                        onChange={(e) => updateField('cargo', e.target.value)}
                        className={inputClass('cargo')}
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="arm-departamento"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Departamento
                      </label>
                      <input
                        id="arm-departamento"
                        type="text"
                        placeholder="Departamento"
                        value={form.departamento}
                        onChange={(e) => updateField('departamento', e.target.value)}
                        className={inputClass('departamento')}
                      />
                    </div>
                  </div>

                  {form.requestType === 'Troca de perfil' ? (
                    <div className="grid grid-cols-1 gap-3">
                      <div>
                        <label
                          htmlFor="arm-de-perfil"
                          className="block text-xs font-semibold text-slate-700 mb-1"
                        >
                          De perfil:
                        </label>
                        <textarea
                          id="arm-de-perfil"
                          rows={3}
                          placeholder="Perfil atual a remover"
                          value={form.dePerfil}
                          onChange={(e) => updateField('dePerfil', e.target.value)}
                          className={`w-full rounded border px-3 py-2 text-sm font-mono text-[#1E293B] bg-white focus:outline-none focus:ring-2 resize-y ${
                            hasError('dePerfil')
                              ? 'border-[#DA1E28] focus:border-[#DA1E28] focus:ring-[#DA1E28]/20'
                              : 'border-[#CBD5E1] focus:border-[#0F62FE] focus:ring-[#0F62FE]/20'
                          }`}
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="arm-para-perfil"
                          className="block text-xs font-semibold text-slate-700 mb-1"
                        >
                          Para perfil:
                        </label>
                        <textarea
                          id="arm-para-perfil"
                          rows={3}
                          placeholder="Novo perfil a atribuir"
                          value={form.paraPerfil}
                          onChange={(e) => updateField('paraPerfil', e.target.value)}
                          className={`w-full rounded border px-3 py-2 text-sm font-mono text-[#1E293B] bg-white focus:outline-none focus:ring-2 resize-y ${
                            hasError('paraPerfil')
                              ? 'border-[#DA1E28] focus:border-[#DA1E28] focus:ring-[#DA1E28]/20'
                              : 'border-[#CBD5E1] focus:border-[#0F62FE] focus:ring-[#0F62FE]/20'
                          }`}
                        />
                      </div>
                    </div>
                  ) : form.requestType === 'Prorrogação de acesso' ? (
                    <div>
                      <label
                        htmlFor="arm-prorrogar-perfil"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        Prorrogar perfil
                      </label>
                      <textarea
                        id="arm-prorrogar-perfil"
                        rows={3}
                        placeholder="Perfil(is) a prorrogar"
                        value={form.prorrogarPerfil}
                        onChange={(e) => updateField('prorrogarPerfil', e.target.value)}
                        className={`w-full rounded border px-3 py-2 text-sm font-mono text-[#1E293B] bg-white focus:outline-none focus:ring-2 resize-y ${
                          hasError('prorrogarPerfil')
                            ? 'border-[#DA1E28] focus:border-[#DA1E28] focus:ring-[#DA1E28]/20'
                            : 'border-[#CBD5E1] focus:border-[#0F62FE] focus:ring-[#0F62FE]/20'
                        }`}
                      />
                    </div>
                  ) : (
                    <div>
                      <label
                        htmlFor="arm-perfil"
                        className="block text-xs font-semibold text-slate-700 mb-1"
                      >
                        {form.requestType === 'Remoção de perfil' ? 'Remover perfil' : 'Perfil'}
                      </label>
                      <textarea
                        id="arm-perfil"
                        rows={3}
                        placeholder={
                          form.requestType === 'Remoção de perfil'
                            ? 'Perfil(is) a remover (ex.: Z:EXEMPLO_PERFIL_01)'
                            : 'Ex.: Z:EXEMPLO_PERFIL_01'
                        }
                        value={form.perfil}
                        onChange={(e) => updateField('perfil', e.target.value)}
                        className={`w-full rounded border px-3 py-2 text-sm font-mono text-[#1E293B] bg-white focus:outline-none focus:ring-2 resize-y ${
                          hasError('perfil')
                            ? 'border-[#DA1E28] focus:border-[#DA1E28] focus:ring-[#DA1E28]/20'
                            : 'border-[#CBD5E1] focus:border-[#0F62FE] focus:ring-[#0F62FE]/20'
                        }`}
                      />
                      {hasError('perfil') && (
                        <p className="text-xs text-[#DA1E28] mt-1">Informe o perfil SAP.</p>
                      )}
                    </div>
                  )}
                </>
              )}

              <div ref={ambienteContainerRef} className="relative">
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="arm-ambiente"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Ambiente
                  </label>
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={() => setIsAmbienteDropdownOpen((prev) => !prev)}
                    className="text-[11px] font-medium text-[#0F62FE] dark:text-[#60A5FA] hover:underline cursor-pointer inline-flex items-center gap-1"
                  >
                    <History className="w-3 h-3" />
                    <span>{isAmbienteDropdownOpen ? 'Fechar' : 'Opções / Anteriores'}</span>
                  </button>
                </div>
                <input
                  ref={ambienteInputRef}
                  id="arm-ambiente"
                  type="text"
                  placeholder="ECP/EQ1/ED1/ACP/ACQ/ACD"
                  value={form.ambiente}
                  onClick={() => {
                    setIsAmbienteDropdownOpen(true);
                    setHighlightedAmbienteIndex(-1);
                  }}
                  onFocus={() => {
                    setIsAmbienteDropdownOpen(true);
                    setHighlightedAmbienteIndex(-1);
                  }}
                  onChange={(e) => {
                    updateField('ambiente', e.target.value);
                    setIsAmbienteDropdownOpen(true);
                    setHighlightedAmbienteIndex(-1);
                  }}
                  onKeyDown={handleAmbienteKeyDown}
                  onBlur={() => {
                    if (form.ambiente.trim()) {
                      const next = saveAmbienteToHistory(form.ambiente);
                      setAmbienteHistory(next);
                    }
                  }}
                  className={`${inputClass('ambiente')} pr-8`}
                  autoComplete="off"
                  aria-autocomplete="list"
                  aria-expanded={isAmbienteDropdownOpen}
                  aria-controls="arm-ambiente-dropdown-list"
                />
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Abrir opções de ambiente"
                  title="Abrir opções de ambiente"
                  onClick={() => setIsAmbienteDropdownOpen((prev) => !prev)}
                  className="absolute right-2.5 bottom-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${
                      isAmbienteDropdownOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {isAmbienteDropdownOpen && (
                  <div
                    id="arm-ambiente-dropdown-list"
                    role="listbox"
                    aria-label="Ambientes utilizados anteriormente"
                    onMouseDown={(e) => e.preventDefault()}
                    className="absolute z-50 left-0 right-0 top-full mt-1 max-h-60 overflow-y-auto rounded-lg border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#111927] shadow-xl p-1.5 space-y-0.5 text-xs font-sans"
                  >
                    <div className="px-2 py-1 flex items-center justify-between text-[10.5px] font-semibold text-slate-400 dark:text-slate-400 uppercase tracking-wider border-b border-slate-100 dark:border-slate-800 mb-1">
                      <span>Ambientes anteriores / Sugestões</span>
                      {ambienteHistory.length > 0 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const reverted = clearAmbienteHistory();
                            setAmbienteHistory(reverted);
                          }}
                          className="text-[10px] lowercase hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                        >
                          redefinir
                        </button>
                      )}
                    </div>

                    {filteredAmbienteOptions.length === 0 ? (
                      <div className="px-3 py-2 text-slate-500 dark:text-slate-400 text-center">
                        Nenhum ambiente encontrado
                      </div>
                    ) : (
                      filteredAmbienteOptions.map((opt, idx) => {
                        const isSelected =
                          form.ambiente.trim().toUpperCase() === opt.toUpperCase();
                        const isHighlighted = idx === highlightedAmbienteIndex;
                        return (
                          <div
                            key={opt}
                            role="option"
                            aria-selected={isSelected}
                            onClick={() => handleSelectAmbiente(opt)}
                            onMouseEnter={() => setHighlightedAmbienteIndex(idx)}
                            className={`group px-2.5 py-1.5 rounded flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                              isHighlighted || isSelected
                                ? 'bg-[#EFF5FF] dark:bg-[#1E293B] text-[#003865] dark:text-[#60A5FA] font-medium'
                                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#161F30]'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <Server className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#0F62FE] dark:text-slate-400 shrink-0" />
                              <span className="truncate font-mono">{opt}</span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {isSelected && (
                                <Check className="w-3.5 h-3.5 text-[#0F62FE] dark:text-[#60A5FA]" />
                              )}
                              <button
                                type="button"
                                tabIndex={-1}
                                title={`Remover ${opt} do histórico`}
                                aria-label={`Remover ${opt} do histórico`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const updated = removeAmbienteFromHistory(opt);
                                  setAmbienteHistory(updated);
                                }}
                                className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-opacity cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}

                    {form.ambiente.trim() &&
                      !ambienteHistory.some(
                        (item) => item.toLowerCase() === form.ambiente.trim().toLowerCase()
                      ) && (
                        <div
                          role="option"
                          aria-selected={false}
                          onClick={() => handleSelectAmbiente(form.ambiente.trim())}
                          className="mt-1 pt-1 border-t border-slate-100 dark:border-slate-800 px-2.5 py-1.5 rounded flex items-center gap-2 cursor-pointer text-[#0F62FE] dark:text-[#60A5FA] hover:bg-[#EFF5FF] dark:hover:bg-[#1E293B]"
                        >
                          <Plus className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate font-medium">
                            Salvar "{form.ambiente.trim()}" no histórico
                          </span>
                        </div>
                      )}
                  </div>
                )}
              </div>
            </div>
          </section>

          <section className="bg-white border border-[#CBD5E1] rounded-lg p-5 space-y-3.5 shadow-[0_4px_14px_-2px_rgba(15,23,42,0.10),0_2px_6px_-1px_rgba(0,56,101,0.06)] dark:shadow-none">
            <h2 className="text-sm font-semibold text-[#003865] pb-2 border-b border-[#E0E4EC]">
              Questionário
            </h2>

            <div>
              <label htmlFor="arm-questionario" className="sr-only">
                Questionário
              </label>
              <textarea
                id="arm-questionario"
                rows={4}
                placeholder="Insira aqui o texto do questionário (incluído apenas no Log Anexo)..."
                value={form.questionario || ''}
                onChange={(e) => updateField('questionario', e.target.value)}
                className="w-full rounded border border-[#CBD5E1] px-3 py-2 text-sm text-[#1E293B] bg-white focus:border-[#0F62FE] focus:outline-none focus:ring-2 focus:ring-[#0F62FE]/20 resize-y"
              />
            </div>
          </section>
        </div>

        {/* Column 3 (5 cols): Botões de Geração & Console de Log */}
        <div className="xl:col-span-5 space-y-5 xl:space-y-0 xl:flex xl:flex-col xl:gap-4 xl:min-h-0 xl:h-full xl:pb-1">
          {/* Primary Action Buttons */}
          <div className="shrink-0 bg-white border border-[#CBD5E1] rounded-lg p-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5 shadow-[0_4px_14px_-2px_rgba(15,23,42,0.10),0_2px_6px_-1px_rgba(0,56,101,0.06)] dark:shadow-none">
            <button
              type="button"
              onClick={() => handleGenerate('anexo')}
              className="inline-flex items-center justify-center gap-1.5 h-9 px-3 text-xs font-semibold text-white bg-[#0F62FE] hover:bg-[#0043CE] rounded transition-colors whitespace-nowrap shrink-0"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Gerar Log Anexo</span>
            </button>

            <button
              type="button"
              onClick={() => handleGenerate('log')}
              className="inline-flex items-center justify-center gap-1.5 h-9 px-3 text-xs font-semibold text-[#003865] bg-white border border-[#003865] hover:bg-slate-50 rounded transition-colors whitespace-nowrap shrink-0"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Gerar Log GRC</span>
            </button>

            <button
              type="button"
              onClick={() => handleGenerate('servnow')}
              className="inline-flex items-center justify-center gap-1.5 h-9 px-3 text-xs font-semibold text-white bg-[#003865] hover:bg-[#002241] rounded transition-colors whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Gerar Log Serv. Now</span>
            </button>
          </div>

          <PlaceholderWarningBanner check={placeholderCheck} />

          <LogConsole
            title="Saída do Log (ARM)"
            actionLabel={lastActionLabel}
            fillHeight
            value={output}
            onChange={setOutput}
            onCopy={handleCopyConsole}
            highlightPlaceholders
            signatureToIgnore={signature}
            downloadFileName={form.chamado}
            emptyHint="Preencha os dados do chamado e clique em Gerar Log Anexo, Gerar Log GRC, Gerar Log Serv. Now ou Gerar SNC."
          />
        </div>
      </div>

      {isClearConfirmOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="arm-clear-confirm-title"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setIsClearConfirmOpen(false);
            }
          }}
        >
          <div className="w-full max-w-md bg-[#FFFFFF] dark:bg-[#161F30] border border-[#94A3B8] dark:border-[#334155] ring-1 ring-slate-900/10 dark:ring-white/10 rounded-xl shadow-[0_24px_48px_-12px_rgba(15,23,42,0.32)] dark:shadow-[0_24px_54px_-12px_rgba(0,0,0,0.78)] overflow-hidden">
            <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[#E0E4EC] dark:border-[#233046]">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 flex items-center justify-center text-[#DA1E28] shrink-0">
                  <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                </div>
                <h2
                  id="arm-clear-confirm-title"
                  className="text-sm font-semibold text-[#003865] dark:text-slate-100"
                >
                  Confirmar limpeza dos campos
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsClearConfirmOpen(false)}
                aria-label="Fechar confirmação"
                className="p-1 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 rounded transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 py-4">
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Tem certeza que deseja limpar todos os campos preenchidos, o rascunho salvo e o log gerado no menu ARM?
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 px-5 py-3.5 bg-[#F8FAFC] dark:bg-[#111927] border-t border-[#E0E4EC] dark:border-[#233046]">
              <button
                type="button"
                onClick={() => setIsClearConfirmOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-[#003865] dark:text-slate-200 bg-white dark:bg-[#1C273A] border border-[#CBD5E1] dark:border-[#334155] hover:bg-slate-50 dark:hover:bg-[#233046] rounded transition-colors whitespace-nowrap shrink-0"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleClear}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#DA1E28] hover:bg-[#B81922] rounded transition-colors whitespace-nowrap shrink-0"
              >
                <Eraser className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sim, limpar tudo</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {isLoadExampleConfirmOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="arm-load-example-confirm-title"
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
                  id="arm-load-example-confirm-title"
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
                Tem certeza que deseja carregar os dados fictícios de exemplo? Os campos preenchidos atualmente, o rascunho salvo e o log gerado no menu ARM serão substituídos.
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
