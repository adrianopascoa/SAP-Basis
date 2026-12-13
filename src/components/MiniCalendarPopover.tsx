import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface MiniCalendarPopoverProps {
  value: string;
  onSelect: (formattedDate: string) => void;
  onClose: () => void;
  containerRef: React.RefObject<HTMLDivElement | null>;
  align?: 'left' | 'right';
  fallbackMonthValue?: string;
}

const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

const WEEKDAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

export function parseSapDate(raw: string): Date | null {
  const trimmed = raw.trim();
  const match = /^(\d{2})[./-](\d{2})[./-](\d{4})$/.exec(trimmed);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]) - 1;
  const year = Number(match[3]);
  const date = new Date(year, month, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

export function formatSapDate(date: Date): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}.${mm}.${yyyy}`;
}

export const MiniCalendarPopover: React.FC<MiniCalendarPopoverProps> = ({
  value,
  onSelect,
  onClose,
  containerRef,
  align = 'left',
  fallbackMonthValue,
}) => {
  const parsedValue = parseSapDate(value);
  const initialDate =
    parsedValue || (fallbackMonthValue ? parseSapDate(fallbackMonthValue) : null) || new Date();

  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());

  useEffect(() => {
    const handleMouseDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        onClose();
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [containerRef, onClose]);

  const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const today = new Date();

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const cells: Array<{ day: number | null }> = [];
  for (let i = 0; i < firstDayOfMonth; i++) {
    cells.push({ day: null });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ day: d });
  }

  return (
    <div
      role="dialog"
      aria-label="Selecionar data"
      className={`absolute top-full mt-1.5 z-50 w-[256px] rounded-xl overflow-hidden select-none bg-[#FFFFFF] dark:bg-[#161F30] text-[#1E293B] dark:text-[#F1F5F9] border border-[#94A3B8] dark:border-[#334155] ring-1 ring-slate-900/10 dark:ring-white/10 shadow-[0_16px_38px_-6px_rgba(15,23,42,0.22),0_4px_12px_-2px_rgba(15,23,42,0.08)] dark:shadow-[0_20px_44px_-8px_rgba(0,0,0,0.7)] ${
        align === 'right' ? 'right-0' : 'left-0'
      }`}
    >
      <div className="px-3 py-2 bg-[#F1F5F9] dark:bg-[#111927] border-b border-[#CBD5E1] dark:border-[#233046] flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-[#003865] dark:text-[#7CC4FF]">
          Data
        </span>
        <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 tabular-nums">
          {parsedValue ? formatSapDate(parsedValue) : 'Selecione'}
        </span>
      </div>

      <div className="p-2.5">
        <div className="flex items-center justify-between gap-1 pb-2 mb-1.5 border-b border-[#E0E4EC] dark:border-[#233046]">
          <button
            type="button"
            data-list-row-btn="true"
            onClick={handlePrevMonth}
            aria-label="Mês anterior"
            className="p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] hover:text-[#003865] dark:hover:text-white transition-colors !opacity-100 cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>

          <span className="text-xs font-semibold text-[#003865] dark:text-[#F1F5F9] select-none">
            {MONTH_NAMES[viewMonth]} {viewYear}
          </span>

          <button
            type="button"
            data-list-row-btn="true"
            onClick={handleNextMonth}
            aria-label="Próximo mês"
            className="p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] hover:text-[#003865] dark:hover:text-white transition-colors !opacity-100 cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-7 gap-0.5 text-center mb-1">
          {WEEKDAYS.map((wd, idx) => (
            <span
              key={idx}
              className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 py-0.5 select-none"
            >
              {wd}
            </span>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-0.5 text-center">
          {cells.map((cell, idx) => {
            if (cell.day === null) {
              return <span key={`empty-${idx}`} className="h-7" />;
            }

            const dayNum = cell.day;
            const isSelected =
              parsedValue !== null &&
              parsedValue.getFullYear() === viewYear &&
              parsedValue.getMonth() === viewMonth &&
              parsedValue.getDate() === dayNum;

            const isToday =
              today.getFullYear() === viewYear &&
              today.getMonth() === viewMonth &&
              today.getDate() === dayNum;

            return (
              <button
                key={dayNum}
                type="button"
                data-list-row-btn="true"
                onClick={() => {
                  onSelect(formatSapDate(new Date(viewYear, viewMonth, dayNum)));
                  onClose();
                }}
                className={`h-7 w-full rounded-md text-xs tabular-nums transition-colors !opacity-100 cursor-pointer ${
                  isSelected
                    ? 'bg-[#0F62FE] text-white font-semibold'
                    : isToday
                      ? 'border border-[#0F62FE] text-[#0F62FE] dark:text-[#60A5FA] font-semibold hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A]'
                      : 'text-[#1E293B] dark:text-[#E2E8F0] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A]'
                }`}
              >
                {dayNum}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-center justify-between px-3 py-2 bg-[#F1F5F9] dark:bg-[#111927] border-t border-[#CBD5E1] dark:border-[#233046]">
        <button
          type="button"
          data-list-row-btn="true"
          onClick={() => {
            onSelect('');
            onClose();
          }}
          className="text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-[#DA1E28] dark:hover:text-rose-400 px-1.5 py-0.5 rounded transition-colors !opacity-100 cursor-pointer"
        >
          Limpar
        </button>

        <button
          type="button"
          data-list-row-btn="true"
          onClick={() => {
            onSelect(formatSapDate(new Date()));
            onClose();
          }}
          className="text-[11px] font-semibold text-[#0F62FE] dark:text-[#60A5FA] hover:underline px-1.5 py-0.5 rounded !opacity-100 cursor-pointer"
        >
          Hoje
        </button>
      </div>
    </div>
  );
};
