import React from 'react';
import { useMenuViewportClamp } from './useMenuViewportClamp';

export type NoteStyleId =
  | 'h1'
  | 'h2'
  | 'h3'
  | 'h4'
  | 'h5'
  | 'h6'
  | 'page_title'
  | 'citation'
  | 'quote_italic'
  | 'pre'
  | 'p'
  | 'clear';

interface NoteStyleOption {
  id: Exclude<NoteStyleId, 'clear'>;
  label: string;
  previewClassName: string;
}

export const NOTE_STYLE_OPTIONS: NoteStyleOption[] = [
  {
    id: 'h1',
    label: 'Título 1',
    previewClassName: 'text-[20px] leading-[1.2] font-normal text-[#2E75B5] dark:text-[#60A5FA]',
  },
  {
    id: 'h2',
    label: 'Título 2',
    previewClassName: 'text-[17px] leading-[1.2] font-normal text-[#2E75B5] dark:text-[#60A5FA]',
  },
  {
    id: 'h3',
    label: 'Título 3',
    previewClassName: 'text-[15px] leading-[1.2] font-normal text-[#2E75B5] dark:text-[#60A5FA]',
  },
  {
    id: 'h4',
    label: 'Título 4',
    previewClassName:
      'text-[14px] leading-[1.2] italic font-normal text-[#2E75B5] dark:text-[#60A5FA]',
  },
  {
    id: 'h5',
    label: 'Título 5',
    previewClassName: 'text-[13px] leading-[1.2] font-normal text-[#2E75B5] dark:text-[#60A5FA]',
  },
  {
    id: 'h6',
    label: 'Título 6',
    previewClassName:
      'text-[12px] leading-[1.2] italic font-normal text-[#2E75B5] dark:text-[#60A5FA]',
  },
  {
    id: 'page_title',
    label: 'Título da Página',
    previewClassName:
      'text-[23px] leading-[1.15] font-light text-[#1E293B] dark:text-slate-100 tracking-tight',
  },
  {
    id: 'citation',
    label: 'Citação',
    previewClassName: 'text-[12px] leading-[1.3] font-normal text-slate-500 dark:text-slate-400',
  },
  {
    id: 'quote_italic',
    label: 'Citação',
    previewClassName:
      'text-[13px] leading-[1.3] italic font-normal text-slate-600 dark:text-slate-300',
  },
  {
    id: 'pre',
    label: 'Código',
    previewClassName: 'text-[13px] leading-[1.3] font-mono font-normal text-[#003865] dark:text-white',
  },
  {
    id: 'p',
    label: 'Normal',
    previewClassName: 'text-[13px] leading-[1.3] font-normal text-[#1E293B] dark:text-slate-100',
  },
];

export const ClearFormattingEraserIcon: React.FC<{ className?: string }> = ({
  className = 'w-4 h-4',
}) => (
  <svg
    viewBox="0 0 20 20"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`shrink-0 ${className}`}
    aria-hidden="true"
  >
    <path
      d="M3.5 14L6.8 4.5H8.3L11.5 14M4.6 11H10.4"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M11.6 14.5L15.4 10.7C15.9 10.2 16.7 10.2 17.2 10.7L18.1 11.6C18.6 12.1 18.6 12.9 18.1 13.4L14.8 16.7H12.4L11.6 15.9C11.1 15.4 11.1 14.9 11.6 14.5Z"
      fill="#C084FC"
      stroke="#9333EA"
      strokeWidth="0.9"
      strokeLinejoin="round"
    />
  </svg>
);

export const NoteStyleButtonIcon: React.FC<{ className?: string }> = ({
  className = 'w-4 h-4',
}) => (
  <svg
    viewBox="0 0 20 20"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`shrink-0 ${className}`}
    aria-hidden="true"
  >
    <path
      d="M3.2 14.5L6.8 4.2H8.4L12 14.5M4.5 11.2H10.7"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M12.2 14.8L16.8 8.6L18.2 9.8L13.6 16L11.7 16.4L12.2 14.8Z"
      fill="#38BDF8"
      stroke="#0284C7"
      strokeWidth="0.7"
      strokeLinejoin="round"
    />
  </svg>
);

