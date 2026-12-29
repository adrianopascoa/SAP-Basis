import type { NotebookPage } from '../types/notebook';
import { stripHtmlToPlainText } from './notebookEditor';

export function normalizeSearchText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Extracts searchable plain text from a BasisNote page body, floating note containers,
 * and checklist items while stripping HTML tags, scripts, styles, and embedded base64 images.
 */
export function extractNotebookPageBodyText(
  page: Pick<NotebookPage, 'htmlContent' | 'noteContainers' | 'checklist'>
): string {
  const parts: string[] = [];

  if (page.htmlContent) {
    const main = stripHtmlToPlainText(page.htmlContent);
    if (main) parts.push(main);
  }

  if (Array.isArray(page.noteContainers)) {
    for (const container of page.noteContainers) {
      if (container?.htmlContent) {
        const text = stripHtmlToPlainText(container.htmlContent);
        if (text) parts.push(text);
      }
    }
  }

  if (Array.isArray(page.checklist)) {
    for (const item of page.checklist) {
      if (item?.text && item.text.trim()) {
        parts.push(item.text.trim());
      }
    }
  }

  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

/**
 * Builds a concise context snippet from `plainText` centered on the first search token
 * match (diacritic- and case-insensitive). Returns null when no token matches.
 */
export function buildContentMatchSnippet(
  plainText: string,
  query: string,
  maxLength = 120
): string | null {
  const cleanText = plainText.replace(/\s+/g, ' ').trim();
  const normalizedQuery = normalizeSearchText(query.trim());
  if (!cleanText || !normalizedQuery) return null;

  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return null;

  // Build normalized text alongside original-character index map so diacritics never skew slicing
  const normChars: string[] = [];
  const origIndices: number[] = [];
  for (let i = 0; i < cleanText.length; i += 1) {
    const normPiece = normalizeSearchText(cleanText[i]);
    for (let j = 0; j < normPiece.length; j += 1) {
      normChars.push(normPiece[j]);
      origIndices.push(i);
    }
  }
  const normalizedText = normChars.join('');

  let matchNormIdx = -1;
  let matchNormLen = 0;
  for (const token of tokens) {
    const idx = normalizedText.indexOf(token);
    if (idx !== -1 && (matchNormIdx === -1 || idx < matchNormIdx)) {
      matchNormIdx = idx;
      matchNormLen = token.length;
    }
  }

  if (matchNormIdx === -1) return null;

  const origStart = origIndices[matchNormIdx] ?? 0;
  const origEnd =
    matchNormIdx + matchNormLen < origIndices.length
      ? origIndices[matchNormIdx + matchNormLen]
      : cleanText.length;

  const halfContext = Math.max(20, Math.floor((maxLength - (origEnd - origStart)) / 2));
  let sliceStart = Math.max(0, origStart - halfContext);
  let sliceEnd = Math.min(cleanText.length, origEnd + halfContext);

  // Snap to word boundaries when cutting mid-word
  if (sliceStart > 0) {
    const nextSpace = cleanText.indexOf(' ', sliceStart);
    if (nextSpace !== -1 && nextSpace < origStart) {
      sliceStart = nextSpace + 1;
    }
  }
  if (sliceEnd < cleanText.length) {
    const prevSpace = cleanText.lastIndexOf(' ', sliceEnd);
    if (prevSpace > origEnd) {
      sliceEnd = prevSpace;
    }
  }

  const prefix = sliceStart > 0 ? '…' : '';
  const suffix = sliceEnd < cleanText.length ? '…' : '';
  return `${prefix}${cleanText.slice(sliceStart, sliceEnd).trim()}${suffix}`;
}
