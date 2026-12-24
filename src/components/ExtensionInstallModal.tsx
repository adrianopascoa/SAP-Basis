import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FolderOpen,
  Puzzle,
  Sparkles,
  X,
} from 'lucide-react';
import { copyTextToClipboard } from '../utils/clipboard';

interface ExtensionInstallModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNotify?: (
    type: 'success' | 'warning' | 'error' | 'info',
    title: string,
    description?: string
  ) => void;
}

const EXTENSION_DOWNLOAD_URL = '/downloads/sap-basis-arm-capture.zip';
const EXTENSION_FILE_NAME = 'sap-basis-arm-capture.zip';

export function triggerExtensionZipDownload(): void {
  const anchor = document.createElement('a');
  anchor.href = EXTENSION_DOWNLOAD_URL;
  anchor.download = EXTENSION_FILE_NAME;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}

export const ExtensionInstallModal: React.FC<ExtensionInstallModalProps> = ({
  isOpen,
  onClose,
  onNotify,
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';

  const handleCopy = async (key: string, value: string, label: string) => {
    await copyTextToClipboard(value);
    setCopiedKey(key);
    onNotify?.('success', 'Copiado', `${label} copiado para a área de transferência.`);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1800);
  };

  const handleDownloadAgain = () => {
    triggerExtensionZipDownload();
    onNotify?.('info', 'Download iniciado', `Baixando ${EXTENSION_FILE_NAME}...`);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Instalar Extensão ServiceNow para ARM"
      onClick={onClose}
      className="fixed inset-0 z-[85] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[90vh] flex flex-col rounded-xl border border-[#CBD5E1] dark:border-[#233046] bg-white dark:bg-[#111927] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-5 py-4 border-b border-[#E0E4EC] dark:border-[#233046] bg-[#F8FAFC] dark:bg-[#0D1420]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#EFF5FF] dark:bg-[#17253B] border border-[#BFDBFE] dark:border-[#263B5C] flex items-center justify-center shrink-0">
              <Puzzle className="w-4.5 h-4.5 text-[#0F62FE] dark:text-[#60A5FA]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-[#003865] dark:text-[#F1F5F9] truncate">
                Extensão ServiceNow → ARM
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Captura de textos no ServiceNow com preenchimento automático na ARM
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-[#1C273A] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs text-slate-600 dark:text-slate-300">
          {/* Download started confirmation */}
          <div className="rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/40 p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <CheckCircle2 className="w-4.5 h-4.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="font-semibold text-emerald-900 dark:text-emerald-200">
                  Download da extensão iniciado ({EXTENSION_FILE_NAME})
                </p>
                <p className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80 mt-0.5">
                  Siga os passos abaixo para ativar no Google Chrome ou Microsoft Edge.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleDownloadAgain}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-white dark:bg-[#111927] text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/40 transition-colors cursor-pointer shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Baixar novamente</span>
            </button>
          </div>

          {/* Step-by-step instructions */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wide text-[#003865] dark:text-[#7CC4FF]">
              Passo a passo para ativar no navegador
            </h3>

            <ol className="space-y-2.5">
              <li className="flex items-start gap-3 rounded-lg border border-[#E0E4EC] dark:border-[#233046] bg-[#F8FAFC] dark:bg-[#0D1420] p-3">
                <span className="w-5 h-5 rounded-full bg-[#0F62FE] text-white text-[11px] font-bold inline-flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <div className="space-y-1">
                  <p className="font-semibold text-[#1E293B] dark:text-slate-100">
                    Extraia o arquivo ZIP em uma pasta fixa
                  </p>
                  <p className="text-[11.5px] text-slate-500 dark:text-slate-400">
                    Clique com o botão direito em <code>{EXTENSION_FILE_NAME}</code> →{' '}
                    <strong>Extrair tudo</strong> e salve em uma pasta permanente (ex.:{' '}
                    <code>Documentos\SAP-Basis-Extensao</code>). Não apague essa pasta depois.
                  </p>
                </div>
              </li>

              <li className="flex items-start gap-3 rounded-lg border border-[#E0E4EC] dark:border-[#233046] bg-[#F8FAFC] dark:bg-[#0D1420] p-3">
                <span className="w-5 h-5 rounded-full bg-[#0F62FE] text-white text-[11px] font-bold inline-flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <div className="space-y-2 flex-1 min-w-0">
                  <p className="font-semibold text-[#1E293B] dark:text-slate-100">
                    Abra a página de extensões do navegador
                  </p>
                  <p className="text-[11.5px] text-slate-500 dark:text-slate-400">
                    Copie e cole na barra de endereço do seu navegador:
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { key: 'chrome', label: 'Chrome', url: 'chrome://extensions' },
                      { key: 'edge', label: 'Edge', url: 'edge://extensions' },
                    ].map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => void handleCopy(item.key, item.url, item.url)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-mono font-semibold bg-white dark:bg-[#172235] border border-[#CBD5E1] dark:border-[#2B3B54] text-[#003865] dark:text-[#7CC4FF] hover:border-[#0F62FE] transition-colors cursor-pointer"
                      >
                        <span>
                          {item.label}: {item.url}
                        </span>
                        {copiedKey === item.key ? (
                          <Check className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <Copy className="w-3 h-3 opacity-70" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              </li>

              <li className="flex items-start gap-3 rounded-lg border border-[#E0E4EC] dark:border-[#233046] bg-[#F8FAFC] dark:bg-[#0D1420] p-3">
                <span className="w-5 h-5 rounded-full bg-[#0F62FE] text-white text-[11px] font-bold inline-flex items-center justify-center shrink-0 mt-0.5">
                  3
                </span>
                <div className="space-y-1">
                  <p className="font-semibold text-[#1E293B] dark:text-slate-100">
                    Ative o Modo do desenvolvedor e carregue a pasta
                  </p>
                  <p className="text-[11.5px] text-slate-500 dark:text-slate-400">
                    Ative a chave <strong>Modo do desenvolvedor</strong>, clique em{' '}
                    <strong className="inline-flex items-center gap-1">
                      <FolderOpen className="w-3 h-3 inline" />
                      Carregar sem compactação
                    </strong>{' '}
                    (ou <em>Load unpacked</em>) e selecione a pasta extraída no passo 1.
                  </p>
                </div>
              </li>

              <li className="flex items-start gap-3 rounded-lg border border-[#E0E4EC] dark:border-[#233046] bg-[#F8FAFC] dark:bg-[#0D1420] p-3">
                <span className="w-5 h-5 rounded-full bg-[#0F62FE] text-white text-[11px] font-bold inline-flex items-center justify-center shrink-0 mt-0.5">
                  4
                </span>
                <div className="space-y-1.5 flex-1 min-w-0">
                  <p className="font-semibold text-[#1E293B] dark:text-slate-100">
                    Fixe a extensão e comece a capturar no ServiceNow
                  </p>
                  <p className="text-[11.5px] text-slate-500 dark:text-slate-400">
                    Clique no ícone da extensão → ative <strong>Captura no ServiceNow</strong> →
                    selecione qualquer texto do chamado para escolher o campo da ARM → ao terminar,
                    clique em <strong>Enviar para ARM</strong> e escolha o tipo de solicitação.
                  </p>
                  {currentOrigin && (
                    <div className="pt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                      <span>URL deste app (opcional nas configurações ⚙ da extensão):</span>
                      <button
                        type="button"
                        onClick={() => void handleCopy('origin', currentOrigin, 'URL do BASIS')}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white dark:bg-[#172235] border border-[#CBD5E1] dark:border-[#2B3B54] font-mono text-[10.5px] text-[#003865] dark:text-[#7CC4FF] hover:border-[#0F62FE] cursor-pointer"
                      >
                        <span>{currentOrigin}</span>
                        {copiedKey === 'origin' ? (
                          <Check className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <Copy className="w-3 h-3 opacity-70" />
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </li>
            </ol>
          </div>

          {/* Popup permission warning */}
          <div className="rounded-lg border border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/40 p-3 flex items-start gap-2.5 text-[11.5px] text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold">
                Importante: libere os pop-ups no navegador se o menu não aparecer
              </p>
              <p className="text-[11px] text-amber-800/90 dark:text-amber-200/85">
                Se ao selecionar um texto no ServiceNow o pop-up não abrir, clique no ícone de
                bloqueio/configurações na barra de endereço do navegador (ou nas configurações do
                site) e altere <strong>Pop-ups e redirecionamentos</strong> para{' '}
                <strong>Permitir</strong>. Depois, atualize a aba do ServiceNow (<code>F5</code>).
              </p>
            </div>
          </div>

          {/* Quick tip */}
          <div className="rounded-lg border border-[#BFDBFE] dark:border-[#263B5C] bg-[#EFF5FF] dark:bg-[#16253E] p-3 flex items-start gap-2.5 text-[11.5px] text-[#003865] dark:text-[#BFDBFE]">
            <Sparkles className="w-4 h-4 text-[#0F62FE] dark:text-[#60A5FA] shrink-0 mt-0.5" />
            <p>
              <strong>Dica:</strong> se você já estiver com uma aba do <strong>BASIS</strong>{' '}
              aberta, a extensão encontra essa aba automaticamente e preenche a ARM sem abrir
              janelas duplicadas.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="shrink-0 flex items-center justify-end gap-2 px-5 py-3 border-t border-[#E0E4EC] dark:border-[#233046] bg-[#F8FAFC] dark:bg-[#0D1420]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[#0F62FE] hover:bg-[#0043CE] transition-colors cursor-pointer"
          >
            Entendi
          </button>
        </div>
      </div>
    </div>
  );
};
