import type { ChecklistItem, NoteContainer, NotebookAttachment, NotebookPage } from '../types/notebook';

export interface PageUndoSnapshot {
  title: string;
  htmlContent: string;
  noteContainers: NoteContainer[];
  attachments: NotebookAttachment[];
  checklist: ChecklistItem[];
}

export interface PageUndoHistoryBucket {
  past: PageUndoSnapshot[];
  future: PageUndoSnapshot[];
}

export const MAX_PAGE_UNDO_STEPS = 60;
export const TYPING_COALESCE_WINDOW_MS = 900;

function hasRenderableHtmlQuick(html: string): boolean {
  if (!html) return false;
  if (/<(img|table|hr|input)\b/i.test(html)) return true;
  const text = html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\u200B/g, '')
    .trim();
  return text.length > 0;
}

export function clonePageUndoSnapshot(
  page: Pick<NotebookPage, 'title' | 'htmlContent' | 'noteContainers' | 'attachments' | 'checklist'>
): PageUndoSnapshot {
  const nonEmptyContainers = (page.noteContainers || [])
    .filter((c) => hasRenderableHtmlQuick(c.htmlContent || ''))
    .map((c) => ({ ...c }));

  return {
    title: page.title || '',
    htmlContent: page.htmlContent || '',
    noteContainers: nonEmptyContainers,
    attachments: (page.attachments || []).map((a) => ({ ...a })),
    checklist: (page.checklist || []).map((c) => ({ ...c })),
  };
}

export function areNoteContainersEqual(a: NoteContainer[], b: NoteContainer[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const ca = a[i];
    const cb = b[i];
    if (
      ca.id !== cb.id ||
      ca.x !== cb.x ||
      ca.y !== cb.y ||
      ca.width !== cb.width ||
      ca.htmlContent !== cb.htmlContent
    ) {
      return false;
    }
  }
  return true;
}

export function areAttachmentsEqual(a: NotebookAttachment[], b: NotebookAttachment[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const aa = a[i];
    const ab = b[i];
    if (
      aa.id !== ab.id ||
      aa.name !== ab.name ||
      aa.size !== ab.size ||
      aa.x !== ab.x ||
      aa.y !== ab.y ||
      aa.width !== ab.width
    ) {
      return false;
    }
  }
  return true;
}

export function areChecklistItemsEqual(a: ChecklistItem[], b: ChecklistItem[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const ca = a[i];
    const cb = b[i];
    if (
      ca.id !== cb.id ||
      ca.text !== cb.text ||
      ca.done !== cb.done ||
      ca.priority !== cb.priority
    ) {
      return false;
    }
  }
  return true;
}

export function arePageSnapshotsEqual(a: PageUndoSnapshot, b: PageUndoSnapshot): boolean {
  return (
    a.title === b.title &&
    a.htmlContent === b.htmlContent &&
    areNoteContainersEqual(a.noteContainers, b.noteContainers) &&
    areAttachmentsEqual(a.attachments, b.attachments) &&
    areChecklistItemsEqual(a.checklist, b.checklist)
  );
}

function countStructuralTags(html: string): number {
  const matches = html.match(/<(img|table|hr|input|ul|ol|blockquote|pre|h[1-6])\b/gi);
  return matches ? matches.length : 0;
}

export function isTypingOnlyChange(prev: PageUndoSnapshot, next: PageUndoSnapshot): boolean {
  if (!areAttachmentsEqual(prev.attachments, next.attachments)) return false;
  if (!areChecklistItemsEqual(prev.checklist, next.checklist)) return false;

  // Title-only continuous typing
  if (
    prev.title !== next.title &&
    prev.htmlContent === next.htmlContent &&
    areNoteContainersEqual(prev.noteContainers, next.noteContainers)
  ) {
    return true;
  }

  if (prev.title !== next.title) return false;

  // Main flow text typing (same containers, no structural element added/removed)
  if (
    prev.htmlContent !== next.htmlContent &&
    areNoteContainersEqual(prev.noteContainers, next.noteContainers)
  ) {
    return countStructuralTags(prev.htmlContent) === countStructuralTags(next.htmlContent);
  }

  // Starting plain-text typing inside a newly spawned NoteContainer
  if (
    prev.htmlContent === next.htmlContent &&
    next.noteContainers.length === prev.noteContainers.length + 1
  ) {
    const added = next.noteContainers[next.noteContainers.length - 1];
    const samePrevious = prev.noteContainers.every((ca, i) => {
      const cb = next.noteContainers[i];
      return (
        ca.id === cb.id &&
        ca.x === cb.x &&
        ca.y === cb.y &&
        ca.width === cb.width &&
        ca.htmlContent === cb.htmlContent
      );
    });
    if (samePrevious && added && countStructuralTags(added.htmlContent) === 0) {
      return true;
    }
  }

  // Single container text typing (same container IDs and coordinates/widths)
  if (
    prev.htmlContent === next.htmlContent &&
    prev.noteContainers.length === next.noteContainers.length
  ) {
    let changedContainers = 0;
    for (let i = 0; i < prev.noteContainers.length; i += 1) {
      const ca = prev.noteContainers[i];
      const cb = next.noteContainers[i];
      if (ca.id !== cb.id || ca.x !== cb.x || ca.y !== cb.y || ca.width !== cb.width) {
        return false;
      }
      if (ca.htmlContent !== cb.htmlContent) {
        if (countStructuralTags(ca.htmlContent) !== countStructuralTags(cb.htmlContent)) {
          return false;
        }
        changedContainers += 1;
      }
    }
    return changedContainers === 1;
  }

  return false;
}

