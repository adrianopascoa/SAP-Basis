import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NOTEBOOK_TRASH_RETENTION_DAYS,
  TAB_COLOR_MAP,
  TAB_COLOR_ORDER,
  clearVersionsInNotebook,
  clearVersionsInTab,
  coerceSafeAttachmentDataUrl,
  computeNextReminderDueAt,
  countNotebookPageVersions,
  countTabPageVersions,
  createDefaultNotebookState,
  createDefaultWorkspaceState,
  createEmptyNotebookItem,
  createPageVersionSnapshot,
  createSectionPasswordHash,
  exportNotebookBackupJson,
  exportSectionBackupJson,
  exportWorkspaceBackupJson,
  formatPtBrPageTimestamp,
  getCachedNotebookWorkspaceForUser,
  getDueReminders,
  getNotebookUserKey,
  getTrashDaysRemaining,
  hasPageSnapshotContent,
  hashSectionPassword,
  importBackupToWorkspace,
  importNotebookBackupJson,
  isLegacySectionPasswordHash,
  isSafeAttachmentDataUrl,
  loadStoredNotebookWorkspaceSync,
  moveNotebookToTrash,
  parseNotebookState,
  parseNotebookWorkspaceState,
  restoreNotebookFromTrash,
  saveNotebookWorkspaceForUser,
  upsertAutoPageVersion,
  verifySectionPassword,
} from './notebookStorage';
import {
  buildHtmlTableMarkup,
  escapeHtmlText,
  NOTEBOOK_PAGE_TEMPLATES,
  stripHtmlToPlainText,
} from './notebookEditor';
import type { NotebookReminder } from '../types/notebook';

test('getNotebookUserKey derives stable lowercase per-user keys', () => {
  assert.equal(
    getNotebookUserKey({ email: '  Adriano.Pascoa@Empresa.com ', id: 'usr-1' }),
    'adriano.pascoa@empresa.com'
  );
  assert.equal(getNotebookUserKey({ id: ' usr-42 ' }), 'usr-42');
  assert.equal(getNotebookUserKey(null), 'local-default');
});

test('createDefaultNotebookState and export/import backup preserve structure and sanitize invalid payloads', () => {
  const state = createDefaultNotebookState('2026-12-11T10:00:00.000Z');
  assert.equal(state.tabs.length, 3);
  assert.equal(state.tabs[0].name, 'Anotações gerais');
  assert.equal(state.tabs[1].name, 'ARM');
  assert.equal(state.tabs[2].name, 'BRM');

  const json = exportNotebookBackupJson(state);
  const imported = importNotebookBackupJson(json);
  assert.ok(imported);
  assert.equal(imported.notebookTitle, 'Caderno SAP BASIS');
  assert.equal(imported.tabs.length, 3);
  assert.equal(imported.tabs[0].pages[0].checklist.length, 0);

  assert.equal(importNotebookBackupJson('{not valid json'), null);
  assert.equal(parseNotebookState({ tabs: [] }), null);
  assert.equal(parseNotebookState(null), null);
});

test('parseNotebookState normalizes malformed colors, attachments, and missing active IDs', () => {
  const parsed = parseNotebookState({
    notebookTitle: '  ',
    activeTabId: 'missing-tab',
    tabs: [
      {
        id: 'tab-1',
        name: 'Seção Custom',
        color: 'invalid-color',
        activePageId: 'missing-page',
        pages: [
          {
            id: 'pg-1',
            title: 'Notas',
            htmlContent: '<p>Texto</p>',
            checklist: [
              { id: 'c1', text: 'Item válido', done: true, priority: 'alta' },
              { id: 'c2', text: 123 },
            ],
            attachments: [
              {
                id: 'a1',
                name: 'evidencia.txt',
                size: 120,
                mimeType: 'text/plain',
                dataUrl: 'data:text/plain;base64,QQ==',
              },
              {
                id: 'a2',
                name: 'inseguro.html',
                size: 10,
                mimeType: 'text/html',
                dataUrl: 'javascript:alert(1)',
              },
            ],
          },
        ],
      },
    ],
    reminders: [
      {
        id: 'rem-1',
        title: 'Cobrar GRC',
        dueAt: '2026-12-11T14:00:00.000Z',
        repeat: 'daily',
        priority: 'alta',
        completed: false,
      },
      { title: '', dueAt: '2026-12-11T14:00:00.000Z' },
    ],
  });

  assert.ok(parsed);
  assert.equal(parsed.notebookTitle, 'Caderno SAP BASIS');
  assert.equal(parsed.activeTabId, 'tab-1');
  assert.equal(parsed.tabs[0].color, 'azul');
  assert.equal(parsed.tabs[0].activePageId, 'pg-1');
  assert.equal(parsed.tabs[0].pages[0].checklist.length, 1);
  assert.equal(parsed.tabs[0].pages[0].attachments.length, 1);
  assert.equal(parsed.tabs[0].pages[0].attachments[0].name, 'evidencia.txt');
  assert.equal(parsed.reminders.length, 1);
});