export function detectSelectionNoteStyle(): Exclude<NoteStyleId, 'clear'> {
  if (typeof window === 'undefined') return 'p';
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return 'p';
  let node: Node | null = sel.getRangeAt(0).startContainer;
  if (node.nodeType === Node.TEXT_NODE) {
    node = node.parentElement;
  }
  while (node && node instanceof HTMLElement) {
    const tag = node.tagName.toLowerCase();
    if (tag === 'h1') {
      return node.classList.contains('nb-style-page-title') ? 'page_title' : 'h1';
    }
    if (tag === 'h2') return 'h2';
    if (tag === 'h3') return 'h3';
    if (tag === 'h4') return 'h4';
    if (tag === 'h5') return 'h5';
    if (tag === 'h6') return 'h6';
    if (tag === 'blockquote') {
      if (node.classList.contains('nb-style-citation')) return 'citation';
      return 'quote_italic';
    }
    if (tag === 'pre') return 'pre';
    if (tag === 'p' || tag === 'div') {
      if (node.classList.contains('nb-editor')) break;
      if (tag === 'p') return 'p';
    }
    node = node.parentElement;
  }
  return 'p';
}

interface NoteStylesDropdownProps {
  activeStyle?: NoteStyleId;
  onSelectStyle: (styleId: NoteStyleId) => void;
  onKeepFocus: (e: React.MouseEvent) => void;
  align?: 'left' | 'right';
}

export const NoteStylesDropdown: React.FC<NoteStylesDropdownProps> = ({
  activeStyle,
  onSelectStyle,
  onKeepFocus,
  align = 'left',
}) => {
  const { menuRef, shiftX, openUp, maxHeight } = useMenuViewportClamp([align]);
  const resolvedActiveStyle = React.useMemo(
    () => activeStyle || detectSelectionNoteStyle(),
    [activeStyle]
  );

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="Estilos de texto"
      style={{
        transform: shiftX !== 0 ? `translateX(${Math.round(shiftX)}px)` : undefined,
        maxHeight: maxHeight ? `${Math.round(maxHeight)}px` : undefined,
      }}
      className={`absolute ${align === 'right' ? 'right-0' : 'left-0'} ${
        openUp ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
      } z-[9999] w-60 max-w-[calc(100vw-16px)] bg-white dark:bg-[#161F30] text-[#1E293B] dark:text-slate-100 border border-[#CBD5E1] dark:border-[#334155] rounded-lg shadow-xl dark:shadow-2xl overflow-y-auto overflow-x-hidden select-none`}
    >
      <div className="py-1.5 px-1 space-y-0.5 max-h-[420px] overflow-y-auto">
        {NOTE_STYLE_OPTIONS.map((item) => {
          const isActive = resolvedActiveStyle === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              data-list-row-btn="true"
              onMouseDown={onKeepFocus}
              onClick={() => onSelectStyle(item.id)}
              className={`w-full text-left px-2.5 py-1.5 rounded hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] transition-colors flex items-center !opacity-100 ${
                isActive
                  ? 'ring-1 ring-[#0F62FE]/50 dark:ring-[#38BDF8]/60 bg-[#EFF5FF] dark:bg-[#17263E]'
                  : ''
              }`}
            >
              <span className={`block w-full truncate ${item.previewClassName}`}>
                {item.label}
              </span>
            </button>
          );
        })}
      </div>

      <div className="border-t border-[#E0E4EC] dark:border-[#233046] bg-[#F8FAFC] dark:bg-[#111927] py-1 px-1">
        <button
          type="button"
          role="menuitem"
          data-list-row-btn="true"
          onMouseDown={onKeepFocus}
          onClick={() => onSelectStyle('clear')}
          className="w-full text-left px-2.5 py-1.5 rounded hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] flex items-center gap-2.5 text-xs text-[#1E293B] dark:text-slate-100 transition-colors !opacity-100"
        >
          <ClearFormattingEraserIcon className="w-4 h-4 text-slate-600 dark:text-slate-300" />
          <span>
            Limpar <u>F</u>ormatação
          </span>
        </button>
      </div>
    </div>
  );
};
