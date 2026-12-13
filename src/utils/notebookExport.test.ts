import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SECTION_EXPORT_FORMAT_OPTIONS,
  buildCustomExportFilename,
  buildExportBlobForFormat,
  buildMhtmlDocument,
  buildStandaloneHtmlDocument,
  collectPagesForScope,
  extractZipEntryText,
  getScopeDefaultTitle,
  sanitizeExportFilename,
} from './notebookExport';
import { createDefaultWorkspaceState, importBackupToWorkspace } from './notebookStorage';

test('sanitizeExportFilename normalizes accents and unsafe characters', () => {
  assert.equal(
    sanitizeExportFilename('Anotações SAP / S4HANA (2026)', 'pdf'),
    'anotacoes-sap-s4hana-2026.pdf'
  );
  assert.equal(sanitizeExportFilename('   ', '.docx'), 'basisnote-documento.docx');
});

test('collectPagesForScope returns page, section, or full notebook pages', () => {
  const ws = createDefaultWorkspaceState('2026-06-01T10:00:00.000Z');
  const notebook = ws.notebooks[0];
  const tab = notebook.tabs[0];
  const page = tab.pages[0];
  const ctx = { workspace: ws, notebook, tab, page };

  assert.equal(collectPagesForScope('page', ctx).length, 1);
  assert.equal(collectPagesForScope('section', ctx).length, tab.pages.length);
  const totalPages = notebook.tabs.reduce((sum, t) => sum + t.pages.length, 0);
  assert.equal(collectPagesForScope('notebook', ctx).length, totalPages);
});

test('getScopeDefaultTitle reflects page, section, and notebook scopes', () => {
  const ws = createDefaultWorkspaceState('2026-06-01T10:00:00.000Z');
  const notebook = ws.notebooks[0];
  const tab = notebook.tabs[0];
  const page = tab.pages[0];
  const ctx = { workspace: ws, notebook, tab, page };

  assert.equal(getScopeDefaultTitle('page', ctx), page.title);
  assert.equal(getScopeDefaultTitle('section', ctx), `${notebook.title}-${tab.name}`);
  assert.equal(getScopeDefaultTitle('notebook', ctx), notebook.title);
});

test('buildStandaloneHtmlDocument and buildMhtmlDocument escape titles and preserve MIME structure', () => {
  const ws = createDefaultWorkspaceState('2026-06-01T10:00:00.000Z');
  const notebook = ws.notebooks[0];
  const tab = notebook.tabs[0];
  const page = { ...tab.pages[0], title: 'Teste <script>alert(1)</script>' };
  const ctx = { workspace: ws, notebook, tab, page };

  const html = buildStandaloneHtmlDocument('page', ctx, { forPrint: true, orientation: 'landscape' });
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(html.includes('@page { size: A4 landscape; margin: 16mm; }'));

  const mht = buildMhtmlDocument('page', ctx);
  assert.ok(mht.includes('MIME-Version: 1.0'));
  assert.ok(mht.includes('Content-Type: multipart/related'));
  assert.ok(mht.includes('Content-Type: text/html; charset="utf-8"'));
});

test('SECTION_EXPORT_FORMAT_OPTIONS exposes all 6 OneNote section formats and buildCustomExportFilename formats names cleanly', () => {
  assert.deepEqual(
    SECTION_EXPORT_FORMAT_OPTIONS.map((o) => o.id),
    ['one', 'onepkg', 'mht', 'pdf', 'xps', 'docx']
  );
  assert.equal(
    buildCustomExportFilename('Disciplina Optativa - Libras.one', 'one'),
    'Disciplina Optativa - Libras.one'
  );
  assert.equal(
    buildCustomExportFilename('Disciplina Optativa - Libras', 'xps'),
    'Disciplina Optativa - Libras.xps'
  );
});

