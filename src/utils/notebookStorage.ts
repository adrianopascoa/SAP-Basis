import type {
  ChecklistItem,
  LinkedNoteRef,
  NotebookAttachment,
  NotebookItem,
  NotebookPage,
  NotebookPageVersion,
  NotebookReminder,
  NotebookState,
  NotebookTab,
  NotebookTabColor,
  NotebookWorkspaceState,
  NoteContainer,
  PaperSizeOption,
  ReminderPriority,
  ReminderRepeat,
  RuleLinesStyle,
  TrashedNotebookItem,
  TrashedPageItem,
} from '../types/notebook';
import { sanitizeHttpUrl } from './storageValidation';

export const NOTEBOOK_TRASH_RETENTION_DAYS = 30;
const TRASH_RETENTION_MS = NOTEBOOK_TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000;

const IDB_NAME = 'sap_basis_notebook_db_v1';
const IDB_STORE = 'notebooks';
const LS_PREFIX = 'sap_basis_notebook_v1:';

export interface TabColorConfig {
  label: string;
  beforeKey?: string;
  keyChar?: string;
  afterKey?: string;
  bg: string;
  border: string;
  dot: string;
  isSilver?: boolean;
  isNone?: boolean;
}

export const TAB_COLOR_MAP: Record<NotebookTabColor, TabColorConfig> = {
  azul: {
    label: 'Azul',
    beforeKey: 'A',
    keyChar: 'z',
    afterKey: 'ul',
    bg: '#005A9E',
    border: '#004275',
    dot: '#0067B8',
  },
  amarelo: {
    label: 'Amarelo',
    beforeKey: 'A',
    keyChar: 'm',
    afterKey: 'arelo',
    bg: '#B7791F',
    border: '#8C5A12',
    dot: '#F2B705',
  },
  verde: {
    label: 'Verde',
    beforeKey: 'V',
    keyChar: 'e',
    afterKey: 'rde',
    bg: '#107C41',
    border: '#0C5B30',
    dot: '#10893E',
  },
  vermelho: {
    label: 'Vermelho',
    beforeKey: 'Ve',
    keyChar: 'r',
    afterKey: 'melho',
    bg: '#C42B1C',
    border: '#9E2115',
    dot: '#E81123',
  },
  roxo: {
    label: 'Roxo',
    beforeKey: 'Ro',
    keyChar: 'x',
    afterKey: 'o',
    bg: '#7719AA',
    border: '#5B1282',
    dot: '#881798',
  },
  ciano: {
    label: 'Ciano',
    beforeKey: 'C',
    keyChar: 'i',
    afterKey: 'ano',
    bg: '#007B92',
    border: '#00596A',
    dot: '#00B7C3',
  },
  laranja: {
    label: 'Laranja',
    beforeKey: 'L',
    keyChar: 'a',
    afterKey: 'ranja',
    bg: '#D9531E',
    border: '#A83B10',
    dot: '#EA4300',
  },
  magenta: {
    label: 'Magenta',
    beforeKey: 'Magen',
    keyChar: 't',
    afterKey: 'a',
    bg: '#A12A94',
    border: '#7A1C6F',
    dot: '#C239B3',
  },
  nevoa_azul: {
    label: 'Névoa Azul',
    beforeKey: 'Névoa Az',
    keyChar: 'u',
    afterKey: 'l',
    bg: '#0063B1',
    border: '#004780',
    dot: '#0078D7',
  },
  nevoa_lilas: {
    label: 'Névoa Lilás',
    beforeKey: 'Névoa Lilá',
    keyChar: 's',
    afterKey: '',
    bg: '#5C388E',
    border: '#43266B',
    dot: '#744DA9',
  },
  marrom_claro: {
    label: 'Marrom-claro',
    beforeKey: 'Marr',
    keyChar: 'o',
    afterKey: 'm-claro',
    bg: '#8F6B3E',
    border: '#6B4F2B',
    dot: '#B8976C',
  },
  limao: {
    label: 'Limão',
    beforeKey: 'L',
    keyChar: 'i',
    afterKey: 'mão',
    bg: '#6E8B1A',
    border: '#506611',
    dot: '#8CBD18',
  },
  maca: {
    label: 'Maçã',
    beforeKey: 'M',
    keyChar: 'a',
    afterKey: 'çã',
    bg: '#0E8A37',
    border: '#096327',
    dot: '#00CC6A',
  },
  azul_petroleo: {
    label: 'Azul-petróleo',
    beforeKey: 'Azul-p',
    keyChar: 'e',
    afterKey: 'tróleo',
    bg: '#006E65',
    border: '#004E48',
    dot: '#008272',
  },
  giz_vermelho: {
    label: 'Giz Vermelho',
    beforeKey: 'G',
    keyChar: 'i',
    afterKey: 'z Vermelho',
    bg: '#A4262C',
    border: '#781A1F',
    dot: '#C50F1F',
  },
  prateado: {
    label: 'Prateado',
    beforeKey: 'P',
    keyChar: 'r',
    afterKey: 'ateado',
    bg: '#5E656B',
    border: '#444A50',
    dot: '#7A7574',
    isSilver: true,
  },
  nenhum: {
    label: 'Nenhum(a)',
    beforeKey: 'N',
    keyChar: 'e',
    afterKey: 'nhum(a)',
    bg: '#475569',
    border: '#334155',
    dot: 'transparent',
    isNone: true,
  },
  // Legacy aliases for backward compatibility
  emerald: {
    label: 'Verde',
    beforeKey: 'V',
    keyChar: 'e',
    afterKey: 'rde',
    bg: '#107C41',
    border: '#0C5B30',
    dot: '#10893E',
  },
  purple: {
    label: 'Roxo',
    beforeKey: 'Ro',
    keyChar: 'x',
    afterKey: 'o',
    bg: '#7719AA',
    border: '#5B1282',
    dot: '#881798',
  },
  slate: {
    label: 'Prateado',
    beforeKey: 'P',
    keyChar: 'r',
    afterKey: 'ateado',
    bg: '#5E656B',
    border: '#444A50',
    dot: '#7A7574',
    isSilver: true,
  },
  blue: {
    label: 'Azul',
    beforeKey: 'A',
    keyChar: 'z',
    afterKey: 'ul',
    bg: '#005A9E',
    border: '#004275',
    dot: '#0067B8',
  },
  red: {
    label: 'Vermelho',
    beforeKey: 'Ve',
    keyChar: 'r',
    afterKey: 'melho',
    bg: '#C42B1C',
    border: '#9E2115',
    dot: '#E81123',
  },
  teal: {
    label: 'Azul-petróleo',
    beforeKey: 'Azul-p',
    keyChar: 'e',
    afterKey: 'tróleo',
    bg: '#006E65',
    border: '#004E48',
    dot: '#008272',
  },
  amber: {
    label: 'Amarelo',
    beforeKey: 'A',
    keyChar: 'm',
    afterKey: 'arelo',
    bg: '#B7791F',
    border: '#8C5A12',
    dot: '#F2B705',
  },
  indigo: {
    label: 'Névoa Lilás',
    beforeKey: 'Névoa Lilá',
    keyChar: 's',
    afterKey: '',
    bg: '#5C388E',
    border: '#43266B',
    dot: '#744DA9',
  },
};

