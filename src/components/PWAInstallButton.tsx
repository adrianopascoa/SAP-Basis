import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export type PWAInstallGuideMode = 'ios' | 'browser';

interface PWAInstallGuideModalProps {
  isOpen: boolean;
  mode?: PWAInstallGuideMode;
  onClose: () => void;
}

export const PWAInstallGuideModal: React.FC<PWAInstallGuideModalProps> = ({
  isOpen,
  mode = 'browser',
  onClose,
}) => {
  if (!isOpen) return null;

  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-install-guide-title"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-4"
    >
      <div className="w-full max-w-sm rounded-xl bg-[#FFFFFF] dark:bg-[#161F30] border border-[#94A3B8] dark:border-[#334155] ring-1 ring-slate-900/10 dark:ring-white/10 p-6 shadow-[0_24px_48px_-12px_rgba(15,23,42,0.32)] dark:shadow-[0_24px_54px_-12px_rgba(0,0,0,0.78)]">
        <div className="flex items-start justify-between gap-3">
          <h3
            id="pwa-install-guide-title"
            className="text-base font-semibold text-[#003865] dark:text-[#F1F5F9]"
          >
            {mode === 'ios' ? 'Instalar no iPhone / iPad' : 'Instalar Aplicativo'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar instruções"
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {mode === 'ios' ? (
          <ol className="mt-3 space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed list-decimal list-inside">
            <li>
              Toque no botão <strong>Compartilhar</strong> na barra do Safari.
            </li>
            <li>
              Role as opções e toque em <strong>Adicionar à Tela de Início</strong>.
            </li>
          </ol>
        ) : (
          <ol className="mt-3 space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed list-decimal list-inside">
            {isInIframe && (
              <li>
                Abra o aplicativo diretamente em uma aba do navegador (fora da pré-visualização).
              </li>
            )}
            <li>
              No Chrome ou Edge, clique no ícone <strong>Instalar</strong> no canto direito da barra
              de endereços.
            </li>
            <li>
              Ou acesse o menu do navegador (<strong>⋮</strong>) e escolha{' '}
              <strong>Instalar aplicativo</strong>.
            </li>
          </ol>
        )}

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full rounded bg-[#003865] hover:bg-[#0F62FE] py-2 text-xs font-semibold text-white transition-colors cursor-pointer"
        >
          Entendi
        </button>
      </div>
    </div>
  );
};

interface PWAInstallButtonProps {
  variant?: 'header' | 'menuItem';
  onAction?: () => void;
  onOpenInstallGuide?: (mode: PWAInstallGuideMode) => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
  onAction,
  onOpenInstallGuide,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [guideMode, setGuideMode] = useState<PWAInstallGuideMode | null>(null);

  if (isInstalled) {
    return null;
  }

  // In header mode, keep showing only when natively installable or on iOS;
  // inside the account dropdown menu, always show the option so users can install or view steps.
  if (variant === 'header' && !isInstallable && !isIOS) {
    return null;
  }

  const buttonClassName =
    variant === 'menuItem'
      ? 'w-full text-left px-3.5 py-2 text-xs font-medium text-[#1E293B] dark:text-slate-100 hover:bg-[#EFF5FF] hover:text-[#003865] dark:hover:bg-[#1C2A42] dark:hover:text-[#60A5FA] inline-flex items-center gap-2.5 transition-colors cursor-pointer !opacity-100'
      : 'inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#003865] bg-[#EFF5FF] hover:bg-[#DCE9FF] border border-[#BFDBFE] rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer';

  const iconClassName =
    variant === 'menuItem'
      ? 'w-3.5 h-3.5 text-[#0F62FE] dark:text-[#60A5FA] shrink-0'
      : 'w-3.5 h-3.5 text-[#0F62FE] dark:text-[#60A5FA]';

  const handleClick = () => {
    if (isInstallable) {
      onAction?.();
      void install();
      return;
    }

    const mode: PWAInstallGuideMode = isIOS ? 'ios' : 'browser';
    if (onOpenInstallGuide) {
      onOpenInstallGuide(mode);
    } else {
      onAction?.();
      setGuideMode(mode);
    }
  };

  return (
    <>
      <button
        type="button"
        role={variant === 'menuItem' ? 'menuitem' : undefined}
        data-list-row-btn={variant === 'menuItem' ? 'true' : undefined}
        onClick={handleClick}
        className={buttonClassName}
        title="Instalar aplicativo para uso offline"
      >
        {isIOS ? (
          <Share className={iconClassName} aria-hidden="true" />
        ) : (
          <Download className={iconClassName} aria-hidden="true" />
        )}
        <span>Instalar App</span>
      </button>

      {!onOpenInstallGuide && (
        <PWAInstallGuideModal
          isOpen={guideMode !== null}
          mode={guideMode || 'browser'}
          onClose={() => setGuideMode(null)}
        />
      )}
    </>
  );
};
