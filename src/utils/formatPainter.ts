export interface CopiedTextFormat {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strikeThrough: boolean;
  fontFamily: string;
  fontSize: string;
  color: string;
  backgroundColor: string;
}

export type FormatPainterMode = 'off' | 'single' | 'locked';

export function isTransparentColor(value: string | null | undefined): boolean {
  if (!value) return true;
  const normalized = value.trim().toLowerCase();
  if (
    !normalized ||
    normalized === 'transparent' ||
    normalized === 'inherit' ||
    normalized === 'initial' ||
    normalized === 'none'
  ) {
    return true;
  }
  const rgbaMatch = normalized.match(
    /^rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*([0-9]*\.?[0-9]+)\s*\)$/
  );
  if (rgbaMatch && Number(rgbaMatch[1]) === 0) {
    return true;
  }
  return false;
}

export function normalizeCapturedFontSize(
  explicitOrComputedSize: string | null | undefined,
  editorBaseSize?: string | null
): string {
  const clean = (explicitOrComputedSize || '').trim();
  if (!clean) return '';
  if (editorBaseSize && clean.toLowerCase() === editorBaseSize.trim().toLowerCase()) {
    return '';
  }
  return clean;
}

export function buildCapturedFormatFromStyles(input: {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strikeThrough: boolean;
  fontFamily?: string | null;
  fontSize?: string | null;
  editorBaseFontSize?: string | null;
  color?: string | null;
  editorBaseColor?: string | null;
  backgroundColor?: string | null;
}): CopiedTextFormat {
  const cleanFontFamily = (input.fontFamily || '').trim();
  const cleanSize = normalizeCapturedFontSize(input.fontSize, input.editorBaseFontSize);
  const rawColor = (input.color || '').trim();
  const cleanColor =
    rawColor &&
    !isTransparentColor(rawColor) &&
    (!input.editorBaseColor ||
      rawColor.toLowerCase() !== input.editorBaseColor.trim().toLowerCase())
      ? rawColor
      : '';
  const rawBg = (input.backgroundColor || '').trim();
  const cleanBg = rawBg && !isTransparentColor(rawBg) ? rawBg : '';

  return {
    bold: Boolean(input.bold),
    italic: Boolean(input.italic),
    underline: Boolean(input.underline),
    strikeThrough: Boolean(input.strikeThrough),
    fontFamily: cleanFontFamily,
    fontSize: cleanSize,
    color: cleanColor,
    backgroundColor: cleanBg,
  };
}

const WORD_CHAR_RE = /[\p{L}\p{N}_-]/u;

/**
 * Expands a collapsed caret inside text to the surrounding word bounds,
 * returning null when the caret is sitting on whitespace or outside a word.
 */
export function expandCollapsedCaretToWordBounds(
  text: string,
  offset: number
): { start: number; end: number } | null {
  if (!text) return null;
  const clamped = Math.max(0, Math.min(offset, text.length));

  let anchor = clamped;
  if (anchor < text.length && WORD_CHAR_RE.test(text[anchor])) {
    // Caret before/inside a word char
  } else if (anchor > 0 && WORD_CHAR_RE.test(text[anchor - 1])) {
    anchor = anchor - 1;
  } else {
    return null;
  }

  let start = anchor;
  while (start > 0 && WORD_CHAR_RE.test(text[start - 1])) {
    start -= 1;
  }
  let end = anchor + 1;
  while (end < text.length && WORD_CHAR_RE.test(text[end])) {
    end += 1;
  }

  if (end <= start) return null;
  return { start, end };
}

function findInlineStyleValue(
  startNode: Node,
  rootEl: HTMLElement,
  extractor: (el: HTMLElement) => string
): string {
  let curr: Node | null = startNode;
  while (curr && curr !== rootEl) {
    if (curr instanceof HTMLElement && !curr.closest('[data-note-tag], .nb-note-tag')) {
      const val = extractor(curr).trim();
      if (val) return val;
    }
    curr = curr.parentElement;
  }
  return '';
}

function safeQueryState(cmd: string): boolean {
  try {
    return document.queryCommandState(cmd);
  } catch {
    return false;
  }
}

function safeExec(cmd: string, value?: string): void {
  try {
    document.execCommand(cmd, false, value);
  } catch {
    // Ignore unsupported execCommand
  }
}