export const TAB_COLOR_ORDER: NotebookTabColor[] = [
  'azul',
  'amarelo',
  'verde',
  'vermelho',
  'roxo',
  'ciano',
  'laranja',
  'magenta',
  'nevoa_azul',
  'nevoa_lilas',
  'marrom_claro',
  'limao',
  'maca',
  'azul_petroleo',
  'giz_vermelho',
  'prateado',
  'nenhum',
];

export function generateNotebookId(prefix = 'nb'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

export function getNotebookUserKey(user?: { id?: string | null; email?: string | null } | null): string {
  const email = typeof user?.email === 'string' ? user.email.trim().toLowerCase() : '';
  const id = typeof user?.id === 'string' ? user.id.trim() : '';
  return email || id || 'local-default';
}

export function createEmptyPage(title = '', nowIso = new Date().toISOString()): NotebookPage {
  return {
    id: generateNotebookId('pg'),
    title,
    htmlContent: '',
    checklist: [],
    attachments: [],
    isPinned: false,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function createDefaultNotebookState(nowIso = new Date().toISOString()): NotebookState {
  const pageGeneral: NotebookPage = {
    id: generateNotebookId('pg'),
    title: 'Bem-vindo ao Bloco de Notas',
    htmlContent:
      '<p>Use este espaço como seu caderno corporativo integrado ao <strong>SAP BASIS</strong>. Crie novas abas coloridas acima, adicione páginas à direita, formate textos, insira tabelas/imagens e agende lembretes.</p>',
    checklist: [],
    attachments: [],
    isPinned: false,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const pageArm = createEmptyPage('Anotações ARM', nowIso);
  const pageBrm = createEmptyPage('Anotações BRM', nowIso);

  const tabGeneral: NotebookTab = {
    id: generateNotebookId('tab'),
    name: 'Anotações gerais',
    color: 'emerald',
    pages: [pageGeneral],
    activePageId: pageGeneral.id,
    createdAt: nowIso,
  };

  const tabArm: NotebookTab = {
    id: generateNotebookId('tab'),
    name: 'ARM',
    color: 'blue',
    pages: [pageArm],
    activePageId: pageArm.id,
    createdAt: nowIso,
  };

  const tabBrm: NotebookTab = {
    id: generateNotebookId('tab'),
    name: 'BRM',
    color: 'red',
    pages: [pageBrm],
    activePageId: pageBrm.id,
    createdAt: nowIso,
  };

  return {
    version: 1,
    notebookTitle: 'Caderno SAP BASIS',
    tabs: [tabGeneral, tabArm, tabBrm],
    activeTabId: tabGeneral.id,
    reminders: [],
    updatedAt: nowIso,
  };
}

function isValidColor(value: unknown): value is NotebookTabColor {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(TAB_COLOR_MAP, value);
}

function isValidPriority(value: unknown): value is ReminderPriority {
  return value === 'baixa' || value === 'media' || value === 'alta';
}

function isValidRepeat(value: unknown): value is ReminderRepeat {
  return value === 'none' || value === 'daily' || value === 'weekly';
}

function normalizeChecklistItem(raw: unknown): ChecklistItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Partial<ChecklistItem>;
  if (typeof item.text !== 'string') return null;
  return {
    id: typeof item.id === 'string' && item.id ? item.id : generateNotebookId('chk'),
    text: item.text,
    done: Boolean(item.done),
    priority: isValidPriority(item.priority) ? item.priority : 'media',
    createdAt: typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
  };
}

const FORBIDDEN_ATTACHMENT_DATA_MIME_RE =
  /^data:\s*(?:text\/html|application\/xhtml\+xml|image\/svg\+xml|text\/javascript|application\/javascript|application\/x-javascript|text\/ecmascript|application\/ecmascript)\b/i;

export function isSafeAttachmentDataUrl(dataUrl: unknown): dataUrl is string {
  if (typeof dataUrl !== 'string') return false;
  const trimmed = dataUrl.trim();
  if (!/^data:/i.test(trimmed)) return false;
  if (FORBIDDEN_ATTACHMENT_DATA_MIME_RE.test(trimmed)) return false;
  return true;
}

export function coerceSafeAttachmentDataUrl(dataUrl: string): string {
  const trimmed = dataUrl.trim();
  if (!/^data:/i.test(trimmed)) return '';
  if (!FORBIDDEN_ATTACHMENT_DATA_MIME_RE.test(trimmed)) return trimmed;
  const commaIdx = trimmed.indexOf(',');
  if (commaIdx === -1) return '';
  const meta = trimmed.slice(5, commaIdx);
  const isBase64 = /;base64\b/i.test(meta);
  const payload = trimmed.slice(commaIdx + 1);
  return `data:application/octet-stream${isBase64 ? ';base64' : ''},${payload}`;
}

function normalizeAttachment(raw: unknown): NotebookAttachment | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Partial<NotebookAttachment>;
  if (typeof item.name !== 'string' || !isSafeAttachmentDataUrl(item.dataUrl)) {
    return null;
  }
  return {
    id: typeof item.id === 'string' && item.id ? item.id : generateNotebookId('att'),
    name: item.name,
    size: typeof item.size === 'number' && Number.isFinite(item.size) ? item.size : 0,
    mimeType: typeof item.mimeType === 'string' ? item.mimeType : 'application/octet-stream',
    dataUrl: item.dataUrl,
    addedAt: typeof item.addedAt === 'string' ? item.addedAt : new Date().toISOString(),
    x: typeof item.x === 'number' && Number.isFinite(item.x) ? Math.max(0, Math.round(item.x)) : undefined,
    y: typeof item.y === 'number' && Number.isFinite(item.y) ? Math.max(0, Math.round(item.y)) : undefined,
    width:
      typeof item.width === 'number' && Number.isFinite(item.width)
        ? Math.max(100, Math.min(400, Math.round(item.width)))
        : undefined,
  };
}

function normalizeIndentLevel(val: unknown): 0 | 1 | 2 | undefined {
  if (val === 1) return 1;
  if (val === 2) return 2;
  return undefined;
}

function isValidRuleLines(value: unknown): value is RuleLinesStyle {
  return (
    value === 'none' ||
    value === 'ruled_narrow' ||
    value === 'ruled_standard' ||
    value === 'ruled_wide' ||
    value === 'ruled_college' ||
    value === 'grid_sm' ||
    value === 'grid_md' ||
    value === 'grid_lg' ||
    value === 'grid_xl'
  );
}

function isValidPaperSize(value: unknown): value is PaperSizeOption {
  return value === 'auto' || value === 'a4' || value === 'letter';
}

function normalizeLinkedNoteRef(raw: unknown): LinkedNoteRef | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Partial<LinkedNoteRef>;
  if (typeof item.title !== 'string' || !item.title.trim()) return null;
  const targetType = item.targetType === 'url' ? 'url' : 'page';
  const safeUrl = typeof item.url === 'string' ? sanitizeHttpUrl(item.url) ?? undefined : undefined;
  if (targetType === 'url' && !safeUrl) {
    return null;
  }
  return {
    id: typeof item.id === 'string' && item.id ? item.id : generateNotebookId('lnk'),
    title: item.title.trim(),
    targetType,
    targetTabId: typeof item.targetTabId === 'string' ? item.targetTabId : undefined,
    targetPageId: typeof item.targetPageId === 'string' ? item.targetPageId : undefined,
    url: safeUrl,
    note: typeof item.note === 'string' ? item.note : undefined,
    createdAt: typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
  };
}

function normalizeNoteContainer(raw: unknown): NoteContainer | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Partial<NoteContainer>;
  const nowIso = new Date().toISOString();
  const x = typeof item.x === 'number' && Number.isFinite(item.x) ? Math.max(0, Math.round(item.x)) : 0;
  const y = typeof item.y === 'number' && Number.isFinite(item.y) ? Math.max(0, Math.round(item.y)) : 0;
  const width =
    typeof item.width === 'number' && Number.isFinite(item.width)
      ? Math.max(140, Math.round(item.width))
      : 320;
  return {
    id: typeof item.id === 'string' && item.id ? item.id : generateNotebookId('nc'),
    x,
    y,
    width,
    htmlContent: typeof item.htmlContent === 'string' ? item.htmlContent : '',
    createdAt: typeof item.createdAt === 'string' ? item.createdAt : nowIso,
    updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : nowIso,
  };
}

