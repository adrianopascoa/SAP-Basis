import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  CheckCircle2,
  Clock,
  ExternalLink,
  Plus,
  X,
} from 'lucide-react';
import type { NotebookReminder, ReminderPriority, ReminderRepeat } from '../../types/notebook';
import {
  computeNextReminderDueAt,
  generateNotebookId,
  loadNotebookWorkspaceForUser,
  saveNotebookWorkspaceForUser,
} from '../../utils/notebookStorage';
import { saveNotebookWorkspaceToCloud } from '../../utils/notebookCloudSync';
import { DateTimePickerInput } from './DateTimePickerInput';
import {
  dispatchReminderMutation,
  emitReminderDismissed,
  emitRemindersSnapshot,
  subscribeRemindersSnapshot,
  type ReminderNavigationRequest,
  type ReminderSnapshotNotebook,
} from './GlobalReminderWatcher';

interface HeaderRemindersMenuProps {
  userKey: string;
  userId?: string;
  userEmail?: string;
  onNotify: (
    type: 'success' | 'warning' | 'error' | 'info',
    title: string,
    description?: string
  ) => void;
  onNavigateToHubTarget: (request: ReminderNavigationRequest) => void;
}

interface FlatPendingReminder {
  notebookId: string;
  notebookTitle: string;
  tabName?: string;
  pageTitle?: string;
  reminder: NotebookReminder;
}

function toLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

function formatDueDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const HeaderRemindersMenu: React.FC<HeaderRemindersMenuProps> = ({
  userKey,
  userId,
  userEmail,
  onNotify,
  onNavigateToHubTarget,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [showQuickCreate, setShowQuickCreate] = useState(false);
  const [notebooks, setNotebooks] = useState<ReminderSnapshotNotebook[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [dueAtLocal, setDueAtLocal] = useState(() => {
    const d = new Date(Date.now() + 60 * 60 * 1000);
    d.setMinutes(0, 0, 0);
    return toLocalDateTimeInput(d);
  });
  const [priority, setPriority] = useState<ReminderPriority>('media');
  const [repeat, setRepeat] = useState<ReminderRepeat>('none');

  const menuRef = useRef<HTMLDivElement>(null);

  const loadFromStorage = useCallback(async () => {
    try {
      const ws = await loadNotebookWorkspaceForUser(userKey);
      setNotebooks(
        ws.notebooks.map((nb) => ({
          id: nb.id,
          title: nb.title,
          reminders: nb.reminders,
          tabs: nb.tabs.map((t) => ({
            id: t.id,
            name: t.name,
            pages: t.pages.map((p) => ({ id: p.id, title: p.title })),
          })),
        }))
      );
    } catch {
      // Ignore read errors
    }
  }, [userKey]);

  useEffect(() => {
    void loadFromStorage();
    return subscribeRemindersSnapshot(userKey, (next) => {
      setNotebooks(next);
    });
  }, [userKey, loadFromStorage]);

  // Refresh overdue calculation every 15s and when opening dropdown
  useEffect(() => {
    if (isOpen) {
      setNowMs(Date.now());
      void loadFromStorage();
    }
    const timer = window.setInterval(() => setNowMs(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, [isOpen, loadFromStorage]);

  useEffect(() => {
    if (!isOpen) return;
    const handleMouseDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('[data-datetime-popover="true"]')) return;
      if (menuRef.current && !menuRef.current.contains(target as Node)) {
        setIsOpen(false);
        setShowQuickCreate(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
        setShowQuickCreate(false);
      }
    };
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const pendingItems = useMemo<FlatPendingReminder[]>(() => {
    const items: FlatPendingReminder[] = [];
    for (const nb of notebooks) {
      for (const rem of nb.reminders) {
        if (rem.completed) continue;
        const tab = rem.tabId ? nb.tabs.find((t) => t.id === rem.tabId) : undefined;
        const page =
          tab && rem.pageId ? tab.pages.find((p) => p.id === rem.pageId) : undefined;
        items.push({
          notebookId: nb.id,
          notebookTitle: nb.title,
          tabName: tab?.name,
          pageTitle: page?.title || (page ? 'Página sem título' : undefined),
          reminder: rem,
        });
      }
    }
    return items.sort(
      (a, b) => new Date(a.reminder.dueAt).getTime() - new Date(b.reminder.dueAt).getTime()
    );
  }, [notebooks]);

  const overdueCount = useMemo(
    () => pendingItems.filter((item) => new Date(item.reminder.dueAt).getTime() <= nowMs).length,
    [pendingItems, nowMs]
  );

  const persistDirectly = useCallback(
    async (
      mutator: (
        ws: Awaited<ReturnType<typeof loadNotebookWorkspaceForUser>>,
        nowIso: string
      ) => Awaited<ReturnType<typeof loadNotebookWorkspaceForUser>>
    ) => {
      try {
        const ws = await loadNotebookWorkspaceForUser(userKey);
        const nowIso = new Date().toISOString();
        const nextWs = mutator(ws, nowIso);
        await saveNotebookWorkspaceForUser(userKey, nextWs);
        emitRemindersSnapshot(userKey, nextWs.notebooks);
        if (userId) {
          void saveNotebookWorkspaceToCloud(userKey, nextWs, userId, userEmail).catch(() => {});
        }
      } catch {
        // Ignore persistence errors
      }
    },
    [userKey, userId, userEmail]
  );

  const handleComplete = useCallback(
    (reminderId: string, notebookId: string) => {
      emitReminderDismissed(reminderId);
      const handled = dispatchReminderMutation({
        type: 'complete',
        reminderId,
        notebookId,
        handled: false,
      });
      if (!handled) {
        void persistDirectly((ws, nowIso) => ({
          ...ws,
          notebooks: ws.notebooks.map((nb) => {
            if (nb.id !== notebookId) return nb;
            const target = nb.reminders.find((r) => r.id === reminderId);
            const nextReminders = nb.reminders.map((r) =>
              r.id === reminderId ? { ...r, completed: true, completedAt: nowIso } : r
            );
            if (target && target.repeat !== 'none') {
              const nextDue = computeNextReminderDueAt(target.dueAt, target.repeat);
              if (nextDue) {
                nextReminders.push({
                  ...target,
                  id: generateNotebookId('rem'),
                  dueAt: nextDue,
                  completed: false,
                  completedAt: undefined,
                  firedAt: undefined,
                  createdAt: nowIso,
                });
              }
            }
            return { ...nb, reminders: nextReminders, updatedAt: nowIso };
          }),
          updatedAt: nowIso,
        }));
      }
      onNotify('success', 'Lembrete concluído');
    },
    [persistDirectly, onNotify]
  );

  const handleSnooze = useCallback(
    (reminderId: string, minutes: number, notebookId: string) => {
      emitReminderDismissed(reminderId, { clearFired: true });
      const handled = dispatchReminderMutation({
        type: 'snooze',
        reminderId,
        minutes,
        notebookId,
        handled: false,
      });
      if (!handled) {
        void persistDirectly((ws, nowIso) => ({
          ...ws,
          notebooks: ws.notebooks.map((nb) => {
            if (nb.id !== notebookId) return nb;
            return {
              ...nb,
              reminders: nb.reminders.map((r) => {
                if (r.id !== reminderId) return r;
                const baseMs = Math.max(Date.now(), new Date(r.dueAt).getTime());
                return {
                  ...r,
                  dueAt: new Date(baseMs + minutes * 60_000).toISOString(),
                  firedAt: undefined,
                };
              }),
              updatedAt: nowIso,
            };
          }),
          updatedAt: nowIso,
        }));
      }
      onNotify('info', `Lembrete adiado em ${minutes} minutos`);
    },
    [persistDirectly, onNotify]
  );

  const handleQuickCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle || !dueAtLocal) return;
    const dueDate = new Date(dueAtLocal);
    if (Number.isNaN(dueDate.getTime())) return;

    const nowIso = new Date().toISOString();
    const newReminder = {
      id: generateNotebookId('rem'),
      title: cleanTitle,
      notes: notes.trim() || undefined,
      dueAt: dueDate.toISOString(),
      repeat,
      priority,
      createdAt: nowIso,
    };

    const handled = dispatchReminderMutation({
      type: 'create',
      reminder: newReminder,
      handled: false,
    });

    if (!handled) {
      void persistDirectly((ws, ts) => {
        const targetId = ws.activeNotebookId || ws.notebooks[0]?.id;
        if (!targetId) return ws;
        return {
          ...ws,
          notebooks: ws.notebooks.map((nb) =>
            nb.id === targetId
              ? {
                  ...nb,
                  reminders: [
                    {
                      ...newReminder,
                      completed: false,
                    },
                    ...nb.reminders,
                  ],
                  updatedAt: ts,
                }
              : nb
          ),
          updatedAt: ts,
        };
      });
    }

    setTitle('');
    setNotes('');
    setPriority('media');
    setRepeat('none');
    setShowQuickCreate(false);
    onNotify('success', 'Lembrete criado', cleanTitle);
  };

  const badgeCount = overdueCount > 0 ? overdueCount : pendingItems.length;

  return (
    <div ref={menuRef} className="relative">
      <button
        id="header-reminders-btn"
        type="button"
        data-list-row-btn="true"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-label={
          overdueCount > 0
            ? `Lembretes (${overdueCount} atrasados, ${pendingItems.length} pendentes)`
            : `Lembretes (${pendingItems.length} pendentes)`
        }
        title={
          overdueCount > 0
            ? `${overdueCount} atrasado(s) · ${pendingItems.length} pendente(s)`
            : pendingItems.length > 0
              ? `${pendingItems.length} lembrete(s) pendente(s)`
              : 'Lembretes'
        }
        onClick={() => setIsOpen((prev) => !prev)}
        className="relative w-9 h-9 rounded-full inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-[#003865] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1C273A] transition-colors cursor-pointer !opacity-100"
      >
        <Bell className="w-4 h-4" aria-hidden="true" />
        {badgeCount > 0 && (
          <span
            className={`absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full text-[10px] font-bold tabular-nums inline-flex items-center justify-center leading-none ring-2 ring-white dark:ring-[#111927] ${
              overdueCount > 0 ? 'bg-[#DA1E28] text-white' : 'bg-[#0F62FE] text-white'
            }`}
          >
            {badgeCount > 99 ? '99+' : badgeCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label="Lembretes rápidos"
          className="absolute right-0 mt-2 w-[380px] max-w-[calc(100vw-1.5rem)] rounded-xl bg-[#FFFFFF] dark:bg-[#161F30] border border-[#94A3B8] dark:border-[#334155] ring-1 ring-slate-900/10 dark:ring-white/10 shadow-[0_24px_48px_-12px_rgba(15,23,42,0.32)] dark:shadow-[0_24px_54px_-12px_rgba(0,0,0,0.78)] z-50 overflow-hidden"
        >
          {/* Header */}
          <div className="px-4 py-3 bg-[#F8FAFC] dark:bg-[#111927] border-b border-[#E0E4EC] dark:border-[#233046] flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-xs font-bold text-[#003865] dark:text-[#F1F5F9]">
                Lembretes
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                {overdueCount > 0
                  ? `${overdueCount} atrasado(s) · ${pendingItems.length} pendente(s)`
                  : `${pendingItems.length} pendente(s)`}
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => {
                  const next = new Date(Date.now() + 60 * 60 * 1000);
                  next.setMinutes(0, 0, 0);
                  setDueAtLocal(toLocalDateTimeInput(next));
                  setShowQuickCreate((prev) => !prev);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-[#0F62FE] hover:bg-[#0043CE] rounded-md transition-colors cursor-pointer !opacity-100"
              >
                <Plus className="w-3 h-3" aria-hidden="true" />
                <span>{showQuickCreate ? 'Fechar' : 'Novo'}</span>
              </button>
              <button
                type="button"
                data-list-row-btn="true"
                onClick={() => setIsOpen(false)}
                aria-label="Fechar lembretes rápidos"
                className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-[#1E2E4A] transition-colors cursor-pointer !opacity-100"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Quick create form */}
          {showQuickCreate && (
            <form
              autoComplete="off"
              onSubmit={handleQuickCreateSubmit}
              className="p-3.5 bg-[#F8FAFC]/80 dark:bg-[#111927]/80 border-b border-[#E0E4EC] dark:border-[#233046] space-y-2.5"
            >
              <div>
                <label
                  htmlFor="header-rem-title"
                  className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1"
                >
                  Lembrete
                </label>
                <input
                  id="header-rem-title"
                  type="text"
                  autoComplete="off"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex.: Cobrar retorno do chamado RITM..."
                  className="w-full h-8 rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#0F172A] px-2.5 text-xs text-[#1E293B] dark:text-[#F1F5F9] focus:border-[#0F62FE] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label
                    htmlFor="header-rem-due"
                    className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1"
                  >
                    Data e Hora
                  </label>
                  <DateTimePickerInput
                    id="header-rem-due"
                    required
                    value={dueAtLocal}
                    onChange={setDueAtLocal}
                  />
                </div>
                <div>
                  <label
                    htmlFor="header-rem-priority"
                    className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1"
                  >
                    Prioridade
                  </label>
                  <select
                    id="header-rem-priority"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as ReminderPriority)}
                    className="w-full h-9 rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#0F172A] px-2 text-xs text-[#1E293B] dark:text-[#F1F5F9] focus:border-[#0F62FE] focus:outline-none"
                  >
                    <option value="alta">Alta</option>
                    <option value="media">Média</option>
                    <option value="baixa">Baixa</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  autoComplete="off"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Observação opcional..."
                  className="flex-1 h-8 rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#0F172A] px-2.5 text-xs text-[#1E293B] dark:text-[#F1F5F9] focus:border-[#0F62FE] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!title.trim() || !dueAtLocal}
                  className="h-8 px-3 text-xs font-semibold text-white bg-[#0F62FE] hover:bg-[#0043CE] disabled:opacity-45 rounded transition-colors shrink-0 cursor-pointer !opacity-100"
                >
                  Salvar
                </button>
              </div>
            </form>
          )}

          {/* List */}
          <div className="max-h-80 overflow-y-auto divide-y divide-[#E0E4EC] dark:divide-[#233046]">
            {pendingItems.length === 0 ? (
              <div className="px-4 py-8 text-center space-y-2">
                <CalendarClock
                  className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto"
                  aria-hidden="true"
                />
                <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Nenhum lembrete pendente.
                </p>
                {!showQuickCreate && (
                  <button
                    type="button"
                    data-list-row-btn="true"
                    onClick={() => setShowQuickCreate(true)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#0F62FE] dark:text-[#7CC4FF] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] rounded-md transition-colors cursor-pointer !opacity-100"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Criar lembrete</span>
                  </button>
                )}
              </div>
            ) : (
              pendingItems.slice(0, 8).map((item) => {
                const isOverdue = new Date(item.reminder.dueAt).getTime() <= nowMs;
                return (
                  <div
                    key={item.reminder.id}
                    className="px-4 py-3 hover:bg-slate-50/80 dark:hover:bg-[#1E2E4A]/50 transition-colors space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#1E293B] dark:text-[#F1F5F9] leading-snug break-words">
                          {item.reminder.title}
                        </p>
                        {item.reminder.notes && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                            {item.reminder.notes}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] mt-1 tabular-nums">
                          {isOverdue ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-rose-600 dark:text-rose-400">
                              <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                              <span>Atrasado · {formatDueDate(item.reminder.dueAt)}</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                              <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                              <span>{formatDueDate(item.reminder.dueAt)}</span>
                            </span>
                          )}
                          <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-slate-500 dark:text-slate-400 capitalize">
                            {item.reminder.priority}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        data-list-row-btn="true"
                        onClick={() => handleComplete(item.reminder.id, item.notebookId)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 rounded transition-colors cursor-pointer !opacity-100"
                      >
                        <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                        <span>Concluir</span>
                      </button>

                      <button
                        type="button"
                        data-list-row-btn="true"
                        onClick={() => handleSnooze(item.reminder.id, 15, item.notebookId)}
                        className="px-2 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-[#1E2E4A] hover:bg-slate-200 dark:hover:bg-[#273B5E] rounded transition-colors tabular-nums cursor-pointer !opacity-100"
                      >
                        +15 min
                      </button>

                      {item.reminder.tabId && item.reminder.pageId && (
                        <button
                          type="button"
                          data-list-row-btn="true"
                          onClick={() => {
                            setIsOpen(false);
                            onNavigateToHubTarget({
                              type: 'page',
                              notebookId: item.notebookId,
                              tabId: item.reminder.tabId!,
                              pageId: item.reminder.pageId!,
                            });
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#0F62FE] dark:text-[#7CC4FF] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] rounded transition-colors ml-auto cursor-pointer !opacity-100"
                        >
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                          <span className="truncate max-w-[110px]">
                            {item.pageTitle || 'Abrir página'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer */}
          <div className="px-4 py-2.5 bg-[#F8FAFC] dark:bg-[#111927] border-t border-[#E0E4EC] dark:border-[#233046] flex items-center justify-between">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {pendingItems.length > 8
                ? `Mostrando 8 de ${pendingItems.length}`
                : 'Alertas ativos em todas as telas'}
            </span>
            <button
              type="button"
              data-list-row-btn="true"
              onClick={() => {
                setIsOpen(false);
                onNavigateToHubTarget({ type: 'drawer' });
              }}
              className="text-[11px] font-semibold text-[#0F62FE] dark:text-[#7CC4FF] hover:underline cursor-pointer !opacity-100"
            >
              Ver todos no BasisNote
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
