import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeNewBoxPlacementOnCanvas,
  computeResponsiveCanvasViewport,
} from './notebookCanvasLayout';

test('computeResponsiveCanvasViewport leaves desktop layout untouched when content fits', () => {
  const result = computeResponsiveCanvasViewport({
    viewportWidth: 1040,
    items: [{ x: 430, width: 360 }],
    manualZoomPercent: 100,
    zoomPageWidth: false,
  });

  assert.equal(result.shiftX, 0);
  assert.equal(result.effectiveScale, 1);
  assert.equal(result.canvasMinWidth, undefined);
});

test('computeResponsiveCanvasViewport shifts right-offset container losslessly on tablet without shrinking text', () => {
  const result = computeResponsiveCanvasViewport({
    viewportWidth: 660,
    items: [{ x: 430, width: 360 }],
    manualZoomPercent: 100,
    zoomPageWidth: false,
  });

  // requiredRight = 790 + 16 = 806; overflow = 146; slack = 422 -> shiftX = 146
  assert.equal(result.shiftX, 146);
  assert.equal(result.effectiveScale, 1);
  assert.equal(result.canvasMinWidth, undefined);
  assert.equal(430 - result.shiftX + 360 <= 660, true);
});

test('computeResponsiveCanvasViewport scales gently when multi-column boxes exceed tablet width', () => {
  const result = computeResponsiveCanvasViewport({
    viewportWidth: 660,
    items: [
      { x: 20, width: 320 },
      { x: 380, width: 340 },
    ],
    manualZoomPercent: 100,
    zoomPageWidth: false,
  });

  assert.equal(result.shiftX, 12);
  assert.ok(result.effectiveScale < 1 && result.effectiveScale >= 0.85);
  assert.equal(result.canvasMinWidth, undefined);
});

test('computeResponsiveCanvasViewport respects min scale floor and enables horizontal scroll for huge canvases', () => {
  const result = computeResponsiveCanvasViewport({
    viewportWidth: 660,
    items: [{ x: 20, width: 1500 }],
    manualZoomPercent: 100,
    zoomPageWidth: false,
  });

  assert.equal(result.shiftX, 12);
  assert.equal(result.effectiveScale, 0.65);
  assert.equal(result.canvasMinWidth, 1524);
});

test('computeResponsiveCanvasViewport does not shift containers over legacy flow text', () => {
  const result = computeResponsiveCanvasViewport({
    viewportWidth: 660,
    items: [{ x: 430, width: 360 }],
    hasMainContent: true,
    manualZoomPercent: 100,
    zoomPageWidth: false,
  });

  assert.equal(result.shiftX, 0);
  assert.ok(result.effectiveScale < 1 && result.effectiveScale >= 0.8);
});

test('computeResponsiveCanvasViewport respects manual zoom when user explicitly zooms', () => {
  const result = computeResponsiveCanvasViewport({
    viewportWidth: 660,
    items: [{ x: 430, width: 360 }],
    manualZoomPercent: 125,
    zoomPageWidth: false,
  });

  assert.equal(result.shiftX, 0);
  assert.equal(result.effectiveScale, 1.25);
  assert.equal(result.canvasMinWidth, 806);
});

test('computeNewBoxPlacementOnCanvas clamps newly spawned boxes inside tablet viewport', () => {
  const placed = computeNewBoxPlacementOnCanvas({
    relX: 550,
    relY: 120,
    shiftX: 100,
    viewportWidth: 660,
  });

  assert.equal(placed.width, 320);
  // Visual x is clamped to 660 - 320 - 8 = 332; logical x = 332 + 100 = 432
  assert.equal(placed.x, 432);
  assert.equal(placed.y, 94);
});
