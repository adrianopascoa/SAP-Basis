import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Check,
  Clock,
  Cloud,
  CloudOff,
  Copy,
  Download,
  FileCode2,
  FileOutput,
  FilePlus2,
  FileText,
  FolderOpen,
  Globe,
  HardDrive,
  Home,
  Link2,
  Loader2,
  Mail,
  Monitor,
  Paperclip,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Settings,
  Share2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  NotebookItem,
  NotebookPage,
  NotebookTab,
  NotebookWorkspaceState,
} from '../../types/notebook';
import { copyTextToClipboard } from '../../utils/clipboard';
import {
  getCombinedPageHtml,
  sanitizeRichNoteHtml,
  stripHtmlToPlainText,
} from '../../utils/notebookEditor';
import {
  buildExportBlobForFormat,
  buildStandaloneHtmlDocument,
  collectPagesForScope,
  downloadBlob,
  exportScopeToPdfBlob,
  getFormatExtension,
  getScopeDefaultTitle,
  printHtmlDocument,
  sanitizeExportFilename,
  triggerExportByFormat,
  type ExportFormat,
  type ExportScope,
  type ExportScopeContext,
} from '../../utils/notebookExport';
import { formatPtBrPageTimestamp, getTrashDaysRemaining } from '../../utils/notebookStorage';
import type { CloudSyncDiagnostics, CloudSyncStatus } from '../../utils/notebookCloudSync';

export type BackstageSection =
  | 'info'
  | 'new'
  | 'open'
  | 'saveCopy'
  | 'print'
  | 'share'
  | 'export'
  | 'send';

type StorageLocationId = 'recent' | 'account' | 'pc' | 'addLocation' | 'browse';

interface SavedCustomLocation {
  id: string;
  name: string;
  pathOrUrl: string;
  addedAt: string;
}

const CUSTOM_LOCATIONS_KEY = 'basisnote_custom_locations_v1';

