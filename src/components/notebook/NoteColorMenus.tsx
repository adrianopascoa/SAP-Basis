import React, { useState } from 'react';
import { Palette } from 'lucide-react';
import { useMenuViewportClamp } from './useMenuViewportClamp';

export const THEME_BASE_COLORS = [
  '#FFFFFF',
  '#000000',
  '#E7E6E6',
  '#44546A',
  '#5B9BD5',
  '#ED7D31',
  '#E04A2A',
  '#FFC000',
  '#8064A2',
  '#70AD47',
];

export const THEME_SHADE_COLUMNS: string[][] = [
  ['#F2F2F2', '#D8D8D8', '#BFBFBF', '#A5A5A5', '#7F7F7F'],
  ['#7F7F7F', '#595959', '#3F3F3F', '#262626', '#0C0C0C'],
  ['#D0CECE', '#AEABAB', '#757070', '#3A3838', '#171616'],
  ['#D6DCE4', '#ADB9CA', '#8496B0', '#323E4F', '#222A35'],
  ['#DDEBF7', '#BDD7EE', '#9BC2E6', '#2F75B5', '#1F4E78'],
  ['#FCE4D6', '#F8CBAD', '#F4B084', '#C65911', '#833C0C'],
  ['#FBE5D6', '#F4B084', '#EA7B58', '#B83316', '#7A200D'],
  ['#FFF2CC', '#FFE699', '#FFD966', '#BF9000', '#806000'],
  ['#EDE7F6', '#D1C4E9', '#B39DDB', '#5E4B8B', '#3E2F60'],
  ['#E2EFDA', '#C6E0B4', '#A9D08E', '#548235', '#375623'],
];

export const STANDARD_FONT_COLORS = [
  '#C00000',
  '#FF0000',
  '#FFC000',
  '#FFFF00',
  '#92D050',
  '#00B050',
  '#00B0F0',
  '#0070C0',
  '#002060',
  '#7030A0',
];

export const HIGHLIGHT_PALETTE_ROWS: string[][] = [
  ['#FFFF00', '#00FF00', '#00FFFF', '#FF00FF', '#0000FF'],
  ['#FF0000', '#000080', '#008080', '#008000', '#800080'],
  ['#800000', '#808000', '#808080', '#C0C0C0', '#000000'],
  ['#FFFF99', '#CCFFCC', '#CCFFFF', '#FF99CC', '#99CCFF'],
  ['#FFCC00', '#92D050', '#33CCCC', '#CC99FF', '#00B0F0'],
  ['#DCE6F1', '#F2DCDB', '#EBF1DE', '#E4DFEC', '#FDE9D9'],
  ['#B8CCE4', '#E6B8B7', '#D8E4BC', '#CCC0DA', '#FCD5B4'],
  ['#95B3D7', '#D99594', '#C4D79B', '#B1A0C7', '#FABF8F'],
];

interface FontColorDropdownProps {
  activeColor: string;
  onSelectColor: (color: string) => void;
  onKeepFocus: (e: React.MouseEvent) => void;
  align?: 'left' | 'right';
}

