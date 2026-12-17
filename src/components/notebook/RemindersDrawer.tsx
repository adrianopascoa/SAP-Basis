import React, { useMemo, useState } from 'react';
import { Bell, CalendarClock, Check, Clock, Plus, Repeat, Trash2, X } from 'lucide-react';
import type {
  NotebookReminder,
  NotebookTab,
  ReminderPriority,
  ReminderRepeat,
} from '../../types/notebook';
import { DateTimePickerInput } from './DateTimePickerInput';

interface RemindersDrawerProps {
  reminders: NotebookReminder[];
  tabs: NotebookTab[];
  activeTabId: string;
  activePageId: string;
  isCreatingDefaultOpen?: boolean;
  onClose: () => void;
  onAddReminder: (draft: {
    title: string;
    notes?: string;
    dueAt: string;
    repeat: ReminderRepeat;
    priority: ReminderPriority;
    linkToCurrentPage: boolean;
  }) => void;
  onCompleteReminder: (id: string) => void;
  onSnoozeReminder: (id: string, minutes: number) => void;
  onDeleteReminder: (id: string) => void;
  onOpenLinkedPage: (tabId: string, pageId: string) => void;
}

const DATE_FMT = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
});

function toLocalDateTimeInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

export const RemindersDrawer: React.FC<RemindersDrawerProps> = ({
  reminders,
  tabs,
  activeTabId,
  activePageId,
  isCreatingDefaultOpen = false,
  onClose,
  onAddReminder,
  onCompleteReminder,
  onSnoozeReminder,
  onDeleteReminder,
  onOpenLinkedPage,
}) => {
  const [filterTab, setFilterTab] = useState<'pendentes' | 'atrasados' | 'concluidos'>('pendentes');
  const [showCreateForm, setShowCreateForm] = useState(isCreatingDefaultOpen);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [dueAtLocal, setDueAtLocal] = useState(() => {
    const d = new Date(Date.now() + 60 * 60 * 1000);
    d.setMinutes(0, 0, 0);
    return toLocalDateTimeInputValue(d);
  });
  const [repeat, setRepeat] = useState<ReminderRepeat>('none');
  const [priority, setPriority] = useState<ReminderPriority>('media');
  const [linkToCurrentPage, setLinkToCurrentPage] = useState(true);
  const [notifPerm, setNotifPerm] = useState<string>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  const nowMs = Date.now();

  const pageLookup = useMemo(() => {
    const map = new Map<string, { tabName: string; pageTitle: string }>();
    for (const t of tabs) {
      for (const p of t.pages) {
        map.set(`${t.id}:${p.id}`, {
          tabName: t.name,
          pageTitle: p.title || 'Página sem título',
        });
      }
    }
    return map;
  }, [tabs]);

  const filtered = useMemo(() => {
    const sorted = [...reminders].sort(
      (a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime()
    );
    if (filterTab === 'concluidos') {
      return sorted.filter((r) => r.completed);
    }
    if (filterTab === 'atrasados') {
      return sorted.filter((r) => !r.completed && new Date(r.dueAt).getTime() <= nowMs);
    }
    return sorted.filter((r) => !r.completed);
  }, [filterTab, nowMs, reminders]);

  const overdueCount = useMemo(
    () => reminders.filter((r) => !r.completed && new Date(r.dueAt).getTime() <= nowMs).length,
    [nowMs, reminders]
  );

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle || !dueAtLocal) return;
    const parsedDue = new Date(dueAtLocal);
    if (Number.isNaN(parsedDue.getTime())) return;

    onAddReminder({
      title: cleanTitle,
      notes: notes.trim() || undefined,
      dueAt: parsedDue.toISOString(),
      repeat,
      priority,
      linkToCurrentPage,
    });
    setTitle('');
    setNotes('');
    setShowCreateForm(false);
  };

  const handleRequestNotifications = async () => {
    if (typeof Notification === 'undefined') return;
    const perm = await Notification.requestPermission();
    setNotifPerm(perm);
  };

  return (
    <div className="shrink-0 max-h-[42vh] overflow-y-auto border-b border-[#E0E4EC] bg-[#F8FAFC] p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-[#0F62FE]" />
          <h3 className="text-sm font-semibold text-[#003865]">Agenda de Lembretes</h3>
          {overdueCount > 0 && (
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:ring-1 dark:ring-inset dark:ring-rose-400/35">
              {overdueCount} atrasado{overdueCount > 1 ? 's' : ''}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {notifPerm === 'default' && (
            <button
              type="button"
              data-list-row-btn="true"
              onClick={() => void handleRequestNotifications()}
              className="px-2.5 py-1 text-xs font-medium text-[#003865] bg-white border border-[#CBD5E1] hover:border-[#0F62FE] rounded !opacity-100"
            >
              Ativar alertas do navegador
            </button>
          )}
          <button
            type="button"
            data-list-row-btn="true"
            onClick={() => setShowCreateForm((v) => !v)}
            className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-white bg-[#0F62FE] hover:bg-[#0043CE] rounded !opacity-100"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Agendar Lembrete</span>
          </button>
          <button
            type="button"
            data-list-row-btn="true"
            onClick={onClose}
            aria-label="Fechar lembretes"
            className="p-1 text-slate-500 hover:text-slate-800 rounded !opacity-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {showCreateForm && (
        <form
          autoComplete="off"
          onSubmit={handleCreate}
          className="bg-white border border-[#CBD5E1] rounded-lg p-4 grid grid-cols-1 md:grid-cols-12 gap-3"
        >
          <div className="md:col-span-5">
            <label htmlFor="rem-title" className="block text-[11px] font-semibold text-slate-600 mb-1">
              Lembrete
            </label>
            <input
              id="rem-title"
              type="text"
              autoComplete="off"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex.: Cobrar aprovação do chamado INC..."
              className="w-full h-9 rounded border border-[#CBD5E1] px-3 text-xs text-[#1E293B] focus:border-[#0F62FE] focus:outline-none"
            />
          </div>

          <div className="md:col-span-3">
            <label htmlFor="rem-due" className="block text-[11px] font-semibold text-slate-600 mb-1">
              Data e Hora
            </label>
            <DateTimePickerInput
              id="rem-due"
              required
              value={dueAtLocal}
              onChange={setDueAtLocal}
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="rem-repeat" className="block text-[11px] font-semibold text-slate-600 mb-1">
              Repetição
            </label>
            <select
              id="rem-repeat"
              value={repeat}
              onChange={(e) => setRepeat(e.target.value as ReminderRepeat)}
              className="w-full h-9 rounded border border-[#CBD5E1] bg-white px-2 text-xs text-[#1E293B]"
            >
              <option value="none">Uma vez</option>
              <option value="daily">Diário</option>
              <option value="weekly">Semanal</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="rem-prio" className="block text-[11px] font-semibold text-slate-600 mb-1">
              Prioridade
            </label>
            <select
              id="rem-prio"
              value={priority}
              onChange={(e) => setPriority(e.target.value as ReminderPriority)}
              className="w-full h-9 rounded border border-[#CBD5E1] bg-white px-2 text-xs text-[#1E293B]"
            >
              <option value="alta">Alta</option>
              <option value="media">Média</option>
              <option value="baixa">Baixa</option>
            </select>
          </div>

          <div className="md:col-span-8">
            <input
              type="text"
              autoComplete="off"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Observação opcional (ex.: usuário SAP, número da request...)"
              className="w-full h-8 rounded border border-[#CBD5E1] px-3 text-xs text-[#1E293B]"
            />
          </div>

          <div className="md:col-span-4 flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={linkToCurrentPage}
                onChange={(e) => setLinkToCurrentPage(e.target.checked)}
                className="accent-[#0F62FE]"
              />
              <span>Vincular à página atual</span>
            </label>

            <button
              type="submit"
              disabled={!title.trim() || !dueAtLocal}
              className="px-4 h-8 text-xs font-semibold text-white bg-[#0F62FE] hover:bg-[#0043CE] disabled:bg-slate-300 rounded"
            >
              Salvar
            </button>
          </div>
        </form>
      )}

      {/* Filter tabs */}
      <div className="flex items-center gap-1.5 select-none">
        {(
          [
            { id: 'pendentes', label: 'Pendentes' },
            { id: 'atrasados', label: `Atrasados (${overdueCount})` },
            { id: 'concluidos', label: 'Concluídos' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            data-list-row-btn="true"
            aria-pressed={filterTab === tab.id}
            onClick={() => setFilterTab(tab.id)}
            className={`px-3 py-1 text-xs font-semibold rounded-full transition-colors select-none !opacity-100 ${
              filterTab === tab.id
                ? 'bg-[#003865] dark:bg-[#0F62FE] !text-white hover:!text-white border border-[#003865] dark:border-[#0F62FE] selection:bg-white/25 selection:!text-white'
                : 'bg-white text-slate-600 border border-[#CBD5E1] hover:text-[#003865]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Reminders list */}
      {filtered.length === 0 ? (
        <p className="text-xs text-slate-500 py-4 text-center">
          Nenhum lembrete nesta visualização.
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-64 overflow-y-auto">
          {filtered.map((rem) => {
            const dueMs = new Date(rem.dueAt).getTime();
            const isOverdue = !rem.completed && Number.isFinite(dueMs) && dueMs <= nowMs;
            const linked =
              rem.tabId && rem.pageId ? pageLookup.get(`${rem.tabId}:${rem.pageId}`) : undefined;
            const isSameCurrentPage =
              rem.tabId === activeTabId && rem.pageId === activePageId;

            return (
              <div
                key={rem.id}
                className={`bg-white border rounded-lg p-3 flex flex-col justify-between gap-2 ${
                  isOverdue ? 'border-rose-300 bg-rose-50/40' : 'border-[#CBD5E1]'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <p
                      className={`text-xs font-semibold ${
                        rem.completed ? 'line-through text-slate-400' : 'text-[#003865]'
                      }`}
                    >
                      {rem.title}
                    </p>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${
                        rem.priority === 'alta'
                          ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:ring-1 dark:ring-inset dark:ring-rose-400/35'
                          : rem.priority === 'media'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:ring-1 dark:ring-inset dark:ring-amber-400/35'
                          : 'bg-slate-100 text-slate-600 dark:ring-1 dark:ring-inset dark:ring-slate-500/40'
                      }`}
                    >
                      {rem.priority}
                    </span>
                  </div>

                  {rem.notes && <p className="text-[11px] text-slate-600">{rem.notes}</p>}

                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                    <span className={`inline-flex items-center gap-1 ${isOverdue ? 'text-rose-600 font-semibold' : ''}`}>
                      <CalendarClock className="w-3 h-3" />
                      {DATE_FMT.format(new Date(rem.dueAt))}
                    </span>
                    {rem.repeat !== 'none' && (
                      <span className="inline-flex items-center gap-1 text-[#0F62FE]">
                        <Repeat className="w-3 h-3" />
                        {rem.repeat === 'daily' ? 'Diário' : 'Semanal'}
                      </span>
                    )}
                    {linked && (
                      <button
                        type="button"
                        data-list-row-btn="true"
                        onClick={() => onOpenLinkedPage(rem.tabId!, rem.pageId!)}
                        className={`underline hover:text-[#0F62FE] truncate max-w-[180px] !opacity-100 ${
                          isSameCurrentPage ? 'font-semibold text-[#003865]' : ''
                        }`}
                      >
                        {linked.tabName} / {linked.pageTitle}
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1 border-t border-[#E0E4EC]">
                  {!rem.completed && (
                    <>
                      <button
                        type="button"
                        data-list-row-btn="true"
                        onClick={() => onSnoozeReminder(rem.id, 15)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-600 hover:text-[#003865] bg-slate-50 rounded !opacity-100"
                      >
                        <Clock className="w-3 h-3" />
                        <span>+15m</span>
                      </button>
                      <button
                        type="button"
                        data-list-row-btn="true"
                        onClick={() => onSnoozeReminder(rem.id, 60)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-600 hover:text-[#003865] bg-slate-50 rounded !opacity-100"
                      >
                        <Clock className="w-3 h-3" />
                        <span>+1h</span>
                      </button>
                      <button
                        type="button"
                        data-list-row-btn="true"
                        onClick={() => onCompleteReminder(rem.id)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 rounded !opacity-100"
                      >
                        <Check className="w-3 h-3" />
                        <span>Concluir</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    data-list-row-btn="true"
                    onClick={() => onDeleteReminder(rem.id)}
                    aria-label={`Excluir lembrete ${rem.title}`}
                    className="p-1 text-slate-400 hover:text-rose-600 rounded !opacity-100"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
