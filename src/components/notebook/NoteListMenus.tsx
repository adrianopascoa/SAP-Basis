import React, { useState } from 'react';
import { ListOrdered } from 'lucide-react';
import { useMenuViewportClamp } from './useMenuViewportClamp';

export interface WordFontFamilyOption {
  label: string;
  value: string;
}

export const WORD_FONT_FAMILIES: WordFontFamilyOption[] = [
  { label: 'Calibri', value: 'Calibri, "Public Sans", "Segoe UI", sans-serif' },
  { label: 'Arial', value: 'Arial, Helvetica, sans-serif' },
  { label: 'Times New Roman', value: '"Times New Roman", Times, Georgia, serif' },
  { label: 'Aptos', value: 'Aptos, Calibri, "Public Sans", sans-serif' },
  { label: 'Cambria', value: 'Cambria, Georgia, "Times New Roman", serif' },
  { label: 'Segoe UI', value: '"Segoe UI", "Public Sans", system-ui, sans-serif' },
  { label: 'Georgia', value: 'Georgia, "Times New Roman", serif' },
  { label: 'Verdana', value: 'Verdana, Geneva, sans-serif' },
  { label: 'Tahoma', value: 'Tahoma, Geneva, sans-serif' },
  { label: 'Trebuchet MS', value: '"Trebuchet MS", Helvetica, sans-serif' },
  { label: 'Garamond', value: 'Garamond, "EB Garamond", Georgia, serif' },
  { label: 'Book Antiqua', value: '"Book Antiqua", Palatino, Georgia, serif' },
  { label: 'Century Gothic', value: '"Century Gothic", "Avant Garde", sans-serif' },
  { label: 'Comic Sans MS', value: '"Comic Sans MS", "Comic Sans", cursive' },
  { label: 'Impact', value: 'Impact, Charcoal, sans-serif' },
  { label: 'Courier New', value: '"Courier New", Courier, "JetBrains Mono", monospace' },
  { label: 'Consolas', value: 'Consolas, "JetBrains Mono", monospace' },
  { label: 'Plus Jakarta Sans', value: '"Plus Jakarta Sans", sans-serif' },
];

export const WORD_FONT_SIZES: string[] = [
  '8',
  '9',
  '10',
  '11',
  '12',
  '14',
  '16',
  '18',
  '20',
  '22',
  '24',
  '26',
  '28',
  '36',
  '48',
  '72',
];

export type BulletStyleId =
  | 'none'
  | 'disc-lg'
  | 'disc-md'
  | 'disc-sm'
  | 'circle'
  | 'bullseye'
  | 'fisheye'
  | 'star-4'
  | 'diamond-hollow'
  | 'diamond-sm'
  | 'diamond-lg'
  | 'diamond-4'
  | 'square-xs'
  | 'square-hollow-xs'
  | 'square-sm'
  | 'square-hollow-lg'
  | 'triangle-sm'
  | 'triangle-lg'
  | 'arrow-right'
  | 'arrow-double'
  | 'chevron'
  | 'arrowhead'
  | 'asterisk'
  | 'star-8'
  | 'star-12'
  | 'star-outline'
  | 'dash-sm'
  | 'dash-md'
  | 'dash-lg'
  | 'face-smile'
  | 'face-neutral'
  | 'face-sad'
  | 'check'
  | 'phone'
  | 'envelope';

export interface BulletLibraryItem {
  id: BulletStyleId;
  label: string;
}

