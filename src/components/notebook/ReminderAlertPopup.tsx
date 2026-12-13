import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  BellRing,
  CalendarClock,
  Check,
  Clock,
  ExternalLink,
  Repeat,
  X,
} from 'lucide-react';
import type { NotebookReminder } from '../../types/notebook';

export interface ActiveReminderAlert {
  notebookId: string;
  notebookTitle: string;
  tabName?: string;
  pageTitle?: string;
  reminder: NotebookReminder;
}

interface ReminderAlertPopupProps {
  alerts: ActiveReminderAlert[];
  onComplete: (reminderId: string, notebookId: string) => void;
  onSnooze: (reminderId: string, minutes: number, notebookId: string) => void;
  onDismissOne: (reminderId: string) => void;
  onDismissAll: () => void;
  onOpenLinkedPage: (notebookId: string, tabId: string, pageId: string, reminderId: string) => void;
  onOpenRemindersDrawer: () => void;
}

const ALERT_DATE_FMT = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
});

export const ReminderAlertPopup: React.FC<ReminderAlertPopupProps> = ({
  alerts,
  onComplete,
  onSnooze,
  onDismissOne,
  onDismissAll,
  onOpenLinkedPage,
  onOpenRemindersDrawer,
}) => {
  useEffect(() => {
    if (alerts.length === 0) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onDismissAll();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [alerts.length, onDismissAll]);

  if (alerts.length === 0 || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="reminder-alert-popup-title"
      className="fixed inset-0 z-[10000] bg-slate-950/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onDismissAll();
        }
      }}
    >
      <div className="w-full max-w-md rounded-xl overflow-hidden bg-[#FFFFFF] dark:bg-[#161F30] text-[#1E293B] dark:text-[#F1F5F9] border border-[#94A3B8] dark:border-[#334155] ring-1 ring-slate-900/10 dark:ring-white/10 shadow-[0_24px_48px_-12px_rgba(15,23,42,0.32)] dark:shadow-[0_24px_54px_-12px_rgba(0,0,0,0.78)] page-transition-enter">
        {/* Header */}
        <div className="px-4 py-3 bg-[#F1F5F9] dark:bg-[#111927] border-b border-[#CBD5E1] dark:border-[#233046] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#0F62FE]/12 dark:bg-[#0F62FE]/20 text-[#0F62FE] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
              <BellRing className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="reminder-alert-popup-title"
                className="text-sm font-semibold text-[#003865] dark:text-[#F1F5F9] truncate"
              >
                {alerts.length === 1
                  ? 'Lembrete agendado'
                  : `Lembretes agendados (${alerts.length})`}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Horário programado atingido
              </p>
            </div>
          </div>

          <button
            type="button"
            data-list-row-btn="true"
            onClick={onDismissAll}
            aria-label="Fechar alerta de lembrete"
            className="p-1.5 rounded-md text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#1E2E4A] transition-colors !opacity-100 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="max-h-[60vh] overflow-y-auto divide-y divide-[#E0E4EC] dark:divide-[#233046]">
          {alerts.map(({ notebookId, notebookTitle, tabName, pageTitle, reminder }) => {
            const dueDate = new Date(reminder.dueAt);
            const formattedDue = Number.isNaN(dueDate.getTime())
              ? reminder.dueAt
              : ALERT_DATE_FMT.format(dueDate);

            const priorityLabel =
              reminder.priority === 'alta'
                ? 'Alta'
                : reminder.priority === 'media'
                  ? 'Média'
                  : 'Baixa';

            const priorityClass =
              reminder.priority === 'alta'
                ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:ring-1 dark:ring-inset dark:ring-rose-400/35'
                : reminder.priority === 'media'
                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:ring-1 dark:ring-inset dark:ring-amber-400/35'
                  : 'bg-slate-100 text-slate-600 dark:ring-1 dark:ring-inset dark:ring-slate-500/40';

            return (
              <div key={reminder.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2.5">
                  <div className="space-y-1 min-w-0">
                    <p className="text-sm font-semibold text-[#1E293B] dark:text-[#F8FAFC] leading-snug break-words">
                      {reminder.title}
                    </p>
                    {reminder.notes && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed break-words">
                        {reminder.notes}
                      </p>
                    )}
                  </div>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${priorityClass}`}
                  >
                    {priorityLabel}
                  </span>
                </div>

                {/* Metadata row */}
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  <span className="inline-flex items-center gap-1 font-medium text-[#003865] dark:text-[#7CC4FF]">
                    <CalendarClock className="w-3.5 h-3.5" />
                    <span>{formattedDue}</span>
                  </span>

                  {reminder.repeat !== 'none' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 text-[#0F62FE] dark:text-[#60A5FA]">
                        <Repeat className="w-3 h-3" />
                        <span>{reminder.repeat === 'daily' ? 'Diário' : 'Semanal'}</span>
                      </span>
                    </>
                  )}

                  {reminder.tabId && reminder.pageId && tabName && pageTitle ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        data-list-row-btn="true"
                        onClick={() =>
                          onOpenLinkedPage(
                            notebookId,
                            reminder.tabId!,
                            reminder.pageId!,
                            reminder.id
                          )
                        }
                        className="inline-flex items-center gap-1 text-[#0F62FE] dark:text-[#60A5FA] hover:underline truncate max-w-[210px] !opacity-100 cursor-pointer"
                      >
                        <ExternalLink className="w-3 h-3 shrink-0" />
                        <span className="truncate">
                          {tabName} / {pageTitle}
                        </span>
                      </button>
                    </>
                  ) : (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="truncate max-w-[180px]">{notebookTitle}</span>
                    </>
                  )}
                </div>

                {/* Action buttons */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 mr-0.5">
                      Adiar:
                    </span>
                    {[
                      { label: '+5m', minutes: 5 },
                      { label: '+15m', minutes: 15 },
                      { label: '+1h', minutes: 60 },
                    ].map((opt) => (
                      <button
                        key={opt.minutes}
                        type="button"
                        data-list-row-btn="true"
                        onClick={() => onSnooze(reminder.id, opt.minutes, notebookId)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#1E2E4A] hover:bg-[#EFF5FF] dark:hover:bg-[#273B5E] border border-[#CBD5E1] dark:border-[#334155] rounded-md transition-colors !opacity-100 cursor-pointer tabular-nums"
                      >
                        <Clock className="w-3 h-3 text-slate-500 dark:text-slate-400" />
                        <span>{opt.label}</span>
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {alerts.length > 1 && (
                      <button
                        type="button"
                        data-list-row-btn="true"
                        onClick={() => onDismissOne(reminder.id)}
                        className="px-2.5 py-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1E2E4A] rounded-md transition-colors !opacity-100 cursor-pointer"
                      >
                        Dispensar
                      </button>
                    )}
                    <button
                      type="button"
                      data-list-row-btn="true"
                      onClick={() => onComplete(reminder.id, notebookId)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md transition-colors !opacity-100 cursor-pointer whitespace-nowrap"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Concluir</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 bg-[#F1F5F9] dark:bg-[#111927] border-t border-[#CBD5E1] dark:border-[#233046] flex items-center justify-between gap-2">
          <button
            type="button"
            data-list-row-btn="true"
            onClick={() => {
              onDismissAll();
              onOpenRemindersDrawer();
            }}
            className="text-xs font-medium text-[#0F62FE] dark:text-[#60A5FA] hover:underline !opacity-100 cursor-pointer"
          >
            Abrir Agenda de Lembretes
          </button>

          <button
            type="button"
            data-list-row-btn="true"
            onClick={onDismissAll}
            className="px-3 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 bg-[#FFFFFF] dark:bg-[#1E293B] border border-[#CBD5E1] dark:border-[#334155] hover:bg-slate-100 dark:hover:bg-[#273549] rounded-md transition-colors !opacity-100 cursor-pointer"
          >
            {alerts.length > 1 ? 'Dispensar todos' : 'Fechar'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
