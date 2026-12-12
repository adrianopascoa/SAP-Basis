import {
  BorderStyle,
  Document,
  HeadingLevel,
  ImageRun,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { jsPDF } from 'jspdf';
import type {
  NotebookItem,
  NotebookPage,
  NotebookTab,
  NotebookWorkspaceState,
} from '../types/notebook';
import {
  escapeHtmlText,
  getCombinedPageHtml,
  sanitizeRichNoteHtml,
  stripHtmlToPlainText,
} from './notebookEditor';
import {
  exportNotebookBackupJson,
  exportSectionBackupJson,
  formatPtBrPageTimestamp,
} from './notebookStorage';

export type ExportScope = 'page' | 'section' | 'notebook';
export type ExportFormat = 'basisnote' | 'docx' | 'pdf' | 'mht' | 'html';

export interface ExportScopeContext {
  workspace: NotebookWorkspaceState;
  notebook: NotebookItem;
  tab: NotebookTab;
  page: NotebookPage;
}

export interface InlineRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  code?: boolean;
  color?: string;
}

export type StructuredBlock =
  | { type: 'heading'; level: 1 | 2 | 3 | 4 | 5 | 6; runs: InlineRun[] }
  | { type: 'paragraph'; runs: InlineRun[] }
  | { type: 'list-item'; ordered: boolean; index: number; runs: InlineRun[] }
  | { type: 'blockquote'; runs: InlineRun[] }
  | { type: 'code'; text: string }
  | { type: 'hr' }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'image'; src: string; alt: string };

export function sanitizeExportFilename(rawName: string, extension: string): string {
  const cleaned = rawName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
  const base = cleaned || 'basisnote-documento';
  const ext = extension.startsWith('.') ? extension.slice(1) : extension;
  return `${base}.${ext}`;
}

export function getScopeDefaultTitle(scope: ExportScope, ctx: ExportScopeContext): string {
  if (scope === 'page') return ctx.page.title.trim() || 'Pagina-sem-titulo';
  if (scope === 'section') return `${ctx.notebook.title}-${ctx.tab.name}`;
  return ctx.notebook.title || 'Caderno-BasisNote';
}

export function collectPagesForScope(
  scope: ExportScope,
  ctx: ExportScopeContext
): Array<{ sectionName: string; page: NotebookPage }> {
  if (scope === 'page') {
    return [{ sectionName: ctx.tab.name, page: ctx.page }];
  }
  if (scope === 'section') {
    return ctx.tab.pages.map((page) => ({ sectionName: ctx.tab.name, page }));
  }
  const items: Array<{ sectionName: string; page: NotebookPage }> = [];
  for (const t of ctx.notebook.tabs) {
    for (const p of t.pages) {
      items.push({ sectionName: t.name, page: p });
    }
  }
  return items;
}

function normalizeHexColor(rawColor: string | null | undefined): string | undefined {
  if (!rawColor) return undefined;
  const trimmed = rawColor.trim();
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed.slice(1).toUpperCase();
  if (/^#[0-9a-f]{3}$/i.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  const rgbMatch = trimmed.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgbMatch) {
    const toHex = (n: number) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');
    return `${toHex(Number(rgbMatch[1]))}${toHex(Number(rgbMatch[2]))}${toHex(
      Number(rgbMatch[3])
    )}`.toUpperCase();
  }
  return undefined;
}

