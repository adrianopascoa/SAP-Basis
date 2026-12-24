import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Briefcase,
  ClipboardPaste,
  Eraser,
  FileCode2,
  FileInput,
  Mail,
} from 'lucide-react';
import { BrmFormState, LogHistoryFormSnapshot } from '../types/sapLogs';
import {
  BRM_EXAMPLE_STATE,
  BRM_QUALITY_ENVIRONMENTS,
  DEFAULT_BRM_STATE,
  generateBrmCobrancaEmail,
  generateBrmLogTecnico,
  validateBrmForm,
} from '../utils/logGenerators';
import { detectUnfilledPlaceholders } from '../utils/generalLogs';
import { copyTextToClipboard } from '../utils/clipboard';
import { detectBrmCriticalTokens, loadCriticalItems } from '../utils/criticalRules';
import { clearDraft, DRAFT_KEYS, loadDraft, saveDraftDebounced } from '../utils/draftStorage';
import { LogConsole } from './LogConsole';
import { ConfirmActionModal } from './ConfirmActionModal';
import {
  PlaceholderWarningBanner,
  formatPlaceholderWarningDetails,
} from './PlaceholderWarningBanner';

import type { Su53ToBrmPayload } from './extratorSu53/ResultWorkspace';
import {
  parseBrmClipboardText,
  type BrmExtensionImportPayload,
} from '../utils/armExtensionImport';