test('OneNote color palette contains all 17 colors from attachment with accelerators', () => {
  assert.equal(TAB_COLOR_ORDER.length, 17);
  assert.deepEqual(TAB_COLOR_ORDER, [
    'azul',
    'amarelo',
    'verde',
    'vermelho',
    'roxo',
    'ciano',
    'laranja',
    'magenta',
    'nevoa_azul',
    'nevoa_lilas',
    'marrom_claro',
    'limao',
    'maca',
    'azul_petroleo',
    'giz_vermelho',
    'prateado',
    'nenhum',
  ]);
  assert.equal(TAB_COLOR_MAP.azul.label, 'Azul');
  assert.equal(TAB_COLOR_MAP.prateado.isSilver, true);
  assert.equal(TAB_COLOR_MAP.nenhum.isNone, true);
});

test('reminder recurrence and due filtering behave accurately', () => {
  const base = '2026-12-11T10:00:00.000Z';
  assert.equal(computeNextReminderDueAt(base, 'none'), null);
  assert.equal(computeNextReminderDueAt(base, 'daily'), '2026-12-12T10:00:00.000Z');
  assert.equal(computeNextReminderDueAt(base, 'weekly'), '2026-12-18T10:00:00.000Z');

  const reminders: NotebookReminder[] = [
    {
      id: 'r1',
      title: 'Atrasado não disparado',
      dueAt: '2026-12-11T09:00:00.000Z',
      repeat: 'none',
      priority: 'alta',
      completed: false,
      createdAt: base,
    },
    {
      id: 'r2',
      title: 'Já disparado',
      dueAt: '2026-12-11T09:00:00.000Z',
      repeat: 'none',
      priority: 'media',
      completed: false,
      firedAt: '2026-12-11T09:01:00.000Z',
      createdAt: base,
    },
    {
      id: 'r3',
      title: 'Concluído',
      dueAt: '2026-12-11T08:00:00.000Z',
      repeat: 'none',
      priority: 'baixa',
      completed: true,
      createdAt: base,
    },
    {
      id: 'r4',
      title: 'Futuro',
      dueAt: '2026-12-11T12:00:00.000Z',
      repeat: 'none',
      priority: 'media',
      completed: false,
      createdAt: base,
    },
  ];

  const nowMs = new Date('2026-12-11T10:00:00.000Z').getTime();
  const due = getDueReminders(reminders, nowMs);
  assert.deepEqual(
    due.map((r) => r.id),
    ['r1']
  );

  const ts = formatPtBrPageTimestamp(base);
  assert.ok(ts.dateLabel.includes('2026'));
  assert.ok(ts.timeLabel.includes(':'));
});

test('notebookEditor helpers escape HTML, build clamped tables, and expose templates', () => {
  assert.equal(escapeHtmlText('<script>"&\''), '&lt;script&gt;&quot;&amp;&#39;');
  assert.equal(stripHtmlToPlainText('<h2>Título</h2><p>Corpo da nota</p>'), 'Título Corpo da nota');

  const tableHtml = buildHtmlTableMarkup(3, 4);
  assert.ok(tableHtml.includes('<th>Coluna 4</th>'));
  assert.equal((tableHtml.match(/<tr>/g) || []).length, 3);

  assert.ok(NOTEBOOK_PAGE_TEMPLATES.length >= 4);
});

