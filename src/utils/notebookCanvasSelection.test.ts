import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeGroupDragDelta,
  materializePastedCanvasItems,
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

test('materializePastedCanvasItems clones boxes at targetSpot preserving relative layout and fresh IDs', () => {
  let seq = 0;
  const result = materializePastedCanvasItems(
    {
      containers: [
        {
          id: 'nc_old_1',
          x: 100,
          y: 80,
          width: 340,
          htmlContent: '<p>Texto A</p>',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        {
          id: 'nc_old_2',
          x: 160,
          y: 130,
          width: 280,
          htmlContent: '<p>Texto B</p>',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      attachments: [
        {
          id: 'att_old_1',
          name: 'doc.pdf',
          size: 1024,
          mimeType: 'application/pdf',
          dataUrl: 'data:application/pdf;base64,AAA',
          addedAt: '2026-01-01T00:00:00.000Z',
          x: 220,
          y: 100,
          width: 148,
        },
      ],
    },
    {
      targetSpot: { x: 300, y: 200 },
      nowIso: '2026-12-18T10:00:00.000Z',
      generateId: (prefix) => `${prefix}_new_${++seq}`,
    }
  );

  assert.equal(result.containers.length, 2);
  assert.equal(result.attachments.length, 1);
  assert.equal(result.containers[0].id, 'nc_new_1');
  assert.equal(result.containers[0].x, 300);
  assert.equal(result.containers[0].y, 200);
  assert.equal(result.containers[0].width, 340);
  assert.equal(result.containers[0].htmlContent, '<p>Texto A</p>');
  assert.equal(result.containers[1].id, 'nc_new_2');
  assert.equal(result.containers[1].x, 360);
  assert.equal(result.containers[1].y, 250);
  assert.equal(result.attachments[0].id, 'att_new_3');
  assert.equal(result.attachments[0].x, 420);
  assert.equal(result.attachments[0].y, 220);
});

test('materializePastedCanvasItems applies default offset when targetSpot is omitted', () => {
  let seq = 0;
  const result = materializePastedCanvasItems(
    {
      containers: [
        {
          id: 'nc_1',
          x: 40,
          y: 60,
          width: 320,
          htmlContent: '<p>Box</p>',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      attachments: [],
    },
    {
      nowIso: '2026-12-18T10:00:00.000Z',
      generateId: (prefix) => `${prefix}_${++seq}`,
    }
  );

  assert.equal(result.containers[0].x, 64);
  assert.equal(result.containers[0].y, 84);
  assert.equal(result.containers[0].id, 'nc_1');
});