test('section export generates valid .one, .onepkg, and .xps files with round-trip import support', async () => {
  const ws = createDefaultWorkspaceState('2026-06-01T10:00:00.000Z');
  const notebook = ws.notebooks[0];
  const tab = notebook.tabs[0];
  const page = tab.pages[0];
  const ctx = { workspace: ws, notebook, tab, page };

  // 1. .one
  const oneRes = await buildExportBlobForFormat('section', 'one', ctx, 'Disciplina Libras');
  assert.equal(oneRes.filename, 'Disciplina Libras.one');
  const oneText = await oneRes.blob.text();
  const reimportedOne = importBackupToWorkspace(oneText);
  assert.ok(reimportedOne);
  assert.equal(reimportedOne.notebooks[0].tabs[0].name, tab.name);

  // 2. .onepkg (PKZIP)
  const onepkgRes = await buildExportBlobForFormat('section', 'onepkg', ctx, 'Pacote Libras');
  assert.equal(onepkgRes.filename, 'Pacote Libras.onepkg');
  const pkgBytes = new Uint8Array(await onepkgRes.blob.arrayBuffer());
  assert.equal(pkgBytes[0], 0x50); // 'P'
  assert.equal(pkgBytes[1], 0x4b); // 'K'
  const manifestJson = extractZipEntryText(pkgBytes, 'manifest.json');
  assert.ok(manifestJson);
  const reimportedPkg = importBackupToWorkspace(manifestJson);
  assert.ok(reimportedPkg);
  assert.equal(reimportedPkg.notebooks[0].tabs[0].pages.length, tab.pages.length);
  const pkgXml = extractZipEntryText(pkgBytes, 'package-info.xml');
  assert.ok(pkgXml?.includes('<BasisNotePackage'));

  // 3. .xps (OpenXPS OPC ZIP)
  const xpsRes = await buildExportBlobForFormat('section', 'xps', ctx, 'Secao XPS');
  assert.equal(xpsRes.filename, 'Secao XPS.xps');
  const xpsBytes = new Uint8Array(await xpsRes.blob.arrayBuffer());
  const contentTypes = extractZipEntryText(xpsBytes, '[Content_Types].xml');
  const fdseq = extractZipEntryText(xpsBytes, 'FixedDocumentSequence.fdseq');
  const fdoc = extractZipEntryText(xpsBytes, 'Documents/1/FixedDoc.fdoc');
  const fpage = extractZipEntryText(xpsBytes, 'Documents/1/Pages/1.fpage');
  assert.ok(contentTypes?.includes('xps-fixedpage+xml'));
  assert.ok(fdseq?.includes('FixedDoc.fdoc'));
  assert.ok(fdoc?.includes('/Documents/1/Pages/1.fpage'));
  assert.ok(fpage?.includes('http://schemas.microsoft.com/xps/2005/06'));
});

test('collectPagesForScope and buildExportBlobForFormat exclude locked password-protected sections', async () => {
  const ws = createDefaultWorkspaceState('2026-06-01T10:00:00.000Z');
  const notebook = ws.notebooks[0];
  notebook.tabs[0].passwordHash = 'pbkdf2-v1:00112233445566778899aabbccddeeff:deadbeef';
  const lockedTab = notebook.tabs[0];
  const unlockedTab = notebook.tabs[1];

  const lockedCtx = {
    workspace: ws,
    notebook,
    tab: lockedTab,
    page: lockedTab.pages[0],
    unlockedTabIds: {},
  };

  assert.equal(collectPagesForScope('page', lockedCtx).length, 0);
  assert.equal(collectPagesForScope('section', lockedCtx).length, 0);
  const notebookPages = collectPagesForScope('notebook', lockedCtx);
  assert.ok(notebookPages.every((entry) => entry.sectionName !== lockedTab.name));
  assert.ok(notebookPages.some((entry) => entry.sectionName === unlockedTab.name));

  await assert.rejects(
    () => buildExportBlobForFormat('section', 'basisnote', lockedCtx),
    /Desbloqueie a seção protegida/
  );

  const unlockedCtx = {
    ...lockedCtx,
    unlockedTabIds: { [lockedTab.id]: true },
  };
  assert.equal(collectPagesForScope('page', unlockedCtx).length, 1);
  assert.equal(collectPagesForScope('section', unlockedCtx).length, lockedTab.pages.length);
});

