import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_RECENT_SYMBOLS,
  QUICK_INSERT_SYMBOLS,
  SYMBOL_SUBSETS,
  buildSymbolInsertHtml,
  getSymbolDecimalCode,
  getSymbolHexCode,
  getSymbolUnicodeName,
  parseCharacterCodeInput,
  recordRecentSymbol,
} from './notebookSymbols.ts';

test('QUICK_INSERT_SYMBOLS contains 20 symbols matching the 5x4 menu layout', () => {
  assert.equal(QUICK_INSERT_SYMBOLS.length, 20);
  assert.equal(QUICK_INSERT_SYMBOLS[0], '€');
  assert.equal(QUICK_INSERT_SYMBOLS[19], '☺');
  assert.ok(SYMBOL_SUBSETS.some((s) => s.id === 'currency' && s.symbols.includes('€')));
});

test('Unicode hex/decimal conversion and symbol HTML generation work accurately', () => {
  assert.equal(getSymbolHexCode('€'), '20AC');
  assert.equal(getSymbolDecimalCode('€'), '8364');
  assert.equal(getSymbolUnicodeName('€'), 'Euro Sign');
  assert.equal(parseCharacterCodeInput('20AC', 'hex'), '€');
  assert.equal(parseCharacterCodeInput('U+03A9', 'hex'), 'Ω');
  assert.equal(parseCharacterCodeInput('8364', 'dec'), '€');
  assert.equal(parseCharacterCodeInput('invalid', 'hex'), null);

  assert.equal(buildSymbolInsertHtml('€', '(texto normal)'), '€');
  assert.equal(
    buildSymbolInsertHtml('Ω', 'Times New Roman'),
    '<span style="font-family:Times New Roman;">Ω</span>'
  );
});

test('recordRecentSymbol deduplicates and caps recent list at 19 items', () => {
  const next = recordRecentSymbol('★', DEFAULT_RECENT_SYMBOLS);
  assert.equal(next[0], '★');
  assert.equal(next.length, 19);

  const reordered = recordRecentSymbol('π', next);
  assert.equal(reordered[0], 'π');
  assert.equal(reordered.filter((s) => s === 'π').length, 1);
  assert.equal(reordered.length, 19);
});
