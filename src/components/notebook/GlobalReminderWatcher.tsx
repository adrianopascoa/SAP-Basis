import React, { useCallback, useEffect, useRef, useState } from 'react';
import type {
  NotebookItem,
  NotebookReminder,
  ReminderPriority,
  ReminderRepeat,
} from '../../types/notebook';
import {
  computeNextReminderDueAt,
  generateNotebookId,
  getDueReminders,
  loadNotebookWorkspaceForUser,
  saveNotebookWorkspaceForUser,
} from '../../utils/notebookStorage';
import { saveNotebookWorkspaceToCloud } from '../../utils/notebookCloudSync';
import {
  ReminderAlertPopup,
  type ActiveReminderAlert,
} from './ReminderAlertPopup';

export type ReminderNavigationRequest =
  | { type: 'drawer' }
  | { type: 'page'; notebookId: string; tabId: string; pageId: string };

export interface ReminderSnapshotNotebook {
  id: string;
  title: string;
  reminders: NotebookReminder[];
  tabs: Array<{
    id: string;
    name: string;
    pages: Array<{ id: string; title: string }>;
  }>;
}

export type ReminderMutationDetail =
  | { type: 'mark-fired'; reminderIds: string[]; firedAt: string; handled: boolean }
  | { type: 'complete'; reminderId: string; notebookId: string; handled: boolean }
  | { type: 'snooze'; reminderId: string; minutes: number; notebookId: string; handled: boolean }
  | {
      type: 'create';
      notebookId?: string;
      reminder: {
        id: string;
        title: string;
        notes?: string;
        dueAt: string;
        repeat: ReminderRepeat;
        priority: ReminderPriority;
        createdAt: string;
      };
      handled: boolean;
    };

const SNAPSHOT_EVENT = 'basisnote:reminders-snapshot';
const DISMISS_EVENT = 'basisnote:reminder-dismissed';
const MUTATION_EVENT = 'basisnote:reminder-mutation';

interface SnapshotEventDetail {
  userKey: string;
  notebooks: ReminderSnapshotNotebook[];
}

interface DismissEventDetail {
  reminderId: string;
  clearFired?: boolean;
}

function toSnapshotNotebooks(notebooks: NotebookItem[]): ReminderSnapshotNotebook[] {
  return notebooks.map((nb) => ({
    id: nb.id,
    title: nb.title,
    reminders: nb.reminders,
    tabs: nb.tabs.map((t) => ({
      id: t.id,
      name: t.name,
      pages: t.pages.map((p) => ({
        id: p.id,
        title: p.title,
      })),
    })),
  }));
}

export function emitRemindersSnapshot(userKey: string, notebooks: NotebookItem[]): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<SnapshotEventDetail>(SNAPSHOT_EVENT, {
      detail: {
        userKey,
        notebooks: toSnapshotNotebooks(notebooks),
      },
    })
  );
}

export function emitReminderDismissed(
  reminderId: string,
  options?: { clearFired?: boolean }
): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<DismissEventDetail>(DISMISS_EVENT, {
      detail: {
        reminderId,
        clearFired: options?.clearFired,
      },
    })
  );
}

export function subscribeRemindersSnapshot(
  userKey: string,
  handler: (notebooks: ReminderSnapshotNotebook[]) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = (event: Event) => {
    const detail = (event as CustomEvent<SnapshotEventDetail>).detail;
    if (detail && detail.userKey === userKey) {
      handler(detail.notebooks);
    }
  };
  window.addEventListener(SNAPSHOT_EVENT, listener);
  return () => window.removeEventListener(SNAPSHOT_EVENT, listener);
}

export function subscribeReminderMutations(
  handler: (detail: ReminderMutationDetail) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = (event: Event) => {
    const customEvent = event as CustomEvent<ReminderMutationDetail>;
    if (customEvent.detail) {
      handler(customEvent.detail);
    }
  };
  window.addEventListener(MUTATION_EVENT, listener);
  return () => window.removeEventListener(MUTATION_EVENT, listener);
}

export function dispatchReminderMutation(detail: ReminderMutationDetail): boolean {
  if (typeof window === 'undefined') return false;
  window.dispatchEvent(new CustomEvent<ReminderMutationDetail>(MUTATION_EVENT, { detail }));
  return detail.handled;
}

function playGentleChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [880, 1174.66];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.07, now + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.32);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.34);
    });
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 700);
  } catch {
    // Ignore autoplay/WebAudio restrictions
  }
}

