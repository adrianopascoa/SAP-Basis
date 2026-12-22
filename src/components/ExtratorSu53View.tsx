import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Clock, FileSearch, SlidersHorizontal } from 'lucide-react';
import { ResultWorkspace, type Su53ToBrmPayload } from './extratorSu53/ResultWorkspace';
import type { SavedExtractionSession } from './extratorSu53/SessionHistoryModal';
import { UploadQueueSection } from './extratorSu53/UploadQueueSection';
import { ConfirmActionModal } from './ConfirmActionModal';
import {
  BatchExtractionResult,
  BatchProgressState,
  ExtractedField,
  ExtractedObject,
  LoadedFile,
  OutputViewMode,
} from '../types/su53';
import { copyTextToClipboard } from '../utils/clipboard';
import { loadCriticalItems, saveCriticalItems } from '../utils/criticalRules';
import {
  clearActiveWorkspaceAsync,
  loadActiveWorkspaceAsync,
  loadSavedSessionsAsync,
  MAX_SAVED_SESSIONS,
  saveActiveWorkspaceAsync,
  saveSavedSessionsAsync,
} from '../utils/su53SessionStorage';
import {
  buildCriticalSet,
  createSafeUserValuesMap,
  extractSU53FromBatch,
  filterExtractedObjects,
  isSafeObjectKey,
  parsePlainSU53OutputToObjects,
  projectObjectsForUser,
  reapplyCriticalRules,
  UNIDENTIFIED_USER,
} from '../utils/su53Parser';

const CriticalRulesModal = lazy(() =>
  import('./extratorSu53/CriticalRulesModal').then((m) => ({
    default: m.CriticalRulesModal,
  }))
);

const SessionHistoryModal = lazy(() =>
  import('./extratorSu53/SessionHistoryModal').then((m) => ({
    default: m.SessionHistoryModal,
  }))
);

const Su53GuideModal = lazy(() =>
  import('./extratorSu53/Su53GuideModal').then((m) => ({
    default: m.Su53GuideModal,
  }))
);

const VALID_HTML_EXTS = ['.html', '.htm'];
const VALID_IMAGE_EXTS = ['.png', '.jpg', '.jpeg', '.webp', '.bmp', '.gif'];
const VALID_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/bmp',
  'image/gif',
]);
const VALID_PDF_EXTS = ['.pdf'];
const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024;
const MAX_BATCH_FILES = 100;
const MAX_TOTAL_QUEUE_BYTES = 150 * 1024 * 1024;
const MAX_UNDO_STEPS = 25;

interface ExtratorSu53ViewProps {
  isActive?: boolean;
  onNotify: (type: 'success' | 'warning' | 'error' | 'info', title: string, description?: string) => void;
  onCloseToHub: () => void;
  onSendToBrm?: (payload: Su53ToBrmPayload) => void;
}

interface ResultHistoryState {
  current: BatchExtractionResult | null;
  past: BatchExtractionResult[];
}

function sanitizeDownloadFilenamePart(raw: string): string {
  return raw
    .replace(/\.[^/.]+$/, '')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\.{2,}/g, '_')
    .trim()
    .slice(0, 80);
}

function detectFileKind(file: File): 'html' | 'image' | 'pdf' | null {
  const lowerName = file.name.toLowerCase();
  const normalizedType = file.type.toLowerCase();

  if (VALID_HTML_EXTS.some((ext) => lowerName.endsWith(ext)) || normalizedType === 'text/html') {
    return 'html';
  }
  if (
    normalizedType === 'application/pdf' ||
    VALID_PDF_EXTS.some((ext) => lowerName.endsWith(ext))
  ) {
    return 'pdf';
  }
  if (
    VALID_IMAGE_MIME_TYPES.has(normalizedType) ||
    (!normalizedType && VALID_IMAGE_EXTS.some((ext) => lowerName.endsWith(ext)))
  ) {
    return 'image';
  }
  return null;
}

function inferImageMimeType(file: File): string {
  const normalizedType = file.type.toLowerCase();
  if (VALID_IMAGE_MIME_TYPES.has(normalizedType)) {
    return normalizedType === 'image/jpg' ? 'image/jpeg' : normalizedType;
  }
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.bmp')) return 'image/bmp';
  return 'image/jpeg';
}

function decodeHtmlArrayBuffer(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder('utf-8').decode(bytes.subarray(3));
  }
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  }

  const headProbe = new TextDecoder('iso-8859-1').decode(bytes.subarray(0, 4096));
  const metaMatch = headProbe.match(/<meta[^>]+charset\s*=\s*["']?\s*([a-zA-Z0-9._-]+)\s*["']?/i);
  const declaredCharset = metaMatch?.[1]?.trim().toLowerCase();
  if (declaredCharset && declaredCharset !== 'utf-8' && declaredCharset !== 'utf8') {
    try {
      return new TextDecoder(declaredCharset).decode(bytes);
    } catch {
      // Fallback para UTF-8 estrito / ISO-8859-1
    }
  }

  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('iso-8859-1').decode(bytes);
  }
}

