import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildContentMatchSnippet,
  extractNotebookPageBodyText,
} from './globalSearchHelpers';

test('extractNotebookPageBodyText combines page HTML, floating containers, and checklist items', () => {
  const text = extractNotebookPageBodyText({
    htmlContent: '<p>Erro de <strong>autoriza&ccedil;&atilde;o</strong> no QAS</p>',
    noteContainers: [
      {
        id: 'nc-1',
        x: 0,
        y: 0,
        width: 300,
        htmlContent: '<div>Objeto S_TCODE pendente</div>',
        createdAt: '',
        updatedAt: '',
      },
    ],
    checklist: [
      {
        id: 'ck-1',
        text: 'Validar SU53 com keyuser',
        done: false,
        priority: 'media',
        createdAt: '2026-12-29T10:00:00.000Z',
      },
    ],
  });

  assert.equal(
    text,
    'Erro de autorização no QAS Objeto S_TCODE pendente Validar SU53 com keyuser'
  );
});

test('buildContentMatchSnippet finds diacritic-insensitive match and wraps truncated context', () => {
  const body =
    'Abertura de chamado para análise técnica detalhada sobre erro de autorização S_TCODE no ambiente de qualidade QAS após transporte da request principal.';
  const snippet = buildContentMatchSnippet(body, 'autorizacao', 70);

  assert.ok(snippet !== null);
  assert.ok(snippet.includes('autorização'));
  assert.ok(snippet.startsWith('…'));
  assert.ok(snippet.endsWith('…'));

  assert.equal(buildContentMatchSnippet(body, 'termoinexistente'), null);
});