test('hashSectionPassword, passwordHash normalization, and exportSectionBackupJson work reliably', async () => {
  const hash1 = await hashSectionPassword('segredo-sap');
  const hash2 = await hashSectionPassword('segredo-sap');
  const hash3 = await hashSectionPassword('outra-senha');
  assert.equal(hash1, hash2);
  assert.notEqual(hash1, hash3);

  const state = createDefaultNotebookState('2026-12-11T10:00:00.000Z');
  state.tabs[0].passwordHash = hash1;
  const parsed = parseNotebookState(state);
  assert.ok(parsed);
  assert.equal(parsed.tabs[0].passwordHash, hash1);

  const exportedSection = JSON.parse(exportSectionBackupJson(parsed.tabs[0])) as {
    app: string;
    section: { name: string; passwordHash?: string };
  };
  assert.equal(exportedSection.app, 'SAP-BASIS-Notebook-Section');
  assert.equal(exportedSection.section.name, 'Anotações gerais');
  assert.equal(exportedSection.section.passwordHash, hash1);
});

test('multi-notebook creation, deletion to 30-day trash, expiration purging, and restoration work properly', () => {
  const baseMs = Date.parse('2026-12-01T12:00:00.000Z');
  const ws = createDefaultWorkspaceState('2026-12-01T12:00:00.000Z');
  assert.equal(ws.version, 2);
  assert.equal(ws.notebooks.length, 1);

  const second = createEmptyNotebookItem('Projeto S/4HANA', '2026-12-01T12:05:00.000Z');
  const withTwo = {
    ...ws,
    notebooks: [...ws.notebooks, second],
    activeNotebookId: second.id,
  };

  // Delete second notebook -> moves to 30-day trash and activates first notebook
  const afterDelete = moveNotebookToTrash(withTwo, second.id, baseMs);
  assert.equal(afterDelete.notebooks.length, 1);
  assert.equal(afterDelete.activeNotebookId, ws.notebooks[0].id);
  assert.equal(afterDelete.trashedNotebooks.length, 1);
  assert.equal(afterDelete.trashedNotebooks[0].notebook.title, 'Projeto S/4HANA');
  assert.equal(
    getTrashDaysRemaining(afterDelete.trashedNotebooks[0].expiresAt, baseMs),
    NOTEBOOK_TRASH_RETENTION_DAYS
  );

  // At 29 days, trashed notebook is still preserved and restorable
  const day29Ms = baseMs + 29 * 24 * 60 * 60 * 1000;
  const parsedDay29 = parseNotebookWorkspaceState(afterDelete, day29Ms);
  assert.ok(parsedDay29);
  assert.equal(parsedDay29.trashedNotebooks.length, 1);
  assert.equal(getTrashDaysRemaining(parsedDay29.trashedNotebooks[0].expiresAt, day29Ms), 1);

  const restored = restoreNotebookFromTrash(parsedDay29, second.id, day29Ms);
  assert.equal(restored.notebooks.length, 2);
  assert.equal(restored.activeNotebookId, second.id);
  assert.equal(restored.trashedNotebooks.length, 0);

  // At 30 days + 1ms, expired trashed entries are automatically purged
  const day31Ms = baseMs + 30 * 24 * 60 * 60 * 1000 + 1;
  const parsedExpired = parseNotebookWorkspaceState(afterDelete, day31Ms);
  assert.ok(parsedExpired);
  assert.equal(parsedExpired.trashedNotebooks.length, 0);

  // Backup export/import preserves multi-notebook workspace and upgrades v1 backups
  const exportedWsJson = exportWorkspaceBackupJson(restored);
  const reimportedWs = importBackupToWorkspace(exportedWsJson);
  assert.ok(reimportedWs);
  assert.equal(reimportedWs.notebooks.length, 2);

  const legacyV1Json = exportNotebookBackupJson(createDefaultNotebookState('2026-12-01T10:00:00.000Z'));
  const upgradedFromV1 = importBackupToWorkspace(legacyV1Json);
  assert.ok(upgradedFromV1);
  assert.equal(upgradedFromV1.version, 2);
  assert.equal(upgradedFromV1.notebooks.length, 1);
  assert.equal(upgradedFromV1.notebooks[0].tabs.length, 3);
});