export const ExtratorSu53View: React.FC<ExtratorSu53ViewProps> = ({
  isActive = true,
  onNotify,
  onSendToBrm,
}) => {
  const [loadedFiles, setLoadedFiles] = useState<LoadedFile[]>([]);
  const [restoredFileNames, setRestoredFileNames] = useState<string[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [extractionProgress, setExtractionProgress] = useState<BatchProgressState | null>(null);
  const [resultState, setResultState] = useState<ResultHistoryState>({
    current: null,
    past: [],
  });
  const extractionResult = resultState.current;
  const hasManualEdits = resultState.past.length > 0;
  const [selectedUser, setSelectedUser] = useState<string>('ALL');
  const [selectedObjects, setSelectedObjects] = useState<string[]>([]);
  const [filterQuery, setFilterQuery] = useState('');
  const [onlyCritical, setOnlyCritical] = useState(false);
  const [viewMode, setViewMode] = useState<OutputViewMode>('console');
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isCriticalRulesOpen, setIsCriticalRulesOpen] = useState(false);
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);
  const [criticalItems, setCriticalItems] = useState<string[]>(() => loadCriticalItems());
  const [sessions, setSessions] = useState<SavedExtractionSession[]>([]);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const resultsAnchorRef = useRef<HTMLDivElement>(null);
  const extractionAbortRef = useRef<AbortController | null>(null);
  const loadedFilesRef = useRef<LoadedFile[]>([]);
  loadedFilesRef.current = loadedFiles;
  const criticalItemsRef = useRef<string[]>(criticalItems);
  criticalItemsRef.current = criticalItems;
  const hasLocalResultMutationRef = useRef(false);

  useEffect(() => {
    let active = true;
    void loadSavedSessionsAsync().then((loaded) => {
      if (active && loaded.length > 0) {
        setSessions((prev) => (prev.length > 0 ? prev : loaded));
      }
    });
    void loadActiveWorkspaceAsync().then((workspace) => {
      if (!active || !workspace || hasLocalResultMutationRef.current) return;
      setResultState({
        current: reapplyCriticalRules(workspace.result, criticalItemsRef.current),
        past: [],
      });
      setRestoredFileNames(workspace.fileNames);
      setSelectedUser(workspace.selectedUser);
      setSelectedObjects(workspace.selectedObjects);
      setFilterQuery(workspace.filterQuery);
      setOnlyCritical(workspace.onlyCritical);
      setViewMode(workspace.viewMode);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!extractionResult) return;
    const fileNames =
      restoredFileNames.length > 0
        ? restoredFileNames
        : loadedFiles.map((f) => f.name);
    void saveActiveWorkspaceAsync({
      result: extractionResult,
      fileNames,
      selectedUser,
      selectedObjects,
      filterQuery,
      onlyCritical,
      viewMode,
      updatedAt: new Date().toISOString(),
    });
  }, [
    extractionResult,
    filterQuery,
    loadedFiles,
    onlyCritical,
    restoredFileNames,
    selectedObjects,
    selectedUser,
    viewMode,
  ]);

  useEffect(() => {
    return () => {
      extractionAbortRef.current?.abort();
      for (const f of loadedFilesRef.current) {
        if (f.previewUrl?.startsWith('blob:')) {
          URL.revokeObjectURL(f.previewUrl);
        }
      }
    };
  }, []);

  const persistSessions = useCallback((next: SavedExtractionSession[]) => {
    const capped = next.slice(0, MAX_SAVED_SESSIONS);
    setSessions(capped);
    void saveSavedSessionsAsync(capped);
  }, []);

  const showToast = useCallback(
    (message: string, type: 'success' | 'error' = 'success') => {
      onNotify(type, message);
    },
    [onNotify]
  );

  const upsertQueueFile = useCallback((entry: LoadedFile) => {
    const existing = loadedFilesRef.current.find(
      (f) => f.name === entry.name && f.size === entry.size && f.kind === entry.kind
    );
    if (existing?.previewUrl?.startsWith('blob:') && existing.previewUrl !== entry.previewUrl) {
      URL.revokeObjectURL(existing.previewUrl);
    }
    setLoadedFiles((prev) => {
      const existsIdx = prev.findIndex(
        (f) => f.name === entry.name && f.size === entry.size && f.kind === entry.kind
      );
      if (existsIdx !== -1) {
        const updated = [...prev];
        updated[existsIdx] = entry;
        return updated;
      }
      return [...prev, entry];
    });
  }, []);

  const handleAddFiles = useCallback(
    (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      let validCount = 0;
      let invalidCount = 0;
      let oversizedCount = 0;
      let quotaExceededCount = 0;

      let runningCount = loadedFiles.length;
      let runningBytes = loadedFiles.reduce((acc, f) => acc + f.size, 0);

      files.forEach((file) => {
        const kind = detectFileKind(file);
        if (!kind) {
          invalidCount++;
          return;
        }
        if (file.size > MAX_FILE_SIZE_BYTES) {
          oversizedCount++;
          return;
        }
        if (
          runningCount + 1 > MAX_BATCH_FILES ||
          runningBytes + file.size > MAX_TOTAL_QUEUE_BYTES
        ) {
          quotaExceededCount++;
          return;
        }

        runningCount++;
        runningBytes += file.size;
        validCount++;

        if (kind === 'html') {
          const reader = new FileReader();
          reader.onload = (e) => {
            const buffer = e.target?.result instanceof ArrayBuffer ? e.target.result : null;
            const content = buffer ? decodeHtmlArrayBuffer(buffer) : '';
            upsertQueueFile({
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
              name: file.name,
              size: file.size,
              kind: 'html',
              content,
            });
          };
          reader.onerror = () => {
            showToast(`Erro ao ler o arquivo "${file.name}".`, 'error');
          };
          reader.readAsArrayBuffer(file);
        } else if (kind === 'pdf') {
          void import('../utils/su53PdfExtractor');
          void import('../utils/su53ImageOcr').then((m) => m.warmUpOcrWorker());
          const reader = new FileReader();
          reader.onload = (e) => {
            const pdfData =
              e.target?.result instanceof ArrayBuffer ? e.target.result : undefined;
            if (!pdfData) {
              showToast(`Erro ao ler o PDF "${file.name}".`, 'error');
              return;
            }
            upsertQueueFile({
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
              name: file.name,
              size: file.size,
              kind: 'pdf',
              pdfData,
            });
          };
          reader.onerror = () => {
            showToast(`Erro ao ler o PDF "${file.name}".`, 'error');
          };
          reader.readAsArrayBuffer(file);
        } else {
          void import('../utils/su53ImageOcr').then((m) => m.warmUpOcrWorker());
          const objectUrl = URL.createObjectURL(file);
          upsertQueueFile({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
            name: file.name,
            size: file.size,
            kind: 'image',
            mimeType: inferImageMimeType(file),
            previewUrl: objectUrl,
            sourceFile: file,
          });
        }
      });

      if (quotaExceededCount > 0 && validCount === 0) {
        showToast(
          `Limite da fila atingido (máximo de ${MAX_BATCH_FILES} arquivos ou 150 MB no lote).`,
          'error'
        );
      } else if (oversizedCount > 0 && validCount === 0 && invalidCount === 0) {
        showToast('Arquivo excede o limite de 25 MB por item para processamento local.', 'error');
      } else if (invalidCount > 0 && validCount === 0) {
        showToast(
          'Por favor, selecione arquivos HTML (.HTML/.HTM), PDF (.PDF) ou imagens (.PNG, .JPG, .WEBP).',
          'error'
        );
      } else if (invalidCount > 0 || oversizedCount > 0 || quotaExceededCount > 0) {
        showToast(
          `${validCount} arquivo(s) adicionado(s). ${
            invalidCount + oversizedCount + quotaExceededCount
          } arquivo(s) ignorado(s) por formato inválido ou limite de tamanho/lote.`
        );
      } else if (validCount > 0) {
        showToast(`${validCount} arquivo(s) adicionado(s) à fila.`);
      }
    },
    [loadedFiles, showToast, upsertQueueFile]
  );

  // Permite colar capturas de tela (Ctrl+V) diretamente enquanto a tela estiver aberta
  useEffect(() => {
    if (!isActive) return;
    const handlePaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      const items = e.clipboardData?.items;
      if (!items) return;

      const pastedImages: File[] = [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            const ext = item.type.split('/')[1] || 'png';
            const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
            const namedFile = new File([blob], `print_su53_${timestamp}.${ext}`, {
              type: item.type,
            });
            pastedImages.push(namedFile);
          }
        }
      }

      if (pastedImages.length > 0) {
        e.preventDefault();
        handleAddFiles(pastedImages);
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [handleAddFiles, isActive]);

  const handleRemoveFile = useCallback((id: string) => {
    const target = loadedFilesRef.current.find((f) => f.id === id);
    if (target?.previewUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(target.previewUrl);
    }
    setLoadedFiles((prev) => prev.filter((f) => f.id !== id));
  }, []);

  const handleClearAll = useCallback(() => {
    hasLocalResultMutationRef.current = true;
    extractionAbortRef.current?.abort();
    for (const f of loadedFilesRef.current) {
      if (f.previewUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(f.previewUrl);
      }
    }
    setLoadedFiles([]);
    setRestoredFileNames([]);
    setResultState({ current: null, past: [] });
    setSelectedUser('ALL');
    setSelectedObjects([]);
    setFilterQuery('');
    setOnlyCritical(false);
    void clearActiveWorkspaceAsync();
  }, []);

  const handleCancelExtraction = useCallback(() => {
    extractionAbortRef.current?.abort();
  }, []);

  const runExtractionOnFiles = useCallback(
    async (filesToProcess: LoadedFile[]) => {
      if (filesToProcess.length === 0) {
        showToast('Por favor, carregue pelo menos um arquivo HTML, PDF ou imagem.', 'error');
        return;
      }

      const controller = new AbortController();
      extractionAbortRef.current = controller;
      setIsProcessing(true);
      setExtractionProgress({
        currentFileIndex: 1,
        totalFiles: filesToProcess.length,
        completedUnits: 0,
        totalUnits: filesToProcess.length,
        currentFileName: filesToProcess[0]?.name || '',
        stageLabel: 'Iniciando extração local...',
      });

      try {
        const result = await extractSU53FromBatch(filesToProcess, criticalItems, {
          signal: controller.signal,
          onProgress: (progress) => {
            if (!controller.signal.aborted) {
              setExtractionProgress(progress);
            }
          },
        });

        hasLocalResultMutationRef.current = true;
        const processedNames = filesToProcess.map((f) => f.name);
        setRestoredFileNames(processedNames);
        setResultState({ current: result, past: [] });
        setSelectedUser('ALL');
        setSelectedObjects([]);
        setFilterQuery('');
        setOnlyCritical(false);

        const newSession: SavedExtractionSession = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          createdAt: new Date().toISOString(),
          fileNames: processedNames,
          result,
        };
        persistSessions([newSession, ...sessions].slice(0, MAX_SAVED_SESSIONS));

        const msgLote =
          filesToProcess.length > 1 ? ` a partir de ${filesToProcess.length} arquivos` : '';
        showToast(`${result.metadata.objectCount} objeto(s) consolidado(s)${msgLote}.`);
      } catch (err) {
        const isAbort =
          controller.signal.aborted ||
          (err instanceof Error && err.name === 'AbortError') ||
          (typeof DOMException !== 'undefined' &&
            err instanceof DOMException &&
            err.name === 'AbortError');
        if (isAbort) {
          showToast('Extração em lote cancelada.');
        } else {
          const message =
            err instanceof Error ? err.message : 'Erro ao processar os arquivos selecionados.';
          showToast(message, 'error');
        }
      } finally {
        if (extractionAbortRef.current === controller) {
          extractionAbortRef.current = null;
        }
        setIsProcessing(false);
        setExtractionProgress(null);
      }
    },
    [criticalItems, persistSessions, sessions, showToast]
  );

  const handleExecute = useCallback(() => {
    void runExtractionOnFiles(loadedFiles);
  }, [loadedFiles, runExtractionOnFiles]);

  const handleUpdateCriticalItems = useCallback((nextItems: string[]) => {
    const saved = saveCriticalItems(nextItems);
    setCriticalItems(saved);
    setResultState((prev) =>
      prev.current ? { ...prev, current: reapplyCriticalRules(prev.current, saved) } : prev
    );
  }, []);

  const handleUpdateObjectName = useCallback(
    (oldName: string, newName: string) => {
      const cleanedNew = newName.trim().toUpperCase();
      if (!cleanedNew || cleanedNew === oldName) return;

      setResultState((prev) => {
        if (!prev.current) return prev;
        const sourceObj = prev.current.objects.find((o) => o.name === oldName);
        if (!sourceObj) return prev;

        const targetObj = prev.current.objects.find((o) => o.name === cleanedNew);
        let nextObjects: ExtractedObject[];

        if (targetObj) {
          const mergedFieldsMap = new Map<string, ExtractedField>();
          targetObj.fields.forEach((f) =>
            mergedFieldsMap.set(f.name, {
              ...f,
              values: [...f.values],
              valuesByUser: f.valuesByUser ? createSafeUserValuesMap(f.valuesByUser) : undefined,
            })
          );
          sourceObj.fields.forEach((f) => {
            const existing = mergedFieldsMap.get(f.name);
            if (!existing) {
              mergedFieldsMap.set(f.name, {
                ...f,
                values: [...f.values],
                valuesByUser: f.valuesByUser
                  ? createSafeUserValuesMap(f.valuesByUser)
                  : undefined,
              });
            } else {
              existing.values = Array.from(new Set([...existing.values, ...f.values]));
              if (existing.valuesByUser || f.valuesByUser) {
                const combinedByUser = createSafeUserValuesMap(existing.valuesByUser);
                if (f.valuesByUser) {
                  for (const [u, vals] of Object.entries(f.valuesByUser)) {
                    if (!isSafeObjectKey(u)) continue;
                    combinedByUser[u] = Array.from(
                      new Set([...(combinedByUser[u] || []), ...vals])
                    );
                  }
                }
                existing.valuesByUser = combinedByUser;
              }
            }
          });
          const mergedUsers = Array.from(
            new Set([...(targetObj.users || []), ...(sourceObj.users || [])])
          );
          nextObjects = prev.current.objects
            .filter((o) => o.name !== oldName)
            .map((o) =>
              o.name === cleanedNew
                ? {
                    ...o,
                    users: mergedUsers,
                    fields: Array.from(mergedFieldsMap.values()),
                  }
                : o
            );
        } else {
          nextObjects = prev.current.objects.map((o) =>
            o.name === oldName ? { ...o, name: cleanedNew } : o
          );
        }

        const nextResult = reapplyCriticalRules(
          { ...prev.current, objects: nextObjects },
          criticalItems
        );
        return {
          current: nextResult,
          past: [...prev.past.slice(-(MAX_UNDO_STEPS - 1)), prev.current],
        };
      });

      setSelectedObjects((prev) =>
        prev.includes(oldName)
          ? Array.from(new Set(prev.map((name) => (name === oldName ? cleanedNew : name))))
          : prev
      );
      showToast(`Objeto atualizado para ${cleanedNew}.`);
    },
    [criticalItems, showToast]
  );

  const handleUpdateObjectUsers = useCallback(
    (objectName: string, newUsers: string[]) => {
      const cleanedUsers = Array.from(
        new Set(
          newUsers
            .map((u) => {
              const trimmed = u.trim();
              if (!trimmed) return '';
              return trimmed.toLowerCase() === UNIDENTIFIED_USER.toLowerCase()
                ? UNIDENTIFIED_USER
                : trimmed.toUpperCase();
            })
            .filter(Boolean)
        )
      );
      if (cleanedUsers.length === 0) return;

      setResultState((prev) => {
        if (!prev.current) return prev;
        if (!prev.current.objects.some((obj) => obj.name === objectName)) return prev;
        const nextObjects = prev.current.objects.map((obj) => {
          if (obj.name !== objectName) return obj;
          const updatedFields = obj.fields.map((f) => {
            const nextByUser = createSafeUserValuesMap();
            cleanedUsers.forEach((u) => {
              if (!isSafeObjectKey(u)) return;
              nextByUser[u] =
                f.valuesByUser &&
                Object.prototype.hasOwnProperty.call(f.valuesByUser, u) &&
                Array.isArray(f.valuesByUser[u])
                  ? f.valuesByUser[u]
                  : [...f.values];
            });
            return {
              ...f,
              valuesByUser: nextByUser,
            };
          });
          return {
            ...obj,
            users: cleanedUsers,
            fields: updatedFields,
          };
        });
        const nextResult = reapplyCriticalRules(
          { ...prev.current, objects: nextObjects },
          criticalItems
        );
        return {
          current: nextResult,
          past: [...prev.past.slice(-(MAX_UNDO_STEPS - 1)), prev.current],
        };
      });
      showToast(`Usuário(s) de ${objectName} atualizado(s).`);
    },
    [criticalItems, showToast]
  );

  const handleUpdateFieldName = useCallback(
    (objectName: string, oldFieldName: string, newFieldName: string) => {
      const cleanedNew = newFieldName.trim().toUpperCase();
      if (!cleanedNew || cleanedNew === oldFieldName) return;

      setResultState((prev) => {
        if (!prev.current) return prev;
        const targetObject = prev.current.objects.find((o) => o.name === objectName);
        if (!targetObject || !targetObject.fields.some((f) => f.name === oldFieldName)) {
          return prev;
        }
        const nextObjects = prev.current.objects.map((obj) => {
          if (obj.name !== objectName) return obj;
          const sourceField = obj.fields.find((f) => f.name === oldFieldName);
          if (!sourceField) return obj;
          const targetField = obj.fields.find((f) => f.name === cleanedNew);
          if (targetField) {
            const mergedFields = obj.fields
              .filter((f) => f.name !== oldFieldName)
              .map((f) =>
                f.name === cleanedNew
                  ? {
                      ...f,
                      values: Array.from(new Set([...f.values, ...sourceField.values])),
                    }
                  : f
              );
            return { ...obj, fields: mergedFields };
          }
          return {
            ...obj,
            fields: obj.fields.map((f) =>
              f.name === oldFieldName ? { ...f, name: cleanedNew } : f
            ),
          };
        });
        const nextResult = reapplyCriticalRules(
          { ...prev.current, objects: nextObjects },
          criticalItems
        );
        return {
          current: nextResult,
          past: [...prev.past.slice(-(MAX_UNDO_STEPS - 1)), prev.current],
        };
      });
      showToast(`Campo atualizado para ${cleanedNew}.`);
    },
    [criticalItems, showToast]
  );

  const handleUpdateFieldValues = useCallback(
    (objectName: string, fieldName: string, newValues: string[]) => {
      setResultState((prev) => {
        if (!prev.current) return prev;
        const targetObject = prev.current.objects.find((o) => o.name === objectName);
        if (!targetObject || !targetObject.fields.some((f) => f.name === fieldName)) {
          return prev;
        }
        const nextObjects = prev.current.objects.map((obj) => {
          if (obj.name !== objectName) return obj;
          return {
            ...obj,
            fields: obj.fields.map((f) => {
              if (f.name !== fieldName) return f;
              if (selectedUser !== 'ALL' && f.valuesByUser && isSafeObjectKey(selectedUser)) {
                const nextByUser = createSafeUserValuesMap(f.valuesByUser);
                nextByUser[selectedUser] = newValues;
                const unionValues = Array.from(new Set(Object.values(nextByUser).flat()));
                return {
                  ...f,
                  values: unionValues,
                  valuesByUser: nextByUser,
                };
              }
              let nextByUser: Record<string, string[]> | undefined;
              if (f.valuesByUser) {
                nextByUser = createSafeUserValuesMap();
                for (const u of Object.keys(f.valuesByUser)) {
                  if (!isSafeObjectKey(u)) continue;
                  nextByUser[u] = newValues;
                }
              }
              return {
                ...f,
                values: newValues,
                valuesByUser: nextByUser,
              };
            }),
          };
        });
        const nextResult = reapplyCriticalRules(
          { ...prev.current, objects: nextObjects },
          criticalItems
        );
        return {
          current: nextResult,
          past: [...prev.past.slice(-(MAX_UNDO_STEPS - 1)), prev.current],
        };
      });
      showToast(`Valores de ${objectName} (${fieldName}) atualizados.`);
    },
    [criticalItems, selectedUser, showToast]
  );

  const handleDeleteField = useCallback(
    (objectName: string, fieldName: string) => {
      setResultState((prev) => {
        if (!prev.current) return prev;
        const targetObject = prev.current.objects.find((o) => o.name === objectName);
        if (!targetObject || !targetObject.fields.some((f) => f.name === fieldName)) {
          return prev;
        }
        const nextObjects = prev.current.objects
          .map((obj) => {
            if (obj.name !== objectName) return obj;
            return {
              ...obj,
              fields: obj.fields.filter((f) => f.name !== fieldName),
            };
          })
          .filter((obj) => obj.fields.length > 0);
        const nextResult = reapplyCriticalRules(
          { ...prev.current, objects: nextObjects },
          criticalItems
        );
        return {
          current: nextResult,
          past: [...prev.past.slice(-(MAX_UNDO_STEPS - 1)), prev.current],
        };
      });
      showToast(`Linha ${objectName} · ${fieldName} removida.`);
    },
    [criticalItems, showToast]
  );

  const handleDeleteObject = useCallback(
    (objectName: string) => {
      setResultState((prev) => {
        if (!prev.current) return prev;
        const nextObjects = prev.current.objects.filter((o) => o.name !== objectName);
        if (nextObjects.length === prev.current.objects.length) return prev;
        const nextResult = reapplyCriticalRules(
          { ...prev.current, objects: nextObjects },
          criticalItems
        );
        return {
          current: nextResult,
          past: [...prev.past.slice(-(MAX_UNDO_STEPS - 1)), prev.current],
        };
      });
      setSelectedObjects((prev) => prev.filter((name) => name !== objectName));
      showToast(`Objeto ${objectName} removido da revisão.`);
    },
    [criticalItems, showToast]
  );

  const handleUndoEdit = useCallback(() => {
    if (resultState.past.length === 0) return;
    setResultState((prev) => {
      if (prev.past.length === 0) return prev;
      const previousSnapshot = prev.past[prev.past.length - 1];
      return {
        current: reapplyCriticalRules(previousSnapshot, criticalItems),
        past: prev.past.slice(0, -1),
      };
    });
    showToast('Última edição desfeita.');
  }, [criticalItems, resultState.past.length, showToast]);

  const handleApplyConsoleEdit = useCallback(
    (plainText: string, scopedUser: string) => {
      const criticalSet = buildCriticalSet(criticalItems);
      setResultState((prev) => {
        if (!prev.current) return prev;
        const parsedObjects = parsePlainSU53OutputToObjects(
          plainText,
          prev.current.objects,
          criticalSet,
          scopedUser
        );
        const isFullUnfiltered =
          scopedUser === 'ALL' &&
          !filterQuery.trim() &&
          !onlyCritical &&
          selectedObjects.length === 0;

        let nextObjects: ExtractedObject[];
        if (isFullUnfiltered) {
          nextObjects = parsedObjects;
        } else {
          const userScoped = projectObjectsForUser(prev.current.objects, scopedUser, criticalSet);
          const visibleBeforeEdit = filterExtractedObjects(
            userScoped,
            filterQuery,
            onlyCritical,
            selectedObjects
          );
          const visibleNames = new Set(visibleBeforeEdit.map((o) => o.name));
          const parsedByName = new Map(parsedObjects.map((o) => [o.name, o]));
          const preserved = prev.current.objects.filter((o) => {
            if (!visibleNames.has(o.name)) return true;
            if (scopedUser !== 'ALL' && o.users.length > 1) return true;
            return false;
          });
          const mergedPreserved = preserved.map((obj) => {
            if (scopedUser !== 'ALL' && visibleNames.has(obj.name)) {
              const editedForUser = parsedByName.get(obj.name);
              if (!editedForUser) {
                const remainingUsers = obj.users.filter((u) => u !== scopedUser);
                const updatedFields = obj.fields
                  .map((f) => {
                    if (!f.valuesByUser) return f;
                    const rest = createSafeUserValuesMap(f.valuesByUser);
                    if (isSafeObjectKey(scopedUser)) {
                      delete rest[scopedUser];
                    }
                    return {
                      ...f,
                      valuesByUser: rest,
                      values: Array.from(new Set(Object.values(rest).flat())),
                    };
                  })
                  .filter((f) => f.values.length > 0 || !f.valuesByUser);
                return { ...obj, users: remainingUsers, fields: updatedFields };
              }
              parsedByName.delete(obj.name);
              const fieldsMap = new Map<string, ExtractedField>();
              obj.fields.forEach((f) => {
                const restByUser = createSafeUserValuesMap(f.valuesByUser);
                if (isSafeObjectKey(scopedUser)) {
                  delete restByUser[scopedUser];
                }
                fieldsMap.set(f.name, {
                  ...f,
                  valuesByUser: restByUser,
                  values: Array.from(new Set(Object.values(restByUser).flat())),
                });
              });
              editedForUser.fields.forEach((ef) => {
                const existing = fieldsMap.get(ef.name);
                if (existing && isSafeObjectKey(scopedUser)) {
                  const nextByUser = createSafeUserValuesMap(existing.valuesByUser);
                  nextByUser[scopedUser] = ef.values;
                  fieldsMap.set(ef.name, {
                    ...existing,
                    valuesByUser: nextByUser,
                    values: Array.from(new Set(Object.values(nextByUser).flat())),
                  });
                } else {
                  fieldsMap.set(ef.name, ef);
                }
              });
              return {
                ...obj,
                fields: Array.from(fieldsMap.values()).filter((f) => f.values.length > 0),
              };
            }
            return obj;
          });
          nextObjects = [...mergedPreserved, ...Array.from(parsedByName.values())];
        }

        const nextResult = reapplyCriticalRules(
          { ...prev.current, objects: nextObjects },
          criticalItems
        );
        return {
          current: nextResult,
          past: [...prev.past.slice(-(MAX_UNDO_STEPS - 1)), prev.current],
        };
      });
      showToast('Texto do console atualizado.');
    },
    [criticalItems, filterQuery, onlyCritical, selectedObjects, showToast]
  );

  const handleCopy = useCallback(
    async (plainText: string) => {
      if (!plainText) return;
      const ok = await copyTextToClipboard(plainText);
      if (ok) {
        showToast('Log copiado para a área de transferência.');
      } else {
        showToast('Não foi possível copiar automaticamente.', 'error');
      }
    },
    [showToast]
  );

  const handleDownload = useCallback(
    (plainText: string) => {
      if (!plainText) return;
      const effectiveFileNames =
        restoredFileNames.length > 0
          ? restoredFileNames
          : loadedFiles.map((f) => f.name);
      const userSuffix =
        selectedUser !== 'ALL' ? `_${sanitizeDownloadFilenamePart(selectedUser)}` : '';
      const safeBaseName =
        effectiveFileNames.length === 1
          ? sanitizeDownloadFilenamePart(effectiveFileNames[0]) || 'su53'
          : '';
      const downloadName =
        effectiveFileNames.length === 1
          ? `${safeBaseName}${userSuffix}_extraido.txt`
          : effectiveFileNames.length > 1
            ? `su53_lote_${effectiveFileNames.length}_arquivos${userSuffix}.txt`
            : `log_su53_consolidado${userSuffix}.txt`;
      const blob = new Blob([plainText], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = downloadName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('Download do arquivo .TXT iniciado.');
    },
    [loadedFiles, restoredFileNames, selectedUser, showToast]
  );

  const handleExportExcel = useCallback(
    async (filteredObjects: ExtractedObject[]) => {
      if (!extractionResult || filteredObjects.length === 0) return;
      const effectiveFileNames =
        restoredFileNames.length > 0
          ? restoredFileNames
          : loadedFiles.map((f) => f.name);
      const userSuffix =
        selectedUser !== 'ALL' ? `_${sanitizeDownloadFilenamePart(selectedUser)}` : '';
      const safeBaseName =
        effectiveFileNames.length === 1
          ? sanitizeDownloadFilenamePart(effectiveFileNames[0]) || 'su53'
          : '';
      const downloadName =
        effectiveFileNames.length === 1
          ? `${safeBaseName}${userSuffix}_extraido.xlsx`
          : effectiveFileNames.length > 1
            ? `su53_lote_${effectiveFileNames.length}_arquivos${userSuffix}.xlsx`
            : `log_su53_consolidado${userSuffix}.xlsx`;
      try {
        const { buildAndDownloadSU53Excel } = await import('../utils/su53ExcelExport');
        buildAndDownloadSU53Excel(
          filteredObjects,
          extractionResult.metadata,
          extractionResult.detectedCriticals,
          downloadName,
          criticalItems,
          selectedUser
        );
        showToast('Planilha Excel (.XLSX) gerada e download iniciado.');
      } catch {
        showToast('Erro ao gerar a planilha Excel.', 'error');
      }
    },
    [criticalItems, extractionResult, loadedFiles, restoredFileNames, selectedUser, showToast]
  );

  const handleRestoreSession = useCallback(
    (session: SavedExtractionSession) => {
      hasLocalResultMutationRef.current = true;
      setRestoredFileNames(session.fileNames);
      setResultState({
        current: reapplyCriticalRules(session.result, criticalItems),
        past: [],
      });
      setSelectedUser('ALL');
      setSelectedObjects([]);
      setFilterQuery('');
      setOnlyCritical(false);
      setIsHistoryOpen(false);
      showToast('Sessão restaurada com sucesso.');
      window.requestAnimationFrame(() => {
        const container = scrollContainerRef.current;
        const anchor = resultsAnchorRef.current;
        if (container && anchor) {
          const targetTop = Math.max(0, anchor.offsetTop - container.offsetTop - 8);
          container.scrollTo({ top: targetTop, behavior: 'smooth' });
        }
      });
    },
    [criticalItems, showToast]
  );

  const handleDeleteSession = useCallback(
    (id: string) => {
      persistSessions(sessions.filter((s) => s.id !== id));
    },
    [persistSessions, sessions]
  );

  const handleClearHistory = useCallback(() => {
    persistSessions([]);
    showToast('Histórico local de sessões limpo.');
  }, [persistSessions, showToast]);

  const handleExportHistory = useCallback(() => {
    if (sessions.length === 0) return;
    const payload = {
      exportedAt: new Date().toISOString(),
      version: 1,
      sessionCount: sessions.length,
      sessions,
    };
    const dateStamp = new Date().toISOString().slice(0, 10);
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `su53_historico_backup_${dateStamp}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
    showToast('Backup do histórico exportado com sucesso.');
  }, [sessions, showToast]);

  return (
    <div className="flex flex-col flex-1 min-h-0 h-full gap-4 su53-scope">
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#E0E4EC] dark:border-[#233046]">
        <div>
          <h1 className="inline-flex items-center gap-2.5 text-xl sm:text-2xl font-bold tracking-tight text-[#003865] dark:text-[#F1F5F9]">
            <FileSearch
              className="w-5 h-5 sm:w-6 sm:h-6 text-[#0F62FE] dark:text-[#60A5FA] shrink-0"
              aria-hidden="true"
            />
            <span>Consolidador de Logs de Autorização SU53</span>
          </h1>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Importe HTMLs, PDFs ou prints da SU53 para consolidar objetos, auditar itens críticos e enviar ao BRM.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsCriticalRulesOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#003865] dark:text-slate-200 bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#2D3B52] hover:bg-slate-50 dark:hover:bg-[#1E2E4A] rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#0F62FE] dark:text-[#60A5FA]" />
            <span>Regras Críticas ({criticalItems.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setIsHistoryOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#003865] dark:text-slate-200 bg-white dark:bg-[#161F30] border border-[#CBD5E1] dark:border-[#2D3B52] hover:bg-slate-50 dark:hover:bg-[#1E2E4A] rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums cursor-pointer"
          >
            <Clock className="w-3.5 h-3.5 text-[#0F62FE] dark:text-[#60A5FA]" />
            <span>
              Sessões Salvas{sessions.length > 0 ? ` (${sessions.length})` : ''}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setIsGuideOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 bg-transparent border border-transparent hover:bg-slate-100 dark:hover:bg-[#1C273A] hover:text-[#003865] dark:hover:text-white rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#0F62FE] dark:text-[#60A5FA]" />
            <span>Guia SU53</span>
          </button>
        </div>
      </div>

      <div
        ref={scrollContainerRef}
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-5 pr-1 pb-4"
      >
        <UploadQueueSection
          loadedFiles={loadedFiles}
          hasResult={Boolean(extractionResult)}
          isProcessing={isProcessing}
          extractionProgress={extractionProgress}
          onAddFiles={handleAddFiles}
          onRemoveFile={handleRemoveFile}
          onClearAll={() => setIsClearConfirmOpen(true)}
          onExecute={handleExecute}
          onCancel={handleCancelExtraction}
        />

        <div ref={resultsAnchorRef} className="scroll-mt-2">
          <ResultWorkspace
            result={extractionResult}
            criticalItems={criticalItems}
            selectedUser={selectedUser}
            selectedObjects={selectedObjects}
            filterQuery={filterQuery}
            onlyCritical={onlyCritical}
            viewMode={viewMode}
            hasManualEdits={hasManualEdits}
            undoCount={resultState.past.length}
            isActive={isActive}
            onSelectedUserChange={setSelectedUser}
            onSelectedObjectsChange={setSelectedObjects}
            onFilterQueryChange={setFilterQuery}
            onToggleOnlyCritical={() => setOnlyCritical((prev) => !prev)}
            onViewModeChange={setViewMode}
            onCopy={handleCopy}
            onDownload={handleDownload}
            onExportExcel={handleExportExcel}
            onSendToBrm={onSendToBrm}
            onOpenCriticalRules={() => setIsCriticalRulesOpen(true)}
            onUpdateObjectName={handleUpdateObjectName}
            onUpdateObjectUsers={handleUpdateObjectUsers}
            onUpdateFieldName={handleUpdateFieldName}
            onUpdateFieldValues={handleUpdateFieldValues}
            onDeleteField={handleDeleteField}
            onDeleteObject={handleDeleteObject}
            onApplyConsoleEdit={handleApplyConsoleEdit}
            onUndo={handleUndoEdit}
          />
        </div>
      </div>

      <Suspense fallback={null}>
        {isGuideOpen && (
          <Su53GuideModal
            isOpen={isGuideOpen}
            criticalItems={criticalItems}
            onClose={() => setIsGuideOpen(false)}
            onOpenCriticalRules={() => setIsCriticalRulesOpen(true)}
          />
        )}
        {isCriticalRulesOpen && (
          <CriticalRulesModal
            isOpen={isCriticalRulesOpen}
            criticalItems={criticalItems}
            onClose={() => setIsCriticalRulesOpen(false)}
            onUpdateItems={handleUpdateCriticalItems}
          />
        )}
        {isHistoryOpen && (
          <SessionHistoryModal
            isOpen={isHistoryOpen}
            sessions={sessions}
            onClose={() => setIsHistoryOpen(false)}
            onRestoreSession={handleRestoreSession}
            onDeleteSession={handleDeleteSession}
            onClearHistory={handleClearHistory}
            onExportHistory={handleExportHistory}
          />
        )}
      </Suspense>

      <ConfirmActionModal
        isOpen={isClearConfirmOpen}
        title="Limpar fila e resultado da SU53?"
        description="Todos os arquivos carregados na fila e o log consolidado exibido atualmente serão removidos da tela."
        confirmLabel="Limpar"
        variant="danger"
        icon="warning"
        onConfirm={() => {
          setIsClearConfirmOpen(false);
          handleClearAll();
        }}
        onCancel={() => setIsClearConfirmOpen(false)}
      />
    </div>
  );
};
