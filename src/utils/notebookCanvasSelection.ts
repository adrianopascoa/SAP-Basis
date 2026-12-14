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
