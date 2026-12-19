export interface CanvasPositionedItemBounds {
  x: number;
  width: number;
}

export interface ResponsiveCanvasViewportInput {
  viewportWidth: number;
  items: ReadonlyArray<CanvasPositionedItemBounds>;
  hasMainContent?: boolean;
  manualZoomPercent: number;
  zoomPageWidth: boolean;
  leftSafeMargin?: number;
  rightMargin?: number;
  minAutoFitScale?: number;
}

export interface ResponsiveCanvasViewportResult {
  shiftX: number;
  effectiveScale: number;
  canvasMinWidth: number | undefined;
}

const DEFAULT_LEFT_SAFE_MARGIN = 8;
const DEFAULT_RIGHT_MARGIN = 16;
const DEFAULT_MIN_AUTO_FIT_SCALE = 0.65;
const PAGE_WIDTH_MIN_SCALE = 0.5;

export function computeResponsiveCanvasViewport(
  input: ResponsiveCanvasViewportInput
): ResponsiveCanvasViewportResult {
  const {
    viewportWidth,
    items,
    hasMainContent = false,
    manualZoomPercent,
    zoomPageWidth,
    leftSafeMargin = DEFAULT_LEFT_SAFE_MARGIN,
    rightMargin = DEFAULT_RIGHT_MARGIN,
    minAutoFitScale = DEFAULT_MIN_AUTO_FIT_SCALE,
  } = input;

  const baseScale = zoomPageWidth
    ? 1
    : Math.max(0.5, Math.min(2, manualZoomPercent / 100));

  if (items.length === 0) {
    return {
      shiftX: 0,
      effectiveScale: baseScale,
      canvasMinWidth: undefined,
    };
  }

  let rawMinLeft = hasMainContent ? 0 : Infinity;
  let rawMaxRight = 0;

  for (const item of items) {
    const x = Math.max(0, Number.isFinite(item.x) ? item.x : 0);
    const width = Math.max(0, Number.isFinite(item.width) ? item.width : 0);
    if (x < rawMinLeft) rawMinLeft = x;
    if (x + width > rawMaxRight) rawMaxRight = x + width;
  }

  if (!Number.isFinite(rawMinLeft)) rawMinLeft = 0;
  const requiredRight = Math.ceil(rawMaxRight + rightMargin);

  if (viewportWidth <= 0) {
    return {
      shiftX: 0,
      effectiveScale: baseScale,
      canvasMinWidth: requiredRight > 0 ? requiredRight : undefined,
    };
  }

  const shouldAutoFit =
    zoomPageWidth || (manualZoomPercent === 100 && requiredRight > viewportWidth);

  if (!shouldAutoFit) {
    return {
      shiftX: 0,
      effectiveScale: baseScale,
      canvasMinWidth:
        requiredRight * baseScale > viewportWidth + 1 ? requiredRight : undefined,
    };
  }

  if (requiredRight <= viewportWidth) {
    return {
      shiftX: 0,
      effectiveScale: 1,
      canvasMinWidth: undefined,
    };
  }

  const availableLeftSlack = Math.max(0, Math.floor(rawMinLeft - leftSafeMargin));
  const overflowX = Math.max(0, Math.ceil(requiredRight - viewportWidth));
  const shiftX = Math.min(availableLeftSlack, overflowX);
  const shiftedRight = Math.max(0, requiredRight - shiftX);

  if (shiftedRight <= viewportWidth) {
    return {
      shiftX,
      effectiveScale: 1,
      canvasMinWidth: undefined,
    };
  }

  const floorScale = zoomPageWidth ? PAGE_WIDTH_MIN_SCALE : minAutoFitScale;
  const rawFitScale = viewportWidth / shiftedRight;
  const effectiveScale = Math.max(
    floorScale,
    Math.min(1, Math.floor(rawFitScale * 1000) / 1000)
  );
  const canvasMinWidth =
    shiftedRight * effectiveScale > viewportWidth + 1 ? shiftedRight : undefined;

  return {
    shiftX,
    effectiveScale,
    canvasMinWidth,
  };
}

export function computeNewBoxPlacementOnCanvas(options: {
  relX: number;
  relY: number;
  shiftX: number;
  viewportWidth: number;
  defaultWidth?: number;
}): { x: number; y: number; width: number } {
  const { relX, relY, shiftX, viewportWidth, defaultWidth = 320 } = options;
  const y = Math.max(0, Math.round(relY - 26));
  const rawVisualX = Math.max(0, Math.round(relX - 10));

  if (viewportWidth > 0 && viewportWidth < 900) {
    const safeWidth = Math.max(
      180,
      Math.min(defaultWidth, Math.floor(viewportWidth - 16))
    );
    const maxVisualX = Math.max(0, Math.floor(viewportWidth - safeWidth - 8));
    const clampedVisualX = Math.min(rawVisualX, maxVisualX);
    return {
      x: Math.max(0, Math.round(clampedVisualX + shiftX)),
      y,
      width: safeWidth,
    };
  }

  return {
    x: Math.max(0, Math.round(rawVisualX + shiftX)),
    y,
    width: defaultWidth,
  };
}