test('page indentLevel, isUnread, and version snapshots normalize and deduplicate accurately', () => {
  let versions = createPageVersionSnapshot(
    { title: 'Página 1', htmlContent: '<p>v1</p>', versions: [] },
    '2026-12-11T09:00:00.000Z'
  );
  assert.equal(versions.length, 1);
  assert.equal(versions[0].title, 'Página 1');

  // Identical consecutive snapshot should deduplicate
  const deduped = createPageVersionSnapshot(
    { title: 'Página 1', htmlContent: '<p>v1</p>', versions },
    '2026-12-11T09:05:00.000Z'
  );
  assert.equal(deduped.length, 1);

  // Add 16 more distinct versions -> capped at 15 most recent
  for (let i = 2; i <= 17; i += 1) {
    versions = createPageVersionSnapshot(
      { title: `Página ${i}`, htmlContent: `<p>v${i}</p>`, versions },
      `2026-12-11T10:${String(i).padStart(2, '0')}:00.000Z`
    );
  }
  assert.equal(versions.length, 15);
  assert.equal(versions[0].title, 'Página 17');

  const parsed = parseNotebookState({
    tabs: [
      {
        id: 't1',
        name: 'Seção',
        color: 'azul',
        activePageId: 'p1',
        pages: [
          {
            id: 'p1',
            title: 'Subpágina',
            htmlContent: '<p>conteúdo</p>',
            indentLevel: 2,
            isUnread: true,
            versions,
          },
          {
            id: 'p2',
            title: 'Inválida',
            htmlContent: '',
            indentLevel: 99,
            isUnread: false,
          },
        ],
      },
    ],
  });

  assert.ok(parsed);
  assert.equal(parsed.tabs[0].pages[0].indentLevel, 2);
  assert.equal(parsed.tabs[0].pages[0].isUnread, true);
  assert.equal(parsed.tabs[0].pages[0].versions?.length, 15);
  assert.equal(parsed.tabs[0].pages[1].indentLevel, undefined);
  assert.equal(parsed.tabs[0].pages[1].isUnread, undefined);
});

test('noteContainers normalize geometry and trigger distinct version snapshots', () => {
  const baseContainers = [
    {
      id: 'nc-1',
      x: 120.4,
      y: -15,
      width: 90,
      htmlContent: '<p>Bloco flutuante</p>',
      createdAt: '2026-12-12T10:00:00.000Z',
      updatedAt: '2026-12-12T10:00:00.000Z',
    },
  ];

  const parsed = parseNotebookState({
    tabs: [
      {
        id: 't1',
        name: 'Seção',
        color: 'azul',
        activePageId: 'p1',
        pages: [
          {
            id: 'p1',
            title: 'Canvas Livre',
            htmlContent: '',
            noteContainers: baseContainers,
          },
        ],
      },
    ],
  });

  assert.ok(parsed);
  const nc = parsed.tabs[0].pages[0].noteContainers?.[0];
  assert.ok(nc);
  assert.equal(nc.x, 120);
  assert.equal(nc.y, 0);
  assert.equal(nc.width, 140);
  assert.equal(nc.htmlContent, '<p>Bloco flutuante</p>');

  const v1 = createPageVersionSnapshot(
    { title: 'Canvas Livre', htmlContent: '', noteContainers: [nc], versions: [] },
    '2026-12-12T10:05:00.000Z'
  );
  assert.equal(v1.length, 1);

  const deduped = createPageVersionSnapshot(
    { title: 'Canvas Livre', htmlContent: '', noteContainers: [nc], versions: v1 },
    '2026-12-12T10:06:00.000Z'
  );
  assert.equal(deduped.length, 1);

  const v2 = createPageVersionSnapshot(
    {
      title: 'Canvas Livre',
      htmlContent: '',
      noteContainers: [{ ...nc, htmlContent: '<p>Bloco atualizado</p>' }],
      versions: deduped,
    },
    '2026-12-12T10:07:00.000Z'
  );
  assert.equal(v2.length, 2);
});