function normalizePageVersion(raw: unknown): NotebookPageVersion | null {
  if (!raw || typeof raw !== 'object') return null;
  const v = raw as Partial<NotebookPageVersion>;
  if (typeof v.htmlContent !== 'string' && typeof v.title !== 'string' && !Array.isArray(v.noteContainers)) return null;
  const noteContainers = Array.isArray(v.noteContainers)
    ? v.noteContainers
        .map(normalizeNoteContainer)
        .filter((c): c is NoteContainer => c !== null)
    : undefined;
  return {
    id: typeof v.id === 'string' && v.id ? v.id : generateNotebookId('ver'),
    title: typeof v.title === 'string' ? v.title : '',
    htmlContent: typeof v.htmlContent === 'string' ? v.htmlContent : '',
    noteContainers: noteContainers && noteContainers.length > 0 ? noteContainers : undefined,
    editedBy: typeof v.editedBy === 'string' && v.editedBy.trim() ? v.editedBy.trim() : undefined,
    savedAt: typeof v.savedAt === 'string' ? v.savedAt : new Date().toISOString(),
  };
}

function areContainersEqual(a?: NoteContainer[], b?: NoteContainer[]): boolean {
  const listA = Array.isArray(a) ? a : [];
  const listB = Array.isArray(b) ? b : [];
  if (listA.length !== listB.length) return false;
  for (let i = 0; i < listA.length; i += 1) {
    if (
      listA[i].id !== listB[i].id ||
      listA[i].x !== listB[i].x ||
      listA[i].y !== listB[i].y ||
      listA[i].width !== listB[i].width ||
      listA[i].htmlContent !== listB[i].htmlContent
    ) {
      return false;
    }
  }
  return true;
}

function htmlFragmentHasContent(html: string): boolean {
  if (!html) return false;
  if (/<(img|table|hr|input)\b/i.test(html)) return true;
  const text = html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .trim();
  return text.length > 0;
}

export function hasPageSnapshotContent(
  page: Pick<NotebookPage, 'title' | 'htmlContent' | 'noteContainers'>
): boolean {
  if (page.title.trim().length > 0) return true;
  if (htmlFragmentHasContent(page.htmlContent)) return true;
  if (Array.isArray(page.noteContainers)) {
    return page.noteContainers.some((c) => htmlFragmentHasContent(c.htmlContent));
  }
  return false;
}