export const BULLET_LIBRARY: BulletLibraryItem[] = [
  // Row 1
  { id: 'none', label: 'Nenhum' },
  { id: 'disc-lg', label: 'Círculo preenchido grande' },
  { id: 'disc-md', label: 'Círculo preenchido médio' },
  { id: 'disc-sm', label: 'Ponto preenchido pequeno' },
  { id: 'circle', label: 'Círculo vazado' },
  // Row 2
  { id: 'bullseye', label: 'Círculo com ponto central' },
  { id: 'fisheye', label: 'Anel espesso' },
  { id: 'star-4', label: 'Estrela de quatro pontas' },
  { id: 'diamond-hollow', label: 'Losango vazado' },
  { id: 'diamond-sm', label: 'Losango pequeno' },
  // Row 3
  { id: 'diamond-lg', label: 'Losango grande' },
  { id: 'diamond-4', label: 'Quatro losangos' },
  { id: 'square-xs', label: 'Quadrado pequeno preenchido' },
  { id: 'square-hollow-xs', label: 'Quadrado pequeno vazado' },
  { id: 'square-sm', label: 'Quadrado médio preenchido' },
  // Row 4
  { id: 'square-hollow-lg', label: 'Quadrado grande vazado' },
  { id: 'triangle-sm', label: 'Seta triangular estreita' },
  { id: 'triangle-lg', label: 'Triângulo à direita' },
  { id: 'arrow-right', label: 'Seta simples à direita' },
  { id: 'arrow-double', label: 'Seta dupla à direita' },
  // Row 5
  { id: 'chevron', label: 'Sinal de maior' },
  { id: 'arrowhead', label: 'Ponta de seta 3D' },
  { id: 'asterisk', label: 'Asterisco' },
  { id: 'star-8', label: 'Estrela de 8 pontas' },
  { id: 'star-12', label: 'Estrela de 12 pontas' },
  // Row 6
  { id: 'star-outline', label: 'Estrela vazada' },
  { id: 'dash-sm', label: 'Hífen curto' },
  { id: 'dash-md', label: 'Meia-risca' },
  { id: 'dash-lg', label: 'Travessão' },
  { id: 'face-smile', label: 'Rosto sorridente' },
  // Row 7
  { id: 'face-neutral', label: 'Rosto neutro' },
  { id: 'face-sad', label: 'Rosto triste' },
  { id: 'check', label: 'Marca de seleção' },
  { id: 'phone', label: 'Telefone' },
  { id: 'envelope', label: 'Envelope' },
];

export type NumberingStyleId =
  | 'none'
  | 'decimal-plain'
  | 'decimal-dot'
  | 'decimal-paren'
  | 'decimal-dash'
  | 'lower-alpha-dot'
  | 'lower-alpha-paren'
  | 'upper-roman-dot'
  | 'upper-roman-paren'
  | 'lower-alpha-dash'
  | 'upper-alpha-dot'
  | 'upper-alpha-paren'
  | 'lower-roman-dot'
  | 'upper-roman-dash'
  | 'upper-alpha-dash'
  | 'lower-roman-paren'
  | 'lower-roman-dash'
  | 'lower-alpha-plain'
  | 'upper-alpha-plain'
  | 'upper-roman-plain'
  | 'lower-roman-plain';

export interface NumberingLibraryItem {
  id: NumberingStyleId;
  label: string;
  samples: [string, string, string];
}

export const NUMBERING_LIBRARY: NumberingLibraryItem[] = [
  // Row 1
  { id: 'none', label: 'Nenhum', samples: ['', '', ''] },
  { id: 'decimal-plain', label: '1, 2, 3', samples: ['1', '2', '3'] },
  { id: 'decimal-dot', label: '1., 2., 3.', samples: ['1.', '2.', '3.'] },
  { id: 'decimal-paren', label: '1), 2), 3)', samples: ['1)', '2)', '3)'] },
  { id: 'decimal-dash', label: '1-, 2-, 3-', samples: ['1-', '2-', '3-'] },
  // Row 2
  { id: 'lower-alpha-dot', label: 'a., b., c.', samples: ['a.', 'b.', 'c.'] },
  { id: 'lower-alpha-paren', label: 'a), b), c)', samples: ['a)', 'b)', 'c)'] },
  { id: 'upper-roman-dot', label: 'I., II., III.', samples: ['I.', 'II.', 'III.'] },
  { id: 'upper-roman-paren', label: 'I), II), III)', samples: ['I)', 'II)', 'III)'] },
  { id: 'lower-alpha-dash', label: 'a-, b-, c-', samples: ['a-', 'b-', 'c-'] },
  // Row 3
  { id: 'upper-alpha-dot', label: 'A., B., C.', samples: ['A.', 'B.', 'C.'] },
  { id: 'upper-alpha-paren', label: 'A), B), C)', samples: ['A)', 'B)', 'C)'] },
  { id: 'lower-roman-dot', label: 'i., ii., iii.', samples: ['i.', 'ii.', 'iii.'] },
  { id: 'upper-roman-dash', label: 'I-, II-, III-', samples: ['I-', 'II-', 'III-'] },
];

