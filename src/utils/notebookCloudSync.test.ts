import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCloudWorkspacePayload,
  classifySupabaseSyncError,
  diagnosticsToCloudStatus,
  evaluateMetadataFirstSync,
  getLiveSyncPollIntervalMs,
  inspectHeavyWorkspaceItems,
  isDefaultEmptyWorkspace,
  LIVE_SYNC_POLL_CONNECTED_MS,
  LIVE_SYNC_POLL_FALLBACK_MS,
  mergeIncomingRemoteWorkspace,
  optimizeWorkspaceImagesForCloud,
  resolveInitialWorkspaceSync,
  shouldAdoptCloudRevision,
  shouldAdoptRemoteWorkspace,
} from './notebookCloudSync';
import { createDefaultWorkspaceState } from './notebookStorage';

test('isDefaultEmptyWorkspace distinguishes untouched default workspace from edited notes', () => {
  const fresh = createDefaultWorkspaceState('2026-12-12T10:00:00.000Z');
  assert.equal(isDefaultEmptyWorkspace(fresh), true);

  const withNote = createDefaultWorkspaceState('2026-12-12T10:01:00.000Z');
  withNote.notebooks[0].tabs[0].pages[0].htmlContent = '<p>Nota importante SAP</p>';
  assert.equal(isDefaultEmptyWorkspace(withNote), false);

  const withContainer = createDefaultWorkspaceState('2026-12-12T10:01:00.000Z');
  withContainer.notebooks[0].tabs[0].pages[0].noteContainers = [
    {
      id: 'nc-1',
      x: 10,
      y: 20,
      width: 300,
      htmlContent: '<p>Bloco livre</p>',
      createdAt: '2026-12-12T10:01:00.000Z',
      updatedAt: '2026-12-12T10:01:00.000Z',
    },
  ];
  assert.equal(isDefaultEmptyWorkspace(withContainer), false);
});

test('resolveInitialWorkspaceSync loads cloud notes on a brand new device', () => {
  const cloudWs = createDefaultWorkspaceState('2026-12-10T10:00:00.000Z');
  cloudWs.notebooks[0].title = 'Caderno Produção';
  cloudWs.notebooks[0].tabs[0].pages[0].htmlContent = '<p>Anotação da nuvem</p>';

  const res = resolveInitialWorkspaceSync({
    local: null,
    cloud: { workspace: cloudWs, updatedAt: '2026-12-10T10:00:00.000Z' },
    hasPendingLocalChanges: false,
  });

  assert.equal(res.source, 'cloud');
  assert.equal(res.shouldSaveLocally, true);
  assert.equal(res.shouldPushToCloud, false);
  assert.equal(res.workspace.notebooks[0].title, 'Caderno Produção');
});

test('resolveInitialWorkspaceSync migrates existing local notes to cloud when cloud row does not exist yet', () => {
  const localWs = createDefaultWorkspaceState('2026-12-11T10:00:00.000Z');
  localWs.notebooks[0].tabs[0].pages[0].title = 'Roteiro Basis';

  const res = resolveInitialWorkspaceSync({
    local: localWs,
    cloud: null,
    hasPendingLocalChanges: false,
  });

  assert.equal(res.source, 'local');
  assert.equal(res.shouldPushToCloud, true);
  assert.equal(res.shouldSaveLocally, false);
});

test('resolveInitialWorkspaceSync prefers populated cloud workspace over untouched empty default local workspace', () => {
  const localEmpty = createDefaultWorkspaceState('2026-12-12T12:00:00.000Z');
  const cloudWs = createDefaultWorkspaceState('2026-12-01T08:00:00.000Z');
  cloudWs.notebooks[0].tabs[0].pages[0].htmlContent = '<p>Dados antigos na nuvem</p>';

  const res = resolveInitialWorkspaceSync({
    local: localEmpty,
    cloud: { workspace: cloudWs, updatedAt: '2026-12-01T08:00:00.000Z' },
    hasPendingLocalChanges: false,
  });

  assert.equal(res.source, 'cloud');
  assert.equal(res.shouldSaveLocally, true);
  assert.equal(res.shouldPushToCloud, false);
});

