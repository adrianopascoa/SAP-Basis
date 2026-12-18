import type { NotebookAttachment, NoteContainer } from '../types/notebook';

export interface CanvasRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface MarqueeBox {
  left: number;
  top: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
}

export interface CanvasClipboardSnapshot {
  mode: 'copy' | 'cut';
  containers: NoteContainer[];
  attachments: NotebookAttachment[];
  plainTextSignature: string;
  htmlSignature: string;
}

export function normalizeMarqueeRect(
  startX: number,
  startY: number,
  currentX: number,
  currentY: number
): MarqueeBox {
  const left = Math.min(startX, currentX);
  const top = Math.min(startY, currentY);
  const right = Math.max(startX, currentX);
  const bottom = Math.max(startY, currentY);
  return {
    left,
    top,
    right,
    bottom,
    width: right - left,
    height: bottom - top,
  };
}

export function rectsIntersect(a: CanvasRect, b: CanvasRect): boolean {
  return !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom);
}

export function computeGroupDragDelta(
  items: ReadonlyArray<{ origX: number; origY: number }>,
  rawDx: number,
  rawDy: number
): { dx: number; dy: number } {
  if (items.length === 0) {
    return { dx: Math.round(rawDx), dy: Math.round(rawDy) };
  }
  let minX = Infinity;
  let minY = Infinity;
  for (const item of items) {
    if (item.origX < minX) minX = item.origX;
    if (item.origY < minY) minY = item.origY;
  }
  const dx = Math.max(-minX, Math.round(rawDx));
  const dy = Math.max(-minY, Math.round(rawDy));
  return { dx, dy };
}

export function materializePastedCanvasItems(
  snapshot: Pick<CanvasClipboardSnapshot, 'containers' | 'attachments'>,
  options: {
    targetSpot?: { x: number; y: number } | null;
    defaultOffset?: number;
    nowIso: string;
    generateId: (prefix: string) => string;
  }
): { containers: NoteContainer[]; attachments: NotebookAttachment[] } {
  const { targetSpot, defaultOffset = 24, nowIso, generateId } = options;
  const xs: number[] = [];
  const ys: number[] = [];

  for (const box of snapshot.containers) {
    xs.push(box.x);
    ys.push(box.y);
  }
  for (const att of snapshot.attachments) {
    xs.push(att.x ?? 24);
    ys.push(att.y ?? 20);
  }

  const minX = xs.length > 0 ? Math.min(...xs) : 0;
  const minY = ys.length > 0 ? Math.min(...ys) : 0;
  const dx = targetSpot ? Math.round(targetSpot.x) - minX : defaultOffset;
  const dy = targetSpot ? Math.round(targetSpot.y) - minY : defaultOffset;

  const containers: NoteContainer[] = snapshot.containers.map((box) => ({
    ...box,
    id: generateId('nc'),
    x: Math.max(0, Math.round(box.x + dx)),
    y: Math.max(0, Math.round(box.y + dy)),
    createdAt: nowIso,
    updatedAt: nowIso,
  }));

  const attachments: NotebookAttachment[] = snapshot.attachments.map((att) => ({
    ...att,
    id: generateId('att'),
    x: Math.max(0, Math.round((att.x ?? 24) + dx)),
    y: Math.max(0, Math.round((att.y ?? 20) + dy)),
    addedAt: nowIso,
  }));

  return { containers, attachments };
}