const INLINE_BASE64_IMAGE_RE = /src=(["'])(data:image\/[a-z0-9.+-]+;base64,[^"']{2048,})\1/gi;

function stripInlineImagesForVersion(html: string): string {
  if (!html || !html.includes('data:image/')) return html;
  return html.replace(
    INLINE_BASE64_IMAGE_RE,
    'src=$1$1 data-version-omitted-image="1"'
  );
}

export function createPageVersionSnapshot(
  page: Pick<NotebookPage, 'title' | 'htmlContent' | 'noteContainers' | 'versions' | 'lastEditedBy'>,
  nowIso = new Date().toISOString(),
  editedBy?: string
): NotebookPageVersion[] {
  const existing = Array.isArray(page.versions) ? page.versions : [];
  const compactHtml = stripInlineImagesForVersion(page.htmlContent);
  const clonedContainers =
    Array.isArray(page.noteContainers) && page.noteContainers.length > 0
      ? page.noteContainers.map((c) => ({
          ...c,
          htmlContent: stripInlineImagesForVersion(c.htmlContent),
        }))
      : undefined;
  const latest = existing[0];
  if (
    latest &&
    latest.title === page.title &&
    latest.htmlContent === compactHtml &&
    areContainersEqual(latest.noteContainers, clonedContainers)
  ) {
    return existing;
  }
  const snapshot: NotebookPageVersion = {
    id: generateNotebookId('ver'),
    title: page.title,
    htmlContent: compactHtml,
    noteContainers: clonedContainers,
    editedBy: editedBy || page.lastEditedBy,
    savedAt: nowIso,
  };
  return [snapshot, ...existing].slice(0, 15);
}

export const AUTO_PAGE_VERSION_MIN_INTERVAL_MS = 10_000;

export function upsertAutoPageVersion(
  page: Pick<NotebookPage, 'title' | 'htmlContent' | 'noteContainers' | 'versions' | 'lastEditedBy'>,
  nowIso = new Date().toISOString(),
  editedBy?: string,
  minIntervalMs = AUTO_PAGE_VERSION_MIN_INTERVAL_MS
): NotebookPageVersion[] | undefined {
  const existing = Array.isArray(page.versions) ? page.versions : undefined;
  if (!hasPageSnapshotContent(page)) {
    return existing;
  }
  const latest = existing?.[0];
  const compactHtml = stripInlineImagesForVersion(page.htmlContent);
  const compactContainers =
    Array.isArray(page.noteContainers) && page.noteContainers.length > 0
      ? page.noteContainers.map((c) => ({
          ...c,
          htmlContent: stripInlineImagesForVersion(c.htmlContent),
        }))
      : undefined;
  if (
    latest &&
    latest.title === page.title &&
    latest.htmlContent === compactHtml &&
    areContainersEqual(latest.noteContainers, compactContainers)
  ) {
    return existing;
  }
  if (latest && minIntervalMs > 0) {
    const nowMs = Date.parse(nowIso);
    const prevMs = Date.parse(latest.savedAt);
    if (Number.isFinite(nowMs) && Number.isFinite(prevMs) && nowMs - prevMs < minIntervalMs) {
      return existing;
    }
  }
  return createPageVersionSnapshot(page, nowIso, editedBy);
}

export function countTabPageVersions(tab?: Pick<NotebookTab, 'pages'> | null): number {
  if (!tab || !Array.isArray(tab.pages)) return 0;
  return tab.pages.reduce((sum, pg) => sum + (pg.versions?.length || 0), 0);
}

export function countNotebookPageVersions(
  notebook?: Pick<NotebookItem, 'tabs'> | null,
  unlockedTabIds?: Record<string, boolean>
): number {
  if (!notebook || !Array.isArray(notebook.tabs)) return 0;
  return notebook.tabs.reduce((sum, tab) => {
    if (tab.passwordHash && unlockedTabIds && !unlockedTabIds[tab.id]) {
      return sum;
    }
    return sum + countTabPageVersions(tab);
  }, 0);
}

export function clearVersionsInTab(tab: NotebookTab): NotebookTab {
  const hasAny = tab.pages.some((p) => (p.versions?.length || 0) > 0);
  if (!hasAny) return tab;
  return {
    ...tab,
    pages: tab.pages.map((p) => (p.versions?.length ? { ...p, versions: undefined } : p)),
  };
}

export function clearVersionsInNotebook(
  notebook: NotebookItem,
  unlockedTabIds?: Record<string, boolean>
): NotebookItem {
  let changed = false;
  const nextTabs = notebook.tabs.map((tab) => {
    if (tab.passwordHash && unlockedTabIds && !unlockedTabIds[tab.id]) {
      return tab;
    }
    const cleared = clearVersionsInTab(tab);
    if (cleared !== tab) changed = true;
    return cleared;
  });
  return changed ? { ...notebook, tabs: nextTabs } : notebook;
}

function normalizePage(raw: unknown): NotebookPage | null {
  if (!raw || typeof raw !== 'object') return null;
  const page = raw as Partial<NotebookPage>;
  const nowIso = new Date().toISOString();
  const versions = Array.isArray(page.versions)
    ? page.versions
        .map(normalizePageVersion)
        .filter((v): v is NotebookPageVersion => v !== null)
        .slice(0, 15)
    : undefined;
  const linkedNotes = Array.isArray(page.linkedNotes)
    ? page.linkedNotes
        .map(normalizeLinkedNoteRef)
        .filter((n): n is LinkedNoteRef => n !== null)
    : undefined;
  const noteContainers = Array.isArray(page.noteContainers)
    ? page.noteContainers
        .map(normalizeNoteContainer)
        .filter((c): c is NoteContainer => c !== null)
    : undefined;

  return {
    id: typeof page.id === 'string' && page.id ? page.id : generateNotebookId('pg'),
    title: typeof page.title === 'string' ? page.title : '',
    htmlContent: typeof page.htmlContent === 'string' ? page.htmlContent : '',
    noteContainers: noteContainers && noteContainers.length > 0 ? noteContainers : undefined,
    checklist: Array.isArray(page.checklist)
      ? page.checklist.map(normalizeChecklistItem).filter((c): c is ChecklistItem => c !== null)
      : [],
    attachments: Array.isArray(page.attachments)
      ? page.attachments
          .map(normalizeAttachment)
          .filter((a): a is NotebookAttachment => a !== null)
      : [],
    isPinned: Boolean(page.isPinned),
    indentLevel: normalizeIndentLevel(page.indentLevel),
    isUnread: Boolean(page.isUnread) || undefined,
    lastEditedBy:
      typeof page.lastEditedBy === 'string' && page.lastEditedBy.trim()
        ? page.lastEditedBy.trim()
        : undefined,
    hideTitle: Boolean(page.hideTitle) || undefined,
    pageColor:
      typeof page.pageColor === 'string' && page.pageColor.trim() ? page.pageColor.trim() : undefined,
    ruleLines: isValidRuleLines(page.ruleLines) && page.ruleLines !== 'none' ? page.ruleLines : undefined,
    ruleLineColor:
      typeof page.ruleLineColor === 'string' && page.ruleLineColor.trim()
        ? page.ruleLineColor.trim()
        : undefined,
    paperSize: isValidPaperSize(page.paperSize) && page.paperSize !== 'auto' ? page.paperSize : undefined,
    linkedNotes: linkedNotes && linkedNotes.length > 0 ? linkedNotes : undefined,
    versions: versions && versions.length > 0 ? versions : undefined,
    createdAt: typeof page.createdAt === 'string' ? page.createdAt : nowIso,
    updatedAt: typeof page.updatedAt === 'string' ? page.updatedAt : nowIso,
  };
}

function normalizeTab(raw: unknown, idx: number): NotebookTab | null {
  if (!raw || typeof raw !== 'object') return null;
  const tab = raw as Partial<NotebookTab>;
  const nowIso = new Date().toISOString();
  const pages = Array.isArray(tab.pages)
    ? tab.pages.map(normalizePage).filter((p): p is NotebookPage => p !== null)
    : [];
  const safePages = pages.length > 0 ? pages : [createEmptyPage('', nowIso)];
  const activePageId =
    typeof tab.activePageId === 'string' && safePages.some((p) => p.id === tab.activePageId)
      ? tab.activePageId
      : safePages[0].id;

  return {
    id: typeof tab.id === 'string' && tab.id ? tab.id : generateNotebookId('tab'),
    name:
      typeof tab.name === 'string' && tab.name.trim()
        ? tab.name.trim()
        : `Nova Seção ${idx + 1}`,
    color: isValidColor(tab.color) ? tab.color : TAB_COLOR_ORDER[idx % TAB_COLOR_ORDER.length],
    pages: safePages,
    activePageId,
    passwordHash: typeof tab.passwordHash === 'string' && tab.passwordHash ? tab.passwordHash : undefined,
    createdAt: typeof tab.createdAt === 'string' ? tab.createdAt : nowIso,
  };
}

function normalizeReminder(raw: unknown): NotebookReminder | null {
  if (!raw || typeof raw !== 'object') return null;
  const rem = raw as Partial<NotebookReminder>;
  if (typeof rem.title !== 'string' || !rem.title.trim() || typeof rem.dueAt !== 'string') {
    return null;
  }
  return {
    id: typeof rem.id === 'string' && rem.id ? rem.id : generateNotebookId('rem'),
    title: rem.title.trim(),
    notes: typeof rem.notes === 'string' ? rem.notes : undefined,
    dueAt: rem.dueAt,
    repeat: isValidRepeat(rem.repeat) ? rem.repeat : 'none',
    priority: isValidPriority(rem.priority) ? rem.priority : 'media',
    completed: Boolean(rem.completed),
    completedAt: typeof rem.completedAt === 'string' ? rem.completedAt : undefined,
    firedAt: typeof rem.firedAt === 'string' ? rem.firedAt : undefined,
    tabId: typeof rem.tabId === 'string' ? rem.tabId : undefined,
    pageId: typeof rem.pageId === 'string' ? rem.pageId : undefined,
    createdAt: typeof rem.createdAt === 'string' ? rem.createdAt : new Date().toISOString(),
  };
}

export function parseNotebookState(raw: unknown): NotebookState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<NotebookState>;
  if (!Array.isArray(obj.tabs)) return null;

  const tabs = obj.tabs
    .map((t, idx) => normalizeTab(t, idx))
    .filter((t): t is NotebookTab => t !== null);

  if (tabs.length === 0) return null;

  const activeTabId =
    typeof obj.activeTabId === 'string' && tabs.some((t) => t.id === obj.activeTabId)
      ? obj.activeTabId
      : tabs[0].id;

  const reminders = Array.isArray(obj.reminders)
    ? obj.reminders.map(normalizeReminder).filter((r): r is NotebookReminder => r !== null)
    : [];

  return {
    version: 1,
    notebookTitle:
      typeof obj.notebookTitle === 'string' && obj.notebookTitle.trim()
        ? obj.notebookTitle.trim()
        : 'Caderno SAP BASIS',
    tabs,
    activeTabId,
    reminders,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : new Date().toISOString(),
  };
}

export function createEmptyNotebookItem(
  title: string,
  nowIso = new Date().toISOString()
): NotebookItem {
  const firstPage = createEmptyPage('', nowIso);
  const firstTab: NotebookTab = {
    id: generateNotebookId('tab'),
    name: 'Nova Seção 1',
    color: 'azul',
    pages: [firstPage],
    activePageId: firstPage.id,
    createdAt: nowIso,
  };
  return {
    id: generateNotebookId('nbk'),
    title: title.trim() || 'Novo Caderno',
    tabs: [firstTab],
    activeTabId: firstTab.id,
    reminders: [],
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function createDefaultWorkspaceState(
  nowIso = new Date().toISOString()
): NotebookWorkspaceState {
  const starter = createDefaultNotebookState(nowIso);
  const firstNotebook: NotebookItem = {
    id: generateNotebookId('nbk'),
    title: starter.notebookTitle,
    tabs: starter.tabs,
    activeTabId: starter.activeTabId,
    reminders: starter.reminders,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  return {
    version: 2,
    notebooks: [firstNotebook],
    activeNotebookId: firstNotebook.id,
    trashedNotebooks: [],
    updatedAt: nowIso,
  };
}

function normalizeTrashedPageItem(raw: unknown, nowMs: number): TrashedPageItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Partial<TrashedPageItem>;
  const page = normalizePage(item.page);
  if (!page) return null;
  const deletedMs = typeof item.deletedAt === 'string' ? new Date(item.deletedAt).getTime() : NaN;
  const deletedAt = Number.isFinite(deletedMs)
    ? new Date(deletedMs).toISOString()
    : new Date(nowMs).toISOString();
  const expiresMs =
    typeof item.expiresAt === 'string'
      ? new Date(item.expiresAt).getTime()
      : new Date(deletedAt).getTime() + TRASH_RETENTION_MS;
  if (!Number.isFinite(expiresMs) || expiresMs <= nowMs) return null;
  return {
    id: typeof item.id === 'string' && item.id ? item.id : generateNotebookId('tpg'),
    originalTabId: typeof item.originalTabId === 'string' ? item.originalTabId : '',
    originalTabName:
      typeof item.originalTabName === 'string' && item.originalTabName.trim()
        ? item.originalTabName.trim()
        : 'Seção anterior',
    page,
    deletedAt,
    expiresAt: new Date(expiresMs).toISOString(),
  };
}

function normalizeNotebookItem(raw: unknown, nowMs: number = Date.now()): NotebookItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<NotebookItem> & { notebookTitle?: unknown };
  if (!Array.isArray(obj.tabs)) return null;

  const tabs = obj.tabs
    .map((t, idx) => normalizeTab(t, idx))
    .filter((t): t is NotebookTab => t !== null);
  if (tabs.length === 0) return null;

  const activeTabId =
    typeof obj.activeTabId === 'string' && tabs.some((t) => t.id === obj.activeTabId)
      ? obj.activeTabId
      : tabs[0].id;

  const reminders = Array.isArray(obj.reminders)
    ? obj.reminders.map(normalizeReminder).filter((r): r is NotebookReminder => r !== null)
    : [];

  const trashedPages = Array.isArray(obj.trashedPages)
    ? obj.trashedPages
        .map((tp) => normalizeTrashedPageItem(tp, nowMs))
        .filter((tp): tp is TrashedPageItem => tp !== null)
    : undefined;

  const nowIso = new Date(nowMs).toISOString();
  const titleCandidate =
    typeof obj.title === 'string' && obj.title.trim()
      ? obj.title.trim()
      : typeof obj.notebookTitle === 'string' && obj.notebookTitle.trim()
      ? obj.notebookTitle.trim()
      : 'Caderno SAP BASIS';

  return {
    id: typeof obj.id === 'string' && obj.id ? obj.id : generateNotebookId('nbk'),
    title: titleCandidate,
    tabs,
    activeTabId,
    reminders,
    historyDisabled: Boolean(obj.historyDisabled) || undefined,
    trashedPages: trashedPages && trashedPages.length > 0 ? trashedPages : undefined,
    createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : nowIso,
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : nowIso,
  };
}

function normalizeTrashedNotebook(raw: unknown, nowMs: number): TrashedNotebookItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Partial<TrashedNotebookItem>;
  const notebook = normalizeNotebookItem(item.notebook);
  if (!notebook) return null;

  const deletedMs = typeof item.deletedAt === 'string' ? new Date(item.deletedAt).getTime() : NaN;
  const deletedAt = Number.isFinite(deletedMs) ? new Date(deletedMs).toISOString() : new Date(nowMs).toISOString();
  const expiresMs =
    typeof item.expiresAt === 'string'
      ? new Date(item.expiresAt).getTime()
      : new Date(deletedAt).getTime() + TRASH_RETENTION_MS;

  if (!Number.isFinite(expiresMs) || expiresMs <= nowMs) {
    return null;
  }

  return {
    notebook,
    deletedAt,
    expiresAt: new Date(expiresMs).toISOString(),
  };
}

export function purgeExpiredTrashedNotebooks(
  trashed: TrashedNotebookItem[],
  nowMs: number = Date.now()
): TrashedNotebookItem[] {
  return trashed.filter((item) => {
    const expMs = new Date(item.expiresAt).getTime();
    return Number.isFinite(expMs) && expMs > nowMs;
  });
}

export function getTrashDaysRemaining(expiresAtIso: string, nowMs: number = Date.now()): number {
  const expMs = new Date(expiresAtIso).getTime();
  if (!Number.isFinite(expMs) || expMs <= nowMs) return 0;
  return Math.max(1, Math.ceil((expMs - nowMs) / (24 * 60 * 60 * 1000)));
}

export function moveNotebookToTrash(
  workspace: NotebookWorkspaceState,
  notebookId: string,
  nowMs: number = Date.now()
): NotebookWorkspaceState {
  const target = workspace.notebooks.find((n) => n.id === notebookId);
  if (!target) return workspace;

  const nowIso = new Date(nowMs).toISOString();
  const expiresAt = new Date(nowMs + TRASH_RETENTION_MS).toISOString();
  const remaining = workspace.notebooks.filter((n) => n.id !== notebookId);
  const nextActiveId =
    workspace.activeNotebookId === notebookId ? remaining[0]?.id || '' : workspace.activeNotebookId;

  const cleanedTrash = purgeExpiredTrashedNotebooks(workspace.trashedNotebooks, nowMs).filter(
    (item) => item.notebook.id !== notebookId
  );

  return {
    version: 2,
    notebooks: remaining,
    activeNotebookId: nextActiveId,
    trashedNotebooks: [{ notebook: target, deletedAt: nowIso, expiresAt }, ...cleanedTrash],
    updatedAt: nowIso,
  };
}

export function restoreNotebookFromTrash(
  workspace: NotebookWorkspaceState,
  notebookId: string,
  nowMs: number = Date.now()
): NotebookWorkspaceState {
  const cleanedTrash = purgeExpiredTrashedNotebooks(workspace.trashedNotebooks, nowMs);
  const entry = cleanedTrash.find((t) => t.notebook.id === notebookId);
  if (!entry) return workspace;

  const nowIso = new Date(nowMs).toISOString();
  const restoredNotebook: NotebookItem = {
    ...entry.notebook,
    updatedAt: nowIso,
  };

  return {
    version: 2,
    notebooks: [...workspace.notebooks, restoredNotebook],
    activeNotebookId: restoredNotebook.id,
    trashedNotebooks: cleanedTrash.filter((t) => t.notebook.id !== notebookId),
    updatedAt: nowIso,
  };
}

export function addTrashedPageEntry(
  notebook: NotebookItem,
  tab: NotebookTab,
  page: NotebookPage,
  nowMs: number = Date.now()
): TrashedPageItem[] {
  const existing = (notebook.trashedPages || []).filter((tp) => {
    const expMs = new Date(tp.expiresAt).getTime();
    return Number.isFinite(expMs) && expMs > nowMs;
  });
  const entry: TrashedPageItem = {
    id: generateNotebookId('tpg'),
    originalTabId: tab.id,
    originalTabName: tab.name,
    page,
    deletedAt: new Date(nowMs).toISOString(),
    expiresAt: new Date(nowMs + TRASH_RETENTION_MS).toISOString(),
  };
  return [entry, ...existing].slice(0, 50);
}

export function restoreTrashedPageInNotebook(
  notebook: NotebookItem,
  trashedEntryId: string,
  nowMs: number = Date.now()
): NotebookItem {
  const list = notebook.trashedPages || [];
  const entry = list.find((tp) => tp.id === trashedEntryId);
  if (!entry) return notebook;

  const nowIso = new Date(nowMs).toISOString();
  const targetTab =
    notebook.tabs.find((t) => t.id === entry.originalTabId) || notebook.tabs[0];
  if (!targetTab) return notebook;

  const restoredPage: NotebookPage = {
    ...entry.page,
    id: targetTab.pages.some((p) => p.id === entry.page.id)
      ? generateNotebookId('pg')
      : entry.page.id,
    updatedAt: nowIso,
  };

  const remainingTrash = list.filter((tp) => tp.id !== trashedEntryId);
  return {
    ...notebook,
    activeTabId: targetTab.id,
    tabs: notebook.tabs.map((t) =>
      t.id === targetTab.id
        ? { ...t, pages: [...t.pages, restoredPage], activePageId: restoredPage.id }
        : t
    ),
    trashedPages: remainingTrash.length > 0 ? remainingTrash : undefined,
    updatedAt: nowIso,
  };
}

export function parseNotebookWorkspaceState(
  raw: unknown,
  nowMs: number = Date.now()
): NotebookWorkspaceState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<NotebookWorkspaceState> & Partial<NotebookState>;

  // Version 2 multi-notebook format
  if (Array.isArray(obj.notebooks)) {
    const notebooks = obj.notebooks
      .map((n) => normalizeNotebookItem(n, nowMs))
      .filter((n): n is NotebookItem => n !== null);
    const trashedNotebooks = Array.isArray(obj.trashedNotebooks)
      ? obj.trashedNotebooks
          .map((t) => normalizeTrashedNotebook(t, nowMs))
          .filter((t): t is TrashedNotebookItem => t !== null)
      : [];

    if (notebooks.length === 0 && trashedNotebooks.length === 0) {
      return null;
    }

    const activeNotebookId =
      typeof obj.activeNotebookId === 'string' &&
      notebooks.some((n) => n.id === obj.activeNotebookId)
        ? obj.activeNotebookId
        : notebooks[0]?.id || '';

    return {
      version: 2,
      notebooks,
      activeNotebookId,
      trashedNotebooks,
      updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : new Date(nowMs).toISOString(),
    };
  }

  // Upgrade legacy Version 1 single-notebook payload seamlessly
  const legacy = parseNotebookState(raw);
  if (legacy) {
    const nowIso = new Date(nowMs).toISOString();
    const upgraded: NotebookItem = {
      id: generateNotebookId('nbk'),
      title: legacy.notebookTitle,
      tabs: legacy.tabs,
      activeTabId: legacy.activeTabId,
      reminders: legacy.reminders,
      createdAt: legacy.updatedAt || nowIso,
      updatedAt: legacy.updatedAt || nowIso,
    };
    return {
      version: 2,
      notebooks: [upgraded],
      activeNotebookId: upgraded.id,
      trashedNotebooks: [],
      updatedAt: upgraded.updatedAt,
    };
  }

  return null;
}