export const FontColorDropdown: React.FC<FontColorDropdownProps> = ({
  activeColor,
  onSelectColor,
  onKeepFocus,
  align = 'left',
}) => {
  const [showCustomPicker, setShowCustomPicker] = useState(false);
  const [customHex, setCustomHex] = useState(
    /^#[0-9a-f]{6}$/i.test(activeColor) ? activeColor : '#0F62FE'
  );

  const { menuRef, shiftX, openUp, maxHeight } = useMenuViewportClamp([align, showCustomPicker]);

  const normalizedActive = activeColor.toUpperCase();

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="Cor da fonte"
      style={{
        transform: shiftX !== 0 ? `translateX(${Math.round(shiftX)}px)` : undefined,
        maxHeight: maxHeight ? `${Math.round(maxHeight)}px` : undefined,
      }}
      className={`absolute ${align === 'right' ? 'right-0' : 'left-0'} ${
        openUp ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
      } z-[9999] w-[254px] max-w-[calc(100vw-16px)] bg-white dark:bg-[#161F30] text-[#1E293B] dark:text-slate-100 border border-[#CBD5E1] dark:border-[#334155] rounded-lg shadow-xl dark:shadow-2xl overflow-y-auto overflow-x-hidden select-none text-xs`}
    >
      {/* Automática */}
      <div className="p-1.5 border-b border-[#E0E4EC] dark:border-[#233046]">
        <button
          type="button"
          role="menuitem"
          data-list-row-btn="true"
          onMouseDown={onKeepFocus}
          onClick={() => onSelectColor('inherit')}
          className={`w-full flex items-center gap-2.5 px-2 py-1.5 rounded hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] text-left transition-colors !opacity-100 ${
            activeColor === 'inherit'
              ? 'bg-[#EFF5FF] dark:bg-[#17263E] ring-1 ring-[#0F62FE]/50 dark:ring-[#38BDF8]/60'
              : ''
          }`}
        >
          <span className="w-4 h-4 rounded-[2px] bg-[#1E293B] dark:bg-slate-100 border border-slate-400 dark:border-slate-500 shrink-0" />
          <span className="text-[#1E293B] dark:text-slate-100">
            <u>A</u>utomática
          </span>
        </button>
      </div>

      {/* Cores do Tema */}
      <div className="p-2.5 space-y-2 border-b border-[#E0E4EC] dark:border-[#233046]">
        <p className="text-[11px] font-semibold text-[#003865] dark:text-[#7CC4FF] leading-none">
          Cores do Tema
        </p>

        {/* Base 10 theme colors */}
        <div className="grid grid-cols-10 gap-1">
          {THEME_BASE_COLORS.map((hex) => {
            const isSel = normalizedActive === hex.toUpperCase();
            return (
              <button
                key={hex}
                type="button"
                role="menuitem"
                data-list-row-btn="true"
                title={hex}
                aria-label={`Cor do tema ${hex}`}
                onMouseDown={onKeepFocus}
                onClick={() => onSelectColor(hex)}
                className={`w-5 h-5 rounded-[2px] border transition-transform hover:scale-110 hover:z-10 !opacity-100 ${
                  isSel
                    ? 'ring-2 ring-[#0F62FE] dark:ring-white border-white dark:border-black z-10'
                    : 'border-[#CBD5E1] dark:border-[#475569] hover:border-[#003865] dark:hover:border-white'
                }`}
                style={{ backgroundColor: hex }}
              />
            );
          })}
        </div>

        {/* 10 columns x 5 shade rows */}
        <div className="grid grid-cols-10 gap-1">
          {THEME_SHADE_COLUMNS.map((col, colIdx) => (
            <div key={colIdx} className="flex flex-col">
              {col.map((hex, rowIdx) => {
                const isSel = normalizedActive === hex.toUpperCase();
                return (
                  <button
                    key={`${colIdx}-${rowIdx}-${hex}`}
                    type="button"
                    role="menuitem"
                    data-list-row-btn="true"
                    title={hex}
                    aria-label={`Tonalidade ${hex}`}
                    onMouseDown={onKeepFocus}
                    onClick={() => onSelectColor(hex)}
                    className={`w-5 h-4 border-x border-[#E2E8F0] dark:border-[#334155] first:border-t last:border-b transition-transform hover:scale-110 hover:z-10 hover:ring-1 hover:ring-[#0F62FE] dark:hover:ring-white !opacity-100 ${
                      isSel ? 'ring-2 ring-[#0F62FE] dark:ring-white z-10' : ''
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Cores Padrão */}
      <div className="p-2.5 space-y-2 border-b border-[#E0E4EC] dark:border-[#233046]">
        <p className="text-[11px] font-semibold text-[#003865] dark:text-[#7CC4FF] leading-none">
          Cores Padrão
        </p>
        <div className="grid grid-cols-10 gap-1">
          {STANDARD_FONT_COLORS.map((hex) => {
            const isSel = normalizedActive === hex.toUpperCase();
            return (
              <button
                key={hex}
                type="button"
                role="menuitem"
                data-list-row-btn="true"
                title={hex}
                aria-label={`Cor padrão ${hex}`}
                onMouseDown={onKeepFocus}
                onClick={() => onSelectColor(hex)}
                className={`w-5 h-5 rounded-[2px] border transition-transform hover:scale-110 hover:z-10 !opacity-100 ${
                  isSel
                    ? 'ring-2 ring-[#0F62FE] dark:ring-white border-white dark:border-black z-10'
                    : 'border-[#CBD5E1] dark:border-[#475569] hover:border-[#003865] dark:hover:border-white'
                }`}
                style={{ backgroundColor: hex }}
              />
            );
          })}
        </div>
      </div>

      {/* Mais Cores... */}
      <div className="bg-[#F8FAFC] dark:bg-[#111927] p-1.5">
        <button
          type="button"
          role="menuitem"
          data-list-row-btn="true"
          onMouseDown={onKeepFocus}
          onClick={() => setShowCustomPicker((v) => !v)}
          className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] text-left text-[#1E293B] dark:text-slate-100 transition-colors !opacity-100"
        >
          <Palette className="w-4 h-4 text-[#0F62FE] dark:text-[#60A5FA] shrink-0" />
          <span>
            <u>M</u>ais Cores...
          </span>
        </button>

        {showCustomPicker && (
          <div className="mt-1.5 pt-2 px-1.5 pb-1 border-t border-[#E0E4EC] dark:border-[#233046] flex items-center gap-1.5">
            <input
              type="color"
              value={customHex}
              onChange={(e) => setCustomHex(e.target.value)}
              aria-label="Selecionar cor personalizada"
              className="w-7 h-7 rounded border border-[#CBD5E1] dark:border-[#334155] bg-transparent cursor-pointer p-0 shrink-0"
            />
            <input
              type="text"
              value={customHex}
              onChange={(e) => setCustomHex(e.target.value)}
              maxLength={7}
              aria-label="Código hexadecimal da cor"
              className="flex-1 min-w-0 h-7 rounded border border-[#CBD5E1] dark:border-[#334155] bg-white dark:bg-[#0F172A] px-2 text-[11px] font-mono text-[#1E293B] dark:text-slate-100 focus:border-[#0F62FE] focus:outline-none"
            />
            <button
              type="button"
              data-list-row-btn="true"
              onMouseDown={onKeepFocus}
              onClick={() => {
                if (/^#[0-9a-f]{3,6}$/i.test(customHex.trim())) {
                  onSelectColor(customHex.trim());
                }
              }}
              className="px-2.5 h-7 rounded bg-[#0F62FE] hover:bg-[#0043CE] text-[11px] font-semibold text-white shrink-0 !opacity-100"
            >
              OK
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

interface HighlightColorDropdownProps {
  activeColor: string;
  onSelectColor: (color: string) => void;
  onKeepFocus: (e: React.MouseEvent) => void;
  align?: 'left' | 'right';
}

export const HighlightColorDropdown: React.FC<HighlightColorDropdownProps> = ({
  activeColor,
  onSelectColor,
  onKeepFocus,
  align = 'left',
}) => {
  const { menuRef, shiftX, openUp, maxHeight } = useMenuViewportClamp([align]);
  const normalizedActive = activeColor.toUpperCase();

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="Cor do realce"
      style={{
        transform: shiftX !== 0 ? `translateX(${Math.round(shiftX)}px)` : undefined,
        maxHeight: maxHeight ? `${Math.round(maxHeight)}px` : undefined,
      }}
      className={`absolute ${align === 'right' ? 'right-0' : 'left-0'} ${
        openUp ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
      } z-[9999] w-[192px] max-w-[calc(100vw-16px)] bg-white dark:bg-[#161F30] text-[#1E293B] dark:text-slate-100 border border-[#CBD5E1] dark:border-[#334155] rounded-lg shadow-xl dark:shadow-2xl overflow-y-auto overflow-x-hidden select-none text-xs`}
    >
      <div className="p-2 space-y-1.5">
        {HIGHLIGHT_PALETTE_ROWS.map((row, rIdx) => (
          <div key={rIdx} className="grid grid-cols-5 gap-1.5">
            {row.map((hex) => {
              const isSel = normalizedActive === hex.toUpperCase();
              return (
                <button
                  key={`${rIdx}-${hex}`}
                  type="button"
                  role="menuitem"
                  data-list-row-btn="true"
                  title={hex}
                  aria-label={`Realce ${hex}`}
                  onMouseDown={onKeepFocus}
                  onClick={() => onSelectColor(hex)}
                  className={`h-7 w-full rounded-[2px] border transition-transform hover:scale-105 hover:z-10 !opacity-100 ${
                    isSel
                      ? 'ring-2 ring-[#0F62FE] dark:ring-white border-white dark:border-black z-10'
                      : 'border-[#CBD5E1] dark:border-[#475569] hover:border-[#003865] dark:hover:border-white'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              );
            })}
          </div>
        ))}
      </div>

      <div className="border-t border-[#E0E4EC] dark:border-[#233046] bg-[#F8FAFC] dark:bg-[#111927] p-1">
        <button
          type="button"
          role="menuitem"
          data-list-row-btn="true"
          onMouseDown={onKeepFocus}
          onClick={() => onSelectColor('transparent')}
          className={`w-full px-3 py-1.5 rounded hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] text-center text-[#1E293B] dark:text-slate-100 transition-colors !opacity-100 ${
            activeColor === 'transparent'
              ? 'bg-[#EFF5FF] dark:bg-[#17263E] ring-1 ring-[#0F62FE]/50 dark:ring-[#38BDF8]/60'
              : ''
          }`}
        >
          <u>S</u>em cores
        </button>
      </div>
    </div>
  );
};
