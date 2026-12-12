import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildMhtmlDocument,
  buildStandaloneHtmlDocument,
  collectPagesForScope,
  getScopeDefaultTitle,
  sanitizeExportFilename,
} from './notebookExport';
import { createDefaultWorkspaceState } from './notebookStorage';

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