function collectInlineRuns(
  node: Node,
  inherited: Omit<InlineRun, 'text'> = {}
): InlineRun[] {
  if (node.nodeType === Node.TEXT_NODE) {
    const val = (node.textContent || '').replace(/\u00A0/g, ' ');
    return val ? [{ text: val, ...inherited }] : [];
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return [];
  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();

  if (tag === 'br') {
    return [{ text: '\n', ...inherited }];
  }
  if (tag === 'input' && (el.getAttribute('type') || '').toLowerCase() === 'checkbox') {
    const isChecked = el.hasAttribute('checked') || (el as HTMLInputElement).checked;
    return [{ text: isChecked ? '[✓] ' : '[ ] ', bold: true, ...inherited }];
  }

  const nextStyle: Omit<InlineRun, 'text'> = { ...inherited };
  if (tag === 'b' || tag === 'strong') nextStyle.bold = true;
  if (tag === 'i' || tag === 'em') nextStyle.italic = true;
  if (tag === 'u') nextStyle.underline = true;
  if (tag === 's' || tag === 'strike' || tag === 'del') nextStyle.strike = true;
  if (tag === 'code') nextStyle.code = true;

  if (el.style) {
    const fw = el.style.fontWeight;
    if (fw === 'bold' || Number(fw) >= 600) nextStyle.bold = true;
    if (el.style.fontStyle === 'italic') nextStyle.italic = true;
    if (el.style.textDecoration?.includes('underline')) nextStyle.underline = true;
    if (el.style.textDecoration?.includes('line-through')) nextStyle.strike = true;
    const hex = normalizeHexColor(el.style.color);
    if (hex && hex !== 'FFFFFF' && hex !== 'F1F5F9') {
      nextStyle.color = hex;
    }
  }
  const fontAttrColor = normalizeHexColor(el.getAttribute('color'));
  if (fontAttrColor) nextStyle.color = fontAttrColor;

  const out: InlineRun[] = [];
  for (const child of Array.from(el.childNodes)) {
    out.push(...collectInlineRuns(child, nextStyle));
  }
  return out;
}

export function parseHtmlToStructuredBlocks(rawHtml: string): StructuredBlock[] {
  const cleanHtml = sanitizeRichNoteHtml(rawHtml);
  if (!cleanHtml.trim()) return [];

  if (typeof DOMParser === 'undefined') {
    const plain = stripHtmlToPlainText(cleanHtml);
    return plain ? [{ type: 'paragraph', runs: [{ text: plain }] }] : [];
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div>${cleanHtml}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return [];

  const blocks: StructuredBlock[] = [];
  let inlineBuffer: InlineRun[] = [];

  const flushInlineBuffer = () => {
    const textCombined = inlineBuffer.map((r) => r.text).join('').trim();
    if (textCombined) {
      blocks.push({ type: 'paragraph', runs: inlineBuffer });
    }
    inlineBuffer = [];
  };

  const walkBlockChildren = (parent: Element) => {
    for (const child of Array.from(parent.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE) {
        const txt = (child.textContent || '').replace(/\u00A0/g, ' ');
        if (txt.trim()) inlineBuffer.push({ text: txt });
        continue;
      }
      if (child.nodeType !== Node.ELEMENT_NODE) continue;

      const el = child as HTMLElement;
      const tag = el.tagName.toLowerCase();

      if (tag === 'hr') {
        flushInlineBuffer();
        blocks.push({ type: 'hr' });
        continue;
      }

      if (tag === 'img') {
        flushInlineBuffer();
        const src = el.getAttribute('src') || '';
        if (src) {
          blocks.push({ type: 'image', src, alt: el.getAttribute('alt') || 'Imagem' });
        }
        continue;
      }

      if (/^h[1-6]$/.test(tag)) {
        flushInlineBuffer();
        const level = Number(tag.slice(1)) as 1 | 2 | 3 | 4 | 5 | 6;
        const runs = collectInlineRuns(el);
        if (runs.some((r) => r.text.trim())) {
          blocks.push({ type: 'heading', level, runs });
        }
        continue;
      }

      if (tag === 'blockquote') {
        flushInlineBuffer();
        const runs = collectInlineRuns(el);
        if (runs.some((r) => r.text.trim())) {
          blocks.push({ type: 'blockquote', runs });
        }
        continue;
      }

      if (tag === 'pre') {
        flushInlineBuffer();
        const text = (el.textContent || '').trimEnd();
        if (text) blocks.push({ type: 'code', text });
        continue;
      }

      if (tag === 'ul' || tag === 'ol') {
        flushInlineBuffer();
        const ordered = tag === 'ol';
        const items = Array.from(el.children).filter((c) => c.tagName.toLowerCase() === 'li');
        items.forEach((li, idx) => {
          const runs = collectInlineRuns(li);
          if (runs.some((r) => r.text.trim())) {
            blocks.push({ type: 'list-item', ordered, index: idx + 1, runs });
          }
        });
        continue;
      }

      if (tag === 'table') {
        flushInlineBuffer();
        const headerCells = Array.from(el.querySelectorAll('thead tr th')).map((th) =>
          (th.textContent || '').replace(/\u00A0/g, ' ').trim()
        );
        const bodyRowsNodes = Array.from(el.querySelectorAll('tbody tr'));
        const allRowsNodes =
          bodyRowsNodes.length > 0 ? bodyRowsNodes : Array.from(el.querySelectorAll('tr'));
        const rows = allRowsNodes
          .filter((tr) => !(headerCells.length > 0 && tr.closest('thead')))
          .map((tr) =>
            Array.from(tr.children).map((cell) =>
              (cell.textContent || '').replace(/\u00A0/g, ' ').trim()
            )
          );
        if (headerCells.length > 0 || rows.length > 0) {
          blocks.push({ type: 'table', headers: headerCells, rows });
        }
        continue;
      }

      if (tag === 'p' || tag === 'div' || tag === 'section') {
        flushInlineBuffer();
        const hasBlockChildren = Array.from(el.children).some((c) =>
          ['p', 'div', 'ul', 'ol', 'table', 'blockquote', 'pre', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'].includes(
            c.tagName.toLowerCase()
          )
        );
        if (hasBlockChildren) {
          walkBlockChildren(el);
          flushInlineBuffer();
        } else {
          const nestedImages = Array.from(el.querySelectorAll('img'));
          const runs = collectInlineRuns(el);
          if (runs.some((r) => r.text.trim())) {
            blocks.push({ type: 'paragraph', runs });
          }
          for (const img of nestedImages) {
            const src = img.getAttribute('src') || '';
            if (src) blocks.push({ type: 'image', src, alt: img.getAttribute('alt') || 'Imagem' });
          }
        }
        continue;
      }

      inlineBuffer.push(...collectInlineRuns(el));
    }
  };

  walkBlockChildren(root);
  flushInlineBuffer();
  return blocks;
}

export function buildStandaloneHtmlDocument(
  scope: ExportScope,
  ctx: ExportScopeContext,
  options?: { forPrint?: boolean; orientation?: 'portrait' | 'landscape' }
): string {
  const entries = collectPagesForScope(scope, ctx);
  const docTitle =
    scope === 'page'
      ? ctx.page.title || 'Página sem título'
      : scope === 'section'
      ? `${ctx.notebook.title} — ${ctx.tab.name}`
      : ctx.notebook.title;

  const orientation = options?.orientation || 'portrait';
  const pageRule = options?.forPrint ? `@page { size: A4 ${orientation}; margin: 16mm; }` : '';

  const sectionsHtml = entries
    .map(({ sectionName, page }, index) => {
      const ts = formatPtBrPageTimestamp(page.createdAt);
      const safePageTitle = escapeHtmlText(page.title || 'Página sem título');
      const safeSectionName = escapeHtmlText(sectionName);
      const bodyHtml =
        sanitizeRichNoteHtml(getCombinedPageHtml(page)) || '<p style="color:#64748b;"><em>Página em branco</em></p>';
      const checklistHtml =
        page.checklist.length > 0
          ? `<div class="nb-exp-checklist">
              <h3>Checklist da Página</h3>
              <ul>${page.checklist
                .map(
                  (c) =>
                    `<li class="${c.done ? 'done' : ''}">${c.done ? '☑' : '☐'} ${escapeHtmlText(
                      c.text
                    )} <span class="prio">[${escapeHtmlText(c.priority)}]</span></li>`
                )
                .join('')}</ul>
            </div>`
          : '';
      const attachmentsHtml =
        page.attachments.length > 0
          ? `<div class="nb-exp-attachments">
              <h3>Anexos (${page.attachments.length})</h3>
              <ul>${page.attachments
                .map((att) => `<li>${escapeHtmlText(att.name)}</li>`)
                .join('')}</ul>
            </div>`
          : '';

      const pageBreakClass = index > 0 && scope !== 'page' ? 'page-break' : '';
      return `<article class="nb-exp-page ${pageBreakClass}">
        <div class="nb-exp-meta">${escapeHtmlText(ctx.notebook.title)} · Seção: ${safeSectionName}</div>
        <h1 class="nb-exp-title">${safePageTitle}</h1>
        ${
          ts.dateLabel
            ? `<div class="nb-exp-date">${escapeHtmlText(ts.dateLabel)} · ${escapeHtmlText(
                ts.timeLabel
              )}</div>`
            : ''
        }
        <div class="nb-exp-body">${bodyHtml}</div>
        ${checklistHtml}
        ${attachmentsHtml}
      </article>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtmlText(docTitle)}</title>
  <style>
    ${pageRule}
    body {
      font-family: "Segoe UI", Calibri, system-ui, -apple-system, sans-serif;
      color: #1e293b;
      background: #ffffff;
      max-width: 860px;
      margin: 24px auto;
      padding: 0 20px;
      line-height: 1.6;
    }
    .nb-exp-page {
      padding-bottom: 24px;
      margin-bottom: 24px;
      border-bottom: 1px solid #cbd5e1;
    }
    .nb-exp-page:last-child {
      border-bottom: none;
    }
    .page-break {
      break-before: page;
    }
    .nb-exp-meta {
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #003865;
      margin-bottom: 4px;
    }
    .nb-exp-title {
      font-size: 24px;
      font-weight: 700;
      color: #003865;
      border-bottom: 1px solid #cbd5e1;
      padding-bottom: 6px;
      margin: 0 0 6px 0;
    }
    .nb-exp-date {
      font-size: 12px;
      color: #64748b;
      margin-bottom: 18px;
    }
    .nb-exp-body h1, .nb-exp-body h2, .nb-exp-body h3, .nb-exp-body h4 {
      color: #2e75b5;
      font-weight: 500;
      margin-top: 14px;
      margin-bottom: 6px;
    }
    .nb-exp-body table {
      border-collapse: collapse;
      width: 100%;
      margin: 12px 0;
      font-size: 13px;
    }
    .nb-exp-body th, .nb-exp-body td {
      border: 1px solid #cbd5e1;
      padding: 6px 10px;
      text-align: left;
      vertical-align: top;
    }
    .nb-exp-body th {
      background: #f1f5f9;
      color: #003865;
      font-weight: 600;
    }
    .nb-exp-body blockquote {
      border-left: 3px solid #94a3b8;
      background: #f8fafc;
      margin: 10px 0;
      padding: 6px 12px;
      color: #475569;
    }
    .nb-exp-body pre {
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 10px;
      overflow-x: auto;
      font-family: ui-monospace, Consolas, monospace;
      font-size: 12px;
    }
    .nb-exp-body img {
      max-width: 100%;
      height: auto;
      border-radius: 4px;
      margin: 8px 0;
    }
    .nb-exp-checklist, .nb-exp-attachments {
      margin-top: 16px;
      padding: 12px;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      font-size: 13px;
    }
    .nb-exp-checklist h3, .nb-exp-attachments h3 {
      margin: 0 0 8px 0;
      font-size: 12px;
      text-transform: uppercase;
      color: #003865;
    }
    .nb-exp-checklist ul, .nb-exp-attachments ul {
      margin: 0;
      padding-left: 18px;
    }
    .nb-exp-checklist li.done {
      color: #64748b;
      text-decoration: line-through;
    }
    .prio {
      font-size: 11px;
      color: #64748b;
    }
  </style>
</head>
<body>
${sectionsHtml}
</body>
</html>`;
}

export function buildMhtmlDocument(scope: ExportScope, ctx: ExportScopeContext): string {
  const htmlDoc = buildStandaloneHtmlDocument(scope, ctx);
  const boundary = '----=_BasisNote_MHT_Boundary_001';
  const subject = getScopeDefaultTitle(scope, ctx).replace(/[\r\n]+/g, ' ');
  return [
    'From: <BasisNote>',
    `Subject: ${subject}`,
    `Date: ${new Date().toUTCString()}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/related; boundary="${boundary}"; type="text/html"`,
    '',
    `--${boundary}`,
    'Content-Type: text/html; charset="utf-8"',
    'Content-Transfer-Encoding: 8bit',
    'Content-Location: file:///index.html',
    '',
    htmlDoc,
    '',
    `--${boundary}--`,
    '',
  ].join('\r\n');
}

async function resolveRasterImageForExport(
  src: string
): Promise<{
  dataUrl: string;
  bytes: Uint8Array;
  docxType: 'png' | 'jpg' | 'gif' | 'bmp';
  pdfType: 'PNG' | 'JPEG';
  width: number;
  height: number;
} | null> {
  if (typeof document === 'undefined') return null;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const w = Math.max(1, img.naturalWidth || img.width || 400);
        const h = Math.max(1, img.naturalHeight || img.height || 300);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const cctx = canvas.getContext('2d');
        if (!cctx) {
          resolve(null);
          return;
        }
        cctx.drawImage(img, 0, 0, w, h);
        const pngDataUrl = canvas.toDataURL('image/png');
        const base64 = pngDataUrl.split(',')[1] || '';
        const bin = atob(base64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i += 1) {
          bytes[i] = bin.charCodeAt(i);
        }
        resolve({
          dataUrl: pngDataUrl,
          bytes,
          docxType: 'png',
          pdfType: 'PNG',
          width: w,
          height: h,
        });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function toDocxRuns(runs: InlineRun[], defaultSizeHalfPt = 22): TextRun[] {
  const out: TextRun[] = [];
  for (const run of runs) {
    const parts = run.text.split('\n');
    parts.forEach((part, idx) => {
      out.push(
        new TextRun({
          text: part,
          bold: run.bold,
          italics: run.italic,
          underline: run.underline ? {} : undefined,
          strike: run.strike,
          font: run.code ? 'Consolas' : 'Calibri',
          color: run.color,
          size: defaultSizeHalfPt,
          break: idx > 0 ? 1 : undefined,
        })
      );
    });
  }
  return out.length > 0 ? out : [new TextRun({ text: '' })];
}

export async function exportScopeToDocxBlob(
  scope: ExportScope,
  ctx: ExportScopeContext
): Promise<Blob> {
  const entries = collectPagesForScope(scope, ctx);
  const children: Array<Paragraph | Table> = [];

  for (let i = 0; i < entries.length; i += 1) {
    const { sectionName, page } = entries[i];
    const ts = formatPtBrPageTimestamp(page.createdAt);

    children.push(
      new Paragraph({
        pageBreakBefore: i > 0,
        spacing: { after: 60 },
        children: [
          new TextRun({
            text: `${ctx.notebook.title}  •  ${sectionName}`.toUpperCase(),
            size: 18,
            bold: true,
            color: '003865',
          }),
        ],
      })
    );

    children.push(
      new Paragraph({
        heading: HeadingLevel.TITLE,
        spacing: { after: 80 },
        children: [
          new TextRun({
            text: page.title || 'Página sem título',
            bold: true,
            size: 36,
            color: '003865',
          }),
        ],
      })
    );

    if (ts.dateLabel) {
      children.push(
        new Paragraph({
          spacing: { after: 200 },
          children: [
            new TextRun({
              text: `${ts.dateLabel}  ${ts.timeLabel}`,
              size: 18,
              color: '64748B',
            }),
          ],
        })
      );
    }

    const blocks = parseHtmlToStructuredBlocks(getCombinedPageHtml(page));
    for (const block of blocks) {
      if (block.type === 'heading') {
        const headingMap = {
          1: HeadingLevel.HEADING_1,
          2: HeadingLevel.HEADING_2,
          3: HeadingLevel.HEADING_3,
          4: HeadingLevel.HEADING_4,
          5: HeadingLevel.HEADING_5,
          6: HeadingLevel.HEADING_6,
        } as const;
        children.push(
          new Paragraph({
            heading: headingMap[block.level],
            spacing: { before: 160, after: 80 },
            children: toDocxRuns(block.runs, block.level <= 2 ? 28 : 24),
          })
        );
      } else if (block.type === 'paragraph') {
        children.push(
          new Paragraph({
            spacing: { after: 120 },
            children: toDocxRuns(block.runs),
          })
        );
      } else if (block.type === 'list-item') {
        const prefix = block.ordered ? `${block.index}. ` : '• ';
        children.push(
          new Paragraph({
            indent: { left: 360 },
            spacing: { after: 80 },
            children: [new TextRun({ text: prefix, bold: true }), ...toDocxRuns(block.runs)],
          })
        );
      } else if (block.type === 'blockquote') {
        children.push(
          new Paragraph({
            indent: { left: 360 },
            border: {
              left: { color: '94A3B8', size: 12, space: 8, style: BorderStyle.SINGLE },
            },
            spacing: { before: 100, after: 120 },
            children: toDocxRuns(
              block.runs.map((r) => ({ ...r, italic: true, color: r.color || '475569' }))
            ),
          })
        );
      } else if (block.type === 'code') {
        children.push(
          new Paragraph({
            shading: { type: ShadingType.CLEAR, fill: 'F1F5F9' },
            spacing: { before: 100, after: 120 },
            children: [
              new TextRun({
                text: block.text,
                font: 'Consolas',
                size: 20,
                color: '1E293B',
              }),
            ],
          })
        );
      } else if (block.type === 'hr') {
        children.push(
          new Paragraph({
            border: {
              bottom: { color: 'CBD5E1', size: 6, space: 1, style: BorderStyle.DASHED },
            },
            spacing: { before: 120, after: 120 },
          })
        );
      } else if (block.type === 'table') {
        const tableRows: TableRow[] = [];
        if (block.headers.length > 0) {
          tableRows.push(
            new TableRow({
              tableHeader: true,
              children: block.headers.map(
                (h) =>
                  new TableCell({
                    shading: { type: ShadingType.CLEAR, fill: 'F1F5F9' },
                    children: [
                      new Paragraph({
                        children: [new TextRun({ text: h || ' ', bold: true, color: '003865' })],
                      }),
                    ],
                  })
              ),
            })
          );
        }
        for (const row of block.rows) {
          tableRows.push(
            new TableRow({
              children: row.map(
                (cell) =>
                  new TableCell({
                    children: [
                      new Paragraph({
                        children: [new TextRun({ text: cell || ' ' })],
                      }),
                    ],
                  })
              ),
            })
          );
        }
        if (tableRows.length > 0) {
          children.push(
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows: tableRows,
            })
          );
        }
      } else if (block.type === 'image') {
        const resolved = await resolveRasterImageForExport(block.src);
        if (resolved) {
          const maxWidth = 520;
          const ratio = resolved.width > maxWidth ? maxWidth / resolved.width : 1;
          children.push(
            new Paragraph({
              spacing: { before: 120, after: 120 },
              children: [
                new ImageRun({
                  type: resolved.docxType,
                  data: resolved.bytes,
                  transformation: {
                    width: Math.round(resolved.width * ratio),
                    height: Math.round(resolved.height * ratio),
                  },
                }),
              ],
            })
          );
        }
      }
    }

    if (page.checklist.length > 0) {
      children.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_3,
          spacing: { before: 200, after: 80 },
          children: [new TextRun({ text: 'Checklist da Página', bold: true, color: '003865' })],
        })
      );
      for (const item of page.checklist) {
        children.push(
          new Paragraph({
            indent: { left: 240 },
            spacing: { after: 60 },
            children: [
              new TextRun({
                text: `${item.done ? '☑' : '☐'} ${item.text} [${item.priority}]`,
                strike: item.done,
                color: item.done ? '64748B' : '1E293B',
              }),
            ],
          })
        );
      }
    }
  }

  const doc = new Document({
    creator: 'BasisNote',
    title: getScopeDefaultTitle(scope, ctx),
    sections: [{ children }],
  });

  return Packer.toBlob(doc);
}

