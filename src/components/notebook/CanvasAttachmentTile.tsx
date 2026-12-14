import React from 'react';
import { Download, X } from 'lucide-react';
import type { NotebookAttachment } from '../../types/notebook';
import { isSafeAttachmentDataUrl } from '../../utils/notebookStorage';

interface CanvasAttachmentTileProps {
  attachment: NotebookAttachment;
  x: number;
  y: number;
  width: number;
  isSelected: boolean;
  isDragging: boolean;
  sizeLabel: string;
  onSelect: () => void;
  onStartDrag: (e: React.PointerEvent<HTMLElement>) => void;
  onRemove: () => void;
  onContextMenu?: (e: React.MouseEvent<HTMLDivElement>) => void;
}

function getFileDisplayName(name: string): string {
  return name.trim() || 'Arquivo';
}

function getFileKind(name: string, mimeType: string): 'image' | 'pdf' | 'sheet' | 'doc' | 'generic' {
  const lowerName = name.toLowerCase();
  const lowerMime = mimeType.toLowerCase();
  if (
    lowerMime.startsWith('image/') ||
    /\.(png|jpe?g|gif|webp|bmp|svg|ico)$/i.test(lowerName)
  ) {
    return 'image';
  }
  if (lowerMime.includes('pdf') || lowerName.endsWith('.pdf')) {
    return 'pdf';
  }
  if (
    lowerMime.includes('spreadsheet') ||
    lowerMime.includes('excel') ||
    lowerMime.includes('csv') ||
    /\.(xlsx?|csv)$/i.test(lowerName)
  ) {
    return 'sheet';
  }
  if (
    lowerMime.includes('word') ||
    lowerMime.includes('document') ||
    /\.(docx?|rtf|odt)$/i.test(lowerName)
  ) {
    return 'doc';
  }
  return 'generic';
}

function renderFilePageIcon(kind: ReturnType<typeof getFileKind>): React.ReactNode {
  return (
    <svg viewBox="0 0 44 52" className="w-10 h-12 shrink-0 drop-shadow-[0_1px_1px_rgba(0,0,0,0.12)]" aria-hidden="true">
      {/* Document page base with folded corner */}
      <path
        d="M5 4.5C5 2.843 6.343 1.5 8 1.5H28.5L39 12V47.5C39 49.157 37.657 50.5 36 50.5H8C6.343 50.5 5 49.157 5 47.5V4.5Z"
        className="fill-[#F8FAFC] dark:fill-[#1E293B] stroke-[#94A3B8] dark:stroke-[#64748B]"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M28.5 1.5V9.5C28.5 10.88 29.62 12 31 12H39"
        className="fill-[#E2E8F0] dark:fill-[#334155] stroke-[#94A3B8] dark:stroke-[#64748B]"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />

      {kind === 'image' && (
        <g transform="translate(9, 17)">
          {/* Back photo card */}
          <rect x="4" y="0" width="20" height="15" rx="2.5" fill="#22D3EE" />
          {/* Front photo card */}
          <rect x="0" y="4" width="20" height="16" rx="2.5" fill="#06B6D4" />
          <circle cx="15" cy="9" r="2" fill="#FEF08A" />
          <path d="M2 18L7.5 11.5L12 15.5L15 12.5L18.5 18H2Z" fill="#0F766E" />
        </g>
      )}

      {kind === 'pdf' && (
        <g>
          <rect x="10" y="21" width="24" height="14" rx="2.5" fill="#DC2626" />
          <text
            x="22"
            y="31"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="8.5"
            fontWeight="700"
            fontFamily="system-ui, sans-serif"
          >
            PDF
          </text>
        </g>
      )}

      {kind === 'sheet' && (
        <g>
          <rect x="10" y="21" width="24" height="14" rx="2.5" fill="#15803D" />
          <text
            x="22"
            y="31"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="8"
            fontWeight="700"
            fontFamily="system-ui, sans-serif"
          >
            XLS
          </text>
        </g>
      )}

      {kind === 'doc' && (
        <g>
          <rect x="10" y="21" width="24" height="14" rx="2.5" fill="#1D4ED8" />
          <text
            x="22"
            y="31"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="8"
            fontWeight="700"
            fontFamily="system-ui, sans-serif"
          >
            DOC
          </text>
        </g>
      )}

      {kind === 'generic' && (
        <g className="stroke-[#64748B] dark:stroke-[#94A3B8]" strokeWidth="2" strokeLinecap="round">
          <line x1="12" y1="22" x2="32" y2="22" />
          <line x1="12" y1="28" x2="32" y2="28" />
          <line x1="12" y1="34" x2="25" y2="34" />
        </g>
      )}
    </svg>
  );
}