const memoryWorkspaceCache = new Map<string, NotebookWorkspaceState>();
let cachedNotebookDbPromise: Promise<IDBDatabase | null> | null = null;

function openNotebookDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (cachedNotebookDbPromise) return cachedNotebookDbPromise;

  cachedNotebookDbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onclose = () => {
          cachedNotebookDbPromise = null;
        };
        db.onversionchange = () => {
          db.close();
          cachedNotebookDbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => {
        cachedNotebookDbPromise = null;
        resolve(null);
      };
    } catch {
      cachedNotebookDbPromise = null;
      resolve(null);
    }
  });

  return cachedNotebookDbPromise;
}

export function getCachedNotebookWorkspaceForUser(
  userKey: string
): NotebookWorkspaceState | null {
  return memoryWorkspaceCache.get(userKey) || null;
}

export function loadStoredNotebookWorkspaceSync(
  userKey: string
): NotebookWorkspaceState | null {
  const cached = memoryWorkspaceCache.get(userKey);
  if (cached) return cached;

  const storageKey = `${LS_PREFIX}${userKey}`;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        const parsedLs = parseNotebookWorkspaceState(JSON.parse(raw), Date.now());
        if (parsedLs) {
          memoryWorkspaceCache.set(userKey, parsedLs);
          return parsedLs;
        }
      }
    }
  } catch {
    // Ignore localStorage parse failures
  }

  return null;
}

