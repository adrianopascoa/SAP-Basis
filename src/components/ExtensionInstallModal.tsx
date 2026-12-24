import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Sparkles,
  X,
} from 'lucide-react';
import { copyTextToClipboard } from '../utils/clipboard';
import { buildServiceNowBookmarkletCode } from '../utils/servicenowBookmarklet';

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
  const bookmarkletAnchorRef = useRef<HTMLAnchorElement>(null);

  const currentOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3001';

  const bookmarkletCode = useMemo(
    () => buildServiceNowBookmarkletCode(currentOrigin),
    [currentOrigin]
  );

  // Set javascript: href imperatively to avoid React warning while preserving native bookmark drag-and-drop
  useEffect(() => {
    if (isOpen && bookmarkletAnchorRef.current) {
      bookmarkletAnchorRef.current.setAttribute('href', bookmarkletCode);
    }
  }, [isOpen, bookmarkletCode]);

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

  const handleCopy = async (key: string, value: string, label: string) => {
    await copyTextToClipboard(value);
    setCopiedKey(key);
    onNotify?.('success', 'Copiado', `${label} copiado para a área de transferência.`);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1800);
  };

  const handleDownloadExtension = () => {
    triggerExtensionZipDownload();
    onNotify?.('info', 'Download iniciado', `Baixando ${EXTENSION_FILE_NAME}...`);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Ativar Basis Capture"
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
            <div className="w-9 h-9 rounded-lg bg-white dark:bg-[#17253B] border border-[#BFDBFE] dark:border-[#263B5C] flex items-center justify-center shrink-0 p-1">
              <img
                src="/basis-logo.png"
                alt="BASIS"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-[#003865] dark:text-[#F1F5F9] truncate">
                Basis Capture (ServiceNow → ARM / BRM)
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Funciona sem Modo do Desenvolvedor e sem instalar extensão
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
          {/* Draggable Bookmarklet Box */}
          <div className="rounded-xl border border-[#BFDBFE] dark:border-[#263B5C] bg-[#EFF5FF] dark:bg-[#16253E] p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="space-y-1 text-center sm:text-left">
              <p className="font-bold text-[#003865] dark:text-[#F1F5F9]">
                Arraste este botão para a barra de favoritos:
              </p>
              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                (Ative a barra de favoritos com <code>Ctrl+Shift+B</code> se ela estiver oculta.)
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <a
                ref={bookmarkletAnchorRef}
                draggable
                onClick={(e) => {
                  e.preventDefault();
                  onNotify?.(
                    'info',
                    'Arraste para os favoritos',
                    'Arraste este botão até a barra de favoritos do navegador (ou clique em Copiar código).'
                  );
                }}
                title="Arraste para a barra de favoritos do Chrome/Edge"
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold text-white bg-[#003865] hover:bg-[#0F62FE] border border-[#0F62FE] shadow-md cursor-grab active:cursor-grabbing select-none whitespace-nowrap transition-colors"
              >
                <img
                  src="/basis-logo.png"
                  alt=""
                  className="w-4 h-4 object-contain rounded-xs bg-white p-[1px] shrink-0"
                />
                <span>Basis Capture</span>
              </a>

              <button
                type="button"
                onClick={() =>
                  void handleCopy('bm', bookmarkletCode, 'Código do favorito Basis Capture')
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-[11px] font-semibold bg-white dark:bg-[#111927] text-[#003865] dark:text-[#7CC4FF] border border-[#CBD5E1] dark:border-[#2B3B54] hover:border-[#0F62FE] transition-colors cursor-pointer whitespace-nowrap"
              >
                {copiedKey === 'bm' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copiar código</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Step-by-step instructions */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wide text-[#003865] dark:text-[#7CC4FF]">
              Como usar no dia a dia
            </h3>

            <ol className="space-y-2">
              <li className="flex items-start gap-3 rounded-lg border border-[#E0E4EC] dark:border-[#233046] bg-[#F8FAFC] dark:bg-[#0D1420] p-3">
                <span className="w-5 h-5 rounded-full bg-[#0F62FE] text-white text-[11px] font-bold inline-flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <div>
                  <p className="font-semibold text-[#1E293B] dark:text-slate-100">
                    Adicione o favorito <strong>Basis Capture</strong> à barra do navegador
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Arraste o botão azul acima para a barra de favoritos. Se preferir criar
                    manualmente: clique com o botão direito na barra → <strong>Adicionar página</strong>{' '}
                    → nomeie como <code>Basis Capture</code> → clique em <strong>Copiar código</strong>{' '}
                    e cole no campo <strong>URL</strong>.
                  </p>
                </div>
              </li>

              <li className="flex items-start gap-3 rounded-lg border border-[#E0E4EC] dark:border-[#233046] bg-[#F8FAFC] dark:bg-[#0D1420] p-3">
                <span className="w-5 h-5 rounded-full bg-[#0F62FE] text-white text-[11px] font-bold inline-flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <div>
                  <p className="font-semibold text-[#1E293B] dark:text-slate-100">
                    Abra o chamado no ServiceNow e clique em <strong>Basis Capture</strong>
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Um painel flutuante com a logo oficial do <strong>BASIS</strong> aparecerá no
                    canto inferior direito já com a captura ativa. Ao selecionar qualquer texto na
                    página (ou dentro de pop-ups), escolha o campo da ARM ou BRM para salvar.
                  </p>
                </div>
              </li>

              <li className="flex items-start gap-3 rounded-lg border border-[#E0E4EC] dark:border-[#233046] bg-[#F8FAFC] dark:bg-[#0D1420] p-3">
                <span className="w-5 h-5 rounded-full bg-[#0F62FE] text-white text-[11px] font-bold inline-flex items-center justify-center shrink-0 mt-0.5">
                  3
                </span>
                <div>
                  <p className="font-semibold text-[#1E293B] dark:text-slate-100">
                    Envie para a ARM ou BRM e use o histórico quando precisar
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Clique em <strong>Enviar (ARM / BRM)</strong>, escolha o destino (ARM ou BRM) e
                    o tipo. Se usar o <strong>BASIS no modo PWA</strong>, marque{' '}
                    <strong>Copiar para PWA (não abre aba)</strong>, volte ao app e clique em{' '}
                    <strong>Colar do ServiceNow</strong>.
                  </p>
                </div>
              </li>
            </ol>
          </div>

          {/* Popup permission warning */}
          <div className="rounded-lg border border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/40 p-3 flex items-start gap-2.5 text-[11.5px] text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold">
                Importante: libere os pop-ups no navegador se não abrir
              </p>
              <p className="text-[11px] text-amber-800/90 dark:text-amber-200/85">
                Se ao clicar em <strong>Enviar para ARM</strong> ou selecionar um texto o pop-up for
                bloqueado, clique no ícone de bloqueio/configurações na barra de endereço do
                ServiceNow e altere <strong>Pop-ups e redirecionamentos</strong> para{' '}
                <strong>Permitir</strong>. Depois atualize a aba (<code>F5</code>) e clique no
                favorito novamente.
              </p>
            </div>
          </div>

          {/* Optional ZIP fallback */}
          <div className="rounded-lg border border-[#E0E4EC] dark:border-[#233046] bg-[#F8FAFC] dark:bg-[#0D1420] p-3 flex flex-wrap items-center justify-between gap-2.5 text-[11px] text-slate-500 dark:text-slate-400">
            <div className="flex items-start gap-2 min-w-0 flex-1">
              <Sparkles className="w-4 h-4 text-[#0F62FE] dark:text-[#60A5FA] shrink-0 mt-0.5" />
              <span>
                Em computadores <strong>sem bloqueio</strong> do Modo do Desenvolvedor, você também
                pode baixar a versão de extensão (<code>.zip</code>).
              </span>
            </div>
            <button
              type="button"
              onClick={handleDownloadExtension}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-white dark:bg-[#172235] text-[#003865] dark:text-[#7CC4FF] border border-[#CBD5E1] dark:border-[#2B3B54] hover:border-[#0F62FE] transition-colors cursor-pointer shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Baixar .zip</span>
            </button>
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
