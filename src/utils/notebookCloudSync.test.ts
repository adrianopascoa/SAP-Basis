import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isDefaultEmptyWorkspace,
  resolveInitialWorkspaceSync,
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