export async function loadNotebookStateForUser(userKey: string): Promise<NotebookState> {
  const ws = await loadNotebookWorkspaceForUser(userKey);
  const first = ws.notebooks.find((n) => n.id === ws.activeNotebookId) || ws.notebooks[0];
  if (!first) return createDefaultNotebookState();
  return {
    version: 1,
    notebookTitle: first.title,
    tabs: first.tabs,
    activeTabId: first.activeTabId,
    reminders: first.reminders,
    updatedAt: first.updatedAt,
  };
}

export async function saveNotebookStateForUser(
  userKey: string,
  state: NotebookState
): Promise<void> {
  const existing = await loadNotebookWorkspaceForUser(userKey);
  const nowIso = new Date().toISOString();
  const target = existing.notebooks.find((n) => n.id === existing.activeNotebookId) || existing.notebooks[0];
  const updatedItem: NotebookItem = {
    id: target?.id || generateNotebookId('nbk'),
    title: state.notebookTitle,
    tabs: state.tabs,
    activeTabId: state.activeTabId,
    reminders: state.reminders,
    createdAt: target?.createdAt || nowIso,
    updatedAt: state.updatedAt || nowIso,
  };
  const nextNotebooks = target
    ? existing.notebooks.map((n) => (n.id === target.id ? updatedItem : n))
    : [updatedItem];
  await saveNotebookWorkspaceForUser(userKey, {
    ...existing,
    notebooks: nextNotebooks,
    activeNotebookId: updatedItem.id,
    updatedAt: nowIso,
  });
}