export function recordPageHistoryTransition(params: {
  bucket: PageUndoHistoryBucket;
  previousSnapshot: PageUndoSnapshot;
  nextSnapshot: PageUndoSnapshot;
  previousKind: 'typing' | 'discrete';
  previousTimestamp: number;
  nowTimestamp: number;
  forceDiscrete?: boolean;
}): {
  bucket: PageUndoHistoryBucket;
  recordedKind: 'typing' | 'discrete';
  recordedTimestamp: number;
  didRecord: boolean;
} {
  const {
    bucket,
    previousSnapshot,
    nextSnapshot,
    previousKind,
    previousTimestamp,
    nowTimestamp,
    forceDiscrete = false,
  } = params;

  if (arePageSnapshotsEqual(previousSnapshot, nextSnapshot)) {
    return {
      bucket,
      recordedKind: previousKind,
      recordedTimestamp: previousTimestamp,
      didRecord: false,
    };
  }

  const typingOnly = !forceDiscrete && isTypingOnlyChange(previousSnapshot, nextSnapshot);
  const canCoalesce =
    typingOnly &&
    previousKind === 'typing' &&
    bucket.past.length > 0 &&
    nowTimestamp - previousTimestamp <= TYPING_COALESCE_WINDOW_MS;

  if (canCoalesce) {
    return {
      bucket: {
        past: bucket.past,
        future: [],
      },
      recordedKind: 'typing',
      recordedTimestamp: nowTimestamp,
      didRecord: true,
    };
  }

  const nextPast = [...bucket.past, previousSnapshot];
  if (nextPast.length > MAX_PAGE_UNDO_STEPS) {
    nextPast.splice(0, nextPast.length - MAX_PAGE_UNDO_STEPS);
  }

  return {
    bucket: {
      past: nextPast,
      future: [],
    },
    recordedKind: typingOnly ? 'typing' : 'discrete',
    recordedTimestamp: nowTimestamp,
    didRecord: true,
  };
}

export function stepPageUndo(
  bucket: PageUndoHistoryBucket,
  currentSnapshot: PageUndoSnapshot
): {
  nextBucket: PageUndoHistoryBucket;
  restored: PageUndoSnapshot | null;
} {
  if (bucket.past.length === 0) {
    return { nextBucket: bucket, restored: null };
  }
  const restored = bucket.past[bucket.past.length - 1];
  const nextPast = bucket.past.slice(0, -1);
  const nextFuture = [...bucket.future, currentSnapshot].slice(-MAX_PAGE_UNDO_STEPS);
  return {
    nextBucket: { past: nextPast, future: nextFuture },
    restored,
  };
}

export function stepPageRedo(
  bucket: PageUndoHistoryBucket,
  currentSnapshot: PageUndoSnapshot
): {
  nextBucket: PageUndoHistoryBucket;
  restored: PageUndoSnapshot | null;
} {
  if (bucket.future.length === 0) {
    return { nextBucket: bucket, restored: null };
  }
  const restored = bucket.future[bucket.future.length - 1];
  const nextFuture = bucket.future.slice(0, -1);
  const nextPast = [...bucket.past, currentSnapshot].slice(-MAX_PAGE_UNDO_STEPS);
  return {
    nextBucket: { past: nextPast, future: nextFuture },
    restored,
  };
}
