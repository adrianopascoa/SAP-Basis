import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { WORD_FONT_FAMILIES } from './NoteListMenus';
import {
  SYMBOL_SUBSETS,
  getSymbolDecimalCode,
  getSymbolHexCode,
  getSymbolUnicodeName,
  parseCharacterCodeInput,
} from '../../utils/notebookSymbols';

interface SymbolPickerModalProps {
  isOpen: boolean;
  recentSymbols: string[];
  onInsertSymbol: (symbol: string, fontFamily: string) => void;
  onClose: () => void;
}

export const SymbolPickerModal: React.FC<SymbolPickerModalProps> = ({
  isOpen,
  recentSymbols,
  onInsertSymbol,
  onClose,
}) => {
  const [selectedFont, setSelectedFont] = useState<string>('(texto normal)');
  const [selectedSubsetId, setSelectedSubsetId] = useState<string>('currency');
  const [selectedSymbol, setSelectedSymbol] = useState<string>('€');
  const [codeRadix, setCodeRadix] = useState<'hex' | 'dec'>('hex');
  const [codeInput, setCodeInput] = useState<string>('20AC');

  const activeSubset = useMemo(
    () => SYMBOL_SUBSETS.find((s) => s.id === selectedSubsetId) || SYMBOL_SUBSETS[0],
    [selectedSubsetId]
  );

  useEffect(() => {
    setCodeInput(
      codeRadix === 'hex'
        ? getSymbolHexCode(selectedSymbol)
        : getSymbolDecimalCode(selectedSymbol)
    );
  }, [codeRadix, selectedSymbol]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const fontStyleValue = selectedFont === '(texto normal)' ? undefined : selectedFont;

  const handleSelectCell = (sym: string) => {
    setSelectedSymbol(sym);
  };

  const handleCodeInputChange = (raw: string) => {
    setCodeInput(raw);
    const parsed = parseCharacterCodeInput(raw, codeRadix);
    if (parsed) {
      setSelectedSymbol(parsed);
      const ownerSubset = SYMBOL_SUBSETS.find((sub) => sub.symbols.includes(parsed));
      if (ownerSubset) {
        setSelectedSubsetId(ownerSubset.id);
      }
    }
  };

  const handleInsertAndClose = (symToInsert = selectedSymbol) => {
    if (!symToInsert) return;
    onInsertSymbol(symToInsert, selectedFont);
    onClose();
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="nb-symbol-modal-title"
      className="fixed inset-0 z-[80] bg-slate-950/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[660px] bg-[#F3F4F6] dark:bg-[#161F30] border border-[#94A3B8] dark:border-[#334155] ring-1 ring-slate-900/10 dark:ring-white/10 rounded-xl shadow-[0_24px_48px_-12px_rgba(15,23,42,0.32)] dark:shadow-[0_24px_54px_-12px_rgba(0,0,0,0.78)] overflow-hidden text-[#1E293B] dark:text-[#F1F5F9]">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-white dark:bg-[#111927] border-b border-[#E0E4EC] dark:border-[#233046]">
          <h2
            id="nb-symbol-modal-title"
            className="text-sm font-semibold text-[#003865] dark:text-[#F1F5F9]"
          >
            Símbolo
          </h2>
          <button
            type="button"
            data-list-row-btn="true"
            onClick={onClose}
            aria-label="Fechar janela de símbolo"
            className="p-1 rounded text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1E2E4A]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-3.5 sm:p-4 space-y-3">
          {/* Font & Subset Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="flex items-center gap-2 text-xs">
              <span className="shrink-0 font-medium text-[#1E293B] dark:text-slate-200 underline underline-offset-2">
                Fonte:
              </span>
              <select
                aria-label="Fonte do símbolo"
                value={selectedFont}
                onChange={(e) => setSelectedFont(e.target.value)}
                className="flex-1 min-w-0 h-7 rounded border border-[#CBD5E1] dark:border-[#2B3B54] bg-white dark:bg-[#0D131D] px-2 text-xs text-[#1E293B] dark:text-[#F1F5F9] focus:border-[#0F62FE] focus:outline-none"
              >
                <option value="(texto normal)">(texto normal)</option>
                {WORD_FONT_FAMILIES.map((f) => (
                  <option key={f.label} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-2 text-xs">
              <span className="shrink-0 font-medium text-[#1E293B] dark:text-slate-200">
                Subconjunto:
              </span>
              <select
                aria-label="Subconjunto de símbolos"
                value={selectedSubsetId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setSelectedSubsetId(nextId);
                  const found = SYMBOL_SUBSETS.find((s) => s.id === nextId);
                  if (found?.symbols[0]) {
                    setSelectedSymbol(found.symbols[0]);
                  }
                }}
                className="flex-1 min-w-0 h-7 rounded border border-[#CBD5E1] dark:border-[#2B3B54] bg-white dark:bg-[#0D131D] px-2 text-xs text-[#1E293B] dark:text-[#F1F5F9] focus:border-[#0F62FE] focus:outline-none"
              >
                {SYMBOL_SUBSETS.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Scrollable Symbol Grid */}
          <div className="border border-[#94A3B8] dark:border-[#2B3B54] bg-white dark:bg-[#0D131D] rounded max-h-[220px] overflow-y-auto">
            <div className="grid grid-cols-8 sm:grid-cols-12 md:grid-cols-[repeat(19,minmax(0,1fr))]">
              {activeSubset.symbols.map((sym, idx) => {
                const isSelected = selectedSymbol === sym;
                return (
                  <button
                    key={`${activeSubset.id}-${idx}-${sym}`}
                    type="button"
                    data-list-row-btn="true"
                    onClick={() => handleSelectCell(sym)}
                    onDoubleClick={() => handleInsertAndClose(sym)}
                    title={`${getSymbolUnicodeName(sym)} (U+${getSymbolHexCode(sym)})`}
                    style={fontStyleValue ? { fontFamily: fontStyleValue } : undefined}
                    className={`h-8 flex items-center justify-center text-base border-r border-b border-[#CBD5E1] dark:border-[#233046] transition-colors !opacity-100 ${
                      isSelected
                        ? 'bg-[#0078D4] text-white ring-1 ring-inset ring-white/80 font-semibold'
                        : 'bg-white dark:bg-[#0D131D] text-[#1E293B] dark:text-[#F1F5F9] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A]'
                    }`}
                  >
                    {sym}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Recently Used Symbols Strip */}
          <div className="space-y-1">
            <p className="text-xs font-medium text-[#1E293B] dark:text-slate-200">
              Símbolos usados recentemente:
            </p>
            <div className="border border-[#94A3B8] dark:border-[#2B3B54] bg-white dark:bg-[#0D131D] rounded overflow-x-auto">
              <div className="grid grid-cols-10 sm:grid-cols-[repeat(19,minmax(0,1fr))] min-w-[320px]">
                {recentSymbols.map((sym, idx) => {
                  const isSelected = selectedSymbol === sym;
                  return (
                    <button
                      key={`recent-${idx}-${sym}`}
                      type="button"
                      data-list-row-btn="true"
                      onClick={() => handleSelectCell(sym)}
                      onDoubleClick={() => handleInsertAndClose(sym)}
                      title={`${getSymbolUnicodeName(sym)} (U+${getSymbolHexCode(sym)})`}
                      style={fontStyleValue ? { fontFamily: fontStyleValue } : undefined}
                      className={`h-8 flex items-center justify-center text-base border-r border-[#CBD5E1] dark:border-[#233046] last:border-r-0 transition-colors !opacity-100 ${
                        isSelected
                          ? 'bg-[#0078D4] text-white font-semibold'
                          : 'bg-white dark:bg-[#0D131D] text-[#1E293B] dark:text-[#F1F5F9] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A]'
                      }`}
                    >
                      {sym}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Unicode Info + Character Code + Action Buttons */}
          <div className="pt-1 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="text-xs space-y-0.5 min-w-0">
              <p className="text-slate-600 dark:text-slate-400">Nome Unicode:</p>
              <p className="font-medium text-[#1E293B] dark:text-[#F1F5F9] truncate">
                {getSymbolUnicodeName(selectedSymbol)}
              </p>
            </div>

            <div className="flex flex-col items-stretch sm:items-end gap-2.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <label className="flex items-center gap-1.5">
                  <span className="text-[#1E293B] dark:text-slate-200">
                    Código do caractere:
                  </span>
                  <input
                    type="text"
                    value={codeInput}
                    onChange={(e) => handleCodeInputChange(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleInsertAndClose(selectedSymbol);
                      }
                    }}
                    className="w-20 h-7 rounded border border-[#CBD5E1] dark:border-[#2B3B54] bg-white dark:bg-[#0D131D] px-2 font-mono text-xs text-[#1E293B] dark:text-[#F1F5F9] focus:border-[#0F62FE] focus:outline-none"
                  />
                </label>

                <label className="flex items-center gap-1.5">
                  <span className="text-[#1E293B] dark:text-slate-200">de:</span>
                  <select
                    aria-label="Formato do código do caractere"
                    value={codeRadix}
                    onChange={(e) => setCodeRadix(e.target.value as 'hex' | 'dec')}
                    className="h-7 rounded border border-[#CBD5E1] dark:border-[#2B3B54] bg-white dark:bg-[#0D131D] px-2 text-xs text-[#1E293B] dark:text-[#F1F5F9] focus:border-[#0F62FE] focus:outline-none"
                  >
                    <option value="hex">Unicode (hexa)</option>
                    <option value="dec">Unicode (decimal)</option>
                  </select>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  data-list-row-btn="true"
                  onClick={() => handleInsertAndClose(selectedSymbol)}
                  className="px-4 py-1.5 rounded text-xs font-semibold text-white bg-[#0F62FE] hover:bg-[#0043CE] border border-[#0043CE] shadow-xs !opacity-100"
                >
                  <span className="underline underline-offset-2">I</span>nserir
                </button>
                <button
                  type="button"
                  data-list-row-btn="true"
                  onClick={onClose}
                  className="px-4 py-1.5 rounded text-xs font-medium text-[#1E293B] dark:text-slate-200 bg-white dark:bg-[#111927] border border-[#CBD5E1] dark:border-[#2B3B54] hover:bg-slate-50 dark:hover:bg-[#1E2E4A] !opacity-100"
                >
                  Cancelar
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
