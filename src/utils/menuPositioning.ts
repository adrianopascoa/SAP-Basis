export interface ViewportClampInput {
  rect: { left: number; width: number; height: number };
  parentRect: { top: number; bottom: number; left: number; right: number } | null;
  shiftXCurrent: number;
  viewportWidth: number;
  viewportHeight: number;
  naturalHeight?: number;
  margin?: number;
  allowFlipVertical?: boolean;
}

export interface ViewportClampResult {
  shiftX: number;
  openUp: boolean;
  maxHeight: number | undefined;
}

export function computeDropdownViewportClamp({
  rect,
  parentRect,
  shiftXCurrent,
  viewportWidth,
  viewportHeight,
  naturalHeight,
  margin = 8,
  allowFlipVertical = true,
}: ViewportClampInput): ViewportClampResult {
  const unshiftedLeft = rect.left - shiftXCurrent;
  const unshiftedRight = unshiftedLeft + rect.width;

  let shiftX = 0;
  if (unshiftedRight > viewportWidth - margin) {
    shiftX = viewportWidth - margin - unshiftedRight;
  }
  if (unshiftedLeft + shiftX < margin) {
    shiftX = margin - unshiftedLeft;
  }

  let openUp = false;
  let maxHeight: number | undefined = undefined;

  if (parentRect) {
    const spaceBelow = viewportHeight - parentRect.bottom - 12;
    const spaceAbove = parentRect.top - 12;
    const resolvedHeight = Math.min(naturalHeight ?? rect.height, 540);
    const shouldFlip =
      allowFlipVertical && spaceBelow < resolvedHeight && spaceAbove > spaceBelow;
    const avail = Math.max(180, shouldFlip ? spaceAbove : spaceBelow);
    openUp = shouldFlip;
    maxHeight = avail < resolvedHeight ? avail : undefined;
  }

  return { shiftX, openUp, maxHeight };
}

export function computeSubmenuSide(
  parentRect: { left: number; right: number },
  submenuWidth: number,
  viewportWidth: number,
  margin = 8
): 'left' | 'right' {
  const fitsRight = parentRect.right + submenuWidth + 6 <= viewportWidth - margin;
  if (fitsRight) return 'right';
  const fitsLeft = parentRect.left - submenuWidth - 6 >= margin;
  if (fitsLeft) return 'left';
  return parentRect.left >= viewportWidth - parentRect.right ? 'left' : 'right';
}