function renderBulletGlyph(id: BulletStyleId): React.ReactNode {
  switch (id) {
    case 'none':
      return <span className="text-[11px] font-normal tracking-tight">Nenhum</span>;
    case 'disc-lg':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor">
          <circle cx="12" cy="12" r="6.5" />
        </svg>
      );
    case 'disc-md':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor">
          <circle cx="12" cy="13.5" r="4.3" />
        </svg>
      );
    case 'disc-sm':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor">
          <circle cx="12" cy="12" r="3.2" />
        </svg>
      );
    case 'circle':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.6">
          <circle cx="12" cy="12" r="5.2" />
        </svg>
      );
    case 'bullseye':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5">
          <circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" strokeWidth="1.7" />
          <circle cx="12" cy="12" r="2.2" fill="currentColor" />
        </svg>
      );
    case 'fisheye':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5">
          <circle cx="12" cy="12" r="5.4" fill="none" stroke="currentColor" strokeWidth="4.2" />
        </svg>
      );
    case 'star-4':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
          <path d="M12 3.5 L14.3 9.7 L20.5 12 L14.3 14.3 L12 20.5 L9.7 14.3 L3.5 12 L9.7 9.7 Z" />
        </svg>
      );
    case 'diamond-hollow':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinejoin="miter">
          <path d="M12 5 L19 12 L12 19 L5 12 Z" />
        </svg>
      );
    case 'diamond-sm':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor">
          <path d="M12 7 L17 12 L12 17 L7 12 Z" />
        </svg>
      );
    case 'diamond-lg':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor">
          <path d="M12 4.5 L19.5 12 L12 19.5 L4.5 12 Z" />
        </svg>
      );
    case 'diamond-4':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor">
          <path d="M12 4.5 L15.2 7.7 L12 10.9 L8.8 7.7 Z" />
          <path d="M12 13.1 L15.2 16.3 L12 19.5 L8.8 16.3 Z" />
          <path d="M7.7 8.8 L10.9 12 L7.7 15.2 L4.5 12 Z" />
          <path d="M16.3 8.8 L19.5 12 L16.3 15.2 L13.1 12 Z" />
        </svg>
      );
    case 'square-xs':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor">
          <rect x="9.5" y="9.5" width="5" height="5" />
        </svg>
      );
    case 'square-hollow-xs':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.5">
          <rect x="9.5" y="9.5" width="5" height="5" />
        </svg>
      );
    case 'square-sm':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor">
          <rect x="8" y="8" width="8" height="8" />
        </svg>
      );
    case 'square-hollow-lg':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.6">
          <rect x="6.5" y="6.5" width="11" height="11" />
        </svg>
      );
    case 'triangle-sm':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor">
          <path d="M9 5.5 L16.5 12 L9 18.5 Z" />
        </svg>
      );
    case 'triangle-lg':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor">
          <path d="M6.5 5 L18.5 12 L6.5 19 Z" />
        </svg>
      );
    case 'arrow-right':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 12 H19 M14 7 L19.5 12 L14 17" />
        </svg>
      );
    case 'arrow-double':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 9.5 H16.5 M4 14.5 H16.5 M13.5 6.5 L19.5 12 L13.5 17.5" />
        </svg>
      );
    case 'chevron':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M7.5 6.5 L16.5 12 L7.5 17.5" />
        </svg>
      );
    case 'arrowhead':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5">
          <path d="M5 5 L19 12 L9.5 12 Z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M5 19 L19 12 L9.5 12 Z" fill="currentColor" />
        </svg>
      );
    case 'asterisk':
      return <span className="text-xl leading-none font-normal">*</span>;
    case 'star-8':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor">
          <path d="M12 3 L13.8 8.2 L18.4 5.6 L15.8 10.2 L21 12 L15.8 13.8 L18.4 18.4 L13.8 15.8 L12 21 L10.2 15.8 L5.6 18.4 L8.2 13.8 L3 12 L8.2 10.2 L5.6 5.6 L10.2 8.2 Z" />
        </svg>
      );
    case 'star-12':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor">
          <path d="M12 2.5 L13.6 6.2 L16.8 3.8 L16.5 7.8 L20.2 7.2 L18.2 10.5 L21.5 12 L18.2 13.5 L20.2 16.8 L16.5 16.2 L16.8 20.2 L13.6 17.8 L12 21.5 L10.4 17.8 L7.2 20.2 L7.5 16.2 L3.8 16.8 L5.8 13.5 L2.5 12 L5.8 10.5 L3.8 7.2 L7.5 7.8 L7.2 3.8 L10.4 6.2 Z" />
        </svg>
      );
    case 'star-outline':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round">
          <path d="M12 3 L13.5 8.5 L18.5 5.5 L15.5 10.5 L21 12 L15.5 13.5 L18.5 18.5 L13.5 15.5 L12 21 L10.5 15.5 L5.5 18.5 L8.5 13.5 L3 12 L8.5 10.5 L5.5 5.5 L10.5 8.5 Z" />
        </svg>
      );
    case 'dash-sm':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2">
          <line x1="9" y1="12" x2="15" y2="12" />
        </svg>
      );
    case 'dash-md':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.9">
          <line x1="6.5" y1="12" x2="17.5" y2="12" />
        </svg>
      );
    case 'dash-lg':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.7">
          <line x1="3" y1="12" x2="21" y2="12" />
        </svg>
      );
    case 'face-smile':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.6">
          <circle cx="12" cy="12" r="8" />
          <circle cx="9.2" cy="10" r="1" fill="currentColor" stroke="none" />
          <circle cx="14.8" cy="10" r="1" fill="currentColor" stroke="none" />
          <path d="M8.5 14.2 C9.6 16 14.4 16 15.5 14.2" strokeLinecap="round" />
        </svg>
      );
    case 'face-neutral':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.6">
          <circle cx="12" cy="12" r="8" />
          <circle cx="9.2" cy="10" r="1" fill="currentColor" stroke="none" />
          <circle cx="14.8" cy="10" r="1" fill="currentColor" stroke="none" />
          <line x1="8.8" y1="14.8" x2="15.2" y2="14.8" strokeLinecap="round" />
        </svg>
      );
    case 'face-sad':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.6">
          <circle cx="12" cy="12" r="8" />
          <circle cx="9.2" cy="10" r="1" fill="currentColor" stroke="none" />
          <circle cx="14.8" cy="10" r="1" fill="currentColor" stroke="none" />
          <path d="M8.5 15.8 C9.8 14 14.2 14 15.5 15.8" strokeLinecap="round" />
        </svg>
      );
    case 'check':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 13 L9.5 17.5 L19 6.5" />
        </svg>
      );
    case 'phone':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor">
          <path d="M6.5 6.5 C8.5 5 15.5 5 17.5 6.5 C19.5 8 20 9.5 19.8 10.6 C19.6 11.4 18.6 11.6 17.6 11.4 L16 11 C15.4 10.8 15 10.3 15 9.6 L15 8.8 C13.5 8.4 10.5 8.4 9 8.8 L9 9.6 C9 10.3 8.6 10.8 8 11 L6.4 11.4 C5.4 11.6 4.4 11.4 4.2 10.6 C4 9.5 4.5 8 6.5 6.5 Z" />
          <path d="M8.5 11.8 H15.5 L17.6 17.6 C17.9 18.4 17.3 19.2 16.5 19.2 H7.5 C6.7 19.2 6.1 18.4 6.4 17.6 Z" />
          <rect x="9.5" y="13.5" width="1.4" height="1.4" fill="white" className="dark:fill-[#1E1E1E]" />
          <rect x="11.3" y="13.5" width="1.4" height="1.4" fill="white" className="dark:fill-[#1E1E1E]" />
          <rect x="13.1" y="13.5" width="1.4" height="1.4" fill="white" className="dark:fill-[#1E1E1E]" />
          <rect x="9.5" y="15.5" width="1.4" height="1.4" fill="white" className="dark:fill-[#1E1E1E]" />
          <rect x="11.3" y="15.5" width="1.4" height="1.4" fill="white" className="dark:fill-[#1E1E1E]" />
          <rect x="13.1" y="15.5" width="1.4" height="1.4" fill="white" className="dark:fill-[#1E1E1E]" />
        </svg>
      );
    case 'envelope':
      return (
        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
          <rect x="3.5" y="6" width="17" height="12" rx="0.8" />
          <path d="M4 6.5 L12 13 L20 6.5" />
          <path d="M4 17.5 L9.5 12.2 M20 17.5 L14.5 12.2" />
        </svg>
      );
  }
}

