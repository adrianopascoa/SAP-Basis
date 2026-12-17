import DOMPurify from 'dompurify';
import type { NoteContainer } from '../types/notebook';

let hooksInitialized = false;

function ensureHooks(): void {
  if (hooksInitialized || typeof window === 'undefined') return;
  hooksInitialized = true;

  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A') {
      const href = node.getAttribute('href') || '';
      if (!/^https?:\/\//i.test(href) && !/^mailto:/i.test(href)) {
        node.removeAttribute('href');
      } else {
        node.setAttribute('target', '_blank');
        node.setAttribute('rel', 'noopener noreferrer');
      }
    }

    if (node.tagName === 'IMG') {
      const src = node.getAttribute('src') || '';
      const isSafeDataImage = /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,/i.test(src);
      const isHttps = /^https:\/\//i.test(src);
      if (!isSafeDataImage && !isHttps) {
        node.removeAttribute('src');
      }
    }

    if (node.tagName === 'INPUT') {
      const type = (node.getAttribute('type') || '').toLowerCase();
      if (type !== 'checkbox') {
        node.parentNode?.removeChild(node);
      }
    }

    if (node instanceof HTMLElement && node.tagName !== 'IMG' && node.tagName !== 'INPUT') {
      if (node.hasAttribute('width')) {
        node.removeAttribute('width');
      }
      if (node.hasAttribute('nowrap')) {
        node.removeAttribute('nowrap');
      }
      if (node.style && node.style.length > 0) {
        node.style.removeProperty('width');
        node.style.removeProperty('min-width');
        node.style.removeProperty('position');
        node.style.removeProperty('left');
        node.style.removeProperty('right');
        if (
          node.tagName !== 'PRE' &&
          node.tagName !== 'CODE' &&
          (node.style.whiteSpace === 'nowrap' || node.style.whiteSpace === 'pre')
        ) {
          node.style.removeProperty('white-space');
        }
        if (node.style.length === 0) {
          node.removeAttribute('style');
        }
      }
    }
  });
}

const MAX_SANITIZE_CACHE = 120;
const sanitizeHtmlCache = new Map<string, string>();

export function sanitizeRichNoteHtml(rawHtml: string): string {
  if (!rawHtml || !rawHtml.trim()) return '';
  if (typeof window === 'undefined') return rawHtml;

  const cached = sanitizeHtmlCache.get(rawHtml);
  if (cached !== undefined) {
    return cached;
  }

  ensureHooks();

  const sanitized = DOMPurify.sanitize(rawHtml, {
    USE_PROFILES: { html: true },
    ADD_TAGS: ['input'],
    ADD_ATTR: [
      'type',
      'checked',
      'data-note-tag',
      'data-checked',
      'contenteditable',
      'target',
      'rel',
      'data-nb-bullet',
      'data-nb-numbering',
      'start',
    ],
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'textarea', 'select'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus', 'oninput', 'onchange'],
    ALLOWED_URI_REGEXP: /^(?:https?:\/\/|mailto:|data:image\/(?:png|jpeg|jpg|webp|gif);base64,)/i,
  });

  if (sanitizeHtmlCache.size >= MAX_SANITIZE_CACHE) {
    const firstKey = sanitizeHtmlCache.keys().next().value;
    if (firstKey !== undefined) {
      sanitizeHtmlCache.delete(firstKey);
    }
  }
  sanitizeHtmlCache.set(rawHtml, sanitized);
  return sanitized;
}

export function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const NAMED_HTML_ENTITIES: Record<string, string> = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  aacute: 'á',
  Aacute: 'Á',
  agrave: 'à',
  Agrave: 'À',
  acirc: 'â',
  Acirc: 'Â',
  atilde: 'ã',
  Atilde: 'Ã',
  auml: 'ä',
  Auml: 'Ä',
  eacute: 'é',
  Eacute: 'É',
  egrave: 'è',
  Egrave: 'È',
  ecirc: 'ê',
  Ecirc: 'Ê',
  euml: 'ë',
  Euml: 'Ë',
  iacute: 'í',
  Iacute: 'Í',
  igrave: 'ì',
  Igrave: 'Ì',
  icirc: 'î',
  Icirc: 'Î',
  iuml: 'ï',
  Iuml: 'Ï',
  oacute: 'ó',
  Oacute: 'Ó',
  ograve: 'ò',
  Ograve: 'Ò',
  ocirc: 'ô',
  Ocirc: 'Ô',
  otilde: 'õ',
  Otilde: 'Õ',
  ouml: 'ö',
  Ouml: 'Ö',
  uacute: 'ú',
  Uacute: 'Ú',
  ugrave: 'ù',
  Ugrave: 'Ù',
  ucirc: 'û',
  Ucirc: 'Û',
  uuml: 'ü',
  Uuml: 'Ü',
  ccedil: 'ç',
  Ccedil: 'Ç',
  ntilde: 'ñ',
  Ntilde: 'Ñ',
  mdash: '—',
  ndash: '–',
  hellip: '…',
  laquo: '«',
  raquo: '»',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  bull: '•',
  middot: '·',
  copy: '©',
  reg: '®',
  trade: '™',
  deg: '°',
  ordm: 'º',
  ordf: 'ª',
  sect: '§',
  times: '×',
  divide: '÷',
  plusmn: '±',
  euro: '€',
};

