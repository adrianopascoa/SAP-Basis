export type NotebookTabColor =
  | 'azul'
  | 'amarelo'
  | 'verde'
  | 'vermelho'
  | 'roxo'
  | 'ciano'
  | 'laranja'
  | 'magenta'
  | 'nevoa_azul'
  | 'nevoa_lilas'
  | 'marrom_claro'
  | 'limao'
  | 'maca'
  | 'azul_petroleo'
  | 'giz_vermelho'
  | 'prateado'
  | 'nenhum'
  | 'emerald'
  | 'purple'
  | 'slate'
  | 'blue'
  | 'red'
  | 'teal'
  | 'amber'
  | 'indigo';

export type ReminderPriority = 'baixa' | 'media' | 'alta';

export type ReminderRepeat = 'none' | 'daily' | 'weekly';

export interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
  priority: ReminderPriority;
  createdAt: string;
}

export interface NotebookAttachment {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  dataUrl: string;
  addedAt: string;
  x?: number;
  y?: number;
  width?: number;
}

export type RuleLinesStyle =
  | 'none'
  | 'ruled_narrow'
  | 'ruled_standard'
  | 'ruled_wide'
  | 'ruled_college'
  | 'grid_sm'
  | 'grid_md'
  | 'grid_lg'
  | 'grid_xl';

export type PaperSizeOption = 'auto' | 'a4' | 'letter';

export interface LinkedNoteRef {
  id: string;
  title: string;
  targetType: 'page' | 'url';
  targetTabId?: string;
  targetPageId?: string;
  url?: string;
  note?: string;
  createdAt: string;
}

export interface NoteContainer {
  id: string;
  x: number;
  y: number;
  width: number;
  htmlContent: string;
  createdAt: string;
  updatedAt: string;
}

export interface NotebookPageVersion {
  id: string;
  title: string;
  htmlContent: string;
  noteContainers?: NoteContainer[];
  editedBy?: string;
  savedAt: string;
}

export interface NotebookPage {
  id: string;
  title: string;
  htmlContent: string;
  noteContainers?: NoteContainer[];
  checklist: ChecklistItem[];
  attachments: NotebookAttachment[];
  isPinned?: boolean;
  indentLevel?: 0 | 1 | 2;
  isUnread?: boolean;
  lastEditedBy?: string;
  hideTitle?: boolean;
  pageColor?: string;
  ruleLines?: RuleLinesStyle;
  ruleLineColor?: string;
  paperSize?: PaperSizeOption;
  linkedNotes?: LinkedNoteRef[];
  versions?: NotebookPageVersion[];
  createdAt: string;
  updatedAt: string;
}

export interface TrashedPageItem {
  id: string;
  originalTabId: string;
  originalTabName: string;
  page: NotebookPage;
  deletedAt: string;
  expiresAt: string;
}

export interface NotebookTab {
  id: string;
  name: string;
  color: NotebookTabColor;
  pages: NotebookPage[];
  activePageId: string;
  passwordHash?: string;
  createdAt: string;
}

export interface NotebookReminder {
  id: string;
  title: string;
  notes?: string;
  dueAt: string;
  repeat: ReminderRepeat;
  priority: ReminderPriority;
  completed: boolean;
  completedAt?: string;
  firedAt?: string;
  tabId?: string;
  pageId?: string;
  createdAt: string;
}

export interface NotebookState {
  version: 1;
  notebookTitle: string;
  tabs: NotebookTab[];
  activeTabId: string;
  reminders: NotebookReminder[];
  updatedAt: string;
}

export interface NotebookItem {
  id: string;
  title: string;
  tabs: NotebookTab[];
  activeTabId: string;
  reminders: NotebookReminder[];
  historyDisabled?: boolean;
  trashedPages?: TrashedPageItem[];
  createdAt: string;
  updatedAt: string;
}

export interface TrashedNotebookItem {
  notebook: NotebookItem;
  deletedAt: string;
  expiresAt: string;
}

export interface NotebookWorkspaceState {
  version: 2;
  notebooks: NotebookItem[];
  activeNotebookId: string;
  trashedNotebooks: TrashedNotebookItem[];
  updatedAt: string;
}