export const CanvasAttachmentTile: React.FC<CanvasAttachmentTileProps> = ({
  attachment,
  x,
  y,
  width,
  isSelected,
  isDragging,
  sizeLabel,
  onSelect,
  onStartDrag,
  onRemove,
  onContextMenu,
}) => {
  const kind = getFileKind(attachment.name, attachment.mimeType);
  const displayName = getFileDisplayName(attachment.name);

  const safeDownloadUrl = isSafeAttachmentDataUrl(attachment.dataUrl) ? attachment.dataUrl : null;

  const triggerDownload = () => {
    if (!safeDownloadUrl) return;
    const link = document.createElement('a');
    link.href = safeDownloadUrl;
    link.download = attachment.name;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <div
      role="group"
      tabIndex={0}
      data-canvas-attachment-id={attachment.id}
      aria-label={`Anexo ${attachment.name} (${sizeLabel})`}
      title={`${attachment.name} (${sizeLabel}) — Arraste para mover ou dê clique duplo para baixar`}
      onClick={(e) => {
        e.stopPropagation();
      }}
      onContextMenu={onContextMenu}
      onDoubleClick={(e) => {
        e.stopPropagation();
        triggerDownload();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Delete' || e.key === 'Backspace') {
          e.preventDefault();
          e.stopPropagation();
          onRemove();
        } else if (e.key === 'Enter') {
          e.preventDefault();
          triggerDownload();
        }
      }}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest('button, a')) return;
        e.currentTarget.focus();
        onStartDrag(e);
      }}
      style={{
        left: `${x}px`,
        top: `${y}px`,
        width: `${width}px`,
      }}
      className={`group/attbox absolute select-none rounded-[2px] px-2.5 pt-4 pb-3 flex flex-col items-center justify-center gap-2 transition-colors focus:outline-none ${
        isDragging
          ? 'z-[6] cursor-grabbing border border-dashed border-[#0F62FE] dark:border-[#38BDF8] bg-white/75 dark:bg-[#161F30]/80 shadow-sm'
          : isSelected
            ? 'z-[5] cursor-grab border border-dashed border-[#0F62FE] dark:border-[#38BDF8] bg-[#0F62FE]/8 dark:bg-[#38BDF8]/12 ring-2 ring-[#0F62FE]/20 dark:ring-[#38BDF8]/20'
            : 'z-[3] cursor-grab border border-dashed border-transparent hover:border-[#94A3B8] dark:hover:border-slate-500 bg-transparent'
      }`}
    >
      {/* Floating quick actions (Download & Remove) shown on hover or selection */}
      <div
        className={`absolute top-1 right-1 flex items-center gap-0.5 rounded bg-white/95 dark:bg-[#161F30]/95 border border-[#CBD5E1] dark:border-[#334155] shadow-xs px-0.5 py-0.5 transition-opacity ${
          isSelected
            ? 'opacity-100 pointer-events-auto'
            : 'opacity-0 pointer-events-none group-hover/attbox:opacity-100 group-hover/attbox:pointer-events-auto'
        }`}
      >
        {safeDownloadUrl && (
          <a
            href={safeDownloadUrl}
            download={attachment.name}
            onClick={(e) => e.stopPropagation()}
            title={`Baixar ${attachment.name}`}
            aria-label={`Baixar ${attachment.name}`}
            className="p-1 text-slate-600 dark:text-slate-300 hover:text-[#0F62FE] dark:hover:text-[#60A5FA] rounded transition-colors"
          >
            <Download className="w-3 h-3" />
          </a>
        )}
        <button
          type="button"
          data-list-row-btn="true"
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          title={`Remover anexo ${attachment.name}`}
          aria-label={`Remover anexo ${attachment.name}`}
          className="p-1 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded transition-colors !opacity-100"
        >
          <X className="w-3 h-3" />
        </button>
      </div>

      {/* Centered OneNote-style file icon */}
      {renderFilePageIcon(kind)}

      {/* Filename */}
      <span className="w-full text-center text-[13px] font-medium leading-snug text-[#1E293B] dark:text-[#F1F5F9] break-words line-clamp-2">
        {displayName}
      </span>
    </div>
  );
};
