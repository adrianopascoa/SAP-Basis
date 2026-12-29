import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'warning' | 'error' | 'info';
  title: string;
  description?: string;
  action?: ToastAction;
}

type ToastListener = (toast: ToastMessage | null) => void;
const toastListeners = new Set<ToastListener>();

export function publishToast(
  type: ToastMessage['type'],
  title: string,
  description?: string,
  action?: ToastAction
): void {
  const nextToast: ToastMessage = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type,
    title,
    description,
    action,
  };
  toastListeners.forEach((listener) => listener(nextToast));
}

export const ToastHost: React.FC = () => {
  const [toast, setToast] = useState<ToastMessage | null>(null);

  useEffect(() => {
    toastListeners.add(setToast);
    return () => {
      toastListeners.delete(setToast);
    };
  }, []);

  return <Toast toast={toast} onDismiss={() => setToast(null)} />;
};

interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export const Toast: React.FC<ToastProps> = ({ toast, onDismiss }) => {
  useEffect(() => {
    if (!toast) return;
    const duration = toast.action ? 5500 : 2600;
    const timer = window.setTimeout(onDismiss, duration);
    return () => window.clearTimeout(timer);
  }, [toast, onDismiss]);

  if (!toast) return null;

  const icon =
    toast.type === 'success' ? (
      <CheckCircle2 className="w-4 h-4 text-[#198038] dark:text-emerald-400 shrink-0 mt-0.5" />
    ) : toast.type === 'error' ? (
      <AlertCircle className="w-4 h-4 text-[#DA1E28] dark:text-rose-400 shrink-0 mt-0.5" />
    ) : toast.type === 'warning' ? (
      <AlertCircle className="w-4 h-4 text-[#B28600] dark:text-amber-400 shrink-0 mt-0.5" />
    ) : (
      <Info className="w-4 h-4 text-[#0043CE] dark:text-[#60A5FA] shrink-0 mt-0.5" />
    );

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-20 right-6 z-[95] w-[360px] max-w-[calc(100vw-2rem)] bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#334155] rounded-xl shadow-surface-menu p-3.5 flex items-start gap-3"
    >
      {icon}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-[#1E293B] dark:text-slate-100">{toast.title}</p>
        {toast.description && (
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
            {toast.description}
          </p>
        )}
        {toast.action && (
          <button
            type="button"
            onClick={() => {
              toast.action?.onClick();
              onDismiss();
            }}
            className="mt-2 inline-flex items-center px-2.5 py-1 text-xs font-semibold text-[#0F62FE] dark:text-[#7CC4FF] bg-[#EFF5FF] dark:bg-[#17263E] hover:bg-[#DCE9FF] dark:hover:bg-[#1E2E4A] border border-transparent dark:border-[#27416B] rounded-lg transition-colors cursor-pointer"
          >
            {toast.action.label}
          </button>
        )}
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Fechar notificação"
        className="p-1 text-slate-400 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#1E2E4A] rounded-lg transition-colors cursor-pointer"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};
