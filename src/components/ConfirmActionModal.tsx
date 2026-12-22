import React, { useEffect } from 'react';
import { AlertTriangle, FileInput, Trash2, X } from 'lucide-react';

interface ConfirmActionModalProps {
  isOpen: boolean;
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  variant?: 'danger' | 'primary';
  icon?: 'warning' | 'trash' | 'example';
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmActionModal: React.FC<ConfirmActionModalProps> = ({
  isOpen,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancelar',
  variant = 'danger',
  icon = variant === 'danger' ? 'warning' : 'example',
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCancel();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onCancel]);

  if (!isOpen) return null;

  const isDanger = variant === 'danger';

  const renderIcon = (className: string) => {
    if (icon === 'trash') return <Trash2 className={className} aria-hidden="true" />;
    if (icon === 'example') return <FileInput className={className} aria-hidden="true" />;
    return <AlertTriangle className={className} aria-hidden="true" />;
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-action-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onCancel();
        }
      }}
    >
      <div className="w-full max-w-md bg-white dark:bg-[#161F30] border border-[#94A3B8] dark:border-[#334155] ring-1 ring-slate-900/10 dark:ring-white/10 rounded-xl shadow-[0_24px_48px_-12px_rgba(15,23,42,0.32)] dark:shadow-[0_24px_54px_-12px_rgba(0,0,0,0.78)] overflow-hidden">
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[#E0E4EC] dark:border-[#233046]">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${
                isDanger
                  ? 'bg-red-50 dark:bg-red-950/50 border-red-200 dark:border-red-900/60 text-[#DA1E28] dark:text-rose-400'
                  : 'bg-[#EFF5FF] dark:bg-[#17263E] border-[#BFDBFE] dark:border-[#27416B] text-[#0F62FE] dark:text-[#60A5FA]'
              }`}
            >
              {renderIcon('w-4 h-4')}
            </div>
            <h2
              id="confirm-action-modal-title"
              className="text-sm font-semibold text-[#003865] dark:text-slate-100"
            >
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Fechar confirmação"
            className="p-1 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 rounded transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-4">
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {description}
          </p>
        </div>

        <div className="flex items-center justify-end gap-2.5 px-5 py-3.5 bg-[#F8FAFC] dark:bg-[#111927] border-t border-[#E0E4EC] dark:border-[#233046]">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-xs font-semibold text-[#003865] dark:text-slate-200 bg-white dark:bg-[#1C273A] border border-[#CBD5E1] dark:border-[#334155] hover:bg-slate-50 dark:hover:bg-[#233046] rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isDanger
                ? 'bg-[#DA1E28] hover:bg-[#B81922]'
                : 'bg-[#0F62FE] hover:bg-[#0043CE]'
            }`}
          >
            {renderIcon('w-3.5 h-3.5')}
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