function pickFresherWorkspace(
  a: NotebookWorkspaceState | null,
  b: NotebookWorkspaceState | null
): NotebookWorkspaceState | null {
  if (!a) return b;
  if (!b) return a;
  const aMs = Date.parse(a.updatedAt || '') || 0;
  const bMs = Date.parse(b.updatedAt || '') || 0;
  return bMs > aMs ? b : a;
}

export async function loadStoredNotebookWorkspaceForUser(
  userKey: string
): Promise<NotebookWorkspaceState | null> {
  const storageKey = `${LS_PREFIX}${userKey}`;
  const db = await openNotebookDb();
  const nowMs = Date.now();
  let idbWorkspace: NotebookWorkspaceState | null = null;

  if (db) {
    try {
      const idbData = await new Promise<unknown>((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const store = tx.objectStore(IDB_STORE);
        const req = store.get(storageKey);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      });
      idbWorkspace = parseNotebookWorkspaceState(idbData, nowMs);
    } catch {
      // Fall back to localStorage
    }
  }

  let lsWorkspace: NotebookWorkspaceState | null = null;
  if (!idbWorkspace) {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(storageKey);
        if (raw) {
          lsWorkspace = parseNotebookWorkspaceState(JSON.parse(raw), nowMs);
        }
      }
    } catch {
      // Ignore localStorage parse failures
    }
  }

  const fromDisk = idbWorkspace || lsWorkspace;
  const cached = memoryWorkspaceCache.get(userKey) || null;
  const best = pickFresherWorkspace(fromDisk, cached);
  if (best) {
    memoryWorkspaceCache.set(userKey, best);
  }
  return best;
}

export async function loadNotebookWorkspaceForUser(
  userKey: string
): Promise<NotebookWorkspaceState> {
  const stored = await loadStoredNotebookWorkspaceForUser(userKey);
  return stored || createDefaultWorkspaceState();
}