test('resolveInitialWorkspaceSync keeps newer offline local edits when pending sync flag is set', () => {
  const localWs = createDefaultWorkspaceState('2026-12-12T15:00:00.000Z');
  localWs.notebooks[0].tabs[0].pages[0].htmlContent = '<p>Edição offline mais recente</p>';

  const cloudWs = createDefaultWorkspaceState('2026-12-12T12:00:00.000Z');
  cloudWs.notebooks[0].tabs[0].pages[0].htmlContent = '<p>Versão anterior na nuvem</p>';

  const res = resolveInitialWorkspaceSync({
    local: localWs,
    cloud: { workspace: cloudWs, updatedAt: '2026-12-12T12:00:00.000Z' },
    hasPendingLocalChanges: true,
  });

  assert.equal(res.source, 'local');
  assert.equal(res.shouldPushToCloud, true);
  assert.equal(res.shouldSaveLocally, false);
});

test('resolveInitialWorkspaceSync adopts newer cloud edits from another device', () => {
  const localWs = createDefaultWorkspaceState('2026-12-12T10:00:00.000Z');
  localWs.notebooks[0].tabs[0].pages[0].htmlContent = '<p>Versão local antiga</p>';

  const cloudWs = createDefaultWorkspaceState('2026-12-12T14:00:00.000Z');
  cloudWs.notebooks[0].tabs[0].pages[0].htmlContent = '<p>Editado no celular</p>';

  const res = resolveInitialWorkspaceSync({
    local: localWs,
    cloud: { workspace: cloudWs, updatedAt: '2026-12-12T14:00:00.000Z' },
    hasPendingLocalChanges: false,
  });

  assert.equal(res.source, 'cloud');
  assert.equal(res.shouldSaveLocally, true);
  assert.equal(res.shouldPushToCloud, false);
});

test('shouldAdoptRemoteWorkspace only accepts strictly newer valid timestamps', () => {
  assert.equal(
    shouldAdoptRemoteWorkspace('2026-12-12T10:00:00.000Z', '2026-12-12T10:00:01.000Z'),
    true
  );
  assert.equal(
    shouldAdoptRemoteWorkspace('2026-12-12T10:00:00.000Z', '2026-12-12T10:00:00.000Z'),
    false
  );
  assert.equal(
    shouldAdoptRemoteWorkspace('2026-12-12T10:05:00.000Z', '2026-12-12T10:00:00.000Z'),
    false
  );
  assert.equal(shouldAdoptRemoteWorkspace(undefined, '2026-12-12T10:00:00.000Z'), true);
  assert.equal(shouldAdoptRemoteWorkspace('2026-12-12T10:00:00.000Z', ''), false);
});

test('shouldAdoptCloudRevision handles Postgres timestamp formatting and cross-device clock skew safely', () => {
  // Exact same instant formatted as +00:00 vs Z must NOT trigger redundant adoption
  assert.equal(
    shouldAdoptCloudRevision({
      localUpdatedAt: '2026-12-12T10:00:00.123Z',
      lastCloudUpdatedAt: '2026-12-12T10:00:00.123Z',
      remoteUpdatedAt: '2026-12-12T10:00:00.123+00:00',
      hasPendingLocalChanges: false,
    }),
    false
  );

  // Another device wrote a different revision with a slightly behind system clock while local is clean -> adopt
  assert.equal(
    shouldAdoptCloudRevision({
      localUpdatedAt: '2026-12-12T10:00:10.000Z',
      lastCloudUpdatedAt: '2026-12-12T10:00:10.000Z',
      remoteUpdatedAt: '2026-12-12T10:00:05.000Z',
      hasPendingLocalChanges: false,
    }),
    true
  );

  // When local has unsaved pending edits, do NOT overwrite with an older cloud revision
  assert.equal(
    shouldAdoptCloudRevision({
      localUpdatedAt: '2026-12-12T10:00:10.000Z',
      lastCloudUpdatedAt: '2026-12-12T10:00:00.000Z',
      remoteUpdatedAt: '2026-12-12T10:00:05.000Z',
      hasPendingLocalChanges: true,
    }),
    false
  );
});