export async function exportScopeToPdfBlob(
  scope: ExportScope,
  ctx: ExportScopeContext,
  orientation: 'portrait' | 'landscape' = 'portrait'
): Promise<Blob> {
  const pdf = new jsPDF({ orientation, unit: 'mm', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const marginX = 16;
  const marginTop = 18;
  const marginBottom = 16;
  const maxWidth = pageWidth - marginX * 2;
  let y = marginTop;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - marginBottom) {
      pdf.addPage();
      y = marginTop;
    }
  };

  const entries = collectPagesForScope(scope, ctx);

  for (let i = 0; i < entries.length; i += 1) {
    if (i > 0) {
      pdf.addPage();
      y = marginTop;
    }

    const { sectionName, page } = entries[i];
    const ts = formatPtBrPageTimestamp(page.createdAt);

    // Header badge
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8.5);
    pdf.setTextColor(0, 56, 101);
    pdf.text(`${ctx.notebook.title}  •  ${sectionName}`.toUpperCase(), marginX, y);
    y += 6;

    // Title
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(18);
    pdf.setTextColor(0, 56, 101);
    const titleLines = pdf.splitTextToSize(page.title || 'Página sem título', maxWidth) as string[];
    for (const line of titleLines) {
      ensureSpace(8);
      pdf.text(line, marginX, y);
      y += 7;
    }

    pdf.setDrawColor(203, 213, 225);
    pdf.line(marginX, y - 1, pageWidth - marginX, y - 1);
    y += 4;

    if (ts.dateLabel) {
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9);
      pdf.setTextColor(100, 116, 139);
      pdf.text(`${ts.dateLabel}  ${ts.timeLabel}`, marginX, y);
      y += 7;
    }

    const blocks = parseHtmlToStructuredBlocks(getCombinedPageHtml(page));
    for (const block of blocks) {
      if (block.type === 'heading') {
        const sizeMap = { 1: 15, 2: 13, 3: 11.5, 4: 11, 5: 10.5, 6: 10 };
        const txt = block.runs.map((r) => r.text).join('').trim();
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(sizeMap[block.level]);
        pdf.setTextColor(46, 117, 181);
        const lines = pdf.splitTextToSize(txt, maxWidth) as string[];
        y += 2;
        for (const line of lines) {
          ensureSpace(7);
          pdf.text(line, marginX, y);
          y += 5.8;
        }
        y += 1.5;
      } else if (block.type === 'paragraph') {
        const txt = block.runs.map((r) => r.text).join('').trim();
        if (!txt) continue;
        const hasBold = block.runs.every((r) => r.bold);
        const hasItalic = block.runs.every((r) => r.italic);
        pdf.setFont('helvetica', hasBold && hasItalic ? 'bolditalic' : hasBold ? 'bold' : hasItalic ? 'italic' : 'normal');
        pdf.setFontSize(10.5);
        pdf.setTextColor(30, 41, 59);
        const lines = pdf.splitTextToSize(txt, maxWidth) as string[];
        for (const line of lines) {
          ensureSpace(5.5);
          pdf.text(line, marginX, y);
          y += 5.2;
        }
        y += 2;
      } else if (block.type === 'list-item') {
        const prefix = block.ordered ? `${block.index}. ` : '• ';
        const txt = prefix + block.runs.map((r) => r.text).join('').trim();
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(10.5);
        pdf.setTextColor(30, 41, 59);
        const lines = pdf.splitTextToSize(txt, maxWidth - 6) as string[];
        for (const line of lines) {
          ensureSpace(5.5);
          pdf.text(line, marginX + 5, y);
          y += 5.2;
        }
        y += 1;
      } else if (block.type === 'blockquote') {
        const txt = block.runs.map((r) => r.text).join('').trim();
        if (!txt) continue;
        pdf.setFont('helvetica', 'italic');
        pdf.setFontSize(10);
        pdf.setTextColor(71, 85, 105);
        const lines = pdf.splitTextToSize(txt, maxWidth - 8) as string[];
        const blockH = lines.length * 5 + 3;
        ensureSpace(blockH);
        pdf.setDrawColor(148, 163, 184);
        pdf.setLineWidth(0.8);
        pdf.line(marginX + 2, y - 3, marginX + 2, y - 3 + blockH);
        pdf.setLineWidth(0.2);
        for (const line of lines) {
          pdf.text(line, marginX + 6, y);
          y += 5;
        }
        y += 3;
      } else if (block.type === 'code') {
        pdf.setFont('courier', 'normal');
        pdf.setFontSize(9);
        pdf.setTextColor(30, 41, 59);
        const lines = pdf.splitTextToSize(block.text, maxWidth - 6) as string[];
        for (const line of lines) {
          ensureSpace(5);
          pdf.setFillColor(241, 245, 249);
          pdf.rect(marginX, y - 3.6, maxWidth, 4.8, 'F');
          pdf.text(line, marginX + 3, y);
          y += 4.8;
        }
        y += 2;
      } else if (block.type === 'hr') {
        ensureSpace(6);
        pdf.setDrawColor(203, 213, 225);
        pdf.line(marginX, y, pageWidth - marginX, y);
        y += 5;
      } else if (block.type === 'table') {
        const colCount = Math.max(
          block.headers.length,
          block.rows.reduce((m, r) => Math.max(m, r.length), 1)
        );
        const colWidth = maxWidth / Math.max(1, colCount);
        const renderRow = (cells: string[], isHeader: boolean) => {
          pdf.setFont('helvetica', isHeader ? 'bold' : 'normal');
          pdf.setFontSize(9);
          const wrappedCells = Array.from({ length: colCount }, (_, idx) =>
            pdf.splitTextToSize(cells[idx] || '', colWidth - 4) as string[]
          );
          const maxLines = wrappedCells.reduce((m, l) => Math.max(m, l.length), 1);
          const rowHeight = Math.max(7, maxLines * 4.4 + 3);
          ensureSpace(rowHeight);
          for (let c = 0; c < colCount; c += 1) {
            const x = marginX + c * colWidth;
            if (isHeader) {
              pdf.setFillColor(241, 245, 249);
              pdf.rect(x, y - 4, colWidth, rowHeight, 'FD');
              pdf.setTextColor(0, 56, 101);
            } else {
              pdf.setDrawColor(203, 213, 225);
              pdf.rect(x, y - 4, colWidth, rowHeight, 'D');
              pdf.setTextColor(30, 41, 59);
            }
            wrappedCells[c].forEach((ln, li) => {
              pdf.text(ln, x + 2, y + li * 4.4);
            });
          }
          y += rowHeight;
        };

        y += 2;
        if (block.headers.length > 0) renderRow(block.headers, true);
        for (const r of block.rows) renderRow(r, false);
        y += 3;
      } else if (block.type === 'image') {
        const resolved = await resolveRasterImageForExport(block.src);
        if (resolved) {
          const pxToMm = 0.264583;
          let imgW = resolved.width * pxToMm;
          let imgH = resolved.height * pxToMm;
          if (imgW > maxWidth) {
            const s = maxWidth / imgW;
            imgW *= s;
            imgH *= s;
          }
          const maxImgHeight = pageHeight - marginTop - marginBottom - 10;
          if (imgH > maxImgHeight) {
            const s = maxImgHeight / imgH;
            imgW *= s;
            imgH *= s;
          }
          ensureSpace(imgH + 4);
          pdf.addImage(resolved.dataUrl, resolved.pdfType, marginX, y, imgW, imgH);
          y += imgH + 5;
        }
      }
    }

    if (page.checklist.length > 0) {
      ensureSpace(14);
      y += 3;
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(10);
      pdf.setTextColor(0, 56, 101);
      pdf.text('CHECKLIST DA PÁGINA', marginX, y);
      y += 5;
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9.5);
      pdf.setTextColor(30, 41, 59);
      for (const c of page.checklist) {
        const lineText = `${c.done ? '[x]' : '[ ]'} ${c.text} (${c.priority})`;
        const lines = pdf.splitTextToSize(lineText, maxWidth - 4) as string[];
        for (const line of lines) {
          ensureSpace(5);
          pdf.text(line, marginX + 2, y);
          y += 4.8;
        }
      }
    }
  }

  // Page numbers
  const totalPages = pdf.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    pdf.setPage(p);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(148, 163, 184);
    pdf.text(
      `BasisNote  •  Página ${p} de ${totalPages}`,
      pageWidth - marginX,
      pageHeight - 8,
      { align: 'right' }
    );
  }

  return pdf.output('blob');
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export async function buildExportBlobForFormat(
  scope: ExportScope,
  format: ExportFormat,
  ctx: ExportScopeContext
): Promise<{ blob: Blob; filename: string }> {
  const baseTitle = getScopeDefaultTitle(scope, ctx);

  if (format === 'basisnote') {
    let json = '';
    if (scope === 'section') {
      json = exportSectionBackupJson(ctx.tab);
    } else if (scope === 'page') {
      json = JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          app: 'SAP-BASIS-Notebook-Page',
          notebook: {
            version: 1,
            notebookTitle: ctx.notebook.title,
            tabs: [{ ...ctx.tab, pages: [ctx.page], activePageId: ctx.page.id }],
            activeTabId: ctx.tab.id,
            reminders: [],
            updatedAt: new Date().toISOString(),
          },
        },
        null,
        2
      );
    } else {
      json = exportNotebookBackupJson({
        version: 1,
        notebookTitle: ctx.notebook.title,
        tabs: ctx.notebook.tabs,
        activeTabId: ctx.notebook.activeTabId,
        reminders: ctx.notebook.reminders,
        updatedAt: ctx.notebook.updatedAt,
      });
    }
    return {
      blob: new Blob([json], { type: 'application/json;charset=utf-8' }),
      filename: sanitizeExportFilename(baseTitle, 'json'),
    };
  }

  if (format === 'docx') {
    const blob = await exportScopeToDocxBlob(scope, ctx);
    return { blob, filename: sanitizeExportFilename(baseTitle, 'docx') };
  }

  if (format === 'pdf') {
    const blob = await exportScopeToPdfBlob(scope, ctx);
    return { blob, filename: sanitizeExportFilename(baseTitle, 'pdf') };
  }

  if (format === 'mht') {
    const mht = buildMhtmlDocument(scope, ctx);
    return {
      blob: new Blob([mht], { type: 'message/rfc822;charset=utf-8' }),
      filename: sanitizeExportFilename(baseTitle, 'mht'),
    };
  }

  const html = buildStandaloneHtmlDocument(scope, ctx);
  return {
    blob: new Blob([html], { type: 'text/html;charset=utf-8' }),
    filename: sanitizeExportFilename(baseTitle, 'html'),
  };
}

export async function triggerExportByFormat(
  scope: ExportScope,
  format: ExportFormat,
  ctx: ExportScopeContext
): Promise<string> {
  const { blob, filename } = await buildExportBlobForFormat(scope, format, ctx);
  downloadBlob(blob, filename);
  return filename;
}

export function printHtmlDocument(html: string): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.setAttribute('aria-hidden', 'true');
    document.body.appendChild(iframe);

    const win = iframe.contentWindow;
    const doc = win?.document;
    if (!win || !doc) {
      iframe.remove();
      return false;
    }

    doc.open();
    doc.write(html);
    doc.close();

    window.setTimeout(() => {
      try {
        win.focus();
        win.print();
      } finally {
        window.setTimeout(() => iframe.remove(), 1200);
      }
    }, 150);
    return true;
  } catch {
    return false;
  }
}