function decodeHtmlEntitiesFast(text: string): string {
  if (!text.includes('&')) return text;
  return text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-zA-Z]{2,12}));/g, (match, hex, dec, named) => {
    if (hex) {
      const cp = Number.parseInt(hex, 16);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    }
    if (dec) {
      const cp = Number.parseInt(dec, 10);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    }
    if (named && Object.prototype.hasOwnProperty.call(NAMED_HTML_ENTITIES, named)) {
      return NAMED_HTML_ENTITIES[named];
    }
    if (named) {
      const lower = named.toLowerCase();
      if (Object.prototype.hasOwnProperty.call(NAMED_HTML_ENTITIES, lower)) {
        return NAMED_HTML_ENTITIES[lower];
      }
    }
    return match;
  });
}

export function stripHtmlToPlainText(html: string): string {
  if (!html) return '';
  const withoutDangerousBlocks = html
    .replace(/<(script|style|iframe|object|embed)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<img\b[^>]*>/gi, ' ')
    .replace(/<\/?(?:p|div|br|li|tr|td|th|h[1-6]|blockquote|pre|hr)\b[^>]*>/gi, ' ')
    .replace(/<[^>]+>/g, '');

  return decodeHtmlEntitiesFast(withoutDangerousBlocks)
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getCombinedPageHtml(page?: {
  htmlContent?: string;
  noteContainers?: NoteContainer[];
} | null): string {
  if (!page) return '';
  const parts: string[] = [];
  const mainHtml = (page.htmlContent || '').trim();
  if (mainHtml) {
    parts.push(mainHtml);
  }
  if (Array.isArray(page.noteContainers) && page.noteContainers.length > 0) {
    const sorted = [...page.noteContainers].sort((a, b) =>
      Math.abs(a.y - b.y) > 12 ? a.y - b.y : a.x - b.x
    );
    for (const box of sorted) {
      const boxHtml = (box.htmlContent || '').trim();
      if (boxHtml) {
        parts.push(boxHtml);
      }
    }
  }
  return parts.join('\n');
}

export function buildHtmlTableMarkup(rows: number, cols: number): string {
  const safeRows = Math.max(1, Math.min(12, rows));
  const safeCols = Math.max(1, Math.min(10, cols));
  const headerCells = Array.from({ length: safeCols }, (_, c) => `<th>Coluna ${c + 1}</th>`).join('');
  const bodyRows = Array.from({ length: Math.max(1, safeRows - 1) }, () => {
    const tds = Array.from({ length: safeCols }, () => '<td>&nbsp;</td>').join('');
    return `<tr>${tds}</tr>`;
  }).join('');

  return `<table data-nb-table="1"><thead><tr>${headerCells}</tr></thead><tbody>${bodyRows}</tbody></table><p><br></p>`;
}

export function findActiveTableInElement(
  containerEl: HTMLElement | null
): {
  table: HTMLTableElement;
  cell: HTMLTableCellElement | null;
  row: HTMLTableRowElement | null;
  colIndex: number;
  rowIndex: number;
} | null {
  if (!containerEl || typeof window === 'undefined') return null;
  const sel = window.getSelection();
  let node: Node | null = sel && sel.rangeCount > 0 ? sel.getRangeAt(0).startContainer : null;
  if (!node && document.activeElement && containerEl.contains(document.activeElement)) {
    node = document.activeElement;
  }
  let cell: HTMLTableCellElement | null = null;
  let row: HTMLTableRowElement | null = null;
  let table: HTMLTableElement | null = null;

  while (node && node !== containerEl) {
    if (node instanceof HTMLElement) {
      const tag = node.tagName.toLowerCase();
      if ((tag === 'td' || tag === 'th') && !cell) {
        cell = node as HTMLTableCellElement;
      }
      if (tag === 'tr' && !row) {
        row = node as HTMLTableRowElement;
      }
      if (tag === 'table' && !table) {
        table = node as HTMLTableElement;
        break;
      }
    }
    node = node.parentElement;
  }

  if (!table) {
    const anyTable = containerEl.querySelector('table');
    if (!anyTable) return null;
    table = anyTable as HTMLTableElement;
    row = table.rows[0] || null;
    cell = (row?.cells[0] as HTMLTableCellElement) || null;
  }

  const colIndex = cell ? cell.cellIndex : 0;
  const rowIndex = row ? row.rowIndex : 0;
  return { table, cell, row, colIndex, rowIndex };
}

export function insertTableColumn(table: HTMLTableElement, colIndex: number, side: 'left' | 'right'): void {
  const insertAt = side === 'left' ? colIndex : colIndex + 1;
  const rows = Array.from(table.rows);
  rows.forEach((r, rIdx) => {
    const isHead = r.parentElement?.tagName.toLowerCase() === 'thead' || rIdx === 0;
    const newCell = document.createElement(isHead && r.cells[0]?.tagName.toLowerCase() === 'th' ? 'th' : 'td');
    newCell.innerHTML = '&nbsp;';
    if (insertAt >= r.cells.length) {
      r.appendChild(newCell);
    } else {
      r.insertBefore(newCell, r.cells[insertAt]);
    }
  });
}

export function insertTableRow(table: HTMLTableElement, rowIndex: number, side: 'above' | 'below'): void {
  const insertAt = side === 'above' ? rowIndex : rowIndex + 1;
  const colCount = Math.max(1, table.rows[0]?.cells.length || 1);
  const targetParent = table.querySelector('tbody') || table;
  const newRow = document.createElement('tr');
  for (let c = 0; c < colCount; c += 1) {
    const td = document.createElement('td');
    td.innerHTML = '&nbsp;';
    newRow.appendChild(td);
  }
  const refRow = table.rows[insertAt];
  if (refRow && refRow.parentElement) {
    refRow.parentElement.insertBefore(newRow, refRow);
  } else {
    targetParent.appendChild(newRow);
  }
}

export function deleteTableColumn(table: HTMLTableElement, colIndex: number): void {
  const rows = Array.from(table.rows);
  rows.forEach((r) => {
    if (r.cells[colIndex]) {
      r.deleteCell(colIndex);
    }
  });
  if (table.rows.length === 0 || table.rows[0].cells.length === 0) {
    table.remove();
  }
}

export function deleteTableRow(table: HTMLTableElement, rowIndex: number): void {
  if (rowIndex >= 0 && rowIndex < table.rows.length) {
    table.deleteRow(rowIndex);
  }
  if (table.rows.length === 0) {
    table.remove();
  }
}

export function deleteActiveTable(table: HTMLTableElement): void {
  table.remove();
}

export function setTableCellShading(cell: HTMLTableCellElement | null, color: string): void {
  if (!cell) return;
  if (color === 'transparent') {
    cell.style.backgroundColor = '';
    cell.style.background = '';
  } else {
    cell.style.backgroundColor = color;
  }
}

export function toggleTableBorders(table: HTMLTableElement): boolean {
  const currentBorder = table.style.border;
  if (currentBorder === 'none' || table.getAttribute('data-nb-no-border') === '1') {
    table.removeAttribute('data-nb-no-border');
    table.style.border = '';
    const cells = Array.from(table.querySelectorAll('th, td')) as HTMLElement[];
    cells.forEach((c) => {
      c.style.border = '';
    });
    return true;
  }
  table.setAttribute('data-nb-no-border', '1');
  table.style.border = 'none';
  const cells = Array.from(table.querySelectorAll('th, td')) as HTMLElement[];
  cells.forEach((c) => {
    c.style.border = 'none';
  });
  return false;
}

export function sortTableByColumn(table: HTMLTableElement, colIndex: number, ascending: boolean): void {
  const tbody = table.querySelector('tbody') || table;
  const rows = Array.from(tbody.querySelectorAll('tr'));
  if (rows.length <= 1) return;
  rows.sort((a, b) => {
    const valA = (a.cells[colIndex]?.textContent || '').trim().toLowerCase();
    const valB = (b.cells[colIndex]?.textContent || '').trim().toLowerCase();
    return ascending ? valA.localeCompare(valB, 'pt-BR') : valB.localeCompare(valA, 'pt-BR');
  });
  rows.forEach((r) => tbody.appendChild(r));
}

export function toggleTableHeaderRow(table: HTMLTableElement): void {
  const firstRow = table.rows[0];
  if (!firstRow) return;
  const cells = Array.from(firstRow.children);
  const isAlreadyHeader = cells.every((c) => c.tagName.toLowerCase() === 'th');
  cells.forEach((cell) => {
    const targetTag = isAlreadyHeader ? 'td' : 'th';
    const newCell = document.createElement(targetTag);
    newCell.innerHTML = cell.innerHTML;
    if (!isAlreadyHeader) {
      newCell.setAttribute('scope', 'col');
    }
    cell.replaceWith(newCell);
  });
  if (!isAlreadyHeader && !table.querySelector('thead')) {
    const thead = document.createElement('thead');
    thead.appendChild(firstRow);
    table.insertBefore(thead, table.firstChild);
  }
}

const MAX_SPREADSHEET_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_SPREADSHEET_EXTENSIONS = new Set(['.xlsx', '.xls', '.csv', '.ods']);

function parseCsvRowsSafely(csvText: string, maxRows = 65, maxCols = 16): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  const firstLine = csvText.split(/\r?\n/, 1)[0] || '';
  const delimiter =
    (firstLine.match(/;/g)?.length || 0) > (firstLine.match(/,/g)?.length || 0) ? ';' : ',';

  for (let i = 0; i < csvText.length && rows.length < maxRows; i += 1) {
    const ch = csvText[i];
    if (inQuotes) {
      if (ch === '"') {
        if (csvText[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else if (cell.length < 2000) {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      if (row.length < maxCols) row.push(cell);
      cell = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && csvText[i + 1] === '\n') i += 1;
      if (row.length < maxCols) row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (cell.length < 2000) {
      cell += ch;
    }
  }

  if ((cell.length > 0 || row.length > 0) && rows.length < maxRows) {
    if (row.length < maxCols) row.push(cell);
    rows.push(row);
  }
  return rows;
}

export async function parseSpreadsheetFileToHtmlTable(file: File): Promise<string> {
  if (file.size > MAX_SPREADSHEET_FILE_BYTES) {
    throw new Error('A planilha excede o limite de segurança de 5 MB.');
  }

  const extMatch = file.name.toLowerCase().match(/(\.[a-z0-9]+)$/);
  const ext = extMatch ? extMatch[1] : '';
  if (!ALLOWED_SPREADSHEET_EXTENSIONS.has(ext)) {
    throw new Error('Formato não suportado. Utilize arquivos .xlsx, .xls, .csv ou .ods.');
  }

  let rows: unknown[][];
  if (ext === '.csv') {
    const text = await file.text();
    rows = parseCsvRowsSafely(text, 65, 16);
  } else {
    const XLSX = await import('xlsx');
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, {
      type: 'array',
      sheetRows: 65,
      cellFormula: false,
      cellHTML: false,
      cellStyles: false,
      cellDates: false,
      dense: true,
    });
    const firstSheetName = Array.isArray(workbook.SheetNames) ? workbook.SheetNames[0] : '';
    if (
      !firstSheetName ||
      !workbook.Sheets ||
      !Object.prototype.hasOwnProperty.call(workbook.Sheets, firstSheetName)
    ) {
      throw new Error('Planilha vazia.');
    }
    const sheet = workbook.Sheets[firstSheetName];
    rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '', raw: false });
  }

  const nonEmptyRows = rows
    .slice(0, 60)
    .filter((row) => Array.isArray(row) && row.some((cell) => String(cell ?? '').trim() !== ''));

  if (nonEmptyRows.length === 0) {
    throw new Error('Nenhum dado encontrado na primeira aba da planilha.');
  }

  const maxCols = Math.min(
    12,
    nonEmptyRows.reduce((acc, row) => Math.max(acc, row.length), 1)
  );
  const [headerRow, ...dataRows] = nonEmptyRows;

  const headerHtml = Array.from({ length: maxCols }, (_, idx) => {
    const val = escapeHtmlText(String(headerRow[idx] ?? `Coluna ${idx + 1}`).slice(0, 500));
    return `<th>${val || '&nbsp;'}</th>`;
  }).join('');

  const bodyHtml = dataRows
    .map((row) => {
      const cells = Array.from({ length: maxCols }, (_, idx) => {
        const val = escapeHtmlText(String(row[idx] ?? '').slice(0, 500));
        return `<td>${val || '&nbsp;'}</td>`;
      }).join('');
      return `<tr>${cells}</tr>`;
    })
    .join('');

  return `<p><strong>Planilha importada:</strong> ${escapeHtmlText(file.name)}</p><table data-nb-table="1"><thead><tr>${headerHtml}</tr></thead><tbody>${bodyHtml}</tbody></table><p><br></p>`;
}

export async function compressImageFileToDataUrl(
  file: File,
  maxWidth = 1400,
  quality = 0.82
): Promise<string> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Falha ao ler imagem.'));
    reader.readAsDataURL(file);
  });

  if (
    typeof document === 'undefined' ||
    !file.type.startsWith('image/') ||
    file.type === 'image/gif' ||
    file.type === 'image/svg+xml'
  ) {
    return rawDataUrl;
  }

  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      if (img.width <= maxWidth && file.size <= 90_000 && file.type === 'image/webp') {
        resolve(rawDataUrl);
        return;
      }
      if (img.width <= maxWidth && file.size <= 60_000) {
        resolve(rawDataUrl);
        return;
      }
      const scale = img.width > maxWidth ? maxWidth / img.width : 1;
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const webpDataUrl = canvas.toDataURL('image/webp', quality);
      resolve(webpDataUrl && webpDataUrl.length < rawDataUrl.length ? webpDataUrl : rawDataUrl);
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Falha ao ler arquivo.'));
    reader.readAsDataURL(file);
  });
}

