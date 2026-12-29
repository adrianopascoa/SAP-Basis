import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildFullBackupJson,
  parseFullBackupJson,
  summarizeFullBackup,
} from './fullBackup';
import { createDefaultWorkspaceState } from './notebookStorage';

test('buildFullBackupJson and parseFullBackupJson round-trip all user modules safely', () => {
  const ws = createDefaultWorkspaceState('2026-12-29T10:00:00.000Z');
  const json = buildFullBackupJson({
    notebookWorkspace: ws,
    history: [
      {
        id: 'hist-1',
        createdAt: '2026-12-29T10:00:00.000Z',
        area: 'GERAIS',
        moduleLabel: 'Logs Gerais',
        actionLabel: 'Aviso',
        chamado: 'INC001',
        solicitante: 'Maria',
        content: 'Conteúdo de teste',
      },
    ],
    customImportantLinks: [
      { id: 'lnk-1', label: 'Portal', url: 'https://portal.empresa.com' },
      { id: 'lnk-bad', label: 'XSS', url: 'javascript:alert(1)' },
    ],
    customGeneralTemplates: [
      {
        id: 'custom-tpl-1',
        title: 'Meu Modelo',
        description: 'Desc',
        hasGreeting: true,
        bodyTemplate: 'Corpo do modelo',
        updatedAt: '2026-12-29T10:00:00.000Z',
      },
    ],
    favoriteGeneralIds: ['tpl-1', 'tpl-1', 'custom-tpl-1'],
    signature: 'Atenciosamente,\nEquipe BASIS',
    theme: 'black',
    exportedAt: '2026-12-29T12:00:00.000Z',
  });

  const parsed = parseFullBackupJson(json);
  assert.ok(parsed);
  assert.equal(parsed.data.theme, 'black');
  assert.equal(parsed.data.signature, 'Atenciosamente,\nEquipe BASIS');
  assert.equal(parsed.data.history.length, 1);
  // Unsafe javascript: URL is stripped automatically
  assert.equal(parsed.data.customImportantLinks.length, 1);
  assert.equal(parsed.data.customGeneralTemplates.length, 1);
  assert.equal(parsed.data.favoriteGeneralIds.length, 2);
  assert.ok(parsed.data.notebookWorkspace);

  const summary = summarizeFullBackup(parsed);
  assert.equal(summary.notebooksCount, ws.notebooks.length);
  assert.equal(summary.historyCount, 1);
  assert.equal(summary.linksCount, 1);
  assert.equal(summary.templatesCount, 1);
  assert.equal(summary.favoritesCount, 2);
  assert.equal(summary.hasSignature, true);
  assert.equal(summary.theme, 'black');
});

test('parseFullBackupJson rejects invalid JSON and unrecognized schemas', () => {
  assert.equal(parseFullBackupJson('{bad json'), null);
  assert.equal(parseFullBackupJson('{"kind":"other","version":1,"data":{}}'), null);
  assert.equal(parseFullBackupJson('{"kind":"sap-basis-full-backup","version":99,"data":{}}'), null);
});
