import test from 'node:test';
import assert from 'node:assert/strict';
import {
  reorderByDropSlot,
  resolveDropSlotFromRects,
  type ItemRectSnapshot,
} from './notebookReorder.ts';

test('reorderByDropSlot moves items forward, backward, to edges, and preserves reference on no-op', () => {
  const initial = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }];

  // Move 'b' before 'a' -> [b, a, c, d]
  assert.deepEqual(
    reorderByDropSlot(initial, 'b', 'a', 'before').map((x) => x.id),
    ['b', 'a', 'c', 'd']
  );

  // Move 'b' after 'c' -> [a, c, b, d]
  assert.deepEqual(
    reorderByDropSlot(initial, 'b', 'c', 'after').map((x) => x.id),
    ['a', 'c', 'b', 'd']
  );

  // Move 'a' after 'd' -> [b, c, d, a]
  assert.deepEqual(
    reorderByDropSlot(initial, 'a', 'd', 'after').map((x) => x.id),
    ['b', 'c', 'd', 'a']
  );

  // Move 'd' before 'b' -> [a, d, b, c]
  assert.deepEqual(
    reorderByDropSlot(initial, 'd', 'b', 'before').map((x) => x.id),
    ['a', 'd', 'b', 'c']
  );

  // No-op drops (same slot) return exact same array reference
  assert.equal(reorderByDropSlot(initial, 'b', 'a', 'after'), initial);
  assert.equal(reorderByDropSlot(initial, 'b', 'b', 'before'), initial);
  assert.equal(reorderByDropSlot(initial, 'b', 'b', 'after'), initial);
  assert.equal(reorderByDropSlot(initial, 'b', 'c', 'before'), initial);
  assert.equal(reorderByDropSlot(initial, 'missing', 'a', 'before'), initial);
});

test('resolveDropSlotFromRects resolves horizontal tab drop slots and suppresses no-ops', () => {
  const tabs: ItemRectSnapshot[] = [
    { id: 't1', left: 0, right: 100, top: 0, bottom: 32 },
    { id: 't2', left: 104, right: 204, top: 0, bottom: 32 },
    { id: 't3', left: 208, right: 308, top: 0, bottom: 32 },
  ];

  // Dragging t1 (idx 0):
  assert.equal(resolveDropSlotFromRects(tabs, 't1', 20, 16, 'horizontal'), null); // before t1 (no-op)
  assert.equal(resolveDropSlotFromRects(tabs, 't1', 120, 16, 'horizontal'), null); // before t2 (no-op)
  assert.deepEqual(resolveDropSlotFromRects(tabs, 't1', 220, 16, 'horizontal'), {
    targetId: 't3',
    position: 'before',
  });
  assert.deepEqual(resolveDropSlotFromRects(tabs, 't1', 290, 16, 'horizontal'), {
    targetId: 't3',
    position: 'after',
  });

  // Dragging t3 (idx 2):
  assert.deepEqual(resolveDropSlotFromRects(tabs, 't3', 10, 16, 'horizontal'), {
    targetId: 't1',
    position: 'before',
  });
  assert.deepEqual(resolveDropSlotFromRects(tabs, 't3', 120, 16, 'horizontal'), {
    targetId: 't2',
    position: 'before',
  });
  assert.equal(resolveDropSlotFromRects(tabs, 't3', 220, 16, 'horizontal'), null);
  assert.equal(resolveDropSlotFromRects(tabs, 't3', 290, 16, 'horizontal'), null);
});

test('resolveDropSlotFromRects resolves vertical page drop slots and handles single-item list', () => {
  const pages: ItemRectSnapshot[] = [
    { id: 'p1', left: 0, right: 200, top: 0, bottom: 40 },
    { id: 'p2', left: 0, right: 200, top: 41, bottom: 81 },
    { id: 'p3', left: 0, right: 200, top: 82, bottom: 122 },
  ];

  assert.equal(resolveDropSlotFromRects([pages[0]], 'p1', 50, 10, 'vertical'), null);

  assert.deepEqual(resolveDropSlotFromRects(pages, 'p2', 50, 10, 'vertical'), {
    targetId: 'p1',
    position: 'before',
  });
  assert.equal(resolveDropSlotFromRects(pages, 'p2', 50, 55, 'vertical'), null);
  assert.deepEqual(resolveDropSlotFromRects(pages, 'p2', 50, 115, 'vertical'), {
    targetId: 'p3',
    position: 'after',
  });
});