test('mergeIncomingRemoteWorkspace updates content while preserving local active tab and page when still present', () => {
  const base = createDefaultWorkspaceState('2026-12-12T10:00:00.000Z');
  const nb = base.notebooks[0];
  const tab0 = nb.tabs[0];
  const tab1 = nb.tabs[1];

  const current = structuredClone(base);
  current.notebooks[0].activeTabId = tab1.id;
  current.notebooks[0].tabs[1].activePageId = tab1.pages[0].id;

  const remote = structuredClone(base);
  remote.updatedAt = '2026-12-12T10:02:00.000Z';
  remote.notebooks[0].activeTabId = tab0.id;
  remote.notebooks[0].tabs[0].pages[0].htmlContent = '<p>Alterado no outro computador</p>';
  remote.notebooks[0].tabs[1].pages[0].htmlContent = '<p>Atualização ao vivo na aba ARM</p>';

  const merged = mergeIncomingRemoteWorkspace(current, remote);

  assert.equal(merged.notebooks[0].activeTabId, tab1.id);
  assert.equal(merged.notebooks[0].tabs[1].activePageId, tab1.pages[0].id);
  assert.equal(
    merged.notebooks[0].tabs[0].pages[0].htmlContent,
    '<p>Alterado no outro computador</p>'
  );
  assert.equal(
    merged.notebooks[0].tabs[1].pages[0].htmlContent,
    '<p>Atualização ao vivo na aba ARM</p>'
  );

  // If the locally selected tab was deleted remotely, fall back to remote activeTabId
  const remoteDeletedTab = structuredClone(remote);
  remoteDeletedTab.notebooks[0].tabs = [remoteDeletedTab.notebooks[0].tabs[0]];
  remoteDeletedTab.notebooks[0].activeTabId = tab0.id;

  const mergedAfterDelete = mergeIncomingRemoteWorkspace(current, remoteDeletedTab);
  assert.equal(mergedAfterDelete.notebooks[0].activeTabId, tab0.id);
});

test('classifySupabaseSyncError distinguishes offline network failures from auth, RLS, table, schema, and payload errors', () => {
  const offlineDiag = classifySupabaseSyncError(null, false);
  assert.equal(offlineDiag.kind, 'network');
  assert.equal(diagnosticsToCloudStatus(offlineDiag), 'offline');

  const fetchDiag = classifySupabaseSyncError(
    {
      message: 'TypeError: Failed to fetch',
      details: 'TypeError: Failed to fetch at https://sap-basis.vercel.app/assets/index-DC1wGpNc.js:12:51169',
    },
    true
  );
  assert.equal(fetchDiag.kind, 'network');
  assert.equal(diagnosticsToCloudStatus(fetchDiag), 'offline');
  assert.equal(fetchDiag.message.includes('sap-basis.vercel.app'), false);

  const tableDiag = classifySupabaseSyncError(
    { code: 'PGRST205', message: "Could not find the table 'public.basisnote_workspaces' in the schema cache" },
    true
  );
  assert.equal(tableDiag.kind, 'table_missing');
  assert.equal(diagnosticsToCloudStatus(tableDiag), 'table_missing');

  const authDiag = classifySupabaseSyncError({ code: 'PGRST301', status: 401, message: 'JWT expired' }, true);
  assert.equal(authDiag.kind, 'auth');
  assert.equal(diagnosticsToCloudStatus(authDiag), 'error');

  const rlsDiag = classifySupabaseSyncError(
    { code: '42501', status: 403, message: 'new row violates row-level security policy' },
    true
  );
  assert.equal(rlsDiag.kind, 'permission');
  assert.equal(diagnosticsToCloudStatus(rlsDiag), 'error');

  const schemaDiag = classifySupabaseSyncError(
    { code: '42P10', message: 'there is no unique or exclusion constraint matching the ON CONFLICT specification' },
    true
  );
  assert.equal(schemaDiag.kind, 'schema');
  assert.equal(diagnosticsToCloudStatus(schemaDiag), 'error');

  const sizeDiag = classifySupabaseSyncError({ status: 413, message: 'Payload Too Large' }, true);
  assert.equal(sizeDiag.kind, 'payload_too_large');
  assert.equal(diagnosticsToCloudStatus(sizeDiag), 'error');

  const pausedDiag = classifySupabaseSyncError({ status: 540, message: 'Project is paused' }, true);
  assert.equal(pausedDiag.kind, 'network');
  assert.equal(diagnosticsToCloudStatus(pausedDiag), 'offline');
  assert.equal(pausedDiag.message.includes('pausado'), true);
});