test('upsertAutoPageVersion automatically snapshots non-empty pages, throttles bursts, and clears by section or notebook', () => {
  assert.equal(hasPageSnapshotContent({ title: '  ', htmlContent: '<p><br></p>' }), false);
  assert.equal(hasPageSnapshotContent({ title: '', htmlContent: '<p>Nota SAP</p>' }), true);

  // Empty pages do not create auto-versions
  const emptyResult = upsertAutoPageVersion(
    { title: '', htmlContent: '<p></p>', versions: undefined },
    '2026-12-12T12:00:00.000Z',
    'Adriano'
  );
  assert.equal(emptyResult, undefined);

  // First non-empty edit auto-saves version 1 immediately
  const v1 = upsertAutoPageVersion(
    { title: 'Runbook', htmlContent: '<p>Passo 1</p>', versions: undefined },
    '2026-12-12T12:00:00.000Z',
    'Adriano'
  );
  assert.ok(v1);
  assert.equal(v1.length, 1);
  assert.equal(v1[0].editedBy, 'Adriano');

  // Edit within throttle window (< 10s) preserves existing reference
  const throttled = upsertAutoPageVersion(
    { title: 'Runbook', htmlContent: '<p>Passo 1 + 2</p>', versions: v1 },
    '2026-12-12T12:00:05.000Z',
    'Adriano',
    10_000
  );
  assert.equal(throttled, v1);

  // Edit after interval (>= 10s) creates new auto-saved version
  const v2 = upsertAutoPageVersion(
    { title: 'Runbook', htmlContent: '<p>Passo 1 + 2</p>', versions: v1 },
    '2026-12-12T12:00:12.000Z',
    'Adriano',
    10_000
  );
  assert.ok(v2);
  assert.equal(v2.length, 2);

  // Count and clear by section & notebook (respecting locked tabs)
  const nb = createEmptyNotebookItem('Meu Bloco', '2026-12-12T12:00:00.000Z');
  nb.tabs = [
    {
      ...nb.tabs[0],
      id: 'sec-1',
      pages: [
        { ...nb.tabs[0].pages[0], id: 'p-1', versions: v2 },
        { ...nb.tabs[0].pages[0], id: 'p-2', versions: v1 },
      ],
    },
    {
      ...nb.tabs[0],
      id: 'sec-2',
      passwordHash: 'hash-123',
      pages: [{ ...nb.tabs[0].pages[0], id: 'p-3', versions: v1 }],
    },
  ];

  assert.equal(countTabPageVersions(nb.tabs[0]), 3);
  assert.equal(countNotebookPageVersions(nb, { 'sec-2': false }), 3);
  assert.equal(countNotebookPageVersions(nb, { 'sec-2': true }), 4);

  const clearedTab = clearVersionsInTab(nb.tabs[0]);
  assert.equal(countTabPageVersions(clearedTab), 0);

  // Clearing notebook with sec-2 locked keeps sec-2 versions intact and clears sec-1
  const clearedNb = clearVersionsInNotebook(nb, { 'sec-2': false });
  assert.equal(countTabPageVersions(clearedNb.tabs[0]), 0);
  assert.equal(countTabPageVersions(clearedNb.tabs[1]), 1);
});

test('createSectionPasswordHash uses salted PBKDF2-SHA256 and verifySectionPassword supports both new and legacy hashes', async () => {
  const salted1 = await createSectionPasswordHash('SenhaForte#2026');
  const salted2 = await createSectionPasswordHash('SenhaForte#2026');
  assert.ok(salted1.startsWith('pbkdf2-v1:'));
  assert.notEqual(salted1, salted2);
  assert.equal(isLegacySectionPasswordHash(salted1), false);
  assert.equal(await verifySectionPassword('SenhaForte#2026', salted1), true);
  assert.equal(await verifySectionPassword('SenhaErrada', salted1), false);

  const legacyHash = await hashSectionPassword('segredo-antigo');
  assert.equal(isLegacySectionPasswordHash(legacyHash), true);
  assert.equal(await verifySectionPassword('segredo-antigo', legacyHash), true);
  assert.equal(await verifySectionPassword('incorreta', legacyHash), false);
});

test('fast stripHtmlToPlainText removes scripts, styles, and large base64 images while decoding entities cleanly', () => {
  const hugeImg = `<img src="data:image/png;base64,${'A'.repeat(20000)}" alt="print" />`;
  const html = `
    <style>.x { color: red; }</style>
    <script>alert('xss')</script>
    <h2>Chamado&nbsp;INC0136481</h2>
    <p>Transa&#231;&#227;o ZFI457 &amp; &quot;garantia&quot; &#x2014; OK</p>
    ${hugeImg}
  `;
  const plain = stripHtmlToPlainText(html);
  assert.equal(plain.includes('alert'), false);
  assert.equal(plain.includes('color: red'), false);
  assert.equal(plain.includes('AAAA'), false);
  assert.equal(plain.includes('Chamado INC0136481'), true);
  assert.equal(plain.includes('Transação ZFI457 & "garantia" — OK'), true);
});

