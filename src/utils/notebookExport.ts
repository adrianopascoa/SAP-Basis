import type {
  Paragraph as DocxParagraph,
  Table as DocxTable,
  TableRow as DocxTableRow,
  TextRun as DocxTextRun,
} from 'docx';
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
export type ExportFormat =
  | 'one'
  | 'onepkg'
  | 'mht'
  | 'pdf'
  | 'xps'
  | 'docx'
  | 'basisnote'
  | 'html';

export interface ExportScopeContext {
  workspace: NotebookWorkspaceState;
  notebook: NotebookItem;
  tab: NotebookTab;
  page: NotebookPage;
  unlockedTabIds?: Record<string, boolean>;
}

export function isTabLockedInExportContext(tab: NotebookTab, ctx: ExportScopeContext): boolean {
  return Boolean(tab.passwordHash && ctx.unlockedTabIds && !ctx.unlockedTabIds[tab.id]);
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
    if (isTabLockedInExportContext(ctx.tab, ctx)) return [];
    return [{ sectionName: ctx.tab.name, page: ctx.page }];
  }
  if (scope === 'section') {
    if (isTabLockedInExportContext(ctx.tab, ctx)) return [];
    return ctx.tab.pages.map((page) => ({ sectionName: ctx.tab.name, page }));
  }
  const items: Array<{ sectionName: string; page: NotebookPage }> = [];
  for (const t of ctx.notebook.tabs) {
    if (isTabLockedInExportContext(t, ctx)) continue;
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

export async function exportScopeToDocxBlob(
  scope: ExportScope,
  ctx: ExportScopeContext
): Promise<Blob> {
  const {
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
  } = await import('docx');

  const toDocxRuns = (runs: InlineRun[], defaultSizeHalfPt = 22): DocxTextRun[] => {
    const out: DocxTextRun[] = [];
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
  };

  const entries = collectPagesForScope(scope, ctx);
  const children: Array<DocxParagraph | DocxTable> = [];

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
        const tableRows: DocxTableRow[] = [];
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
  const { jsPDF } = await import('jspdf');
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

export interface SectionExportFormatOption {
  id: ExportFormat;
  extension: string;
  label: string;
  description: string;
  mimeType: string;
}

export const SECTION_EXPORT_FORMAT_OPTIONS: readonly SectionExportFormatOption[] = [
  {
    id: 'one',
    extension: 'one',
    label: 'Seção do OneNote (*.one)',
    description: 'Arquivo nativo da seção com páginas, checklists e anexos.',
    mimeType: 'application/onenote',
  },
  {
    id: 'onepkg',
    extension: 'onepkg',
    label: 'Pacote de Arquivo Único do OneNote (*.onepkg)',
    description: 'Pacote único contendo a seção, páginas HTML e manifesto.',
    mimeType: 'application/vnd.ms-onenote',
  },
  {
    id: 'mht',
    extension: 'mht',
    label: 'Página da Web de Arquivo Único (*.mht)',
    description: 'Documento MHTML único para leitura no navegador ou Word.',
    mimeType: 'message/rfc822',
  },
  {
    id: 'pdf',
    extension: 'pdf',
    label: 'PDF (*.pdf)',
    description: 'Documento PDF diagramado para impressão e compartilhamento.',
    mimeType: 'application/pdf',
  },
  {
    id: 'xps',
    extension: 'xps',
    label: 'Documento XPS (*.xps)',
    description: 'Documento OpenXPS com layout fixo em páginas A4.',
    mimeType: 'application/vnd.ms-xpsdocument',
  },
  {
    id: 'docx',
    extension: 'docx',
    label: 'Documento XML do Microsoft Word (*.docx)',
    description: 'Documento editável do Microsoft Word (.docx).',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  },
] as const;

export function getFormatExtension(format: ExportFormat): string {
  if (format === 'basisnote') return 'json';
  return format;
}

export function buildCustomExportFilename(rawBaseOrFull: string, format: ExportFormat): string {
  const ext = getFormatExtension(format);
  const stripped = rawBaseOrFull
    .trim()
    .replace(/\.(one|onepkg|mht|pdf|xps|docx|html|json)$/i, '')
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
  const base = stripped || 'Secao-BasisNote';
  return `${base}.${ext}`;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function computeCrc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export interface ZipEntryInput {
  name: string;
  data: Uint8Array | string;
}

export function buildZipArchiveBytes(entries: ZipEntryInput[]): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let localOffset = 0;

  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    ((now.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  for (const entry of entries) {
    const cleanName = entry.name.replace(/^\/+/, '');
    const nameBytes = encoder.encode(cleanName);
    const dataBytes = typeof entry.data === 'string' ? encoder.encode(entry.data) : entry.data;
    const crc = computeCrc32(dataBytes);

    // Local File Header (30 bytes + filename)
    const lh = new Uint8Array(30 + nameBytes.length);
    const lhv = new DataView(lh.buffer);
    lhv.setUint32(0, 0x04034b50, true);
    lhv.setUint16(4, 20, true); // version needed
    lhv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lhv.setUint16(8, 0, true); // STORE compression
    lhv.setUint16(10, dosTime, true);
    lhv.setUint16(12, dosDate, true);
    lhv.setUint32(14, crc, true);
    lhv.setUint32(18, dataBytes.length, true);
    lhv.setUint32(22, dataBytes.length, true);
    lhv.setUint16(26, nameBytes.length, true);
    lhv.setUint16(28, 0, true);
    lh.set(nameBytes, 30);

    localParts.push(lh, dataBytes);

    // Central Directory Header (46 bytes + filename)
    const cd = new Uint8Array(46 + nameBytes.length);
    const cdv = new DataView(cd.buffer);
    cdv.setUint32(0, 0x02014b50, true);
    cdv.setUint16(4, 20, true);
    cdv.setUint16(6, 20, true);
    cdv.setUint16(8, 0x0800, true);
    cdv.setUint16(10, 0, true);
    cdv.setUint16(12, dosTime, true);
    cdv.setUint16(14, dosDate, true);
    cdv.setUint32(16, crc, true);
    cdv.setUint32(20, dataBytes.length, true);
    cdv.setUint32(24, dataBytes.length, true);
    cdv.setUint16(28, nameBytes.length, true);
    cdv.setUint16(30, 0, true);
    cdv.setUint16(32, 0, true);
    cdv.setUint16(34, 0, true);
    cdv.setUint16(36, 0, true);
    cdv.setUint32(38, 0, true);
    cdv.setUint32(42, localOffset, true);
    cd.set(nameBytes, 46);

    centralParts.push(cd);
    localOffset += lh.length + dataBytes.length;
  }

  const centralDirSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const eocd = new Uint8Array(22);
  const eocdv = new DataView(eocd.buffer);
  eocdv.setUint32(0, 0x06054b50, true);
  eocdv.setUint16(4, 0, true);
  eocdv.setUint16(6, 0, true);
  eocdv.setUint16(8, entries.length, true);
  eocdv.setUint16(10, entries.length, true);
  eocdv.setUint32(12, centralDirSize, true);
  eocdv.setUint32(16, localOffset, true);
  eocdv.setUint16(20, 0, true);

  const totalSize = localOffset + centralDirSize + eocd.length;
  const out = new Uint8Array(totalSize);
  let pos = 0;
  for (const part of localParts) {
    out.set(part, pos);
    pos += part.length;
  }
  for (const part of centralParts) {
    out.set(part, pos);
    pos += part.length;
  }
  out.set(eocd, pos);
  return out;
}

export function extractZipEntryText(zipBytes: Uint8Array, entryName: string): string | null {
  if (zipBytes.length < 22) return null;
  const view = new DataView(zipBytes.buffer, zipBytes.byteOffset, zipBytes.byteLength);
  let eocdOffset = -1;
  const minOffset = Math.max(0, zipBytes.length - 65557);
  for (let i = zipBytes.length - 22; i >= minOffset; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) return null;

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  const decoder = new TextDecoder('utf-8');
  const target = entryName.replace(/^\/+/, '').toLowerCase();

  let cursor = cdOffset;
  for (let i = 0; i < totalEntries && cursor + 46 <= zipBytes.length; i += 1) {
    if (view.getUint32(cursor, true) !== 0x02014b50) break;
    const method = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const nameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    const localHeaderOffset = view.getUint32(cursor + 42, true);
    const name = decoder
      .decode(zipBytes.subarray(cursor + 46, cursor + 46 + nameLen))
      .replace(/^\/+/, '')
      .toLowerCase();

    if (name === target && method === 0 && localHeaderOffset + 30 <= zipBytes.length) {
      const lfNameLen = view.getUint16(localHeaderOffset + 26, true);
      const lfExtraLen = view.getUint16(localHeaderOffset + 28, true);
      const dataStart = localHeaderOffset + 30 + lfNameLen + lfExtraLen;
      if (dataStart + compressedSize <= zipBytes.length) {
        return decoder.decode(zipBytes.subarray(dataStart, dataStart + compressedSize));
      }
    }
    cursor += 46 + nameLen + extraLen + commentLen;
  }
  return null;
}

function buildScopeJsonBackup(scope: ExportScope, ctx: ExportScopeContext): string {
  if (scope === 'section') {
    if (isTabLockedInExportContext(ctx.tab, ctx)) {
      throw new Error('Desbloqueie a seção protegida por senha antes de exportar.');
    }
    return exportSectionBackupJson(ctx.tab);
  }
  if (scope === 'page') {
    if (isTabLockedInExportContext(ctx.tab, ctx)) {
      throw new Error('Desbloqueie a seção protegida por senha antes de exportar.');
    }
    return JSON.stringify(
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
  }
  const allowedTabs = ctx.notebook.tabs.filter((t) => !isTabLockedInExportContext(t, ctx));
  if (allowedTabs.length === 0) {
    throw new Error('Desbloqueie ao menos uma seção protegida por senha antes de exportar.');
  }
  return exportNotebookBackupJson({
    version: 1,
    notebookTitle: ctx.notebook.title,
    tabs: allowedTabs,
    activeTabId: allowedTabs.some((t) => t.id === ctx.notebook.activeTabId)
      ? ctx.notebook.activeTabId
      : allowedTabs[0].id,
    reminders: ctx.notebook.reminders,
    updatedAt: ctx.notebook.updatedAt,
  });
}

function wrapCanvasTextLines(
  cctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (cctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function renderScopePagesToPngImages(
  scope: ExportScope,
  ctx: ExportScopeContext
): Uint8Array[] {
  if (typeof document === 'undefined') return [];
  const PAGE_W = 1240;
  const PAGE_H = 1754;
  const MARGIN_X = 90;
  const MARGIN_TOP = 96;
  const MARGIN_BOTTOM = 96;
  const MAX_W = PAGE_W - MARGIN_X * 2;
  const pagesOut: Uint8Array[] = [];

  const createCanvasPage = () => {
    const canvas = document.createElement('canvas');
    canvas.width = PAGE_W;
    canvas.height = PAGE_H;
    const cctx = canvas.getContext('2d');
    if (cctx) {
      cctx.fillStyle = '#ffffff';
      cctx.fillRect(0, 0, PAGE_W, PAGE_H);
    }
    return { canvas, cctx };
  };

  const commitCanvas = (canvas: HTMLCanvasElement) => {
    const dataUrl = canvas.toDataURL('image/png');
    const base64 = dataUrl.split(',')[1] || '';
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      bytes[i] = bin.charCodeAt(i);
    }
    pagesOut.push(bytes);
  };

  const entries = collectPagesForScope(scope, ctx);
  for (const { sectionName, page } of entries) {
    let { canvas, cctx } = createCanvasPage();
    if (!cctx) continue;
    let y = MARGIN_TOP;

    const ensureSpace = (neededPx: number) => {
      if (y + neededPx > PAGE_H - MARGIN_BOTTOM) {
        commitCanvas(canvas);
        const next = createCanvasPage();
        canvas = next.canvas;
        cctx = next.cctx;
        y = MARGIN_TOP;
      }
    };

    // Header badge
    cctx.fillStyle = '#003865';
    cctx.font = 'bold 20px "Segoe UI", Calibri, sans-serif';
    cctx.fillText(`${ctx.notebook.title}  •  ${sectionName}`.toUpperCase(), MARGIN_X, y);
    y += 42;

    // Title
    cctx.fillStyle = '#003865';
    cctx.font = 'bold 42px "Segoe UI", Calibri, sans-serif';
    const titleLines = wrapCanvasTextLines(cctx, page.title || 'Página sem título', MAX_W);
    for (const ln of titleLines) {
      ensureSpace(52);
      cctx!.fillText(ln, MARGIN_X, y);
      y += 48;
    }

    cctx.strokeStyle = '#cbd5e1';
    cctx.lineWidth = 2;
    cctx.beginPath();
    cctx.moveTo(MARGIN_X, y - 10);
    cctx.lineTo(PAGE_W - MARGIN_X, y - 10);
    cctx.stroke();
    y += 22;

    const ts = formatPtBrPageTimestamp(page.createdAt);
    if (ts.dateLabel) {
      cctx.fillStyle = '#64748b';
      cctx.font = '20px "Segoe UI", Calibri, sans-serif';
      cctx.fillText(`${ts.dateLabel}  ${ts.timeLabel}`, MARGIN_X, y);
      y += 40;
    }

    const blocks = parseHtmlToStructuredBlocks(getCombinedPageHtml(page));
    for (const block of blocks) {
      if (!cctx) break;
      if (block.type === 'heading') {
        const sizeMap = { 1: 34, 2: 30, 3: 27, 4: 25, 5: 24, 6: 22 };
        cctx.fillStyle = '#2e75b5';
        cctx.font = `bold ${sizeMap[block.level]}px "Segoe UI", Calibri, sans-serif`;
        const txt = block.runs.map((r) => r.text).join('').trim();
        const lines = wrapCanvasTextLines(cctx, txt, MAX_W);
        y += 10;
        for (const ln of lines) {
          ensureSpace(40);
          cctx!.fillText(ln, MARGIN_X, y);
          y += 38;
        }
        y += 8;
      } else if (block.type === 'paragraph' || block.type === 'list-item') {
        const prefix = block.type === 'list-item' ? (block.ordered ? `${block.index}. ` : '• ') : '';
        const txt = prefix + block.runs.map((r) => r.text).join('').trim();
        if (!txt.trim()) continue;
        const offset = block.type === 'list-item' ? 28 : 0;
        cctx.fillStyle = '#1e293b';
        cctx.font = '24px "Segoe UI", Calibri, sans-serif';
        const lines = wrapCanvasTextLines(cctx, txt, MAX_W - offset);
        for (const ln of lines) {
          ensureSpace(34);
          cctx!.fillText(ln, MARGIN_X + offset, y);
          y += 32;
        }
        y += 10;
      } else if (block.type === 'blockquote') {
        const txt = block.runs.map((r) => r.text).join('').trim();
        if (!txt) continue;
        cctx.fillStyle = '#475569';
        cctx.font = 'italic 23px "Segoe UI", Calibri, sans-serif';
        const lines = wrapCanvasTextLines(cctx, txt, MAX_W - 36);
        for (const ln of lines) {
          ensureSpace(34);
          cctx!.fillStyle = '#94a3b8';
          cctx!.fillRect(MARGIN_X + 8, y - 22, 4, 28);
          cctx!.fillStyle = '#475569';
          cctx!.fillText(ln, MARGIN_X + 26, y);
          y += 32;
        }
        y += 12;
      } else if (block.type === 'code') {
        cctx.font = '20px Consolas, monospace';
        const lines = wrapCanvasTextLines(cctx, block.text, MAX_W - 24);
        for (const ln of lines) {
          ensureSpace(30);
          cctx!.fillStyle = '#f1f5f9';
          cctx!.fillRect(MARGIN_X, y - 22, MAX_W, 28);
          cctx!.fillStyle = '#1e293b';
          cctx!.fillText(ln, MARGIN_X + 12, y);
          y += 28;
        }
        y += 10;
      } else if (block.type === 'hr') {
        ensureSpace(24);
        cctx.strokeStyle = '#cbd5e1';
        cctx.beginPath();
        cctx.moveTo(MARGIN_X, y);
        cctx.lineTo(PAGE_W - MARGIN_X, y);
        cctx.stroke();
        y += 24;
      } else if (block.type === 'table') {
        const allRows = block.headers.length > 0 ? [block.headers, ...block.rows] : block.rows;
        cctx.font = '20px "Segoe UI", Calibri, sans-serif';
        for (let rIdx = 0; rIdx < allRows.length; rIdx += 1) {
          const rowText = allRows[rIdx].join('  |  ');
          const lines = wrapCanvasTextLines(cctx, rowText, MAX_W - 20);
          for (const ln of lines) {
            ensureSpace(32);
            if (rIdx === 0 && block.headers.length > 0) {
              cctx!.fillStyle = '#f1f5f9';
              cctx!.fillRect(MARGIN_X, y - 22, MAX_W, 30);
              cctx!.fillStyle = '#003865';
            } else {
              cctx!.fillStyle = '#1e293b';
            }
            cctx!.fillText(ln, MARGIN_X + 10, y);
            y += 30;
          }
        }
        y += 12;
      }
    }

    if (page.checklist.length > 0 && cctx) {
      ensureSpace(48);
      y += 12;
      cctx.fillStyle = '#003865';
      cctx.font = 'bold 22px "Segoe UI", Calibri, sans-serif';
      cctx.fillText('CHECKLIST DA PÁGINA', MARGIN_X, y);
      y += 32;
      cctx.fillStyle = '#1e293b';
      cctx.font = '22px "Segoe UI", Calibri, sans-serif';
      for (const c of page.checklist) {
        const lines = wrapCanvasTextLines(
          cctx,
          `${c.done ? '[x]' : '[ ]'} ${c.text} (${c.priority})`,
          MAX_W - 20
        );
        for (const ln of lines) {
          ensureSpace(30);
          cctx!.fillText(ln, MARGIN_X + 12, y);
          y += 28;
        }
      }
    }

    commitCanvas(canvas);
  }

  return pagesOut;
}

export async function exportScopeToOnepkgBlob(
  scope: ExportScope,
  ctx: ExportScopeContext
): Promise<Blob> {
  const baseTitle = getScopeDefaultTitle(scope, ctx);
  const sectionSlug = sanitizeExportFilename(baseTitle, 'one').replace(/\.one$/, '');
  const jsonBackup = buildScopeJsonBackup(scope, ctx);
  const htmlDoc = buildStandaloneHtmlDocument(scope, ctx);
  const entries = collectPagesForScope(scope, ctx);

  const packageInfoXml = [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<BasisNotePackage version="1.0">',
    `  <Title>${escapeHtmlText(baseTitle)}</Title>`,
    `  <Scope>${escapeHtmlText(scope)}</Scope>`,
    `  <Notebook>${escapeHtmlText(ctx.notebook.title)}</Notebook>`,
    `  <Section>${escapeHtmlText(ctx.tab.name)}</Section>`,
    `  <PageCount>${entries.length}</PageCount>`,
    `  <ExportedAt>${new Date().toISOString()}</ExportedAt>`,
    '</BasisNotePackage>',
  ].join('\n');

  const zipBytes = buildZipArchiveBytes([
    { name: 'manifest.json', data: jsonBackup },
    { name: `${sectionSlug}.one`, data: jsonBackup },
    { name: `${sectionSlug}.html`, data: htmlDoc },
    { name: 'package-info.xml', data: packageInfoXml },
  ]);

  const buffer = new Uint8Array(zipBytes).buffer;
  return new Blob([buffer], { type: 'application/vnd.ms-onenote' });
}

export async function exportScopeToXpsBlob(
  scope: ExportScope,
  ctx: ExportScopeContext
): Promise<Blob> {
  const renderedImages = renderScopePagesToPngImages(scope, ctx);
  const scopeEntries = collectPagesForScope(scope, ctx);
  const pageCount = Math.max(1, renderedImages.length > 0 ? renderedImages.length : scopeEntries.length);

  const contentTypesXml = [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
    '  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml" />',
    '  <Default Extension="fdseq" ContentType="application/vnd.ms-package.xps-fixeddocumentsequence+xml" />',
    '  <Default Extension="fdoc" ContentType="application/vnd.ms-package.xps-fixeddocument+xml" />',
    '  <Default Extension="fpage" ContentType="application/vnd.ms-package.xps-fixedpage+xml" />',
    '  <Default Extension="png" ContentType="image/png" />',
    '</Types>',
  ].join('\n');

  const rootRelsXml = [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
    '  <Relationship Type="http://schemas.microsoft.com/xps/2005/06/fixedrepresentation" Target="/FixedDocumentSequence.fdseq" Id="R1" />',
    '</Relationships>',
  ].join('\n');

  const fdseqXml = [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<FixedDocumentSequence xmlns="http://schemas.microsoft.com/xps/2005/06">',
    '  <DocumentReference Source="/Documents/1/FixedDoc.fdoc" />',
    '</FixedDocumentSequence>',
  ].join('\n');

  const fdocLines = [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<FixedDocument xmlns="http://schemas.microsoft.com/xps/2005/06">',
  ];
  for (let i = 0; i < pageCount; i += 1) {
    fdocLines.push(`  <PageContent Source="/Documents/1/Pages/${i + 1}.fpage" />`);
  }
  fdocLines.push('</FixedDocument>');

  const zipFiles: ZipEntryInput[] = [
    { name: '[Content_Types].xml', data: contentTypesXml },
    { name: '_rels/.rels', data: rootRelsXml },
    { name: 'FixedDocumentSequence.fdseq', data: fdseqXml },
    { name: 'Documents/1/FixedDoc.fdoc', data: fdocLines.join('\n') },
  ];

  for (let i = 0; i < pageCount; i += 1) {
    const pageNum = i + 1;
    const imgBytes = renderedImages[i];
    if (imgBytes) {
      const imgPath = `/Documents/1/Resources/Images/page_${pageNum}.png`;
      zipFiles.push({
        name: `Documents/1/Resources/Images/page_${pageNum}.png`,
        data: imgBytes,
      });
      zipFiles.push({
        name: `Documents/1/Pages/_rels/${pageNum}.fpage.rels`,
        data: [
          '<?xml version="1.0" encoding="utf-8"?>',
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
          `  <Relationship Type="http://schemas.microsoft.com/xps/2005/06/required-resource" Target="${imgPath}" Id="Rimg${pageNum}" />`,
          '</Relationships>',
        ].join('\n'),
      });
      zipFiles.push({
        name: `Documents/1/Pages/${pageNum}.fpage`,
        data: [
          '<?xml version="1.0" encoding="utf-8"?>',
          '<FixedPage Width="793.7" Height="1122.5" xml:lang="pt-BR" xmlns="http://schemas.microsoft.com/xps/2005/06">',
          '  <Path Data="M 0,0 L 793.7,0 793.7,1122.5 0,1122.5 Z">',
          '    <Path.Fill>',
          `      <ImageBrush ImageSource="${imgPath}" Viewbox="0,0,1240,1754" Viewport="0,0,793.7,1122.5" ViewboxUnits="Absolute" ViewportUnits="Absolute" TileMode="None" />`,
          '    </Path.Fill>',
          '  </Path>',
          '</FixedPage>',
        ].join('\n'),
      });
    } else {
      const entryTitle = scopeEntries[i]?.page.title || ctx.tab.name || 'Página';
      zipFiles.push({
        name: `Documents/1/Pages/${pageNum}.fpage`,
        data: [
          '<?xml version="1.0" encoding="utf-8"?>',
          `<FixedPage Name="Page${pageNum}" Width="793.7" Height="1122.5" xml:lang="pt-BR" xmlns="http://schemas.microsoft.com/xps/2005/06">`,
          `  <Canvas Name="${escapeHtmlText(entryTitle)}" />`,
          '</FixedPage>',
        ].join('\n'),
      });
    }
  }

  const zipBytes = buildZipArchiveBytes(zipFiles);
  const buffer = new Uint8Array(zipBytes).buffer;
  return new Blob([buffer], { type: 'application/vnd.ms-xpsdocument' });
}

export async function buildExportBlobForFormat(
  scope: ExportScope,
  format: ExportFormat,
  ctx: ExportScopeContext,
  customBaseName?: string
): Promise<{ blob: Blob; filename: string }> {
  const baseTitle = customBaseName?.trim() || getScopeDefaultTitle(scope, ctx);
  const resolveName = (ext: string) =>
    customBaseName?.trim()
      ? buildCustomExportFilename(customBaseName, format)
      : sanitizeExportFilename(baseTitle, ext);

  if (format === 'basisnote') {
    const json = buildScopeJsonBackup(scope, ctx);
    return {
      blob: new Blob([json], { type: 'application/json;charset=utf-8' }),
      filename: resolveName('json'),
    };
  }

  if (format === 'one') {
    const json = buildScopeJsonBackup(scope, ctx);
    return {
      blob: new Blob([json], { type: 'application/onenote;charset=utf-8' }),
      filename: resolveName('one'),
    };
  }

  if (format === 'onepkg') {
    const blob = await exportScopeToOnepkgBlob(scope, ctx);
    return { blob, filename: resolveName('onepkg') };
  }

  if (format === 'xps') {
    const blob = await exportScopeToXpsBlob(scope, ctx);
    return { blob, filename: resolveName('xps') };
  }

  if (format === 'docx') {
    const blob = await exportScopeToDocxBlob(scope, ctx);
    return { blob, filename: resolveName('docx') };
  }

  if (format === 'pdf') {
    const blob = await exportScopeToPdfBlob(scope, ctx);
    return { blob, filename: resolveName('pdf') };
  }

  if (format === 'mht') {
    const mht = buildMhtmlDocument(scope, ctx);
    return {
      blob: new Blob([mht], { type: 'message/rfc822;charset=utf-8' }),
      filename: resolveName('mht'),
    };
  }

  const html = buildStandaloneHtmlDocument(scope, ctx);
  return {
    blob: new Blob([html], { type: 'text/html;charset=utf-8' }),
    filename: resolveName('html'),
  };
}

export async function triggerExportByFormat(
  scope: ExportScope,
  format: ExportFormat,
  ctx: ExportScopeContext,
  customBaseName?: string
): Promise<string> {
  const { blob, filename } = await buildExportBlobForFormat(scope, format, ctx, customBaseName);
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