export async function saveNotebookWorkspaceForUser(
  userKey: string,
  state: NotebookWorkspaceState
): Promise<void> {
  memoryWorkspaceCache.set(userKey, state);
  const storageKey = `${LS_PREFIX}${userKey}`;
  const db = await openNotebookDb();

  if (db) {
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        const store = tx.objectStore(IDB_STORE);
        store.put(state, storageKey);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // Continue to localStorage backup
    }
  }

  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(storageKey, JSON.stringify(state));
    }
  } catch {
    // Ignore quota exceeded on localStorage when IndexedDB holds large images/files
  }
}

export function exportNotebookBackupJson(state: NotebookState): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      app: 'SAP-BASIS-Notebook',
      notebook: state,
    },
    null,
    2
  );
}

export function importNotebookBackupJson(rawJson: string): NotebookState | null {
  try {
    const parsed = JSON.parse(rawJson) as { notebook?: unknown } | unknown;
    if (parsed && typeof parsed === 'object' && 'notebook' in parsed) {
      return parseNotebookState((parsed as { notebook: unknown }).notebook);
    }
    return parseNotebookState(parsed);
  } catch {
    return null;
  }
}

export function exportWorkspaceBackupJson(workspace: NotebookWorkspaceState): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      app: 'SAP-BASIS-Notebook-Workspace',
      workspace,
    },
    null,
    2
  );
}

export function importBackupToWorkspace(rawJson: string): NotebookWorkspaceState | null {
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (parsed && typeof parsed === 'object') {
      const obj = parsed as {
        workspace?: unknown;
        notebook?: unknown;
        section?: unknown;
        notebookTitle?: unknown;
      };
      if ('workspace' in obj && obj.workspace !== undefined) {
        return parseNotebookWorkspaceState(obj.workspace);
      }
      if ('notebook' in obj && obj.notebook !== undefined) {
        return parseNotebookWorkspaceState(obj.notebook);
      }
      if ('section' in obj && obj.section !== undefined) {
        const sec = obj.section as { name?: unknown; id?: unknown };
        const nbTitle =
          typeof obj.notebookTitle === 'string' && obj.notebookTitle.trim()
            ? obj.notebookTitle.trim()
            : typeof sec?.name === 'string' && sec.name.trim()
            ? sec.name.trim()
            : 'Seção Importada';
        return parseNotebookWorkspaceState({
          version: 1,
          notebookTitle: nbTitle,
          tabs: [sec],
          activeTabId: typeof sec?.id === 'string' ? sec.id : undefined,
          reminders: [],
          updatedAt: new Date().toISOString(),
        });
      }
    }
    return parseNotebookWorkspaceState(parsed);
  } catch {
    return null;
  }
}

export function computeNextReminderDueAt(currentIso: string, repeat: ReminderRepeat): string | null {
  if (repeat === 'none') return null;
  const base = new Date(currentIso);
  if (Number.isNaN(base.getTime())) return null;
  if (repeat === 'daily') {
    base.setDate(base.getDate() + 1);
  } else if (repeat === 'weekly') {
    base.setDate(base.getDate() + 7);
  }
  return base.toISOString();
}

export function getDueReminders(
  reminders: NotebookReminder[],
  nowMs: number = Date.now()
): NotebookReminder[] {
  return reminders.filter((rem) => {
    if (rem.completed || rem.firedAt) return false;
    const dueMs = new Date(rem.dueAt).getTime();
    return Number.isFinite(dueMs) && dueMs <= nowMs;
  });
}

export function formatPtBrPageTimestamp(iso: string): { dateLabel: string; timeLabel: string } {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return { dateLabel: '', timeLabel: '' };
  }
  const dateLabel = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(parsed);
  const timeLabel = new Intl.DateTimeFormat('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(parsed);
  return { dateLabel, timeLabel };
}

export function formatPtBrCompactTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${day}/${month}/${year} ${hours}:${minutes}`;
}

const SECTION_PBKDF2_PREFIX = 'pbkdf2-v1:';
const SECTION_PBKDF2_ITERATIONS = 100_000;

function bytesToHexString(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexStringToBytes(hex: string): Uint8Array | null {
  if (!hex || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeBytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function constantTimeStringEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function deriveSectionPbkdf2Hex(password: string, saltHex: string): Promise<string | null> {
  if (typeof crypto === 'undefined' || !crypto.subtle || typeof TextEncoder === 'undefined') {
    return null;
  }
  const saltBytes = hexStringToBytes(saltHex);
  if (!saltBytes) return null;
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(`sap-basis-sec-v2:${password}`),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes as BufferSource,
      iterations: SECTION_PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return bytesToHexString(new Uint8Array(derivedBits));
}

export async function hashSectionPassword(password: string): Promise<string> {
  const input = `sap-basis-sec-v1:${password}`;
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    const encoded = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Deterministic fallback if SubtleCrypto is unavailable in insecure contexts
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv-${(hash >>> 0).toString(16)}`;
}

export function isLegacySectionPasswordHash(storedHash: string | undefined): boolean {
  return Boolean(storedHash && !storedHash.startsWith(SECTION_PBKDF2_PREFIX));
}

export async function createSectionPasswordHash(password: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.getRandomValues === 'function') {
    const saltBytes = new Uint8Array(16);
    crypto.getRandomValues(saltBytes);
    const saltHex = bytesToHexString(saltBytes);
    const derivedHex = await deriveSectionPbkdf2Hex(password, saltHex);
    if (derivedHex) {
      return `${SECTION_PBKDF2_PREFIX}${saltHex}:${derivedHex}`;
    }
  }
  return hashSectionPassword(password);
}

export async function verifySectionPassword(
  password: string,
  storedHash: string | undefined
): Promise<boolean> {
  if (!storedHash) return false;
  if (storedHash.startsWith(SECTION_PBKDF2_PREFIX)) {
    const rest = storedHash.slice(SECTION_PBKDF2_PREFIX.length);
    const [saltHex, expectedHex] = rest.split(':');
    if (!saltHex || !expectedHex) return false;
    const derivedHex = await deriveSectionPbkdf2Hex(password, saltHex);
    if (!derivedHex) return false;
    const derivedBytes = hexStringToBytes(derivedHex);
    const expectedBytes = hexStringToBytes(expectedHex);
    if (!derivedBytes || !expectedBytes) return false;
    return constantTimeBytesEqual(derivedBytes, expectedBytes);
  }
  const legacyCandidate = await hashSectionPassword(password);
  return constantTimeStringEqual(legacyCandidate, storedHash);
}

export function exportSectionBackupJson(tab: NotebookTab): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      app: 'SAP-BASIS-Notebook-Section',
      section: tab,
    },
    null,
    2
  );
}