test('saveNotebookWorkspaceForUser populates instant synchronous memory cache for zero-latency reloads', async () => {
  const userKey = 'fast-cache-user@empresa.com';
  const ws = createDefaultWorkspaceState('2026-12-14T10:00:00.000Z');
  ws.notebooks[0].tabs[0].pages[0].title = 'Nota Instantânea';

  await saveNotebookWorkspaceForUser(userKey, ws);
  const fromMemory = getCachedNotebookWorkspaceForUser(userKey);
  const fromSync = loadStoredNotebookWorkspaceSync(userKey);

  assert.ok(fromMemory);
  assert.ok(fromSync);
  assert.equal(fromMemory.notebooks[0].tabs[0].pages[0].title, 'Nota Instantânea');
  assert.equal(fromSync.notebooks[0].tabs[0].pages[0].title, 'Nota Instantânea');
});

test('security hardening strips unsafe linkedNote URLs and blocks/coerces active-content attachment data URLs', () => {
  assert.equal(isSafeAttachmentDataUrl('data:application/pdf;base64,JVBERi0='), true);
  assert.equal(isSafeAttachmentDataUrl('data:text/plain;base64,QQ=='), true);
  assert.equal(isSafeAttachmentDataUrl('data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg=='), false);
  assert.equal(isSafeAttachmentDataUrl('data:image/svg+xml;base64,PHN2Zy8+'), false);
  assert.equal(isSafeAttachmentDataUrl('data:text/javascript;base64,YWxlcnQoMSk='), false);
  assert.equal(isSafeAttachmentDataUrl('javascript:alert(1)'), false);

  assert.equal(
    coerceSafeAttachmentDataUrl('data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg=='),
    'data:application/octet-stream;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg=='
  );
  assert.equal(
    coerceSafeAttachmentDataUrl('data:image/svg+xml;charset=utf-8;base64,PHN2Zy8+'),
    'data:application/octet-stream;base64,PHN2Zy8+'
  );
  assert.equal(
    coerceSafeAttachmentDataUrl('data:application/pdf;base64,JVBERi0='),
    'data:application/pdf;base64,JVBERi0='
  );
  assert.equal(coerceSafeAttachmentDataUrl('javascript:alert(1)'), '');

  const parsed = parseNotebookState({
    tabs: [
      {
        id: 't-sec',
        name: 'Segurança',
        color: 'azul',
        activePageId: 'p-sec',
        pages: [
          {
            id: 'p-sec',
            title: 'Teste XSS',
            htmlContent: '<p>Seguro</p>',
            attachments: [
              {
                id: 'a-ok',
                name: 'relatorio.pdf',
                size: 100,
                mimeType: 'application/pdf',
                dataUrl: 'data:application/pdf;base64,JVBERi0=',
              },
              {
                id: 'a-html',
                name: 'ataque.html',
                size: 50,
                mimeType: 'text/html',
                dataUrl: 'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==',
              },
              {
                id: 'a-svg',
                name: 'vetor.svg',
                size: 40,
                mimeType: 'image/svg+xml',
                dataUrl: 'data:image/svg+xml;base64,PHN2Zy8+',
              },
            ],
            linkedNotes: [
              {
                id: 'l-ok',
                title: 'SAP Help',
                targetType: 'url',
                url: 'https://help.sap.com/docs',
                createdAt: '2026-12-14T10:00:00.000Z',
              },
              {
                id: 'l-xss',
                title: 'Malicioso JS',
                targetType: 'url',
                url: 'javascript:alert(document.domain)',
                createdAt: '2026-12-14T10:00:00.000Z',
              },
              {
                id: 'l-data',
                title: 'Malicioso Data',
                targetType: 'url',
                url: 'data:text/html,<script>alert(1)</script>',
                createdAt: '2026-12-14T10:00:00.000Z',
              },
            ],
          },
        ],
      },
    ],
  });

  assert.ok(parsed);
  const page = parsed.tabs[0].pages[0];
  assert.equal(page.attachments.length, 1);
  assert.equal(page.attachments[0].id, 'a-ok');
  assert.equal(page.linkedNotes?.length, 1);
  assert.equal(page.linkedNotes?.[0].id, 'l-ok');
  assert.equal(page.linkedNotes?.[0].url, 'https://help.sap.com/docs');
});

test('stripHtmlToPlainText decodes Portuguese named entities safely without DOM parsing', () => {
  const payload = '<p>A&ccedil;&atilde;o &eacute; &lt;/textarea&gt;&lt;img src=x onerror=alert(1)&gt;</p>';
  const plain = stripHtmlToPlainText(payload);
  assert.equal(plain, 'Ação é </textarea><img src=x onerror=alert(1)>');
});