interface BulletLibraryDropdownProps {
  activeBullet: BulletStyleId;
  onSelectBullet: (styleId: BulletStyleId) => void;
  onKeepFocus: (e: React.MouseEvent) => void;
  align?: 'left' | 'right';
}

export const BulletLibraryDropdown: React.FC<BulletLibraryDropdownProps> = ({
  activeBullet,
  onSelectBullet,
  onKeepFocus,
  align = 'left',
}) => {
  const { menuRef, shiftX, openUp, maxHeight } = useMenuViewportClamp([align]);

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="Biblioteca de Marcadores"
      style={{
        transform: shiftX !== 0 ? `translateX(${Math.round(shiftX)}px)` : undefined,
        maxHeight: maxHeight ? `${Math.round(maxHeight)}px` : undefined,
      }}
      className={`absolute ${align === 'right' ? 'right-0' : 'left-0'} ${
        openUp ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
      } z-[9999] w-[274px] max-w-[calc(100vw-16px)] bg-[#FFFFFF] dark:bg-[#161F30] text-[#1E293B] dark:text-[#F1F5F9] border border-[#94A3B8] dark:border-[#334155] ring-1 ring-slate-900/5 dark:ring-white/10 rounded-xl shadow-[0_14px_34px_-6px_rgba(15,23,42,0.22)] dark:shadow-[0_20px_44px_-8px_rgba(0,0,0,0.7)] overflow-y-auto overflow-x-hidden select-none`}
    >
      <div className="px-3 py-2 bg-[#F1F5F9] dark:bg-[#111927] border-b border-[#CBD5E1] dark:border-[#233046]">
        <p className="text-xs font-semibold text-[#003865] dark:text-[#7CC4FF] leading-none">
          Biblioteca de Marcadores
        </p>
      </div>
      <div className="p-2 grid grid-cols-5 gap-1.5">
        {BULLET_LIBRARY.map((item) => {
          const isActive = activeBullet === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              data-list-row-btn="true"
              onMouseDown={onKeepFocus}
              onClick={() => onSelectBullet(item.id)}
              title={item.label}
              aria-label={item.label}
              className={`h-11 w-full flex items-center justify-center rounded-md border transition-colors cursor-pointer !opacity-100 ${
                isActive
                  ? 'border-[#0F62FE] dark:border-[#60A5FA] ring-1 ring-[#0F62FE]/50 dark:ring-[#60A5FA]/50 bg-[#EFF5FF] dark:bg-[#1E2E4A] text-[#003865] dark:text-white'
                  : 'border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111927] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] hover:border-[#0F62FE] dark:hover:border-[#60A5FA] text-[#1E293B] dark:text-[#E2E8F0]'
              }`}
            >
              {renderBulletGlyph(item.id)}
            </button>
          );
        })}
      </div>
    </div>
  );
};