test('buildCloudWorkspacePayload compacts or strips page version history without mutating the source workspace', () => {
  const ws = createDefaultWorkspaceState('2026-12-12T10:00:00.000Z');
  ws.notebooks[0].tabs[0].pages[0].versions = [
    { id: 'v1', title: 'T1', htmlContent: '<p>1</p>', savedAt: '2026-12-12T10:03:00.000Z' },
    { id: 'v2', title: 'T2', htmlContent: '<p>2</p>', savedAt: '2026-12-12T10:02:00.000Z' },
    { id: 'v3', title: 'T3', htmlContent: '<p>3</p>', savedAt: '2026-12-12T10:01:00.000Z' },
    { id: 'v4', title: 'T4', htmlContent: '<p>4</p>', savedAt: '2026-12-12T10:00:00.000Z' },
  ];

  const compact = buildCloudWorkspacePayload(ws, 'compact-versions');
  assert.equal(compact.notebooks[0].tabs[0].pages[0].versions?.length, 2);
  assert.equal(compact.notebooks[0].tabs[0].pages[0].versions?.[0].id, 'v1');
  assert.equal(ws.notebooks[0].tabs[0].pages[0].versions?.length, 4);

  const stripped = buildCloudWorkspacePayload(ws, 'no-versions');
  assert.equal(stripped.notebooks[0].tabs[0].pages[0].versions, undefined);
  assert.equal(ws.notebooks[0].tabs[0].pages[0].versions?.length, 4);
});

test('evaluateMetadataFirstSync skips full cloud JSONB download when local workspace is already up-to-date or pending push', () => {
  const localWithNotes = createDefaultWorkspaceState('2026-12-12T10:00:00.000Z');
  localWithNotes.notebooks[0].tabs[0].pages[0].htmlContent = '<p>Anotação já sincronizada</p>';

  // Exact same timestamp (even with Postgres +00:00 format) -> skip download!
  assert.equal(
    evaluateMetadataFirstSync({
      localUpdatedAt: localWithNotes.updatedAt,
      localIsDefaultEmpty: isDefaultEmptyWorkspace(localWithNotes),
      cloudRowUpdatedAt: '2026-12-12T10:00:00.000+00:00',
      hasPendingLocalChanges: false,
    }),
    'use-local-up-to-date'
  );

  // Cloud row doesn't exist yet -> push local without downloading
  assert.equal(
    evaluateMetadataFirstSync({
      localUpdatedAt: localWithNotes.updatedAt,
      localIsDefaultEmpty: isDefaultEmptyWorkspace(localWithNotes),
      cloudRowUpdatedAt: null,
      hasPendingLocalChanges: false,
    }),
    'push-local'
  );

  // Local has pending offline edits newer than cloud -> push local without downloading
  assert.equal(
    evaluateMetadataFirstSync({
      localUpdatedAt: localWithNotes.updatedAt,
      localIsDefaultEmpty: isDefaultEmptyWorkspace(localWithNotes),
      cloudRowUpdatedAt: '2026-12-12T09:50:00.000Z',
      hasPendingLocalChanges: true,
    }),
    'push-local'
  );

  // Cloud is newer than local -> fetch full workspace_data
  assert.equal(
    evaluateMetadataFirstSync({
      localUpdatedAt: localWithNotes.updatedAt,
      localIsDefaultEmpty: isDefaultEmptyWorkspace(localWithNotes),
      cloudRowUpdatedAt: '2026-12-12T10:05:00.000Z',
      hasPendingLocalChanges: false,
    }),
    'fetch-cloud'
  );

  // Local is empty default and cloud exists -> fetch cloud even if local timestamp is newer
  const localEmpty = createDefaultWorkspaceState('2026-12-12T12:00:00.000Z');
  assert.equal(
    evaluateMetadataFirstSync({
      localUpdatedAt: localEmpty.updatedAt,
      localIsDefaultEmpty: isDefaultEmptyWorkspace(localEmpty),
      cloudRowUpdatedAt: '2026-12-10T08:00:00.000Z',
      hasPendingLocalChanges: false,
    }),
    'fetch-cloud'
  );

  // No local workspace -> fetch cloud
  assert.equal(
    evaluateMetadataFirstSync({
      localUpdatedAt: undefined,
      localIsDefaultEmpty: true,
      cloudRowUpdatedAt: '2026-12-10T08:00:00.000Z',
      hasPendingLocalChanges: false,
    }),
    'fetch-cloud'
  );
});