interface GlobalReminderWatcherProps {
  userKey: string;
  userId?: string;
  userEmail?: string;
  onNotify?: (
    type: 'success' | 'warning' | 'error' | 'info',
    title: string,
    description?: string
  ) => void;
  onNavigateToHubTarget: (request: ReminderNavigationRequest) => void;
}

export const GlobalReminderWatcher: React.FC<GlobalReminderWatcherProps> = ({
  userKey,
  userId,
  userEmail,
  onNotify,
  onNavigateToHubTarget,
}) => {
  const [activeAlerts, setActiveAlerts] = useState<ActiveReminderAlert[]>([]);
  const notebooksRef = useRef<ReminderSnapshotNotebook[]>([]);
  const firedIdsRef = useRef<Set<string>>(new Set());
  const isLoadedRef = useRef(false);

  const persistWorkspaceMutation = useCallback(
    async (mutator: (notebooks: NotebookItem[], nowIso: string) => NotebookItem[]) => {
      try {
        const ws = await loadNotebookWorkspaceForUser(userKey);
        const nowIso = new Date().toISOString();
        const nextNotebooks = mutator(ws.notebooks, nowIso);
        const nextWs = {
          ...ws,
          notebooks: nextNotebooks,
          updatedAt: nowIso,
        };
        notebooksRef.current = toSnapshotNotebooks(nextNotebooks);
        emitRemindersSnapshot(userKey, nextNotebooks);
        await saveNotebookWorkspaceForUser(userKey, nextWs);
        if (userId) {
          void saveNotebookWorkspaceToCloud(userKey, nextWs, userId, userEmail).catch(() => {});
        }
      } catch {
        // Ignore storage persistence errors in background watcher
      }
    },
    [userKey, userId, userEmail]
  );

  // Initial load from storage whenever userKey changes
  useEffect(() => {
    let cancelled = false;
    isLoadedRef.current = false;
    firedIdsRef.current.clear();
    setActiveAlerts([]);

    void loadNotebookWorkspaceForUser(userKey).then((ws) => {
      if (cancelled) return;
      if (!isLoadedRef.current) {
        notebooksRef.current = toSnapshotNotebooks(ws.notebooks);
        isLoadedRef.current = true;
      }
    });

    return () => {
      cancelled = true;
    };
  }, [userKey]);

  // Listen for live reminder snapshots & dismissals emitted by OneNoteWorkspace
  useEffect(() => {
    const handleSnapshot = (event: Event) => {
      const detail = (event as CustomEvent<SnapshotEventDetail>).detail;
      if (!detail || detail.userKey !== userKey) return;
      notebooksRef.current = detail.notebooks;
      isLoadedRef.current = true;
    };

    const handleDismiss = (event: Event) => {
      const detail = (event as CustomEvent<DismissEventDetail>).detail;
      if (!detail) return;
      if (detail.clearFired) {
        firedIdsRef.current.delete(detail.reminderId);
      }
      setActiveAlerts((prev) => prev.filter((a) => a.reminder.id !== detail.reminderId));
    };

    window.addEventListener(SNAPSHOT_EVENT, handleSnapshot);
    window.addEventListener(DISMISS_EVENT, handleDismiss);
    return () => {
      window.removeEventListener(SNAPSHOT_EVENT, handleSnapshot);
      window.removeEventListener(DISMISS_EVENT, handleDismiss);
    };
  }, [userKey]);

  // Global 1-second reminder checker running across ALL menus (Hub, ARM, BRM, Logs Gerais, etc.)
  useEffect(() => {
    const checkReminders = () => {
      if (!isLoadedRef.current) return;
      const currentNotebooks = notebooksRef.current;
      const dueEntries: ActiveReminderAlert[] = [];

      for (const nb of currentNotebooks) {
        const due = getDueReminders(nb.reminders, Date.now());
        for (const rem of due) {
          if (firedIdsRef.current.has(rem.id)) continue;
          const linkedTab = rem.tabId ? nb.tabs.find((t) => t.id === rem.tabId) : undefined;
          const linkedPage =
            linkedTab && rem.pageId
              ? linkedTab.pages.find((p) => p.id === rem.pageId)
              : undefined;
          dueEntries.push({
            notebookId: nb.id,
            notebookTitle: nb.title,
            tabName: linkedTab?.name,
            pageTitle: linkedPage?.title || (linkedPage ? 'Página sem título' : undefined),
            reminder: rem,
          });
        }
      }

      if (dueEntries.length === 0) return;

      const nowIso = new Date().toISOString();
      const dueIds = dueEntries.map((entry) => entry.reminder.id);
      const dueIdSet = new Set(dueIds);
      for (const id of dueIds) {
        firedIdsRef.current.add(id);
      }

      // Immediately update local snapshot so next tick won't re-match
      notebooksRef.current = notebooksRef.current.map((nb) => ({
        ...nb,
        reminders: nb.reminders.map((r) => (dueIdSet.has(r.id) ? { ...r, firedAt: nowIso } : r)),
      }));

      playGentleChime();

      setActiveAlerts((prev) => {
        const existingIds = new Set(prev.map((a) => a.reminder.id));
        const additions = dueEntries.filter((entry) => !existingIds.has(entry.reminder.id));
        return additions.length > 0 ? [...additions, ...prev] : prev;
      });

      for (const { reminder } of dueEntries) {
        onNotify?.(
          'warning',
          `Lembrete: ${reminder.title}`,
          reminder.notes || 'Agendado no BasisNote'
        );
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          try {
            new Notification(`SAP BASIS — ${reminder.title}`, {
              body: reminder.notes || 'Lembrete agendado no seu caderno BasisNote',
            });
          } catch {
            // Ignore browser notification exceptions
          }
        }
      }

      const handledByWorkspace = dispatchReminderMutation({
        type: 'mark-fired',
        reminderIds: dueIds,
        firedAt: nowIso,
        handled: false,
      });

      if (!handledByWorkspace) {
        void persistWorkspaceMutation((notebooks, ts) =>
          notebooks.map((nb) => ({
            ...nb,
            reminders: nb.reminders.map((r) => (dueIdSet.has(r.id) ? { ...r, firedAt: ts } : r)),
            updatedAt: ts,
          }))
        );
      }
    };

    checkReminders();
    const timer = window.setInterval(checkReminders, 1_000);
    return () => window.clearInterval(timer);
  }, [onNotify, persistWorkspaceMutation]);

  const handleComplete = useCallback(
    (reminderId: string, notebookId: string) => {
      setActiveAlerts((prev) => prev.filter((a) => a.reminder.id !== reminderId));

      const handledByWorkspace = dispatchReminderMutation({
        type: 'complete',
        reminderId,
        notebookId,
        handled: false,
      });

      if (!handledByWorkspace) {
        void persistWorkspaceMutation((notebooks, nowIso) =>
          notebooks.map((nb) => {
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
          })
        );
      }
    },
    [persistWorkspaceMutation]
  );

  const handleSnooze = useCallback(
    (reminderId: string, minutes: number, notebookId: string) => {
      firedIdsRef.current.delete(reminderId);
      setActiveAlerts((prev) => prev.filter((a) => a.reminder.id !== reminderId));

      const handledByWorkspace = dispatchReminderMutation({
        type: 'snooze',
        reminderId,
        minutes,
        notebookId,
        handled: false,
      });

      if (!handledByWorkspace) {
        void persistWorkspaceMutation((notebooks, nowIso) =>
          notebooks.map((nb) => {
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
          })
        );
        onNotify?.('info', `Lembrete adiado em ${minutes} minutos`);
      }
    },
    [onNotify, persistWorkspaceMutation]
  );

  const handleOpenLinkedPage = useCallback(
    (notebookId: string, tabId: string, pageId: string, reminderId: string) => {
      setActiveAlerts((prev) => prev.filter((a) => a.reminder.id !== reminderId));
      onNavigateToHubTarget({ type: 'page', notebookId, tabId, pageId });
    },
    [onNavigateToHubTarget]
  );

  const handleOpenDrawer = useCallback(() => {
    setActiveAlerts([]);
    onNavigateToHubTarget({ type: 'drawer' });
  }, [onNavigateToHubTarget]);

  return (
    <ReminderAlertPopup
      alerts={activeAlerts}
      onComplete={handleComplete}
      onSnooze={handleSnooze}
      onDismissOne={(remId) =>
        setActiveAlerts((prev) => prev.filter((a) => a.reminder.id !== remId))
      }
      onDismissAll={() => setActiveAlerts([])}
      onOpenLinkedPage={handleOpenLinkedPage}
      onOpenRemindersDrawer={handleOpenDrawer}
    />
  );
};