interface NumberingLibraryDropdownProps {
  activeNumbering: NumberingStyleId;
  onSelectNumbering: (styleId: NumberingStyleId, startAt?: number) => void;
  onKeepFocus: (e: React.MouseEvent) => void;
  align?: 'left' | 'right';
}

type CustomFormatKind = 'decimal' | 'lower-alpha' | 'upper-alpha' | 'upper-roman' | 'lower-roman';
type CustomSepKind = 'dot' | 'paren' | 'dash' | 'plain';

export const NumberingLibraryDropdown: React.FC<NumberingLibraryDropdownProps> = ({
  activeNumbering,
  onSelectNumbering,
  onKeepFocus,
  align = 'left',
}) => {
  const [showCustom, setShowCustom] = useState(false);
  const [customFormat, setCustomFormat] = useState<CustomFormatKind>('decimal');
  const [customSep, setCustomSep] = useState<CustomSepKind>('dot');
  const [customStart, setCustomStart] = useState<number>(1);
  const { menuRef, shiftX, openUp, maxHeight } = useMenuViewportClamp([align, showCustom]);

  const handleApplyCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const styleId = `${customFormat}-${customSep}` as NumberingStyleId;
    const safeStart = Math.max(1, Math.min(999, Number.isFinite(customStart) ? customStart : 1));
    onSelectNumbering(styleId, safeStart);
  };

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="Biblioteca de Numeração"
      style={{
        transform: shiftX !== 0 ? `translateX(${Math.round(shiftX)}px)` : undefined,
        maxHeight: maxHeight ? `${Math.round(maxHeight)}px` : undefined,
      }}
      className={`absolute ${align === 'right' ? 'right-0' : 'left-0'} ${
        openUp ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
      } z-[9999] w-[368px] max-w-[calc(100vw-16px)] bg-[#FFFFFF] dark:bg-[#161F30] text-[#1E293B] dark:text-[#F1F5F9] border border-[#94A3B8] dark:border-[#334155] ring-1 ring-slate-900/5 dark:ring-white/10 rounded-xl shadow-[0_14px_34px_-6px_rgba(15,23,42,0.22)] dark:shadow-[0_20px_44px_-8px_rgba(0,0,0,0.7)] overflow-y-auto overflow-x-hidden select-none`}
    >
      <div className="px-3 py-2 bg-[#F1F5F9] dark:bg-[#111927] border-b border-[#CBD5E1] dark:border-[#233046]">
        <p className="text-xs font-semibold text-[#003865] dark:text-[#7CC4FF] leading-none">
          Biblioteca de Numeração
        </p>
      </div>

      <div className="p-2.5 grid grid-cols-5 gap-1.5">
        {NUMBERING_LIBRARY.map((item) => {
          const isActive = activeNumbering === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              data-list-row-btn="true"
              onMouseDown={onKeepFocus}
              onClick={() => onSelectNumbering(item.id, 1)}
              title={item.label}
              aria-label={item.label}
              className={`h-[68px] w-full px-1.5 py-1.5 flex flex-col justify-center rounded-md border transition-colors cursor-pointer !opacity-100 ${
                isActive
                  ? 'border-[#0F62FE] dark:border-[#60A5FA] ring-1 ring-[#0F62FE]/50 dark:ring-[#60A5FA]/50 bg-[#EFF5FF] dark:bg-[#1E2E4A] text-[#003865] dark:text-white'
                  : 'border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111927] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] hover:border-[#0F62FE] dark:hover:border-[#60A5FA] text-[#1E293B] dark:text-[#E2E8F0]'
              }`}
            >
              {item.id === 'none' ? (
                <span className="text-xs font-normal text-center w-full">Nenhum</span>
              ) : (
                <div className="w-full space-y-1">
                  {item.samples.map((marker, idx) => (
                    <div key={idx} className="flex items-center gap-1 leading-none">
                      <span className="text-[10px] font-medium tabular-nums shrink-0 min-w-[14px] text-left">
                        {marker}
                      </span>
                      <span className="h-[1px] flex-1 bg-slate-400 dark:bg-slate-500" />
                    </div>
                  ))}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Footer: Personalizar Números */}
      <div className="border-t border-[#E0E4EC] dark:border-[#233046]">
        <button
          type="button"
          data-list-row-btn="true"
          onMouseDown={onKeepFocus}
          onClick={() => setShowCustom((v) => !v)}
          className="w-full px-3 py-2 flex items-center gap-2 text-xs text-[#1E293B] dark:text-[#F1F5F9] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] transition-colors text-left cursor-pointer !opacity-100"
        >
          <ListOrdered className="w-3.5 h-3.5 text-[#0F62FE] dark:text-[#60A5FA]" />
          <span>
            <u>P</u>ersonalizar Números
          </span>
        </button>

        {showCustom && (
          <form
            onSubmit={handleApplyCustom}
            className="px-3 pb-3 pt-2 bg-[#F1F5F9] dark:bg-[#111927] border-t border-[#CBD5E1] dark:border-[#233046] space-y-2 text-xs"
          >
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Estilo</span>
                <select
                  value={customFormat}
                  onChange={(e) => setCustomFormat(e.target.value as CustomFormatKind)}
                  className="w-full h-7 rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#161F30] px-1.5 text-xs text-[#1E293B] dark:text-[#F1F5F9]"
                >
                  <option value="decimal">1, 2, 3...</option>
                  <option value="lower-alpha">a, b, c...</option>
                  <option value="upper-alpha">A, B, C...</option>
                  <option value="upper-roman">I, II, III...</option>
                  <option value="lower-roman">i, ii, iii...</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Separador</span>
                <select
                  value={customSep}
                  onChange={(e) => setCustomSep(e.target.value as CustomSepKind)}
                  className="w-full h-7 rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#161F30] px-1.5 text-xs text-[#1E293B] dark:text-[#F1F5F9]"
                >
                  <option value="dot">Ponto (1.)</option>
                  <option value="paren">Parêntese (1))</option>
                  <option value="dash">Hífen (1-)</option>
                  <option value="plain">Nenhum (1)</option>
                </select>
              </label>
            </div>

            <div className="flex items-end justify-between gap-2">
              <label className="block space-y-1 flex-1">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">Iniciar em</span>
                <input
                  type="number"
                  min={1}
                  max={999}
                  value={customStart}
                  onChange={(e) => setCustomStart(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full h-7 rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#161F30] px-2 text-xs text-[#1E293B] dark:text-[#F1F5F9] tabular-nums"
                />
              </label>
              <button
                type="submit"
                className="h-7 px-3 rounded bg-[#0F62FE] hover:bg-[#0043CE] text-white font-semibold text-xs cursor-pointer !opacity-100"
              >
                Aplicar
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