interface BrmViewProps {
  mode: 'manutencao' | 'legados';
  signature: string;
  pendingSu53Import?: Su53ToBrmPayload | null;
  onConsumePendingSu53Import?: () => void;
  pendingHistoryRestore?: { form: BrmFormState; fromSnapshot: boolean } | null;
  onConsumePendingHistoryRestore?: () => void;
  pendingExtensionImport?: BrmExtensionImportPayload | null;
  onConsumePendingExtensionImport?: () => void;
  onLogGenerated: (payload: {
    area: 'BRM';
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


export const BrmView: React.FC<BrmViewProps> = ({
  mode,
  signature,
  pendingSu53Import,
  onConsumePendingSu53Import,
  pendingHistoryRestore,
  onConsumePendingHistoryRestore,
  pendingExtensionImport,
  onConsumePendingExtensionImport,
  onLogGenerated,
  onNotify,
}) => {
  const draftKey = mode === 'legados' ? DRAFT_KEYS.BRM_LEGADOS : DRAFT_KEYS.BRM_MANUTENCAO;
  const baseDefaultState =
    mode === 'legados'
      ? { ...DEFAULT_BRM_STATE, ambiente: 'Sistema Legado' }
      : DEFAULT_BRM_STATE;

  const [form, setForm] = useState<BrmFormState>(() => loadDraft(draftKey, baseDefaultState));
  const [output, setOutput] = useState('');
  const [lastActionLabel, setLastActionLabel] = useState<string | undefined>(undefined);
  const [lastActionMode, setLastActionMode] = useState<'tecnico' | 'cobranca' | null>(null);
  const [missingFields, setMissingFields] = useState<string[]>([]);
  const [confirmClear, setConfirmClear] = useState(false);
  const [isLoadExampleConfirmOpen, setIsLoadExampleConfirmOpen] = useState(false);

  const getBrmIncompleteFields = (
    currentForm: BrmFormState,
    action: 'tecnico' | 'cobranca' | null
  ): string[] => {
    if (!action) return [];
    const missing: string[] = [];
    if (action === 'tecnico') {
      if (!currentForm.transacoes.trim() && !currentForm.objetoNivelOrg.trim()) {
        missing.push('Transações inclusas ou Objetos');
      }
    } else if (action === 'cobranca') {
      if (!currentForm.usuarioSap.trim()) {
        missing.push('Usuário SAP de teste');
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
      getBrmIncompleteFields(form, lastActionMode)
    );
  }, [deferredOutput, signature, form, lastActionMode]);

  const hasPlaceholderWarning =
    placeholderCheck.tokens.length > 0 || placeholderCheck.missingFields.length > 0;

  const [criticalItems, setCriticalItems] = useState<string[]>(() => loadCriticalItems());

  useEffect(() => {
    const syncRules = () => setCriticalItems(loadCriticalItems());
    window.addEventListener('focus', syncRules);
    window.addEventListener('storage', syncRules);
    return () => {
      window.removeEventListener('focus', syncRules);
      window.removeEventListener('storage', syncRules);
    };
  }, []);

  const criticalTransacoes = useMemo(
    () => detectBrmCriticalTokens(form.transacoes, criticalItems),
    [form.transacoes, criticalItems]
  );

  const criticalObjetos = useMemo(
    () => detectBrmCriticalTokens(form.objetoNivelOrg, criticalItems),
    [form.objetoNivelOrg, criticalItems]
  );

  useEffect(() => {
    saveDraftDebounced(draftKey, form);
  }, [draftKey, form]);

  useEffect(() => {
    if (!pendingSu53Import) return;

    clearDraft(draftKey);
    const freshState: BrmFormState =
      mode === 'legados'
        ? { ...DEFAULT_BRM_STATE, ambiente: 'Sistema Legado' }
        : { ...DEFAULT_BRM_STATE };

    setForm({
      ...freshState,
      usuarioSap: pendingSu53Import.usuarioSap ?? '',
      transacoes: pendingSu53Import.transacoes ?? '',
      objetoNivelOrg: pendingSu53Import.objetoNivelOrg ?? '',
    });
    setOutput('');
    setLastActionLabel(undefined);
    setLastActionMode(null);
    setMissingFields([]);

    const parts: string[] = [];
    if (pendingSu53Import.usuarioSap) parts.push(`Usuário ${pendingSu53Import.usuarioSap}`);
    if (pendingSu53Import.tcodeCount > 0) {
      parts.push(
        `${pendingSu53Import.tcodeCount} ${
          pendingSu53Import.tcodeCount === 1 ? 'transação' : 'transações'
        }`
      );
    }
    if (pendingSu53Import.objectCount > 0) {
      parts.push(
        `${pendingSu53Import.objectCount} ${
          pendingSu53Import.objectCount === 1 ? 'objeto' : 'objetos'
        }`
      );
    }
    onNotify(
      'success',
      'Dados da SU53 importados no BRM',
      parts.length > 0 ? parts.join(' · ') : 'Campos preenchidos automaticamente.'
    );
    onConsumePendingSu53Import?.();
  }, [pendingSu53Import, draftKey, mode, onConsumePendingSu53Import, onNotify]);

  useEffect(() => {
    if (!pendingHistoryRestore) return;
    clearDraft(draftKey);
    setForm({ ...baseDefaultState, ...pendingHistoryRestore.form });
    setOutput('');
    setLastActionLabel(undefined);
    setLastActionMode(null);
    setMissingFields([]);
    onNotify(
      'info',
      'Chamado carregado no formulário',
      pendingHistoryRestore.fromSnapshot
        ? 'Dados do histórico preenchidos no BRM. Ajuste o que precisar e gere o log.'
        : 'Campos extraídos do log salvo no histórico. Confira antes de gerar.'
    );
    onConsumePendingHistoryRestore?.();
  }, [pendingHistoryRestore, draftKey, onConsumePendingHistoryRestore, onNotify]);

  const updateField = <K extends keyof BrmFormState>(key: K, value: BrmFormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (missingFields.includes(key)) {
      setMissingFields((prev) => prev.filter((f) => f !== key));
    }
  };

  const hasError = (field: string) => missingFields.includes(field);

  const inputClass = (field: string) =>
    `w-full h-9 rounded border px-3 text-sm text-[#1E293B] dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 bg-white dark:bg-[#0F172A] focus:outline-none focus:ring-2 ${
      hasError(field)
        ? 'border-[#DA1E28] dark:border-rose-500 focus:border-[#DA1E28] focus:ring-[#DA1E28]/20'
        : 'border-[#CBD5E1] dark:border-[#334155] focus:border-[#0F62FE] focus:ring-[#0F62FE]/20'
    }`;

  const labelClass = 'block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1';
  const totalCriticalCount = criticalTransacoes.length + criticalObjetos.length;

  const handleGenerate = async (action: 'tecnico' | 'cobranca') => {
    const missing = validateBrmForm(form, action);
    if (missing.length > 0) {
      setMissingFields(missing);
      onNotify(
        'error',
        'Campos obrigatórios pendentes',
        'Preencha os campos destacados antes de gerar este registro.'
      );
      return;
    }

    setMissingFields([]);
    const generated =
      action === 'tecnico'
        ? generateBrmLogTecnico(form)
        : generateBrmCobrancaEmail(form, signature);
    const label = action === 'tecnico' ? 'Log Técnico' : 'E-mail de Cobrança';

    setOutput(generated);
    setLastActionLabel(label);
    setLastActionMode(action);

    onLogGenerated({
      area: 'BRM',
      moduleLabel: mode === 'legados' ? 'BRM · Manutenção Legados' : 'BRM · Manutenção de Função',
      actionLabel: label,
      chamado: form.numeroChamado,
      solicitante: form.nomeSolicitante,
      content: generated,
      formSnapshot: {
        area: 'BRM',
        mode,
        action,
        form: { ...form },
      },
    });

    const immediateCheck = detectUnfilledPlaceholders(
      generated,
      signature,
      getBrmIncompleteFields(form, action)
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

    onNotify('success', `${label} gerado`, 'Registro disponível no console de saída.');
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
    onNotify('success', 'Texto copiado', 'Log BRM copiado para a área de transferência.');
  };

  const handleClear = () => {
    clearDraft(draftKey);
    setForm(baseDefaultState);
    setOutput('');
    setLastActionLabel(undefined);
    setLastActionMode(null);
    setMissingFields([]);
    setConfirmClear(false);
    onNotify('info', 'Campos limpos', 'Formulário e rascunho BRM reiniciados.');
  };

  const handleLoadExample = () => {
    setForm(BRM_EXAMPLE_STATE);
    setMissingFields([]);
    setConfirmClear(false);
    setIsLoadExampleConfirmOpen(false);
    onNotify('info', 'Exemplo carregado', 'Dados fictícios de TASK0000456 preenchidos para conferência.');
  };

  useEffect(() => {
    if (!pendingExtensionImport) return;
    clearDraft(draftKey);
    const nextTipo = pendingExtensionImport.tipo ?? baseDefaultState.tipo;
    setForm({
      ...baseDefaultState,
      ...pendingExtensionImport.fields,
      tipo: nextTipo,
    });
    setOutput('');
    setLastActionLabel(undefined);
    setLastActionMode(null);
    setMissingFields([]);
    const fieldCount = Object.keys(pendingExtensionImport.fields).length;
    const ticketSuffix = pendingExtensionImport.fields.numeroChamado
      ? ` (${pendingExtensionImport.fields.numeroChamado})`
      : '';
    onNotify(
      'success',
      `Dados importados do ServiceNow${ticketSuffix}`,
      `${fieldCount} campo(s) preenchido(s) em "${nextTipo}".`
    );
    onConsumePendingExtensionImport?.();
  }, [pendingExtensionImport, onConsumePendingExtensionImport, onNotify]);

  const handlePasteFromServiceNow = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const parsed = parseBrmClipboardText(text);
      if (!parsed) {
        onNotify(
          'warning',
          'Nenhum dado de BRM na área de transferência',
          'No favorito Basis Capture, marque "Copiar para PWA (não abre aba)" e envie para BRM.'
        );
        return;
      }
      clearDraft(draftKey);
      const nextTipo = parsed.tipo ?? baseDefaultState.tipo;
      setForm({
        ...baseDefaultState,
        ...parsed.fields,
        tipo: nextTipo,
      });
      setOutput('');
      setLastActionLabel(undefined);
      setLastActionMode(null);
      setMissingFields([]);
      const fieldCount = Object.keys(parsed.fields).length;
      const ticketSuffix = parsed.fields.numeroChamado ? ` (${parsed.fields.numeroChamado})` : '';
      onNotify(
        'success',
        `Dados colados do ServiceNow${ticketSuffix}`,
        `${fieldCount} campo(s) preenchido(s) em "${nextTipo}".`
      );
    } catch {
      onNotify(
        'error',
        'Permissão de área de transferência negada',
        'Permita a leitura da área de transferência no navegador para colar os dados.'
      );
    }
  };

  return (
    <div className="space-y-5 xl:space-y-0 xl:flex xl:flex-col xl:gap-4 xl:flex-1 xl:min-h-0">
      {/* Sub-header */}
      <div className="xl:shrink-0 flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E0E4EC] dark:border-[#233046]">
        <div>
          <h1 className="inline-flex items-center gap-2.5 text-xl sm:text-2xl font-bold tracking-tight text-[#003865] dark:text-[#F1F5F9]">
            <Briefcase
              className="w-5 h-5 sm:w-6 sm:h-6 text-[#0F62FE] dark:text-[#60A5FA] shrink-0"
              aria-hidden="true"
            />
            <span>
              {mode === 'legados' ? 'Manutenção de Função — Legados' : 'Manutenção de Função (BRM)'}
            </span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Gere logs técnicos de ajuste de função e e-mails de cobrança com detecção automática de itens críticos.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => void handlePasteFromServiceNow()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#003865] dark:text-[#7CC4FF] bg-[#EFF5FF] dark:bg-[#17253B] border border-[#BFDBFE] dark:border-[#263B5C] hover:bg-[#DBEAFE] dark:hover:bg-[#1F3252] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ClipboardPaste className="w-3.5 h-3.5" />
            <span>Colar do ServiceNow</span>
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

          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#2D3B52] hover:bg-slate-50 dark:hover:bg-[#1E2E4A] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Eraser className="w-3.5 h-3.5" />
            <span>Limpar</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start xl:items-stretch xl:flex-1 xl:min-h-0 xl:overflow-hidden">
        {/* Left: Form fields matching Image 9 */}
        <div className="xl:col-span-6 space-y-5 xl:min-h-0 xl:h-full xl:overflow-y-auto xl:overscroll-contain xl:pr-1.5 xl:pb-2">
          <section className="bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#233046] rounded-lg p-5 space-y-4 shadow-[0_4px_14px_-2px_rgba(15,23,42,0.10),0_2px_6px_-1px_rgba(0,56,101,0.06)] dark:shadow-none">

            <div>
              <label htmlFor="brm-nome-solicitante" className={labelClass}>
                Nome do solicitante
              </label>
              <input
                id="brm-nome-solicitante"
                type="text"
                autoComplete="off"
                placeholder="Ex.: Fulano de Tal Exemplo"
                value={form.nomeSolicitante}
                onChange={(e) => updateField('nomeSolicitante', e.target.value)}
                className={inputClass('nomeSolicitante')}
              />
              {hasError('nomeSolicitante') && (
                <p className="text-xs text-[#DA1E28] dark:text-rose-400 mt-1">Informe o nome do solicitante.</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="brm-numero-chamado" className={labelClass}>
                  Número do Chamado
                </label>
                <input
                  id="brm-numero-chamado"
                  type="text"
                  autoComplete="off"
                  placeholder="TASK0000456"
                  value={form.numeroChamado}
                  onChange={(e) => updateField('numeroChamado', e.target.value)}
                  className={`${inputClass('numeroChamado')} font-mono`}
                />
                {hasError('numeroChamado') && (
                  <p className="text-xs text-[#DA1E28] dark:text-rose-400 mt-1">Informe o chamado.</p>
                )}
              </div>

              <div>
                <label htmlFor="brm-usuario-sap" className={labelClass}>
                  Usuário SAP
                </label>
                <input
                  id="brm-usuario-sap"
                  type="text"
                  autoComplete="off"
                  placeholder="FULANO01"
                  value={form.usuarioSap}
                  onChange={(e) => updateField('usuarioSap', e.target.value)}
                  className={`${inputClass('usuarioSap')} font-mono`}
                />
                {hasError('usuarioSap') && (
                  <p className="text-xs text-[#DA1E28] dark:text-rose-400 mt-1">Informe o usuário de teste.</p>
                )}
              </div>

              <div>
                <label htmlFor="brm-ambiente" className={labelClass}>
                  Ambiente de teste
                </label>
                <select
                  id="brm-ambiente"
                  value={form.ambiente}
                  onChange={(e) => updateField('ambiente', e.target.value)}
                  className={inputClass('ambiente')}
                >
                  {mode === 'legados' && (
                    <option value="Sistema Legado">Sistema Legado</option>
                  )}
                  {BRM_QUALITY_ENVIRONMENTS.map((env) => (
                    <option key={env} value={env}>
                      {env}
                    </option>
                  ))}
                </select>
              </div>
            </div>


            <div className="pt-2 border-t border-[#E0E4EC] dark:border-[#233046]">
              <div className="flex items-center justify-between gap-2 mb-1">
                <label
                  htmlFor="brm-transacoes"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Transações inclusas
                </label>
                {criticalTransacoes.length > 0 && (
                  <span
                    data-testid="brm-transacoes-critical-badge"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800/70 text-[11px] font-semibold text-red-700 dark:text-red-300"
                  >
                    <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>
                      {criticalTransacoes.length === 1
                        ? '1 crítica'
                        : `${criticalTransacoes.length} críticas`}
                    </span>
                  </span>
                )}
              </div>
              <textarea
                id="brm-transacoes"
                rows={4}
                placeholder="Ex.: SE16N"
                value={form.transacoes}
                onChange={(e) => updateField('transacoes', e.target.value)}
                className={`w-full rounded border px-3 py-2 text-sm font-mono bg-white dark:bg-[#0F172A] text-[#1E293B] dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 ${
                  criticalTransacoes.length > 0
                    ? 'border-red-400 dark:border-red-500/70 focus:border-red-500 focus:ring-red-500/20'
                    : 'border-[#CBD5E1] dark:border-[#334155] focus:border-[#0F62FE] focus:ring-[#0F62FE]/20'
                }`}
              />
              {criticalTransacoes.length > 0 && (
                <div
                  role="status"
                  data-testid="brm-transacoes-critical-alert"
                  className="mt-1.5 rounded border border-red-200 dark:border-red-800/70 bg-red-50 dark:bg-red-950/40 px-2.5 py-2 text-xs text-red-800 dark:text-red-200 flex flex-wrap items-center gap-1.5"
                >
                  <AlertTriangle
                    className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="font-semibold">Crítico detectado:</span>
                  {criticalTransacoes.map((token) => (
                    <span
                      key={token}
                      className="inline-flex items-center px-1.5 py-0.5 rounded bg-white/80 dark:bg-red-950/80 border border-red-200 dark:border-red-800/80 font-mono text-[11px] font-bold text-red-700 dark:text-red-300"
                    >
                      {token} [CRÍTICO]
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label
                  htmlFor="brm-objetos"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Objetos
                </label>
                {criticalObjetos.length > 0 && (
                  <span
                    data-testid="brm-objetos-critical-badge"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800/70 text-[11px] font-semibold text-red-700 dark:text-red-300"
                  >
                    <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>
                      {criticalObjetos.length === 1
                        ? '1 crítico'
                        : `${criticalObjetos.length} críticos`}
                    </span>
                  </span>
                )}
              </div>
              <textarea
                id="brm-objetos"
                rows={6}
                placeholder={`Z_OBJ_EXEMPLO\nACTVT: 03\nWERKS: 0001`}
                value={form.objetoNivelOrg}
                onChange={(e) => updateField('objetoNivelOrg', e.target.value)}
                className={`w-full rounded border px-3 py-2 text-xs font-mono leading-relaxed bg-white dark:bg-[#0F172A] text-[#1E293B] dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 ${
                  criticalObjetos.length > 0
                    ? 'border-red-400 dark:border-red-500/70 focus:border-red-500 focus:ring-red-500/20'
                    : 'border-[#CBD5E1] dark:border-[#334155] focus:border-[#0F62FE] focus:ring-[#0F62FE]/20'
                }`}
              />
              {criticalObjetos.length > 0 && (
                <div
                  role="status"
                  data-testid="brm-objetos-critical-alert"
                  className="mt-1.5 rounded border border-red-200 dark:border-red-800/70 bg-red-50 dark:bg-red-950/40 px-2.5 py-2 text-xs text-red-800 dark:text-red-200 flex flex-wrap items-center gap-1.5"
                >
                  <AlertTriangle
                    className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="font-semibold">Crítico detectado:</span>
                  {criticalObjetos.map((token) => (
                    <span
                      key={token}
                      className="inline-flex items-center px-1.5 py-0.5 rounded bg-white/80 dark:bg-red-950/80 border border-red-200 dark:border-red-800/80 font-mono text-[11px] font-bold text-red-700 dark:text-red-300"
                    >
                      {token} [CRÍTICO]
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3">
              <div>
                <label htmlFor="brm-perfil-mestre" className={labelClass}>
                  Perfil Mestre
                </label>
                <input
                  id="brm-perfil-mestre"
                  type="text"
                  autoComplete="off"
                  placeholder="Z:EXEMPLO_MESTRE_01"
                  value={form.perfilMestre}
                  onChange={(e) => updateField('perfilMestre', e.target.value)}
                  className={`${inputClass('perfilMestre')} font-mono`}
                />
                {hasError('perfilMestre') && (
                  <p className="text-xs text-[#DA1E28] dark:text-rose-400 mt-1">
                    Informe o Perfil Mestre ou Perfil Derivado.
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="brm-perfil-derivado" className={labelClass}>
                  Perfil Derivado
                </label>
                <textarea
                  id="brm-perfil-derivado"
                  rows={2}
                  placeholder="Z:EXEMPLO_DERIVADO_01"
                  value={form.perfilDerivado}
                  onChange={(e) => updateField('perfilDerivado', e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0F172A] px-3 py-2 text-sm font-mono text-[#1E293B] dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#0F62FE] focus:outline-none focus:ring-2 focus:ring-[#0F62FE]/20"
                />
              </div>
            </div>
          </section>
        </div>

        {/* Right: Action Buttons & Console */}
        <div className="xl:col-span-6 space-y-5 xl:space-y-0 xl:flex xl:flex-col xl:gap-4 xl:min-h-0 xl:h-full xl:pb-1">
          <div className="shrink-0 bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#233046] rounded-lg p-3 space-y-2 shadow-[0_4px_14px_-2px_rgba(15,23,42,0.10),0_2px_6px_-1px_rgba(0,56,101,0.06)] dark:shadow-none">
            {totalCriticalCount > 0 && (
              <div className="flex items-center justify-end gap-2">
                <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                  {totalCriticalCount === 1
                    ? '1 item crítico sinalizado'
                    : `${totalCriticalCount} itens críticos sinalizados`}
                </span>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleGenerate('tecnico')}
                className="inline-flex items-center justify-center gap-1.5 h-10 px-4 text-xs font-semibold text-white bg-[#0F62FE] hover:bg-[#0043CE] rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileCode2 className="w-4 h-4" />
                <span>Gerar log técnico</span>
              </button>

              <button
                type="button"
                onClick={() => handleGenerate('cobranca')}
                className="inline-flex items-center justify-center gap-1.5 h-10 px-4 text-xs font-semibold text-[#003865] dark:text-slate-200 bg-white dark:bg-[#1C273A] border border-[#CBD5E1] dark:border-[#334155] hover:bg-slate-50 dark:hover:bg-[#233046] rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Mail className="w-4 h-4 text-[#0F62FE] dark:text-[#60A5FA]" />
                <span>Gerar e-mail cobrança</span>
              </button>
            </div>
          </div>

          <PlaceholderWarningBanner check={placeholderCheck} />

          <LogConsole
            title="Logs (BRM)"
            actionLabel={lastActionLabel}
            modeBadge={lastActionLabel}
            fillHeight
            value={output}
            onChange={setOutput}
            onCopy={handleCopyConsole}
            highlightPlaceholders
            signatureToIgnore={signature}
            downloadFileName={form.numeroChamado}
            emptyHint="Preencha os dados da função e clique em Gerar log técnico ou Gerar e-mail cobrança."
          />
        </div>
      </div>

      <ConfirmActionModal
        isOpen={confirmClear}
        title="Confirmar limpeza dos campos"
        description="Tem certeza que deseja limpar todos os campos preenchidos, o rascunho salvo e o log gerado no menu BRM?"
        confirmLabel="Sim, limpar tudo"
        variant="danger"
        icon="warning"
        onConfirm={handleClear}
        onCancel={() => setConfirmClear(false)}
      />

      <ConfirmActionModal
        isOpen={isLoadExampleConfirmOpen}
        title="Confirmar carregamento de exemplo"
        description="Tem certeza que deseja carregar os dados fictícios de exemplo? Os campos preenchidos atualmente no formulário BRM serão substituídos."
        confirmLabel="Sim, carregar exemplo"
        variant="primary"
        icon="example"
        onConfirm={handleLoadExample}
        onCancel={() => setIsLoadExampleConfirmOpen(false)}
      />
    </div>
  );
};
