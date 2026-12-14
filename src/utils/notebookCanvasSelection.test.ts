import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeGroupDragDelta,
  normalizeMarqueeRect,
  rectsIntersect,
} from './notebookCanvasSelection';

test('normalizeMarqueeRect handles dragging in any direction', () => {
  const box = normalizeMarqueeRect(300, 240, 100, 80);
  assert.deepEqual(box, {
    left: 100,
    top: 80,
    right: 300,
    bottom: 240,
    width: 200,
    height: 160,
  });
});

test('rectsIntersect detects overlap and rejects disjoint boxes', () => {
  const marquee = normalizeMarqueeRect(50, 50, 250, 200);
  assert.equal(rectsIntersect(marquee, { left: 200, top: 150, right: 400, bottom: 300 }), true);
  assert.equal(rectsIntersect(marquee, { left: 80, top: 80, right: 120, bottom: 120 }), true);
  assert.equal(rectsIntersect(marquee, { left: 260, top: 50, right: 350, bottom: 150 }), false);
  assert.equal(rectsIntersect(marquee, { left: 50, top: 210, right: 180, bottom: 260 }), false);
});

test('computeGroupDragDelta preserves relative layout and prevents any selected item from going negative', () => {
  const items = [
    { origX: 40, origY: 120 },
    { origX: 280, origY: 30 },
  ];
  assert.deepEqual(computeGroupDragDelta(items, -100, -80), { dx: -40, dy: -30 });
  assert.deepEqual(computeGroupDragDelta(items, 75.4, 24.6), { dx: 75, dy: 25 });
});