export function captureFormatFromEditor(editorEl: HTMLElement): CopiedTextFormat | null {
  if (typeof window === 'undefined') return null;
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return null;

  const range = sel.getRangeAt(0);
  if (!editorEl.contains(range.commonAncestorContainer)) return null;

  let sampleNode: Node = range.startContainer;
  if (!range.collapsed && sampleNode === range.endContainer && sampleNode instanceof HTMLElement) {
    const child = sampleNode.childNodes[range.startOffset];
    if (child) sampleNode = child;
  }

  const sampleEl =
    sampleNode instanceof HTMLElement
      ? sampleNode
      : sampleNode.parentElement || editorEl;

  const rootStyle = window.getComputedStyle(editorEl);
  const sampleStyle = window.getComputedStyle(sampleEl);

  const inlineFontFamily = findInlineStyleValue(
    sampleEl,
    editorEl,
    (el) => el.style.fontFamily || el.getAttribute('face') || ''
  );
  const inlineFontSize = findInlineStyleValue(
    sampleEl,
    editorEl,
    (el) => el.style.fontSize || ''
  );
  const inlineColor = findInlineStyleValue(
    sampleEl,
    editorEl,
    (el) => el.style.color || el.getAttribute('color') || ''
  );
  const inlineBg = findInlineStyleValue(
    sampleEl,
    editorEl,
    (el) => el.style.backgroundColor || ''
  );

  const fontWeightNum = Number(sampleStyle.fontWeight);
  const isBold =
    safeQueryState('bold') ||
    sampleStyle.fontWeight === 'bold' ||
    (Number.isFinite(fontWeightNum) && fontWeightNum >= 600);

  const isItalic =
    safeQueryState('italic') || sampleStyle.fontStyle === 'italic';

  const textDec = `${sampleStyle.textDecorationLine || ''} ${sampleStyle.textDecoration || ''}`;
  const isUnderline =
    safeQueryState('underline') ||
    textDec.includes('underline') ||
    Boolean(sampleEl.closest('u'));
  const isStrike =
    safeQueryState('strikeThrough') ||
    textDec.includes('line-through') ||
    Boolean(sampleEl.closest('s, strike, del'));

  return buildCapturedFormatFromStyles({
    bold: isBold,
    italic: isItalic,
    underline: isUnderline,
    strikeThrough: isStrike,
    fontFamily: inlineFontFamily || sampleStyle.fontFamily,
    fontSize: inlineFontSize || sampleStyle.fontSize,
    editorBaseFontSize: rootStyle.fontSize,
    color: inlineColor || sampleStyle.color,
    editorBaseColor: rootStyle.color,
    backgroundColor:
      inlineBg && !isTransparentColor(inlineBg)
        ? inlineBg
        : !isTransparentColor(sampleStyle.backgroundColor) &&
          sampleEl !== editorEl &&
          !sampleEl.matches('p, div, li, blockquote, pre, table, td, th')
        ? sampleStyle.backgroundColor
        : '',
  });
}

export function applyFormatToEditorSelection(
  editorEl: HTMLElement,
  format: CopiedTextFormat
): boolean {
  if (typeof window === 'undefined') return false;
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return false;

  const range = sel.getRangeAt(0);
  if (!editorEl.contains(range.commonAncestorContainer)) return false;

  // If user clicked a word with collapsed caret, expand selection to that word
  if (range.collapsed) {
    if (range.startContainer.nodeType !== Node.TEXT_NODE) return false;
    const textNode = range.startContainer as Text;
    const bounds = expandCollapsedCaretToWordBounds(textNode.data, range.startOffset);
    if (!bounds) return false;
    const wordRange = document.createRange();
    wordRange.setStart(textNode, bounds.start);
    wordRange.setEnd(textNode, bounds.end);
    sel.removeAllRanges();
    sel.addRange(wordRange);
  }

  if (!sel.toString()) return false;

  safeExec('styleWithCSS', 'true');

  // Clear existing inline styling first so target adopts the copied appearance cleanly
  safeExec('removeFormat');
  if (safeQueryState('bold')) safeExec('bold');
  if (safeQueryState('italic')) safeExec('italic');
  if (safeQueryState('underline')) safeExec('underline');
  if (safeQueryState('strikeThrough')) safeExec('strikeThrough');

  const activeRange = sel.rangeCount > 0 ? sel.getRangeAt(0) : null;
  if (activeRange) {
    const styledEls = Array.from(
      editorEl.querySelectorAll('font, span[style]')
    ) as HTMLElement[];
    for (const el of styledEls) {
      try {
        if (activeRange.intersectsNode(el) && !el.closest('[data-note-tag], .nb-note-tag')) {
          el.removeAttribute('color');
          el.removeAttribute('face');
          el.style.color = '';
          el.style.backgroundColor = '';
          el.style.background = '';
          el.style.fontFamily = '';
          el.style.fontSize = '';
        }
      } catch {
        // Ignore detached node
      }
    }
  }

  if (format.bold) safeExec('bold');
  if (format.italic) safeExec('italic');
  if (format.underline) safeExec('underline');
  if (format.strikeThrough) safeExec('strikeThrough');

  if (format.fontFamily) {
    safeExec('fontName', format.fontFamily);
  }
  if (format.color) {
    safeExec('foreColor', format.color);
  }
  if (format.backgroundColor) {
    safeExec('hiliteColor', format.backgroundColor);
  }

  if (format.fontSize) {
    safeExec('styleWithCSS', 'false');
    safeExec('fontSize', '7');
    const sentinelFonts = Array.from(editorEl.querySelectorAll('font[size="7"]'));
    let lastSpan: HTMLSpanElement | null = null;
    for (const fontEl of sentinelFonts) {
      const span = document.createElement('span');
      span.style.fontSize = format.fontSize;
      while (fontEl.firstChild) {
        span.appendChild(fontEl.firstChild);
      }
      fontEl.replaceWith(span);
      lastSpan = span;
    }
    if (lastSpan) {
      const nextRange = document.createRange();
      nextRange.selectNodeContents(lastSpan);
      sel.removeAllRanges();
      sel.addRange(nextRange);
    }
    safeExec('styleWithCSS', 'true');
  }

  return true;
}
