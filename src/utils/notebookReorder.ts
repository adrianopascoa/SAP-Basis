export type DropPosition = 'before' | 'after';

export interface DropSlot {
  targetId: string;
  position: DropPosition;
}

export interface ItemRectSnapshot {
  id: string;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export function reorderByDropSlot<T extends { id: string }>(
  items: readonly T[],
  sourceId: string,
  targetId: string,
  position: DropPosition
): T[] {
  const fromIndex = items.findIndex((item) => item.id === sourceId);
  const rawTargetIndex = items.findIndex((item) => item.id === targetId);
  if (fromIndex < 0 || rawTargetIndex < 0) {
    return items as T[];
  }

  const insertIndex = position === 'before' ? rawTargetIndex : rawTargetIndex + 1;
  if (insertIndex === fromIndex || insertIndex === fromIndex + 1) {
    return items as T[];
  }

  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  const adjustedIndex = fromIndex < insertIndex ? insertIndex - 1 : insertIndex;
  next.splice(adjustedIndex, 0, moved);
  return next;
}

export function resolveDropSlotFromRects(
  items: readonly ItemRectSnapshot[],
  sourceId: string,
  clientX: number,
  clientY: number,
  axis: 'horizontal' | 'vertical'
): DropSlot | null {
  if (items.length < 2) return null;
  const sourceIdx = items.findIndex((item) => item.id === sourceId);
  if (sourceIdx < 0) return null;

  let slot: DropSlot | null = null;
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    const midpoint =
      axis === 'horizontal' ? (item.left + item.right) / 2 : (item.top + item.bottom) / 2;
    const coord = axis === 'horizontal' ? clientX : clientY;
    if (coord < midpoint) {
      slot = { targetId: item.id, position: 'before' };
      break;
    }
  }

  if (!slot) {
    slot = { targetId: items[items.length - 1].id, position: 'after' };
  }

  const targetIdx = items.findIndex((item) => item.id === slot!.targetId);
  if (targetIdx < 0) return null;

  const insertIndex = slot.position === 'before' ? targetIdx : targetIdx + 1;
  if (insertIndex === sourceIdx || insertIndex === sourceIdx + 1) {
    return null;
  }

  return slot;
}