function loadCustomLocations(): SavedCustomLocation[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_LOCATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

interface FileBackstageViewProps {
  workspace: NotebookWorkspaceState;
  activeNotebook: NotebookItem | null;
  activeTab: NotebookTab | null;
  activePage: NotebookPage | null;
  unlockedTabIds?: Record<string, boolean>;
  userEmail?: string;
  userKey: string;
  initialSection?: BackstageSection;
  onClose: () => void;
  onSelectNotebook: (notebookId: string) => void;
  onCreateNotebook: (title: string, starterMode?: 'blank' | 'basis') => void;
  onDuplicateNotebookCopy: (newTitle: string) => void;
  onRenameNotebook: (notebookId: string, nextTitle: string) => void;
  onRestoreNotebook: (notebookId: string) => void;
  onPermanentDeleteNotebook: (notebookId: string) => void;
  onImportBackup: (file: File, mode?: 'replace' | 'merge') => Promise<void> | void;
  onExportFullBackup: () => void;
  onOpenCustomizeTags: () => void;
  cloudStatus?: CloudSyncStatus;
  cloudError?: CloudSyncDiagnostics | null;
  lastCloudSyncedAt?: string | null;
  onNotify?: (
    type: 'success' | 'warning' | 'error' | 'info',
    title: string,
    description?: string
  ) => void;
}

export const FileBackstageView = React.memo<FileBackstageViewProps>(({
  workspace,
  activeNotebook,
  activeTab,
  activePage,
  unlockedTabIds = {},
  userEmail,
  userKey,
  initialSection = 'info',
  onClose,
  onSelectNotebook,
  onCreateNotebook,
  onDuplicateNotebookCopy,
  onRenameNotebook,
  onRestoreNotebook,
  onPermanentDeleteNotebook,
  onImportBackup,
  onExportFullBackup,
  onOpenCustomizeTags,
  cloudStatus = 'unconfigured',
  cloudError = null,
  lastCloudSyncedAt = null,
  onNotify,
}) => {
  const [section, setSection] = useState<BackstageSection>(initialSection);

  // Location selectors for Novo / Abrir / Salvar uma Cópia
  const [newLocation, setNewLocation] = useState<StorageLocationId>('account');
  const [openLocation, setOpenLocation] = useState<StorageLocationId>('recent');
  const [saveCopyLocation, setSaveCopyLocation] = useState<StorageLocationId>('account');

  // Novo Bloco de Anotações form
  const [newNbTitle, setNewNbTitle] = useState('');
  const [newNbStarter, setNewNbStarter] = useState<'blank' | 'basis'>('blank');

  // Informações rename & trash toggle
  const [renamingInfo, setRenamingInfo] = useState(false);
  const [infoTitleDraft, setInfoTitleDraft] = useState(activeNotebook?.title || '');
  const [showTrashInInfo, setShowTrashInInfo] = useState(false);

  // Salvar uma Cópia form
  const [copyNbTitle, setCopyNbTitle] = useState(
    activeNotebook ? `${activeNotebook.title} — Cópia` : 'Novo Bloco — Cópia'
  );
  const [copyLocalFilename, setCopyLocalFilename] = useState(
    activeNotebook ? sanitizeExportFilename(`${activeNotebook.title}-copia`, 'json') : 'caderno-copia.json'
  );
  const [copyLocalFormat, setCopyLocalFormat] = useState<ExportFormat>('basisnote');

  // Custom locations
  const [customLocations, setCustomLocations] = useState<SavedCustomLocation[]>(() =>
    loadCustomLocations()
  );
  const [newLocName, setNewLocName] = useState('');
  const [newLocPath, setNewLocPath] = useState('');

  // Abrir import mode
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const openFileInputRef = useRef<HTMLInputElement>(null);

  // Exportar state
  const [exportScope, setExportScope] = useState<ExportScope>('page');
  const [exportFormat, setExportFormat] = useState<ExportFormat>('basisnote');
  const [isExporting, setIsExporting] = useState(false);

  // Imprimir & Print Preview state
  const [printScope, setPrintScope] = useState<ExportScope>('page');
  const [printOrientation, setPrintOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [isPrintPreviewOpen, setIsPrintPreviewOpen] = useState(false);
  const [previewZoom, setPreviewZoom] = useState<number>(100);

  // Enviar busy state
  const [sendingAction, setSendingAction] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (isPrintPreviewOpen) {
        setIsPrintPreviewOpen(false);
        return;
      }
      if (document.querySelector('[role="dialog"]')) return;
      onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPrintPreviewOpen, onClose]);

  const accountLabel = userEmail || userKey || 'Conta Pessoal';

  const isActiveTabLocked = Boolean(activeTab?.passwordHash && !unlockedTabIds[activeTab.id]);

  const exportContext: ExportScopeContext | null = useMemo(() => {
    if (!activeNotebook || !activeTab || !activePage) return null;
    return {
      workspace,
      notebook: activeNotebook,
      tab: activeTab,
      page: activePage,
      unlockedTabIds,
    };
  }, [activeNotebook, activePage, activeTab, unlockedTabIds, workspace]);

  const notebookStats = useMemo(() => {
    if (!activeNotebook) return { sections: 0, pages: 0, checklists: 0, pendingReminders: 0 };
    const pages = activeNotebook.tabs.reduce((acc, t) => acc + t.pages.length, 0);
    const checklists = activeNotebook.tabs.reduce(
      (acc, t) => acc + t.pages.reduce((pAcc, p) => pAcc + p.checklist.length, 0),
      0
    );
    const pendingReminders = activeNotebook.reminders.filter((r) => !r.completed).length;
    return {
      sections: activeNotebook.tabs.length,
      pages,
      checklists,
      pendingReminders,
    };
  }, [activeNotebook]);

  const previewPages = useMemo(() => {
    if (!exportContext) return [];
    return collectPagesForScope(printScope, exportContext);
  }, [exportContext, printScope]);

  const saveLocationsToStorage = (next: SavedCustomLocation[]) => {
    setCustomLocations(next);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(CUSTOM_LOCATIONS_KEY, JSON.stringify(next));
      } catch {
        // Ignore quota errors
      }
    }
  };

  const handleAddCustomLocation = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newLocName.trim();
    const pathOrUrl = newLocPath.trim();
    if (!name || !pathOrUrl) return;
    const entry: SavedCustomLocation = {
      id: `loc-${Date.now().toString(36)}`,
      name,
      pathOrUrl,
      addedAt: new Date().toISOString(),
    };
    saveLocationsToStorage([entry, ...customLocations]);
    setNewLocName('');
    setNewLocPath('');
    onNotify?.('success', 'Local adicionado', name);
  };

  const handleRemoveCustomLocation = (id: string) => {
    saveLocationsToStorage(customLocations.filter((l) => l.id !== id));
  };

  const handleCreateFromNew = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newNbTitle.trim();
    if (!clean) return;
    onCreateNotebook(clean, newNbStarter);
    setNewNbTitle('');
    onClose();
  };

  const handleSaveCopyToAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeNotebook) return;
    const clean = copyNbTitle.trim() || `${activeNotebook.title} — Cópia`;
    onDuplicateNotebookCopy(clean);
    onClose();
  };

  const handleSaveCopyToComputer = async (useNativePicker: boolean) => {
    if (!exportContext) {
      onNotify?.('warning', 'Nenhum caderno ativo para salvar cópia');
      return;
    }
    setIsExporting(true);
    try {
      const { blob, filename } = await buildExportBlobForFormat(
        'notebook',
        copyLocalFormat,
        exportContext
      );
      const customName = copyLocalFilename.trim() || filename;
      const ext = getFormatExtension(copyLocalFormat);
      const finalName = customName.toLowerCase().endsWith(`.${ext}`)
        ? customName
        : sanitizeExportFilename(customName.replace(/\.[^.]+$/, ''), ext);

      const pickerWin = window as Window & {
        showSaveFilePicker?: (opts: {
          suggestedName?: string;
          types?: Array<{ description: string; accept: Record<string, string[]> }>;
        }) => Promise<{
          createWritable: () => Promise<{
            write: (data: Blob) => Promise<void>;
            close: () => Promise<void>;
          }>;
        }>;
      };

      if (useNativePicker && typeof pickerWin.showSaveFilePicker === 'function') {
        try {
          const handle = await pickerWin.showSaveFilePicker({
            suggestedName: finalName,
          });
          const writable = await handle.createWritable();
          await writable.write(blob);
          await writable.close();
          onNotify?.('success', 'Cópia salva no computador', finalName);
          return;
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') {
            return;
          }
          // Fall back to standard download if picker is blocked in iframe
        }
      }

      downloadBlob(blob, finalName);
      onNotify?.('success', 'Cópia baixada com sucesso', finalName);
    } catch (err) {
      onNotify?.(
        'error',
        'Erro ao salvar cópia',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handleRunPrint = () => {
    if (!exportContext) {
      onNotify?.('warning', 'Nenhuma página selecionada para imprimir');
      return;
    }
    if (collectPagesForScope(printScope, exportContext).length === 0) {
      onNotify?.(
        'warning',
        'Seção protegida por senha',
        'Desbloqueie a seção antes de imprimir seu conteúdo.'
      );
      return;
    }
    const html = buildStandaloneHtmlDocument(printScope, exportContext, {
      forPrint: true,
      orientation: printOrientation,
    });
    const ok = printHtmlDocument(html);
    if (!ok) {
      window.print();
    }
  };

  const handleDownloadPreviewPdf = async () => {
    if (!exportContext) return;
    if (collectPagesForScope(printScope, exportContext).length === 0) {
      onNotify?.(
        'warning',
        'Seção protegida por senha',
        'Desbloqueie a seção antes de gerar o PDF.'
      );
      return;
    }
    setIsExporting(true);
    try {
      const blob = await exportScopeToPdfBlob(printScope, exportContext, printOrientation);
      const fname = sanitizeExportFilename(getScopeDefaultTitle(printScope, exportContext), 'pdf');
      downloadBlob(blob, fname);
      onNotify?.('success', 'PDF gerado com sucesso', fname);
    } catch {
      onNotify?.('error', 'Não foi possível gerar o PDF');
    } finally {
      setIsExporting(false);
    }
  };

  const handleRunExport = async () => {
    if (!exportContext) {
      onNotify?.('warning', 'Nenhum caderno ativo para exportar');
      return;
    }
    if (collectPagesForScope(exportScope, exportContext).length === 0) {
      onNotify?.(
        'warning',
        'Seção protegida por senha',
        'Desbloqueie a seção antes de exportar seu conteúdo.'
      );
      return;
    }
    setIsExporting(true);
    try {
      const fname = await triggerExportByFormat(exportScope, exportFormat, exportContext);
      onNotify?.('success', 'Exportação concluída', fname);
    } catch (err) {
      onNotify?.(
        'error',
        'Erro ao exportar documento',
        err instanceof Error ? err.message : undefined
      );
    } finally {
      setIsExporting(false);
    }
  };

  const buildPagePlainSummary = (pg: NotebookPage, tabName: string): string => {
    const plain = stripHtmlToPlainText(getCombinedPageHtml(pg));
    const chk =
      pg.checklist.length > 0
        ? '\n\nChecklist:\n' +
          pg.checklist.map((c) => `[${c.done ? 'x' : ' '}] ${c.text}`).join('\n')
        : '';
    return `${pg.title || 'Página sem título'} (${tabName})\n\n${plain}${chk}`.trim();
  };

  const openMailClient = (subject: string, body: string) => {
    const maxBodyLen = 1400;
    const truncatedBody =
      body.length > maxBodyLen ? `${body.slice(0, maxBodyLen)}\n\n[...]` : body;
    const mailtoUrl = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(
      truncatedBody
    )}`;
    const link = document.createElement('a');
    link.href = mailtoUrl;
    link.click();
  };

  const handleSendEmailAction = async (
    mode: 'inline' | 'attachment' | 'pdf' | 'word'
  ) => {
    if (!exportContext || !activePage || !activeTab) {
      onNotify?.('warning', 'Nenhuma página ativa selecionada');
      return;
    }
    if (isActiveTabLocked) {
      onNotify?.(
        'warning',
        'Seção protegida por senha',
        'Desbloqueie a seção antes de enviar a página por e-mail.'
      );
      return;
    }
    setSendingAction(mode);
    const subject = activePage.title.trim() || `Anotação BasisNote — ${activeTab.name}`;
    try {
      if (mode === 'inline') {
        const textBody = buildPagePlainSummary(activePage, activeTab.name);
        await copyTextToClipboard(textBody);
        openMailClient(subject, textBody);
        onNotify?.(
          'success',
          'Conteúdo preparado para e-mail',
          'O texto também foi copiado para a área de transferência.'
        );
      } else if (mode === 'attachment') {
        const fname = await triggerExportByFormat('page', 'html', exportContext);
        openMailClient(
          subject,
          `Olá,\n\nSegue em anexo a página "${subject}" exportada do BasisNote (${fname}).`
        );
        onNotify?.(
          'success',
          'Anexo HTML baixado',
          `Arquivo "${fname}" pronto para anexar ao e-mail.`
        );
      } else if (mode === 'pdf') {
        const fname = await triggerExportByFormat('page', 'pdf', exportContext);
        openMailClient(
          subject,
          `Olá,\n\nSegue em anexo o PDF da página "${subject}" (${fname}).`
        );
        onNotify?.(
          'success',
          'PDF baixado para envio',
          `Anexe "${fname}" no rascunho do seu cliente de e-mail.`
        );
      } else if (mode === 'word') {
        const fname = await triggerExportByFormat('page', 'docx', exportContext);
        onNotify?.(
          'success',
          'Documento do Word gerado',
          `Arquivo "${fname}" baixado com sucesso.`
        );
      }
    } catch {
      onNotify?.('error', 'Falha ao preparar arquivo para envio');
    } finally {
      setSendingAction(null);
    }
  };

  const handleShareAction = async (mode: 'link' | 'text' | 'html' | 'native') => {
    if (!exportContext || !activePage || !activeTab) {
      onNotify?.('warning', 'Nenhuma página ativa selecionada');
      return;
    }
    const base =
      typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}`
        : '';
    const pageUrl = `${base}?nbTab=${encodeURIComponent(activeTab.id)}&nbPage=${encodeURIComponent(
      activePage.id
    )}`;

    if (mode === 'link') {
      const ok = await copyTextToClipboard(pageUrl);
      if (ok) onNotify?.('success', 'Link da página copiado');
      return;
    }
    if (isActiveTabLocked) {
      onNotify?.(
        'warning',
        'Seção protegida por senha',
        'Desbloqueie a seção antes de compartilhar o conteúdo da página.'
      );
      return;
    }
    if (mode === 'text') {
      const text = buildPagePlainSummary(activePage, activeTab.name);
      const ok = await copyTextToClipboard(text);
      if (ok) onNotify?.('success', 'Conteúdo copiado para a área de transferência');
      return;
    }
    if (mode === 'html') {
      const fname = await triggerExportByFormat('page', 'html', exportContext);
      onNotify?.('success', 'Snapshot HTML baixado', fname);
      return;
    }
    if (mode === 'native') {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        try {
          await navigator.share({
            title: activePage.title || 'BasisNote',
            text: buildPagePlainSummary(activePage, activeTab.name).slice(0, 400),
            url: pageUrl,
          });
          return;
        } catch {
          // User cancelled or blocked in iframe -> fallback to clipboard
        }
      }
      const ok = await copyTextToClipboard(pageUrl);
      if (ok) {
        onNotify?.('info', 'Link copiado para compartilhamento');
      }
    }
  };

  const navItems: Array<{
    id: BackstageSection;
    label: string;
    icon: React.ReactNode;
    dividerBefore?: boolean;
  }> = [
    { id: 'info', label: 'Informações', icon: <Home className="w-4 h-4 shrink-0" /> },
    { id: 'new', label: 'Novo', icon: <BookOpen className="w-4 h-4 shrink-0" /> },
    { id: 'open', label: 'Abrir', icon: <FolderOpen className="w-4 h-4 shrink-0" /> },
    {
      id: 'saveCopy',
      label: 'Salvar uma Cópia',
      icon: <Save className="w-4 h-4 shrink-0" />,
      dividerBefore: true,
    },
    { id: 'print', label: 'Imprimir', icon: <Printer className="w-4 h-4 shrink-0" /> },
    { id: 'share', label: 'Compartilhar', icon: <Share2 className="w-4 h-4 shrink-0" /> },
    { id: 'export', label: 'Exportar', icon: <FileOutput className="w-4 h-4 shrink-0" /> },
    { id: 'send', label: 'Enviar', icon: <Mail className="w-4 h-4 shrink-0" /> },
  ];

  const renderLocationRow = (
    id: StorageLocationId,
    activeId: StorageLocationId,
    onSelect: (id: StorageLocationId) => void,
    icon: React.ReactNode,
    title: string,
    subtitle?: string
  ) => {
    const isSel = id === activeId;
    return (
      <button
        key={id}
        type="button"
        data-list-row-btn="true"
        onClick={() => onSelect(id)}
        className={`w-full text-left px-3.5 py-2.5 rounded border transition-colors flex items-center gap-3 !opacity-100 cursor-pointer ${
          isSel
            ? 'bg-[#EFF5FF] dark:bg-[#1E2E4A] border-[#0F62FE] dark:border-[#7CC4FF] text-[#003865] dark:text-white'
            : 'bg-transparent border-transparent hover:bg-[#F8FAFC] dark:hover:bg-[#172336] hover:border-[#CBD5E1] dark:hover:border-[#334155] text-[#1E293B] dark:text-[#E2E8F0]'
        }`}
      >
        <span className="w-7 h-7 inline-flex items-center justify-center shrink-0">{icon}</span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium truncate">{title}</p>
          {subtitle && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{subtitle}</p>
          )}
        </div>
      </button>
    );
  };

  const renderCustomLocationManager = () => (
    <div className="space-y-4">
      <div className="space-y-1">
        <h3 className="text-sm font-bold text-[#003865] dark:text-[#7CC4FF]">
          Adicionar um Local Personalizado
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Cadastre atalhos de pastas corporativas, bibliotecas SharePoint ou diretórios de rede para
          acesso rápido.
        </p>
      </div>

      <form onSubmit={handleAddCustomLocation} className="space-y-2.5 max-w-md">
        <div>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Nome do Local
          </label>
          <input
            type="text"
            value={newLocName}
            onChange={(e) => setNewLocName(e.target.value)}
            placeholder="Ex.: SharePoint SAP Basis / Pasta Rede"
            className="w-full h-9 rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0D131D] px-3 text-xs text-[#1E293B] dark:text-[#F1F5F9] focus:border-[#0F62FE] focus:outline-none"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
            URL ou Caminho de Referência
          </label>
          <input
            type="text"
            value={newLocPath}
            onChange={(e) => setNewLocPath(e.target.value)}
            placeholder="Ex.: https://empresa.sharepoint.com/... ou C:\Cadernos"
            className="w-full h-9 rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0D131D] px-3 text-xs font-mono text-[#1E293B] dark:text-[#F1F5F9] focus:border-[#0F62FE] focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={!newLocName.trim() || !newLocPath.trim()}
          className="inline-flex items-center gap-1.5 h-9 px-4 rounded text-xs font-semibold text-white bg-[#0F62FE] hover:bg-[#0043CE] disabled:bg-slate-300"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Adicionar Local</span>
        </button>
      </form>

      {customLocations.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-[#E0E4EC] dark:border-[#233046]">
          <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            Locais salvos ({customLocations.length})
          </p>
          <div className="space-y-1.5 max-w-md">
            {customLocations.map((loc) => (
              <div
                key={loc.id}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded border border-[#E0E4EC] dark:border-[#233046] bg-[#F8FAFC] dark:bg-[#161F30]"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#003865] dark:text-[#E2E8F0] truncate">
                    {loc.name}
                  </p>
                  <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                    {loc.pathOrUrl}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    data-list-row-btn="true"
                    onClick={async () => {
                      const ok = await copyTextToClipboard(loc.pathOrUrl);
                      if (ok) onNotify?.('info', 'Caminho copiado', loc.pathOrUrl);
                    }}
                    title="Copiar caminho"
                    className="p-1.5 text-slate-500 hover:text-[#0F62FE] rounded !opacity-100"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    data-list-row-btn="true"
                    onClick={() => handleRemoveCustomLocation(loc.id)}
                    title="Remover local"
                    className="p-1.5 text-slate-400 hover:text-rose-600 rounded !opacity-100"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div
      aria-label="Menu Arquivo BasisNote"
      className="flex flex-col md:flex-row min-h-[540px] bg-white dark:bg-[#111927]"
    >
      {/* Hidden input for Opening .json / .one / .onepkg notebook or section files */}
      <input
        ref={openFileInputRef}
        type="file"
        accept=".json,.one,.onepkg"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) {
            await onImportBackup(f, importMode);
            onClose();
          }
          e.target.value = '';
        }}
      />

      {/* Left Backstage Navigation Rail (matches OneNote screenshots + BasisNote light/dark palette) */}
      <aside className="w-full md:w-56 shrink-0 bg-[#003865] dark:bg-[#0B1220] text-white border-b md:border-b-0 md:border-r border-[#002849] dark:border-[#233046] flex flex-col select-none">
        <div className="px-4 pt-4 pb-3 flex items-center justify-between md:justify-start gap-3">
          <button
            type="button"
            data-list-row-btn="true"
            onClick={onClose}
            title="Voltar para as anotações (Esc)"
            aria-label="Voltar para o Bloco de Notas"
            className="w-8 h-8 rounded-full border border-white/60 hover:bg-white/15 active:bg-white/25 inline-flex items-center justify-center transition-colors !opacity-100 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-white" />
          </button>
          <span className="text-xs font-semibold text-white/80 md:hidden">Menu Arquivo</span>
        </div>

        <nav
          aria-label="Navegação do Menu Arquivo"
          className="flex md:flex-col overflow-x-auto md:overflow-visible px-2 pb-3 md:pb-6 gap-0.5"
        >
          {navItems.map((item) => {
            const isActive = section === item.id;
            return (
              <React.Fragment key={item.id}>
                {item.dividerBefore && (
                  <div className="hidden md:block my-2 mx-3 border-t border-white/15" />
                )}
                <button
                  type="button"
                  data-list-row-btn="true"
                  onClick={() => setSection(item.id)}
                  className={`flex items-center gap-3 px-3.5 py-2.5 text-xs sm:text-[13px] font-medium whitespace-nowrap transition-[background-color,border-color,color,box-shadow] duration-200 ease-out border text-left !opacity-100 cursor-pointer ${
                    isActive
                      ? 'border-white/85 dark:border-[#7CC4FF]/80 bg-white/14 dark:bg-[#1E2E4A] text-white font-semibold shadow-[inset_3px_0_0_0_#7CC4FF]'
                      : 'border-transparent text-white/85 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              </React.Fragment>
            );
          })}
        </nav>
      </aside>

      {/* Right Content Canvas */}
      <div className="flex-1 min-w-0 p-5 sm:p-8 overflow-y-auto">
        <div key={section} className="nb-ribbon-switch-forward">
        {/* 1. INFORMAÇÕES */}
        {section === 'info' && (
          <div className="max-w-3xl space-y-6">
            <div>
              <h2 className="text-xl font-bold text-[#003865] dark:text-[#7CC4FF]">
                Informações do Bloco de Anotações
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Resumo estrutural, sincronização em conta e ferramentas de manutenção.
              </p>
            </div>

            {activeNotebook ? (
              <div className="rounded-lg border border-[#CBD5E1] dark:border-[#233046] bg-[#F8FAFC] dark:bg-[#161F30] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span className="w-10 h-10 rounded-lg bg-[#003865] dark:bg-[#0F62FE] text-white font-bold text-base inline-flex items-center justify-center shrink-0">
                      B
                    </span>
                    {renamingInfo ? (
                      <div className="flex items-center gap-1.5 flex-1 max-w-sm">
                        <input
                          type="text"
                          autoFocus
                          value={infoTitleDraft}
                          onChange={(e) => setInfoTitleDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              if (infoTitleDraft.trim()) {
                                onRenameNotebook(activeNotebook.id, infoTitleDraft.trim());
                              }
                              setRenamingInfo(false);
                            }
                            if (e.key === 'Escape') setRenamingInfo(false);
                          }}
                          className="flex-1 h-8 rounded border border-[#0F62FE] bg-white dark:bg-[#0D131D] px-2.5 text-xs text-[#1E293B] dark:text-[#F1F5F9] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (infoTitleDraft.trim()) {
                              onRenameNotebook(activeNotebook.id, infoTitleDraft.trim());
                            }
                            setRenamingInfo(false);
                          }}
                          className="p-1.5 rounded bg-[#0F62FE] text-white"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-bold text-[#003865] dark:text-white truncate">
                            {activeNotebook.title}
                          </h3>
                          <button
                            type="button"
                            data-list-row-btn="true"
                            onClick={() => {
                              setInfoTitleDraft(activeNotebook.title);
                              setRenamingInfo(true);
                            }}
                            title="Renomear bloco"
                            className="p-1 text-slate-400 hover:text-[#0F62FE] rounded !opacity-100"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          Armazenamento da Conta · {accountLabel}
                        </p>
                      </div>
                    )}
                  </div>

                  {(() => {
                    const formattedSyncTime = lastCloudSyncedAt
                      ? (() => {
                          const d = new Date(lastCloudSyncedAt);
                          return Number.isNaN(d.getTime())
                            ? null
                            : d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
                        })()
                      : null;
                    if (cloudStatus === 'cloud') {
                      return (
                        <span
                          title={
                            formattedSyncTime
                              ? `Sincronizado na nuvem (Supabase) e em cache local · Última sincronização às ${formattedSyncTime}`
                              : 'Sincronizado na nuvem (Supabase) e em cache local (IndexedDB)'
                          }
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60"
                        >
                          <Cloud className="w-3.5 h-3.5" />
                          {formattedSyncTime
                            ? `Sincronizado na nuvem (${formattedSyncTime})`
                            : 'Sincronizado na nuvem'}
                        </span>
                      );
                    }
                    if (cloudStatus === 'syncing') {
                      return (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-semibold bg-blue-50 dark:bg-blue-950/40 text-[#0F62FE] dark:text-[#7CC4FF] border border-blue-200 dark:border-blue-800/60">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          Sincronizando com a nuvem...
                        </span>
                      );
                    }
                    if (cloudStatus === 'offline') {
                      return (
                        <span
                          title="Sem conexão com a nuvem; alterações salvas localmente no IndexedDB e serão enviadas ao reconectar."
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60"
                        >
                          <CloudOff className="w-3.5 h-3.5" />
                          Offline · Salvo localmente (IndexedDB)
                        </span>
                      );
                    }
                    if (cloudStatus === 'error' || cloudStatus === 'table_missing') {
                      return (
                        <span
                          title={
                            cloudError?.message ||
                            'Falha ao sincronizar na nuvem; alterações preservadas localmente no IndexedDB.'
                          }
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-semibold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60"
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                          {cloudStatus === 'table_missing'
                            ? 'Nuvem pendente · Salvo localmente'
                            : 'Erro na nuvem · Salvo localmente'}
                        </span>
                      );
                    }
                    return (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60">
                        <Check className="w-3.5 h-3.5" />
                        Sincronizado localmente (IndexedDB)
                      </span>
                    );
                  })()}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[#E0E4EC] dark:border-[#233046]">
                  <div className="bg-white dark:bg-[#111927] border border-[#E0E4EC] dark:border-[#233046] rounded p-3">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Seções (Abas)</p>
                    <p className="text-lg font-bold text-[#003865] dark:text-[#7CC4FF] tabular-nums">
                      {notebookStats.sections}
                    </p>
                  </div>
                  <div className="bg-white dark:bg-[#111927] border border-[#E0E4EC] dark:border-[#233046] rounded p-3">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Páginas</p>
                    <p className="text-lg font-bold text-[#003865] dark:text-[#7CC4FF] tabular-nums">
                      {notebookStats.pages}
                    </p>
                  </div>
                  <div className="bg-white dark:bg-[#111927] border border-[#E0E4EC] dark:border-[#233046] rounded p-3">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Itens de Checklist</p>
                    <p className="text-lg font-bold text-[#003865] dark:text-[#7CC4FF] tabular-nums">
                      {notebookStats.checklists}
                    </p>
                  </div>
                  <div className="bg-white dark:bg-[#111927] border border-[#E0E4EC] dark:border-[#233046] rounded p-3">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Lembretes Ativos</p>
                    <p className="text-lg font-bold text-[#003865] dark:text-[#7CC4FF] tabular-nums">
                      {notebookStats.pendingReminders}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-[#CBD5E1] dark:border-[#233046] bg-[#F8FAFC] dark:bg-[#161F30] p-5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-bold text-[#003865] dark:text-white">
                    Nenhum caderno ativo
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Crie um novo bloco de anotações ou abra um arquivo salvo.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSection('new')}
                  className="px-3.5 py-2 rounded text-xs font-semibold bg-[#0F62FE] text-white"
                >
                  Novo Bloco
                </button>
              </div>
            )}

            <div className="space-y-3">
              <div className="flex items-start gap-4">
                <button
                  type="button"
                  data-list-row-btn="true"
                  onClick={onExportFullBackup}
                  className="w-28 h-24 shrink-0 rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#161F30] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] hover:border-[#0F62FE] flex flex-col items-center justify-center gap-1.5 px-2 text-center transition-colors !opacity-100 cursor-pointer"
                >
                  <Download className="w-6 h-6 text-[#003865] dark:text-[#7CC4FF]" />
                  <span className="text-xs font-semibold text-[#003865] dark:text-[#E2E8F0]">
                    Backup Geral
                  </span>
                </button>
                <div className="pt-2">
                  <p className="text-sm font-semibold text-[#003865] dark:text-white">
                    Exportar Todos os Blocos (.json)
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Salva uma cópia completa de todos os seus cadernos, seções, páginas, anexos e
                    lembretes em um arquivo portátil.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-4">
                <button
                  type="button"
                  data-list-row-btn="true"
                  onClick={onOpenCustomizeTags}
                  className="w-28 h-24 shrink-0 rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#161F30] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] hover:border-[#0F62FE] flex flex-col items-center justify-center gap-1.5 px-2 text-center transition-colors !opacity-100 cursor-pointer"
                >
                  <Settings className="w-6 h-6 text-[#003865] dark:text-[#7CC4FF]" />
                  <span className="text-xs font-semibold text-[#003865] dark:text-[#E2E8F0]">
                    Marcas
                  </span>
                </button>
                <div className="pt-2">
                  <p className="text-sm font-semibold text-[#003865] dark:text-white">
                    Personalizar Marcas e Contatos
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Configure rótulos personalizados, ícones e nomes para os marcadores rápidos.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-4">
                <button
                  type="button"
                  data-list-row-btn="true"
                  onClick={() => setShowTrashInInfo((v) => !v)}
                  className="w-28 h-24 shrink-0 rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#161F30] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] hover:border-[#0F62FE] flex flex-col items-center justify-center gap-1.5 px-2 text-center transition-colors !opacity-100 cursor-pointer"
                >
                  <Trash2 className="w-6 h-6 text-[#003865] dark:text-[#7CC4FF]" />
                  <span className="text-xs font-semibold text-[#003865] dark:text-[#E2E8F0]">
                    Lixeira ({workspace.trashedNotebooks.length})
                  </span>
                </button>
                <div className="pt-2 flex-1">
                  <p className="text-sm font-semibold text-[#003865] dark:text-white">
                    Lixeira do Bloco de Anotações (30 dias)
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Cadernos removidos permanecem recuperáveis por até 30 dias antes da exclusão
                    definitiva.
                  </p>
                </div>
              </div>

              {showTrashInInfo && (
                <div className="ml-0 sm:ml-32 rounded border border-[#CBD5E1] dark:border-[#233046] bg-[#F8FAFC] dark:bg-[#161F30] p-3 space-y-2">
                  {workspace.trashedNotebooks.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Nenhum caderno na lixeira no momento.
                    </p>
                  ) : (
                    workspace.trashedNotebooks.map((entry) => {
                      const days = getTrashDaysRemaining(entry.expiresAt);
                      return (
                        <div
                          key={entry.notebook.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded bg-white dark:bg-[#111927] border border-[#E0E4EC] dark:border-[#233046]"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#1E293B] dark:text-white truncate">
                              {entry.notebook.title}
                            </p>
                            <p className="text-[11px] text-amber-700 dark:text-amber-400">
                              Expira em {days} {days === 1 ? 'dia' : 'dias'}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => onRestoreNotebook(entry.notebook.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#EFF5FF] dark:bg-[#1E2E4A] text-[#0F62FE] dark:text-[#7CC4FF] text-xs font-semibold"
                            >
                              <RotateCcw className="w-3 h-3" />
                              Restaurar
                            </button>
                            <button
                              type="button"
                              onClick={() => onPermanentDeleteNotebook(entry.notebook.id)}
                              className="p-1 text-slate-400 hover:text-rose-600"
                              title="Excluir definitivamente"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 2. NOVO ("Novo Bloco de Anotações") */}
        {section === 'new' && (
          <div className="space-y-5">
            <h2 className="text-xl font-bold text-[#003865] dark:text-[#7CC4FF]">
              Novo Bloco de Anotações
            </h2>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 space-y-1.5 lg:border-r lg:border-[#E0E4EC] dark:lg:border-[#233046] lg:pr-5">
                {renderLocationRow(
                  'recent',
                  newLocation,
                  setNewLocation,
                  <Clock className="w-5 h-5 text-slate-500 dark:text-slate-300" />,
                  'Recente'
                )}
                {renderLocationRow(
                  'account',
                  newLocation,
                  setNewLocation,
                  <Cloud className="w-5 h-5 text-[#0F62FE] dark:text-[#38BDF8]" />,
                  'Armazenamento da Conta - Pessoal',
                  accountLabel
                )}
                {renderLocationRow(
                  'pc',
                  newLocation,
                  setNewLocation,
                  <Monitor className="w-5 h-5 text-[#003865] dark:text-[#7CC4FF]" />,
                  'Este PC'
                )}
                {renderLocationRow(
                  'addLocation',
                  newLocation,
                  setNewLocation,
                  <Globe className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />,
                  'Adicionar um Local'
                )}
                {renderLocationRow(
                  'browse',
                  newLocation,
                  setNewLocation,
                  <FolderOpen className="w-5 h-5 text-amber-600 dark:text-amber-400" />,
                  'Procurar'
                )}
              </div>

              <div className="lg:col-span-7">
                {newLocation === 'addLocation' ? (
                  renderCustomLocationManager()
                ) : newLocation === 'browse' ? (
                  <div className="space-y-4 max-w-md">
                    <h3 className="text-sm font-bold text-[#003865] dark:text-[#7CC4FF]">
                      Procurar no Computador
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Selecione um arquivo de bloco ou seção (<code>.json</code>, <code>.one</code>,{' '}
                      <code>.onepkg</code>) do seu dispositivo para adicionar no BasisNote.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setImportMode('merge');
                        openFileInputRef.current?.click();
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded text-xs font-semibold text-white bg-[#0F62FE] hover:bg-[#0043CE]"
                    >
                      <FolderOpen className="w-4 h-4" />
                      <span>Procurar Arquivo (.json, .one, .onepkg)...</span>
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleCreateFromNew} className="space-y-4 max-w-md">
                    <div>
                      <h3 className="text-sm font-bold text-[#003865] dark:text-[#7CC4FF]">
                        {newLocation === 'account'
                          ? `Criar em ${accountLabel}`
                          : newLocation === 'pc'
                          ? 'Criar Bloco em Este PC (Local)'
                          : 'Criar Novo Bloco de Anotações'}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        O bloco é salvo automaticamente no IndexedDB e vinculado ao perfil ativo.
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Nome do Bloco de Anotações:
                      </label>
                      <input
                        type="text"
                        autoFocus
                        value={newNbTitle}
                        onChange={(e) => setNewNbTitle(e.target.value)}
                        placeholder="Ex.: Operações SAP Basis 2026"
                        className="w-full h-9 rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0D131D] px-3 text-xs text-[#1E293B] dark:text-[#F1F5F9] focus:border-[#0F62FE] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Estrutura Inicial:
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                          type="button"
                          data-list-row-btn="true"
                          onClick={() => setNewNbStarter('blank')}
                          className={`p-2.5 text-left rounded border text-xs transition-colors !opacity-100 ${
                            newNbStarter === 'blank'
                              ? 'bg-[#EFF5FF] dark:bg-[#1E2E4A] border-[#0F62FE] text-[#003865] dark:text-white font-semibold'
                              : 'border-[#CBD5E1] dark:border-[#334155] text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <p className="font-semibold">Em branco</p>
                          <p className="text-[11px] opacity-80 mt-0.5">1 seção e 1 página inicial</p>
                        </button>
                        <button
                          type="button"
                          data-list-row-btn="true"
                          onClick={() => setNewNbStarter('basis')}
                          className={`p-2.5 text-left rounded border text-xs transition-colors !opacity-100 ${
                            newNbStarter === 'basis'
                              ? 'bg-[#EFF5FF] dark:bg-[#1E2E4A] border-[#0F62FE] text-[#003865] dark:text-white font-semibold'
                              : 'border-[#CBD5E1] dark:border-[#334155] text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <p className="font-semibold">Modelo SAP Basis</p>
                          <p className="text-[11px] opacity-80 mt-0.5">
                            Seções Geral, ARM e BRM prontas
                          </p>
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="submit"
                        disabled={!newNbTitle.trim()}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded text-xs font-semibold text-white bg-[#0F62FE] hover:bg-[#0043CE] disabled:bg-slate-300"
                      >
                        <FilePlus2 className="w-4 h-4" />
                        <span>Criar Bloco de Anotações</span>
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 3. ABRIR */}
        {section === 'open' && (
          <div className="space-y-5">
            <h2 className="text-xl font-bold text-[#003865] dark:text-[#7CC4FF]">Abrir</h2>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 space-y-3 lg:border-r lg:border-[#E0E4EC] dark:lg:border-[#233046] lg:pr-5">
                {renderLocationRow(
                  'recent',
                  openLocation,
                  setOpenLocation,
                  <Clock className="w-5 h-5 text-slate-500 dark:text-slate-300" />,
                  'Recente'
                )}

                <div className="pt-2 border-t border-[#E0E4EC] dark:border-[#233046] space-y-1.5">
                  <p className="px-2 text-xs font-semibold text-[#003865] dark:text-[#7CC4FF]">
                    Pessoal
                  </p>
                  {renderLocationRow(
                    'account',
                    openLocation,
                    setOpenLocation,
                    <Cloud className="w-5 h-5 text-[#0F62FE] dark:text-[#38BDF8]" />,
                    'Armazenamento da Conta - Pessoal',
                    accountLabel
                  )}
                </div>

                <div className="pt-2 border-t border-[#E0E4EC] dark:border-[#233046] space-y-1.5">
                  <p className="px-2 text-xs font-semibold text-[#003865] dark:text-[#7CC4FF]">
                    Outros locais
                  </p>
                  {renderLocationRow(
                    'pc',
                    openLocation,
                    setOpenLocation,
                    <Monitor className="w-5 h-5 text-[#003865] dark:text-[#7CC4FF]" />,
                    'Este PC'
                  )}
                  {renderLocationRow(
                    'addLocation',
                    openLocation,
                    setOpenLocation,
                    <Globe className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />,
                    'Adicionar um Local'
                  )}
                  {renderLocationRow(
                    'browse',
                    openLocation,
                    setOpenLocation,
                    <FolderOpen className="w-5 h-5 text-amber-600 dark:text-amber-400" />,
                    'Procurar'
                  )}
                </div>
              </div>

              <div className="lg:col-span-7 space-y-4">
                {(openLocation === 'recent' || openLocation === 'account') && (
                  <div className="space-y-3">
                    <h3 className="text-sm font-bold text-[#003865] dark:text-[#7CC4FF]">
                      {openLocation === 'recent'
                        ? 'Blocos de Anotações Recentes'
                        : `Blocos em ${accountLabel}`}
                    </h3>

                    {workspace.notebooks.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Nenhum caderno disponível. Crie um novo ou restaure da lixeira.
                      </p>
                    ) : (
                      <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                        {workspace.notebooks.map((nb) => {
                          const isCurrent = nb.id === activeNotebook?.id;
                          const totalPages = nb.tabs.reduce((acc, t) => acc + t.pages.length, 0);
                          const ts = formatPtBrPageTimestamp(nb.updatedAt);
                          return (
                            <button
                              key={nb.id}
                              type="button"
                              data-list-row-btn="true"
                              onClick={() => {
                                onSelectNotebook(nb.id);
                                onClose();
                              }}
                              className={`w-full text-left px-3.5 py-2.5 rounded border flex items-center justify-between gap-3 transition-colors !opacity-100 cursor-pointer ${
                                isCurrent
                                  ? 'bg-[#EFF5FF] dark:bg-[#1E2E4A] border-[#0F62FE]'
                                  : 'bg-[#F8FAFC] dark:bg-[#161F30] border-[#E0E4EC] dark:border-[#233046] hover:border-[#0F62FE]'
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span className="w-8 h-8 rounded bg-[#003865] dark:bg-[#0F62FE] text-white text-xs font-bold inline-flex items-center justify-center shrink-0">
                                  B
                                </span>
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-[#003865] dark:text-white truncate">
                                    {nb.title}
                                  </p>
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                    {nb.tabs.length} seções · {totalPages} páginas
                                    {ts.dateLabel ? ` · ${ts.dateLabel}` : ''}
                                  </p>
                                </div>
                              </div>
                              {isCurrent && (
                                <span className="text-[11px] font-semibold text-[#0F62FE] dark:text-[#7CC4FF] shrink-0">
                                  Aberto
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {(openLocation === 'pc' || openLocation === 'browse') && (
                  <div className="space-y-4 max-w-md">
                    <div>
                      <h3 className="text-sm font-bold text-[#003865] dark:text-[#7CC4FF]">
                        Abrir Arquivo Local (.json, .one, .onepkg)
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        Importe um backup ou seção exportada anteriormente pelo BasisNote.
                      </p>
                    </div>

                    <div className="space-y-2">
                      <label className="flex items-start gap-2.5 p-2.5 rounded border border-[#E0E4EC] dark:border-[#233046] cursor-pointer">
                        <input
                          type="radio"
                          name="open-import-mode"
                          checked={importMode === 'merge'}
                          onChange={() => setImportMode('merge')}
                          className="mt-0.5 accent-[#0F62FE]"
                        />
                        <div className="text-xs">
                          <p className="font-semibold text-[#003865] dark:text-white">
                            Adicionar aos blocos existentes
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Mantém seus cadernos atuais e acrescenta os blocos do arquivo.
                          </p>
                        </div>
                      </label>
                      <label className="flex items-start gap-2.5 p-2.5 rounded border border-[#E0E4EC] dark:border-[#233046] cursor-pointer">
                        <input
                          type="radio"
                          name="open-import-mode"
                          checked={importMode === 'replace'}
                          onChange={() => setImportMode('replace')}
                          className="mt-0.5 accent-[#0F62FE]"
                        />
                        <div className="text-xs">
                          <p className="font-semibold text-[#003865] dark:text-white">
                            Restaurar workspace completo
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Substitui os blocos atuais pelo conteúdo do backup selecionado.
                          </p>
                        </div>
                      </label>
                    </div>

                    <button
                      type="button"
                      onClick={() => openFileInputRef.current?.click()}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded text-xs font-semibold text-white bg-[#0F62FE] hover:bg-[#0043CE]"
                    >
                      <Upload className="w-4 h-4" />
                      <span>Selecionar Arquivo...</span>
                    </button>
                  </div>
                )}

                {openLocation === 'addLocation' && renderCustomLocationManager()}
              </div>
            </div>
          </div>
        )}

        {/* 4. SALVAR UMA CÓPIA */}
        {section === 'saveCopy' && (
          <div className="space-y-5">
            <h2 className="text-xl font-bold text-[#003865] dark:text-[#7CC4FF]">
              Salvar uma Cópia
            </h2>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 space-y-1.5 lg:border-r lg:border-[#E0E4EC] dark:lg:border-[#233046] lg:pr-5">
                {renderLocationRow(
                  'recent',
                  saveCopyLocation,
                  setSaveCopyLocation,
                  <Clock className="w-5 h-5 text-slate-500 dark:text-slate-300" />,
                  'Recente'
                )}
                {renderLocationRow(
                  'account',
                  saveCopyLocation,
                  setSaveCopyLocation,
                  <Cloud className="w-5 h-5 text-[#0F62FE] dark:text-[#38BDF8]" />,
                  'Armazenamento da Conta - Pessoal',
                  accountLabel
                )}
                {renderLocationRow(
                  'pc',
                  saveCopyLocation,
                  setSaveCopyLocation,
                  <Monitor className="w-5 h-5 text-[#003865] dark:text-[#7CC4FF]" />,
                  'Este PC'
                )}
                {renderLocationRow(
                  'addLocation',
                  saveCopyLocation,
                  setSaveCopyLocation,
                  <Globe className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />,
                  'Adicionar um Local'
                )}
                {renderLocationRow(
                  'browse',
                  saveCopyLocation,
                  setSaveCopyLocation,
                  <FolderOpen className="w-5 h-5 text-amber-600 dark:text-amber-400" />,
                  'Procurar'
                )}
              </div>

              <div className="lg:col-span-7">
                {saveCopyLocation === 'addLocation' ? (
                  renderCustomLocationManager()
                ) : saveCopyLocation === 'account' || saveCopyLocation === 'recent' ? (
                  <form onSubmit={handleSaveCopyToAccount} className="space-y-4 max-w-md">
                    <div>
                      <h3 className="text-sm font-bold text-[#003865] dark:text-[#7CC4FF]">
                        Duplicar em {accountLabel}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        Cria uma cópia independente do bloco atual com todas as seções, páginas,
                        anexos e checklists.
                      </p>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Nome da cópia:
                      </label>
                      <input
                        type="text"
                        value={copyNbTitle}
                        onChange={(e) => setCopyNbTitle(e.target.value)}
                        className="w-full h-9 rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0D131D] px-3 text-xs text-[#1E293B] dark:text-[#F1F5F9] focus:border-[#0F62FE] focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={!activeNotebook || !copyNbTitle.trim()}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded text-xs font-semibold text-white bg-[#0F62FE] hover:bg-[#0043CE] disabled:bg-slate-300"
                    >
                      <Save className="w-4 h-4" />
                      <span>Salvar Cópia na Conta</span>
                    </button>
                  </form>
                ) : (
                  <div className="space-y-4 max-w-md">
                    <div>
                      <h3 className="text-sm font-bold text-[#003865] dark:text-[#7CC4FF]">
                        Salvar Cópia em Este PC
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        Escolha o nome e o formato do arquivo para gravar uma cópia do bloco atual no
                        seu dispositivo.
                      </p>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Nome do arquivo:
                      </label>
                      <input
                        type="text"
                        value={copyLocalFilename}
                        onChange={(e) => setCopyLocalFilename(e.target.value)}
                        className="w-full h-9 rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0D131D] px-3 text-xs text-[#1E293B] dark:text-[#F1F5F9] focus:border-[#0F62FE] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Formato do arquivo:
                      </label>
                      <select
                        value={copyLocalFormat}
                        onChange={(e) => setCopyLocalFormat(e.target.value as ExportFormat)}
                        className="w-full h-9 rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0D131D] px-2.5 text-xs text-[#1E293B] dark:text-[#F1F5F9]"
                      >
                        <option value="basisnote">Backup BasisNote (.json)</option>
                        <option value="onepkg">Pacote de Arquivo Único do OneNote (.onepkg)</option>
                        <option value="docx">Documento XML do Microsoft Word (.docx)</option>
                        <option value="pdf">Documento PDF (.pdf)</option>
                        <option value="xps">Documento XPS (.xps)</option>
                        <option value="mht">Página da Web de Arquivo Único (.mht)</option>
                        <option value="html">Página da Web HTML (.html)</option>
                      </select>
                    </div>
                    <button
                      type="button"
                      disabled={!exportContext || isExporting}
                      onClick={() => void handleSaveCopyToComputer(saveCopyLocation === 'browse')}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded text-xs font-semibold text-white bg-[#0F62FE] hover:bg-[#0043CE] disabled:bg-slate-300"
                    >
                      {isExporting ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <HardDrive className="w-4 h-4" />
                      )}
                      <span>
                        {saveCopyLocation === 'browse'
                          ? 'Escolher Pasta e Salvar...'
                          : 'Salvar Cópia no PC'}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 5. IMPRIMIR */}
        {section === 'print' && (
          <div className="max-w-2xl space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-bold text-[#003865] dark:text-[#7CC4FF]">Imprimir</h2>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  aria-label="Escopo da impressão"
                  value={printScope}
                  onChange={(e) => setPrintScope(e.target.value as ExportScope)}
                  className="h-8 rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0D131D] px-2.5 text-xs text-[#1E293B] dark:text-[#F1F5F9]"
                >
                  <option value="page">Página atual</option>
                  <option value="section">Seção atual ({activeTab?.pages.length || 0} pág.)</option>
                  <option value="notebook">Bloco de Anotações completo</option>
                </select>
                <select
                  aria-label="Orientação da página"
                  value={printOrientation}
                  onChange={(e) =>
                    setPrintOrientation(e.target.value === 'landscape' ? 'landscape' : 'portrait')
                  }
                  className="h-8 rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0D131D] px-2.5 text-xs text-[#1E293B] dark:text-[#F1F5F9]"
                >
                  <option value="portrait">Retrato (A4)</option>
                  <option value="landscape">Paisagem (A4)</option>
                </select>
              </div>
            </div>

            <div className="space-y-4">
              {/* Row 1: Impressão */}
              <div className="flex items-start gap-5">
                <button
                  type="button"
                  data-list-row-btn="true"
                  disabled={!exportContext}
                  onClick={handleRunPrint}
                  className="w-28 h-24 shrink-0 rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#161F30] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] hover:border-[#0F62FE] flex flex-col items-center justify-center gap-1.5 px-2 text-center transition-colors disabled:opacity-40 !opacity-100 cursor-pointer"
                >
                  <Printer className="w-7 h-7 text-[#003865] dark:text-[#7CC4FF]" />
                  <span className="text-xs font-semibold text-[#003865] dark:text-[#E2E8F0]">
                    Imprimir
                  </span>
                </button>
                <div className="pt-2">
                  <p className="text-base font-medium text-[#003865] dark:text-white">Impressão</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Escolha uma impressora, o intervalo de páginas e o número de cópias
                  </p>
                </div>
              </div>

              {/* Row 2: Visualização de Impressão */}
              <div className="flex items-start gap-5">
                <button
                  type="button"
                  data-list-row-btn="true"
                  disabled={!exportContext}
                  onClick={() => setIsPrintPreviewOpen(true)}
                  className="w-28 h-24 shrink-0 rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#161F30] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] hover:border-[#0F62FE] flex flex-col items-center justify-center gap-1.5 px-2 text-center transition-colors disabled:opacity-40 !opacity-100 cursor-pointer"
                >
                  <div className="relative">
                    <FileText className="w-7 h-7 text-[#003865] dark:text-[#7CC4FF]" />
                    <Printer className="w-3.5 h-3.5 text-[#0F62FE] dark:text-[#38BDF8] absolute -bottom-0.5 -right-1.5 bg-white dark:bg-[#161F30] rounded-xs" />
                  </div>
                  <span className="text-[11px] leading-tight font-semibold text-[#003865] dark:text-[#E2E8F0]">
                    Visualização de Impressão
                  </span>
                </button>
                <div className="pt-2">
                  <p className="text-base font-medium text-[#003865] dark:text-white">
                    Visualização de Impressão
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Conferir a aparência da página antes da impressão
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 6. COMPARTILHAR */}
        {section === 'share' && (
          <div className="max-w-2xl space-y-5">
            <div>
              <h2 className="text-xl font-bold text-[#003865] dark:text-[#7CC4FF]">Compartilhar</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Compartilhe a página atual por link direto, texto formatado ou arquivo de leitura.
              </p>
            </div>

            <div className="space-y-3">
              <div className="flex items-start gap-4">
                <button
                  type="button"
                  data-list-row-btn="true"
                  disabled={!exportContext}
                  onClick={() => void handleShareAction('link')}
                  className="w-28 h-24 shrink-0 rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#161F30] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] hover:border-[#0F62FE] flex flex-col items-center justify-center gap-1.5 px-2 text-center !opacity-100 cursor-pointer"
                >
                  <Link2 className="w-6 h-6 text-[#0F62FE] dark:text-[#7CC4FF]" />
                  <span className="text-xs font-semibold text-[#003865] dark:text-[#E2E8F0]">
                    Copiar Link
                  </span>
                </button>
                <div className="pt-2">
                  <p className="text-sm font-semibold text-[#003865] dark:text-white">
                    Copiar Link Direto para a Página
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Gera um atalho com parâmetros de seção e página para abrir este conteúdo
                    diretamente no BasisNote.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-4">
                <button
                  type="button"
                  data-list-row-btn="true"
                  disabled={!exportContext}
                  onClick={() => void handleShareAction('text')}
                  className="w-28 h-24 shrink-0 rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#161F30] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] hover:border-[#0F62FE] flex flex-col items-center justify-center gap-1.5 px-2 text-center !opacity-100 cursor-pointer"
                >
                  <Copy className="w-6 h-6 text-[#003865] dark:text-[#7CC4FF]" />
                  <span className="text-xs font-semibold text-[#003865] dark:text-[#E2E8F0]">
                    Copiar Texto
                  </span>
                </button>
                <div className="pt-2">
                  <p className="text-sm font-semibold text-[#003865] dark:text-white">
                    Copiar Conteúdo e Checklist
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Copia o título, texto limpo e tarefas da página para colar em chamados ou chats.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-4">
                <button
                  type="button"
                  data-list-row-btn="true"
                  disabled={!exportContext}
                  onClick={() => void handleShareAction('html')}
                  className="w-28 h-24 shrink-0 rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#161F30] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] hover:border-[#0F62FE] flex flex-col items-center justify-center gap-1.5 px-2 text-center !opacity-100 cursor-pointer"
                >
                  <FileCode2 className="w-6 h-6 text-[#003865] dark:text-[#7CC4FF]" />
                  <span className="text-xs font-semibold text-[#003865] dark:text-[#E2E8F0]">
                    Snapshot HTML
                  </span>
                </button>
                <div className="pt-2">
                  <p className="text-sm font-semibold text-[#003865] dark:text-white">
                    Baixar Página Somente Leitura (.html)
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Arquivo independente para abrir em qualquer navegador sem precisar de login.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-4">
                <button
                  type="button"
                  data-list-row-btn="true"
                  disabled={!exportContext}
                  onClick={() => void handleShareAction('native')}
                  className="w-28 h-24 shrink-0 rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#161F30] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] hover:border-[#0F62FE] flex flex-col items-center justify-center gap-1.5 px-2 text-center !opacity-100 cursor-pointer"
                >
                  <Share2 className="w-6 h-6 text-[#0F62FE] dark:text-[#7CC4FF]" />
                  <span className="text-xs font-semibold text-[#003865] dark:text-[#E2E8F0]">
                    Compartilhar
                  </span>
                </button>
                <div className="pt-2">
                  <p className="text-sm font-semibold text-[#003865] dark:text-white">
                    Compartilhar com Aplicativos do Dispositivo
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Abre o compartilhamento nativo do sistema quando suportado pelo navegador.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 7. EXPORTAR */}
        {section === 'export' && (
          <div className="space-y-5">
            <h2 className="text-xl font-bold text-[#003865] dark:text-[#7CC4FF]">Exportar</h2>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
              {/* 1. Exportar Atual */}
              <div className="md:col-span-5 space-y-2 md:border-r md:border-[#E0E4EC] dark:md:border-[#233046] md:pr-5">
                <h3 className="text-base font-medium text-[#003865] dark:text-[#E2E8F0] mb-3">
                  1. Exportar Atual:
                </h3>

                {(
                  [
                    {
                      id: 'page' as const,
                      label: 'Página',
                      sub: activePage?.title || 'Página atual',
                      icon: <FileText className="w-6 h-6 text-[#003865] dark:text-[#7CC4FF]" />,
                    },
                    {
                      id: 'section' as const,
                      label: 'Seção',
                      sub: activeTab ? `${activeTab.name} (${activeTab.pages.length} pág.)` : '',
                      icon: <FileOutput className="w-6 h-6 text-[#7719AA] dark:text-[#C084FC]" />,
                    },
                    {
                      id: 'notebook' as const,
                      label: 'Bloco de Anotações',
                      sub: activeNotebook
                        ? `${activeNotebook.title} (${activeNotebook.tabs.length} seções)`
                        : '',
                      icon: <BookOpen className="w-6 h-6 text-[#0F62FE] dark:text-[#38BDF8]" />,
                    },
                  ] as const
                ).map((item) => {
                  const isSel = exportScope === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-list-row-btn="true"
                      onClick={() => {
                        setExportScope(item.id);
                        if (item.id === 'section') {
                          const sectionIds: ExportFormat[] = [
                            'one',
                            'onepkg',
                            'mht',
                            'pdf',
                            'xps',
                            'docx',
                          ];
                          if (!sectionIds.includes(exportFormat)) {
                            setExportFormat('one');
                          }
                        } else if (exportFormat === 'one') {
                          setExportFormat(item.id === 'notebook' ? 'onepkg' : 'basisnote');
                        }
                      }}
                      className={`w-full text-left px-3.5 py-2.5 rounded border flex items-center gap-3 transition-colors !opacity-100 cursor-pointer ${
                        isSel
                          ? 'bg-[#EFF5FF] dark:bg-[#1E2E4A] border-[#0F62FE] dark:border-[#7CC4FF] text-[#003865] dark:text-white'
                          : 'border-transparent hover:bg-[#F8FAFC] dark:hover:bg-[#161F30] hover:border-[#CBD5E1] dark:hover:border-[#334155] text-[#1E293B] dark:text-[#E2E8F0]'
                      }`}
                    >
                      <span className="shrink-0">{item.icon}</span>
                      <div className="min-w-0">
                        <p className="text-sm font-medium">{item.label}</p>
                        {item.sub && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {item.sub}
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* 2. Selecionar Formato */}
              <div className="md:col-span-7 space-y-4">
                <h3 className="text-base font-medium text-[#003865] dark:text-[#E2E8F0]">
                  2. Selecionar Formato:
                </h3>

                <div className="border border-[#CBD5E1] dark:border-[#334155] rounded overflow-hidden bg-white dark:bg-[#161F30]">
                  <div className="px-3.5 py-2 text-xs font-semibold text-[#003865] dark:text-[#94A3B8] bg-[#F8FAFC] dark:bg-[#0D131D] border-b border-[#E0E4EC] dark:border-[#233046]">
                    Tipos de Arquivos
                  </div>
                  <div className="divide-y divide-[#E0E4EC] dark:divide-[#233046]">
                    {(exportScope === 'section'
                      ? [
                          {
                            id: 'one' as const,
                            label: 'Seção do OneNote (*.one)',
                            badge: (
                              <span className="w-6 h-6 rounded bg-[#7719AA] text-white text-[11px] font-bold inline-flex items-center justify-center">
                                N
                              </span>
                            ),
                          },
                          {
                            id: 'onepkg' as const,
                            label: 'Pacote de Arquivo Único do OneNote (*.onepkg)',
                            badge: (
                              <span className="w-6 h-6 rounded bg-[#5C1383] text-white text-[11px] font-bold inline-flex items-center justify-center">
                                PKG
                              </span>
                            ),
                          },
                          {
                            id: 'mht' as const,
                            label: 'Página da Web de Arquivo Único (*.mht)',
                            badge: (
                              <Globe className="w-5 h-5 text-[#0F62FE] dark:text-[#38BDF8]" />
                            ),
                          },
                          {
                            id: 'pdf' as const,
                            label: 'PDF (*.pdf)',
                            badge: (
                              <span className="w-7 h-6 rounded bg-rose-600 text-white text-[11px] font-bold inline-flex items-center justify-center">
                                PDF
                              </span>
                            ),
                          },
                          {
                            id: 'xps' as const,
                            label: 'Documento XPS (*.xps)',
                            badge: (
                              <span className="w-7 h-6 rounded bg-sky-700 text-white text-[11px] font-bold inline-flex items-center justify-center">
                                XPS
                              </span>
                            ),
                          },
                          {
                            id: 'docx' as const,
                            label: 'Documento XML do Microsoft Word (*.docx)',
                            badge: (
                              <span className="w-6 h-6 rounded bg-[#185ABD] text-white text-[11px] font-bold inline-flex items-center justify-center">
                                W
                              </span>
                            ),
                          },
                        ]
                      : [
                          ...(exportScope === 'notebook'
                            ? [
                                {
                                  id: 'onepkg' as const,
                                  label: 'Pacote de Arquivo Único do OneNote (*.onepkg)',
                                  badge: (
                                    <span className="w-6 h-6 rounded bg-[#5C1383] text-white text-[11px] font-bold inline-flex items-center justify-center">
                                      PKG
                                    </span>
                                  ),
                                },
                              ]
                            : []),
                          {
                            id: 'basisnote' as const,
                            label: 'BasisNote — Backup (.json)',
                            badge: (
                              <span className="w-6 h-6 rounded bg-[#003865] dark:bg-[#0F62FE] text-white text-[11px] font-bold inline-flex items-center justify-center">
                                B
                              </span>
                            ),
                          },
                          {
                            id: 'docx' as const,
                            label: 'Documento XML do Microsoft Word (*.docx)',
                            badge: (
                              <span className="w-6 h-6 rounded bg-[#185ABD] text-white text-[11px] font-bold inline-flex items-center justify-center">
                                W
                              </span>
                            ),
                          },
                          {
                            id: 'pdf' as const,
                            label: 'PDF (*.pdf)',
                            badge: (
                              <span className="w-7 h-6 rounded bg-rose-600 text-white text-[11px] font-bold inline-flex items-center justify-center">
                                PDF
                              </span>
                            ),
                          },
                          {
                            id: 'xps' as const,
                            label: 'Documento XPS (*.xps)',
                            badge: (
                              <span className="w-7 h-6 rounded bg-sky-700 text-white text-[11px] font-bold inline-flex items-center justify-center">
                                XPS
                              </span>
                            ),
                          },
                          {
                            id: 'mht' as const,
                            label: 'Página da Web de Arquivo Único (*.mht)',
                            badge: (
                              <Globe className="w-5 h-5 text-[#0F62FE] dark:text-[#38BDF8]" />
                            ),
                          },
                          {
                            id: 'html' as const,
                            label: 'Página da Web HTML (*.html)',
                            badge: (
                              <FileCode2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                            ),
                          },
                        ]
                    ).map((fmt) => {
                      const isSel = exportFormat === fmt.id;
                      return (
                        <button
                          key={fmt.id}
                          type="button"
                          data-list-row-btn="true"
                          onClick={() => setExportFormat(fmt.id)}
                          className={`w-full text-left px-3.5 py-2.5 flex items-center gap-3 text-xs sm:text-sm transition-colors !opacity-100 cursor-pointer ${
                            isSel
                              ? 'bg-[#EFF5FF] dark:bg-[#17263E] text-[#003865] dark:text-white font-semibold'
                              : 'hover:bg-[#F8FAFC] dark:hover:bg-[#1E2E4A] text-[#1E293B] dark:text-[#E2E8F0]'
                          }`}
                        >
                          <span className="w-6 h-6 inline-flex items-center justify-center shrink-0">
                            {fmt.badge}
                          </span>
                          <span>{fmt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <button
                    type="button"
                    data-list-row-btn="true"
                    disabled={!exportContext || isExporting}
                    onClick={() => void handleRunExport()}
                    className="w-28 h-24 rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#161F30] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] hover:border-[#0F62FE] flex flex-col items-center justify-center gap-1.5 text-[#003865] dark:text-[#E2E8F0] transition-colors disabled:opacity-40 !opacity-100 cursor-pointer"
                  >
                    {isExporting ? (
                      <Loader2 className="w-6 h-6 animate-spin text-[#0F62FE]" />
                    ) : (
                      <FileOutput className="w-6 h-6 text-[#0F62FE] dark:text-[#7CC4FF]" />
                    )}
                    <span className="text-xs font-semibold">
                      {isExporting ? 'Gerando...' : 'Exportar'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 8. ENVIAR */}
        {section === 'send' && (
          <div className="max-w-2xl space-y-5">
            <h2 className="text-xl font-bold text-[#003865] dark:text-[#7CC4FF]">Enviar</h2>

            <div className="space-y-4">
              {/* 1. Enviar página */}
              <div className="flex items-start gap-5">
                <button
                  type="button"
                  data-list-row-btn="true"
                  disabled={!exportContext || sendingAction !== null}
                  onClick={() => void handleSendEmailAction('inline')}
                  className="w-28 h-24 shrink-0 rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#161F30] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] hover:border-[#0F62FE] flex flex-col items-center justify-center gap-1.5 px-2 text-center disabled:opacity-40 !opacity-100 cursor-pointer"
                >
                  {sendingAction === 'inline' ? (
                    <Loader2 className="w-6 h-6 animate-spin text-[#0F62FE]" />
                  ) : (
                    <Mail className="w-6 h-6 text-[#003865] dark:text-[#7CC4FF]" />
                  )}
                  <span className="text-xs font-semibold text-[#003865] dark:text-[#E2E8F0]">
                    Enviar página
                  </span>
                </button>
                <div className="pt-2">
                  <p className="text-base font-medium text-[#003865] dark:text-white">
                    Enviar página
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Inserir cópia do conteúdo da página em um email
                  </p>
                </div>
              </div>

              {/* 2. Enviar como Anexo */}
              <div className="flex items-start gap-5">
                <button
                  type="button"
                  data-list-row-btn="true"
                  disabled={!exportContext || sendingAction !== null}
                  onClick={() => void handleSendEmailAction('attachment')}
                  className="w-28 h-24 shrink-0 rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#161F30] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] hover:border-[#0F62FE] flex flex-col items-center justify-center gap-1.5 px-2 text-center disabled:opacity-40 !opacity-100 cursor-pointer"
                >
                  <div className="relative">
                    <Mail className="w-6 h-6 text-[#003865] dark:text-[#7CC4FF]" />
                    <Paperclip className="w-3.5 h-3.5 text-[#0F62FE] dark:text-[#38BDF8] absolute -top-1 -right-1.5" />
                  </div>
                  <span className="text-[11px] leading-tight font-semibold text-[#003865] dark:text-[#E2E8F0]">
                    Enviar como Anexo
                  </span>
                </button>
                <div className="pt-2">
                  <p className="text-base font-medium text-[#003865] dark:text-white">
                    Enviar como Anexo
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Adicionar cópia do conteúdo da página a um email como anexo. Os destinatários
                    podem abrir o anexo no BasisNote ou visualizá-lo em um navegador
                  </p>
                </div>
              </div>

              {/* 3. Enviar como PDF */}
              <div className="flex items-start gap-5">
                <button
                  type="button"
                  data-list-row-btn="true"
                  disabled={!exportContext || sendingAction !== null}
                  onClick={() => void handleSendEmailAction('pdf')}
                  className="w-28 h-24 shrink-0 rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#161F30] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] hover:border-[#0F62FE] flex flex-col items-center justify-center gap-1.5 px-2 text-center disabled:opacity-40 !opacity-100 cursor-pointer"
                >
                  {sendingAction === 'pdf' ? (
                    <Loader2 className="w-6 h-6 animate-spin text-[#0F62FE]" />
                  ) : (
                    <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[11px] font-bold">
                      PDF
                    </span>
                  )}
                  <span className="text-[11px] leading-tight font-semibold text-[#003865] dark:text-[#E2E8F0]">
                    Enviar como PDF
                  </span>
                </button>
                <div className="pt-2">
                  <p className="text-base font-medium text-[#003865] dark:text-white">
                    Enviar como PDF
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Adicionar uma cópia da página a um email como anexo em PDF. Preserva layout,
                    formatação, fontes e imagens; o conteúdo não pode ser alterado com facilidade.
                  </p>
                </div>
              </div>

              {/* 4. Enviar para o Word */}
              <div className="flex items-start gap-5">
                <button
                  type="button"
                  data-list-row-btn="true"
                  disabled={!exportContext || sendingAction !== null}
                  onClick={() => void handleSendEmailAction('word')}
                  className="w-28 h-24 shrink-0 rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#161F30] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] hover:border-[#0F62FE] flex flex-col items-center justify-center gap-1.5 px-2 text-center disabled:opacity-40 !opacity-100 cursor-pointer"
                >
                  {sendingAction === 'word' ? (
                    <Loader2 className="w-6 h-6 animate-spin text-[#0F62FE]" />
                  ) : (
                    <span className="w-7 h-7 rounded bg-[#185ABD] text-white text-xs font-bold inline-flex items-center justify-center">
                      W
                    </span>
                  )}
                  <span className="text-[11px] leading-tight font-semibold text-[#003865] dark:text-[#E2E8F0]">
                    Enviar para o Word
                  </span>
                </button>
                <div className="pt-2">
                  <p className="text-base font-medium text-[#003865] dark:text-white">
                    Enviar para o Word
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Inserir cópia do conteúdo da página em um novo documento do Word (.docx)
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
        </div>
      </div>

      {/* Print Preview Modal */}
      {isPrintPreviewOpen && exportContext && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="print-preview-title"
          className="fixed inset-0 z-[60] bg-slate-950/60 flex items-center justify-center p-3 sm:p-6"
        >
          <div className="bg-white dark:bg-[#111927] border border-[#CBD5E1] dark:border-[#233046] rounded-lg shadow-2xl w-full max-w-5xl h-[90vh] flex flex-col overflow-hidden">
            {/* Toolbar */}
            <div className="px-4 py-3 border-b border-[#E0E4EC] dark:border-[#233046] bg-[#F8FAFC] dark:bg-[#161F30] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Printer className="w-4 h-4 text-[#0F62FE]" />
                <h3
                  id="print-preview-title"
                  className="text-sm font-bold text-[#003865] dark:text-[#7CC4FF]"
                >
                  Visualização de Impressão ({previewPages.length}{' '}
                  {previewPages.length === 1 ? 'página' : 'páginas'})
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Zoom da visualização"
                  value={previewZoom}
                  onChange={(e) => setPreviewZoom(Number(e.target.value))}
                  className="h-8 rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0D131D] px-2 text-xs text-[#1E293B] dark:text-[#F1F5F9]"
                >
                  <option value={75}>Zoom 75%</option>
                  <option value={100}>Zoom 100%</option>
                  <option value={115}>Zoom 115%</option>
                </select>
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => void handleDownloadPreviewPdf()}
                  className="inline-flex items-center gap-1.5 px-3 h-8 rounded text-xs font-semibold border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#111927] text-[#003865] dark:text-[#E2E8F0] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A]"
                >
                  <Download className="w-3.5 h-3.5 text-[#0F62FE]" />
                  <span>Baixar PDF</span>
                </button>
                <button
                  type="button"
                  onClick={handleRunPrint}
                  className="inline-flex items-center gap-1.5 px-3.5 h-8 rounded text-xs font-semibold text-white bg-[#0F62FE] hover:bg-[#0043CE]"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimir Agora</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsPrintPreviewOpen(false)}
                  aria-label="Fechar visualização"
                  className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Simulated Paper Viewport (always crisp white paper sheet inside framed desk) */}
            <div className="flex-1 overflow-auto bg-slate-200 dark:bg-[#090E17] p-4 sm:p-8">
              <div
                className="mx-auto space-y-6 transition-transform origin-top"
                style={{
                  maxWidth: printOrientation === 'landscape' ? '1040px' : '780px',
                  transform: `scale(${previewZoom / 100})`,
                }}
              >
                {previewPages.map(({ sectionName, page }) => {
                  const ts = formatPtBrPageTimestamp(page.createdAt);
                  return (
                    <article
                      key={page.id}
                      className="bg-white text-[#1E293B] shadow-lg border border-slate-300 rounded-xs p-8 sm:p-10 space-y-4"
                    >
                      <div className="border-b border-slate-200 pb-2">
                        <p className="text-[11px] font-bold uppercase tracking-wide text-[#003865]">
                          {exportContext.notebook.title} · {sectionName}
                        </p>
                        <h4 className="text-2xl font-bold text-[#003865] mt-1">
                          {page.title || 'Página sem título'}
                        </h4>
                        {ts.dateLabel && (
                          <p className="text-xs text-slate-500 mt-1">
                            {ts.dateLabel} · {ts.timeLabel}
                          </p>
                        )}
                      </div>

                      <div
                        className="nb-editor text-sm text-[#1E293B] leading-relaxed"
                        dangerouslySetInnerHTML={{
                          __html:
                            sanitizeRichNoteHtml(getCombinedPageHtml(page)) ||
                            '<p style="color:#64748b;"><em>Página em branco</em></p>',
                        }}
                      />

                      {page.checklist.length > 0 && (
                        <div className="mt-4 pt-3 border-t border-slate-200 space-y-1.5">
                          <p className="text-xs font-bold uppercase text-[#003865]">
                            Checklist da Página
                          </p>
                          <ul className="space-y-1 text-xs">
                            {page.checklist.map((c) => (
                              <li
                                key={c.id}
                                className={c.done ? 'line-through text-slate-400' : 'text-slate-700'}
                              >
                                {c.done ? '☑' : '☐'} {c.text} ({c.priority})
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
