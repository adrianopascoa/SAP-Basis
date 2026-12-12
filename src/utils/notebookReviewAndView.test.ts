import test from 'node:test';
import assert from 'node:assert/strict';
import {
  auditPageAccessibility,
  countUnreadPages,
  filterPagesByRecentRange,
  findNextUnreadPage,
  findPagesByAuthor,
  getPageSurfaceColor,
  getRuleLinesBackgroundStyle,
  lookupOfflineSynonyms,
  RULE_LINE_COLORS,
  scanTextForSpellIssues,
} from './notebookReviewAndView';
import { getCombinedPageHtml } from './notebookEditor';
import type { NotebookItem } from '../types/notebook';

const NOW = new Date('2026-12-12T12:00:00.000Z').getTime();

const SAMPLE_NOTEBOOK: NotebookItem = {
  id: 'nb-1',
  title: 'Caderno Teste',
  activeTabId: 'tab-1',
  reminders: [],
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-12T10:00:00.000Z',
  tabs: [
    {
      id: 'tab-1',
      name: 'Geral',
      color: 'azul',
      activePageId: 'p1',
      createdAt: '2026-12-01T10:00:00.000Z',
      pages: [
        {
          id: 'p1',
          title: 'Nota de Hoje',
          htmlContent: '<p>Conteúdo</p>',
          checklist: [],
          attachments: [],
          lastEditedBy: 'Adriano',
          isUnread: false,
          createdAt: '2026-12-12T08:00:00.000Z',
          updatedAt: '2026-12-12T09:00:00.000Z',
        },
        {
          id: 'p2',
          title: 'Nota de 10 dias',
          htmlContent: '<p>Antigo</p>',
          checklist: [],
          attachments: [],
          lastEditedBy: 'Maria',
          isUnread: true,
          createdAt: '2026-12-02T08:00:00.000Z',
          updatedAt: '2026-12-02T09:00:00.000Z',
        },
      ],
    },
    {
      id: 'tab-locked',
      name: 'Restrita',
      color: 'vermelho',
      passwordHash: 'hash-123',
      activePageId: 'p3',
      createdAt: '2026-12-01T10:00:00.000Z',
      pages: [
        {
          id: 'p3',
          title: 'Secreta',
          htmlContent: '<p>Privado</p>',
          checklist: [],
          attachments: [],
          isUnread: true,
          createdAt: '2026-12-12T08:00:00.000Z',
          updatedAt: '2026-12-12T10:00:00.000Z',
        },
      ],
    },
  ],
};

test('filterPagesByRecentRange respects date range and locked sections', () => {
  const today = filterPagesByRecentRange(SAMPLE_NOTEBOOK, {}, 'today', 'Você', NOW);
  assert.deepEqual(
    today.map((e) => e.page.id),
    ['p1']
  );

  const thirtyDays = filterPagesByRecentRange(SAMPLE_NOTEBOOK, {}, '30d', 'Você', NOW);
  assert.deepEqual(
    thirtyDays.map((e) => e.page.id),
    ['p1', 'p2']
  );

  const unlocked = filterPagesByRecentRange(
    SAMPLE_NOTEBOOK,
    { 'tab-locked': true },
    'today',
    'Você',
    NOW
  );
  assert.deepEqual(
    unlocked.map((e) => e.page.id),
    ['p3', 'p1']
  );
});

test('findPagesByAuthor and unread navigation work cleanly', () => {
  const mariaPages = findPagesByAuthor(SAMPLE_NOTEBOOK, {}, 'maria', 'Você');
  assert.deepEqual(
    mariaPages.map((e) => e.page.id),
    ['p2']
  );

  assert.equal(countUnreadPages(SAMPLE_NOTEBOOK, {}), 1);
  assert.deepEqual(findNextUnreadPage(SAMPLE_NOTEBOOK, 'tab-1', 'p1', {}), {
    tabId: 'tab-1',
    pageId: 'p2',
  });
});

test('scanTextForSpellIssues detects PT-BR typos, repeated words, and spacing while honoring custom dictionary', () => {
  const issues = scanTextForSpellIssues('Nao entao de de texto , informacao.', 'pt-BR', [
    'informacao',
  ]);
  const words = issues.map((i) => i.word);
  assert.ok(words.includes('Nao'));
  assert.ok(words.includes('entao'));
  assert.ok(words.includes('de de'));
  assert.ok(!words.includes('informacao'));
  assert.ok(issues.some((i) => i.kind === 'spacing'));
});

test('lookupOfflineSynonyms returns synonyms both directly and via reverse lookup', () => {
  assert.ok(lookupOfflineSynonyms('Analisar').includes('examinar'));
  assert.ok(lookupOfflineSynonyms('examinar').includes('analisar'));
});

test('auditPageAccessibility detects missing title, image alt, vague links, and tables without headers', () => {
  const issues = auditPageAccessibility(
    '',
    '<img src="https://example.com/a.png" /><a href="https://sap.com">clique aqui</a><table><tr><td>A</td></tr></table>'
  );
  const kinds = issues.map((i) => i.kind);
  assert.ok(kinds.includes('missing-title'));
  assert.ok(kinds.includes('img-alt'));
  assert.ok(kinds.includes('vague-link'));
  assert.ok(kinds.includes('table-header'));
});

test('getRuleLinesBackgroundStyle and getPageSurfaceColor build styles for light and dark modes', () => {
  assert.equal(RULE_LINE_COLORS.length, 18);
  const ruled = getRuleLinesBackgroundStyle('ruled_standard', 'azul_claro', false);
  assert.ok(String(ruled.backgroundImage || '').includes('repeating-linear-gradient'));
  const grid = getRuleLinesBackgroundStyle('grid_md', 'verde', true);
  assert.equal(grid.backgroundSize, '24px 24px');
  assert.deepEqual(getRuleLinesBackgroundStyle('none', 'azul_claro', false), {});
  assert.equal(getPageSurfaceColor('areia', false), '#FFFBEB');
  assert.equal(getPageSurfaceColor('areia', true), '#1E1B12');
});

test('getCombinedPageHtml merges main flow HTML and spatially ordered noteContainers', () => {
  const combined = getCombinedPageHtml({
    htmlContent: '<p>Topo</p>',
    noteContainers: [
      {
        id: 'nc-b',
        x: 300,
        y: 220,
        width: 240,
        htmlContent: '<p>Inferior</p>',
        createdAt: '2026-12-12T10:00:00.000Z',
        updatedAt: '2026-12-12T10:00:00.000Z',
      },
      {
        id: 'nc-r',
        x: 340,
        y: 80,
        width: 240,
        htmlContent: '<p>Direita</p>',
        createdAt: '2026-12-12T10:00:00.000Z',
        updatedAt: '2026-12-12T10:00:00.000Z',
      },
      {
        id: 'nc-l',
        x: 40,
        y: 82,
        width: 240,
        htmlContent: '<p>Esquerda</p>',
        createdAt: '2026-12-12T10:00:00.000Z',
        updatedAt: '2026-12-12T10:00:00.000Z',
      },
    ],
  });

  assert.equal(combined, '<p>Topo</p>\n<p>Esquerda</p>\n<p>Direita</p>\n<p>Inferior</p>');
});