export interface NotebookPageTemplate {
  id: string;
  name: string;
  description: string;
  defaultTitle: string;
  html: string;
  checklist?: string[];
}

export const NOTEBOOK_PAGE_TEMPLATES: NotebookPageTemplate[] = [
  {
    id: 'tpl-su53',
    name: 'Análise de Chamado / SU53',
    description: 'Registro técnico com chamado, usuário, objetos faltantes e tratativa',
    defaultTitle: 'Chamado INC — Análise SU53',
    html: `<h2>Dados do Chamado</h2>
<p><strong>Chamado:</strong> &nbsp;&nbsp;|&nbsp;&nbsp;<strong>Usuário SAP:</strong> &nbsp;&nbsp;|&nbsp;&nbsp;<strong>Ambiente:</strong> PRD</p>
<p><strong>Solicitante:</strong> </p>
<h2>Objetos / Transações Identificadas</h2>
<table data-nb-table="1"><thead><tr><th>Transação / Objeto</th><th>Campo / Valor</th><th>Ação / Função</th></tr></thead><tbody><tr><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td></tr><tr><td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td></tr></tbody></table>
<h2>Observações e Evidências</h2>
<p>Descreva aqui os testes realizados ou cole o print da SU53.</p>`,
    checklist: [
      'Validar função padrão ou derivada correspondente',
      'Verificar riscos de segregação (SoD / críticos)',
      'Confirmar aprovação do gestor/dono do risco',
    ],
  },
  {
    id: 'tpl-cutover',
    name: 'Checklist de Transporte / Request',
    description: 'Controle de requests STMS entre DEV, QAS e PRD',
    defaultTitle: 'Transporte de Requests — ',
    html: `<h2>Controle de Requests</h2>
<table data-nb-table="1"><thead><tr><th>Request</th><th>Descrição</th><th>QAS</th><th>PRD</th></tr></thead><tbody><tr><td>&nbsp;</td><td>&nbsp;</td><td>Pendente</td><td>Pendente</td></tr><tr><td>&nbsp;</td><td>&nbsp;</td><td>Pendente</td><td>Pendente</td></tr></tbody></table>
<h2>Notas de Execução</h2>
<p>Registrar ordem de importação e validações pós-transporte.</p>`,
    checklist: [
      'Confirmar aprovação funcional no QAS',
      'Validar dependências e ordem das requests',
      'Importar em PRD e verificar retorno RC=0/RC=4',
      'Comunicar solicitante no ServiceNow',
    ],
  },
  {
    id: 'tpl-meeting',
    name: 'Ata de Reunião',
    description: 'Participantes, pauta, decisões e próximos passos',
    defaultTitle: 'Reunião — ',
    html: `<h2>Detalhes da Reunião</h2>
<p><strong>Participantes:</strong> </p>
<p><strong>Objetivo:</strong> </p>
<h2>Pontos Discutidos</h2>
<ul><li>Ponto 1</li><li>Ponto 2</li></ul>
<h2>Decisões e Encaminhamentos</h2>
<p>Registre aqui os acordos e prazos definidos.</p>`,
    checklist: ['Enviar resumo aos participantes', 'Agendar lembrete de follow-up'],
  },
  {
    id: 'tpl-daily',
    name: 'Acompanhamento Diário Basis',
    description: 'Organização rápida de demandas do turno',
    defaultTitle: 'Turno Basis — ',
    html: `<h2>Resumo do Turno</h2>
<p><strong>Foco principal:</strong> </p>
<h2>Anotações Rápidas</h2>
<ul><li>&nbsp;</li></ul>`,
    checklist: [
      'Checar fila ServiceNow e aprovações GRC pendentes',
      'Acompanhar retornos de e-mail BRM/ARM',
    ],
  },
];