test('getLiveSyncPollIntervalMs uses low-frequency intervals to minimize Supabase queries', () => {
  assert.equal(getLiveSyncPollIntervalMs(true), LIVE_SYNC_POLL_CONNECTED_MS);
  assert.equal(getLiveSyncPollIntervalMs(false), LIVE_SYNC_POLL_FALLBACK_MS);
  assert.ok(LIVE_SYNC_POLL_CONNECTED_MS >= 60_000);
  assert.ok(LIVE_SYNC_POLL_FALLBACK_MS >= 30_000);
  assert.ok(LIVE_SYNC_POLL_CONNECTED_MS > LIVE_SYNC_POLL_FALLBACK_MS);
});

test('inspectHeavyWorkspaceItems identifies the heaviest pages and attachments', () => {
  const ws = createDefaultWorkspaceState('2026-12-12T10:00:00.000Z');
  ws.notebooks[0].tabs[0].pages[0].title = 'Página Pesada';
  ws.notebooks[0].tabs[0].pages[0].attachments = [
    {
      id: 'att-big',
      name: 'evidencia_su53.pdf',
      size: 250_000,
      mimeType: 'application/pdf',
      dataUrl: `data:application/pdf;base64,${'A'.repeat(240_000)}`,
      addedAt: '2026-12-12T10:00:00.000Z',
    },
  ];

  const heavy = inspectHeavyWorkspaceItems(ws, 3);
  assert.equal(heavy.length, 1);
  assert.ok(heavy[0].label.includes('Página Pesada'));
  assert.ok(heavy[0].label.includes('evidencia_su53.pdf'));
});

test('optimizeWorkspaceImagesForCloud replaces oversized data images when compressed output is smaller', async () => {
  const ws = createDefaultWorkspaceState('2026-12-12T10:00:00.000Z');
  const bigPng = `data:image/png;base64,${'A'.repeat(60_000)}`;
  const smallWebp = `data:image/webp;base64,${'B'.repeat(8_000)}`;

  ws.notebooks[0].tabs[0].pages[0].htmlContent = `<p><img src="${bigPng}" /></p>`;
  ws.notebooks[0].tabs[0].pages[0].noteContainers = [
    {
      id: 'nc-img',
      x: 10,
      y: 10,
      width: 400,
      htmlContent: `<img src="${bigPng}" />`,
      createdAt: '2026-12-12T10:00:00.000Z',
      updatedAt: '2026-12-12T10:00:00.000Z',
    },
  ];

  const optimized = await optimizeWorkspaceImagesForCloud(ws, {
    compressDataUrl: async () => smallWebp,
  });

  assert.equal(
    optimized.notebooks[0].tabs[0].pages[0].htmlContent,
    `<p><img src="${smallWebp}" /></p>`
  );
  assert.equal(
    optimized.notebooks[0].tabs[0].pages[0].noteContainers?.[0].htmlContent,
    `<img src="${smallWebp}" />`
  );
  assert.equal(ws.notebooks[0].tabs[0].pages[0].htmlContent.includes(bigPng), true);
});
