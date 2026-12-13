import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCapturedFormatFromStyles,
  expandCollapsedCaretToWordBounds,
  isTransparentColor,
  normalizeCapturedFontSize,
} from './formatPainter';

test('isTransparentColor detects empty, transparent, inherit, and zero-alpha rgba values', () => {
  assert.equal(isTransparentColor(''), true);
  assert.equal(isTransparentColor('transparent'), true);
  assert.equal(isTransparentColor('rgba(0, 0, 0, 0)'), true);
  assert.equal(isTransparentColor('rgba(255, 255, 0, 0.0)'), true);
  assert.equal(isTransparentColor('rgba(255, 255, 0, 0.5)'), false);
  assert.equal(isTransparentColor('#FFFF00'), false);
});

test('normalizeCapturedFontSize preserves explicit non-default sizes and omits editor base size', () => {
  assert.equal(normalizeCapturedFontSize('14px', '14px'), '');
  assert.equal(normalizeCapturedFontSize('18pt', '14px'), '18pt');
  assert.equal(normalizeCapturedFontSize('20px', '14px'), '20px');
});

test('buildCapturedFormatFromStyles strips editor default color/background while preserving explicit formatting', () => {
  const plain = buildCapturedFormatFromStyles({
    bold: false,
    italic: false,
    underline: false,
    strikeThrough: false,
    fontFamily: 'Calibri',
    fontSize: '14px',
    editorBaseFontSize: '14px',
    color: 'rgb(30, 41, 59)',
    editorBaseColor: 'rgb(30, 41, 59)',
    backgroundColor: 'rgba(0, 0, 0, 0)',
  });

  assert.deepEqual(plain, {
    bold: false,
    italic: false,
    underline: false,
    strikeThrough: false,
    fontFamily: 'Calibri',
    fontSize: '',
    color: '',
    backgroundColor: '',
  });

  const formatted = buildCapturedFormatFromStyles({
    bold: true,
    italic: true,
    underline: false,
    strikeThrough: true,
    fontFamily: '"Times New Roman", serif',
    fontSize: '18pt',
    editorBaseFontSize: '14px',
    color: 'rgb(192, 0, 0)',
    editorBaseColor: 'rgb(30, 41, 59)',
    backgroundColor: 'rgb(255, 255, 0)',
  });

  assert.deepEqual(formatted, {
    bold: true,
    italic: true,
    underline: false,
    strikeThrough: true,
    fontFamily: '"Times New Roman", serif',
    fontSize: '18pt',
    color: 'rgb(192, 0, 0)',
    backgroundColor: 'rgb(255, 255, 0)',
  });
});

test('expandCollapsedCaretToWordBounds expands caret inside accented Portuguese words and rejects spaces', () => {
  const text = 'Olá formatação rápida!';
  assert.deepEqual(expandCollapsedCaretToWordBounds(text, 7), { start: 4, end: 14 });
  assert.deepEqual(expandCollapsedCaretToWordBounds(text, 0), { start: 0, end: 3 });
  assert.deepEqual(expandCollapsedCaretToWordBounds(text, 3), { start: 0, end: 3 });
  assert.equal(expandCollapsedCaretToWordBounds('a   b', 2), null);
});
