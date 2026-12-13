import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clonePageUndoSnapshot,
  recordPageHistoryTransition,
  stepPageRedo,
  stepPageUndo,
  type PageUndoHistoryBucket,
} from './notebookUndo.ts';

function makePage(overrides: Partial<Parameters<typeof clonePageUndoSnapshot>[0]> = {}) {
  return clonePageUndoSnapshot({
    title: 'Página Teste',
    htmlContent: '',
    noteContainers: [],
    attachments: [],
    checklist: [],
    ...overrides,
  });
}

test('recordPageHistoryTransition tracks discrete element insertions (image, attachment, move) and undoes/redoes them accurately', () => {
  let bucket: PageUndoHistoryBucket = { past: [], future: [] };
  const s0 = makePage();

  // 1. Insert movable attachment tile at cursor
  const s1 = makePage({
    attachments: [
      {
        id: 'att-1',
        name: 'manual.pdf',
        size: 1024,
        mimeType: 'application/pdf',
        dataUrl: 'data:application/pdf;base64,AAA',
        addedAt: '2026-01-01T00:00:00.000Z',
        x: 40,
        y: 60,
        width: 148,
      },
    ],
  });
  const t1 = recordPageHistoryTransition({
    bucket,
    previousSnapshot: s0,
    nextSnapshot: s1,
    previousKind: 'discrete',
    previousTimestamp: 1000,
    nowTimestamp: 1200,
  });
  bucket = t1.bucket;
  assert.equal(bucket.past.length, 1);

  // 2. Insert image container
  const s2 = makePage({
    attachments: s1.attachments,
    noteContainers: [
      {
        id: 'nc-img',
        x: 200,
        y: 80,
        width: 340,
        htmlContent: '<p><img src="data:image/png;base64,BBB" alt="print" /></p>',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ],
  });
  const t2 = recordPageHistoryTransition({
    bucket,
    previousSnapshot: s1,
    nextSnapshot: s2,
    previousKind: t1.recordedKind,
    previousTimestamp: t1.recordedTimestamp,
    nowTimestamp: 1500,
  });
  bucket = t2.bucket;
  assert.equal(bucket.past.length, 2);

  // 3. Move attachment to a different spot
  const s3 = makePage({
    attachments: [{ ...s1.attachments[0], x: 320, y: 240 }],
    noteContainers: s2.noteContainers,
  });
  const t3 = recordPageHistoryTransition({
    bucket,
    previousSnapshot: s2,
    nextSnapshot: s3,
    previousKind: t2.recordedKind,
    previousTimestamp: t2.recordedTimestamp,
    nowTimestamp: 1800,
  });
  bucket = t3.bucket;
  assert.equal(bucket.past.length, 3);

  // Undo 1: restores attachment position
  const u1 = stepPageUndo(bucket, s3);
  assert.ok(u1.restored);
  assert.equal(u1.restored.attachments[0].x, 40);
  assert.equal(u1.restored.attachments[0].y, 60);
  assert.equal(u1.restored.noteContainers.length, 1);

  // Undo 2: removes inserted image container
  const u2 = stepPageUndo(u1.nextBucket, u1.restored);
  assert.ok(u2.restored);
  assert.equal(u2.restored.noteContainers.length, 0);
  assert.equal(u2.restored.attachments.length, 1);

  // Undo 3: removes inserted file attachment
  const u3 = stepPageUndo(u2.nextBucket, u2.restored);
  assert.ok(u3.restored);
  assert.equal(u3.restored.attachments.length, 0);

  // Redo 1: brings attachment back
  const r1 = stepPageRedo(u3.nextBucket, u3.restored);
  assert.ok(r1.restored);
  assert.equal(r1.restored.attachments.length, 1);
  assert.equal(r1.restored.attachments[0].name, 'manual.pdf');
});

test('recordPageHistoryTransition ignores empty containers and coalesces rapid typing while keeping structural insertions discrete', () => {
  let bucket: PageUndoHistoryBucket = { past: [], future: [] };

  // Empty container spawn produces identical normalized snapshot -> ignored
  const emptyPage = makePage({
    noteContainers: [
      {
        id: 'nc-empty',
        x: 50,
        y: 50,
        width: 240,
        htmlContent: '',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ],
  });
  const tEmpty = recordPageHistoryTransition({
    bucket,
    previousSnapshot: makePage(),
    nextSnapshot: emptyPage,
    previousKind: 'discrete',
    previousTimestamp: 1000,
    nowTimestamp: 1100,
  });
  assert.equal(tEmpty.didRecord, false);
  assert.equal(tEmpty.bucket.past.length, 0);

  // Rapid typing into container coalesces into one undo step
  const c1 = makePage({
    noteContainers: [
      {
        id: 'nc-1',
        x: 50,
        y: 50,
        width: 240,
        htmlContent: '<p>O</p>',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ],
  });
  const c2 = makePage({
    noteContainers: [
      {
        id: 'nc-1',
        x: 50,
        y: 50,
        width: 240,
        htmlContent: '<p>Olá</p>',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ],
  });
  const tType1 = recordPageHistoryTransition({
    bucket: tEmpty.bucket,
    previousSnapshot: emptyPage,
    nextSnapshot: c1,
    previousKind: 'discrete',
    previousTimestamp: 1100,
    nowTimestamp: 1300,
  });
  const tType2 = recordPageHistoryTransition({
    bucket: tType1.bucket,
    previousSnapshot: c1,
    nextSnapshot: c2,
    previousKind: tType1.recordedKind,
    previousTimestamp: tType1.recordedTimestamp,
    nowTimestamp: 1450,
  });
  assert.equal(tType2.bucket.past.length, 1);

  // Inserting a table or hr right after typing creates a discrete undo step
  const c3 = makePage({
    noteContainers: [
      {
        id: 'nc-1',
        x: 50,
        y: 50,
        width: 240,
        htmlContent: '<p>Olá</p><hr />',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ],
  });
  const tHr = recordPageHistoryTransition({
    bucket: tType2.bucket,
    previousSnapshot: c2,
    nextSnapshot: c3,
    previousKind: tType2.recordedKind,
    previousTimestamp: tType2.recordedTimestamp,
    nowTimestamp: 1550,
    forceDiscrete: true,
  });
  assert.equal(tHr.bucket.past.length, 2);

  const undoneHr = stepPageUndo(tHr.bucket, c3);
  assert.ok(undoneHr.restored);
  assert.equal(undoneHr.restored.noteContainers[0].htmlContent, '<p>Olá</p>');

  const undoneText = stepPageUndo(undoneHr.nextBucket, undoneHr.restored);
  assert.ok(undoneText.restored);
  assert.equal(undoneText.restored.noteContainers.length, 0);
});
