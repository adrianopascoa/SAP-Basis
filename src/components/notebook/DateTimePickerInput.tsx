import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, ChevronLeft, ChevronRight, Clock } from 'lucide-react';

export interface DateTimeParts {
  year: number;
  month: number; // 0-11
  day: number; // 1-31
  hour: number; // 0-23
  minute: number; // 0-59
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
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);

const pad2 = (n: number) => String(n).padStart(2, '0');

export function parseLocalDateTimeValue(raw: string): DateTimeParts | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(raw.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const check = new Date(year, month, day, hour, minute);
  if (
    check.getFullYear() !== year ||
    check.getMonth() !== month ||
    check.getDate() !== day ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return null;
  }
  return { year, month, day, hour, minute };
}

export function formatLocalDateTimeValue(parts: DateTimeParts): string {
  return `${parts.year}-${pad2(parts.month + 1)}-${pad2(parts.day)}T${pad2(parts.hour)}:${pad2(
    parts.minute
  )}`;
}

export function formatDisplayDateTime(raw: string): string {
  const parts = parseLocalDateTimeValue(raw);
  if (!parts) return '';
  return `${pad2(parts.day)}/${pad2(parts.month + 1)}/${parts.year} ${pad2(parts.hour)}:${pad2(
    parts.minute
  )}`;
}

export function parseDisplayDateTime(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const match = /^(\d{2})[./-](\d{2})[./-](\d{4})(?:\s+(\d{2}):(\d{2}))?$/.exec(trimmed);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]) - 1;
  const year = Number(match[3]);
  const hour = match[4] !== undefined ? Number(match[4]) : 9;
  const minute = match[5] !== undefined ? Number(match[5]) : 0;
  const check = new Date(year, month, day, hour, minute);
  if (
    check.getFullYear() !== year ||
    check.getMonth() !== month ||
    check.getDate() !== day ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return null;
  }
  return formatLocalDateTimeValue({ year, month, day, hour, minute });
}

interface CalendarCell {
  year: number;
  month: number;
  day: number;
  isCurrentMonth: boolean;
}

function buildCalendarCells(viewYear: number, viewMonth: number): CalendarCell[] {
  const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const prevMonthDate = new Date(viewYear, viewMonth, 0);
  const daysInPrevMonth = prevMonthDate.getDate();
  const prevYear = prevMonthDate.getFullYear();
  const prevMonth = prevMonthDate.getMonth();

  const nextMonthDate = new Date(viewYear, viewMonth + 1, 1);
  const nextYear = nextMonthDate.getFullYear();
  const nextMonth = nextMonthDate.getMonth();

  const cells: CalendarCell[] = [];

  for (let i = firstDayOfWeek - 1; i >= 0; i--) {
    cells.push({
      year: prevYear,
      month: prevMonth,
      day: daysInPrevMonth - i,
      isCurrentMonth: false,
    });
  }

  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({
      year: viewYear,
      month: viewMonth,
      day: d,
      isCurrentMonth: true,
    });
  }

  let nextDay = 1;
  while (cells.length < 42) {
    cells.push({
      year: nextYear,
      month: nextMonth,
      day: nextDay++,
      isCurrentMonth: false,
    });
  }

  return cells;
}

function useSmoothWheelScroll(
  ref: React.RefObject<HTMLDivElement | null>,
  active: boolean
) {
  useEffect(() => {
    if (!active) return;
    const el = ref.current;
    if (!el) return;

    let targetScrollTop = el.scrollTop;
    let rafId: number | null = null;
    let lastTime = 0;

    const stopAnimation = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      targetScrollTop = el.scrollTop;
    };

    const step = (now: number) => {
      const dt = lastTime ? Math.min((now - lastTime) / 1000, 0.05) : 0.016;
      lastTime = now;

      const diff = targetScrollTop - el.scrollTop;
      if (Math.abs(diff) < 0.35) {
        el.scrollTop = targetScrollTop;
        rafId = null;
        lastTime = 0;
        return;
      }

      const factor = 1 - Math.exp(-dt * 13);
      el.scrollTop += diff * factor;
      rafId = requestAnimationFrame(step);
    };

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();

      const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
      if (maxScroll === 0) return;

      let rawDelta = e.deltaY;
      if (e.deltaMode === 1) {
        rawDelta *= 28;
      } else if (e.deltaMode === 2) {
        rawDelta *= el.clientHeight;
      }

      // Smoothly dampen discrete mouse-wheel notches (~1-1.5 items/notch) while keeping trackpads fluid
      const absDelta = Math.abs(rawDelta);
      const dampedDelta =
        absDelta >= 40
          ? Math.max(-56, Math.min(56, rawDelta * 0.44))
          : rawDelta * 0.78;

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (prefersReducedMotion) {
        stopAnimation();
        el.scrollTop = Math.max(0, Math.min(maxScroll, el.scrollTop + dampedDelta));
        targetScrollTop = el.scrollTop;
        return;
      }

      if (rafId === null) {
        targetScrollTop = el.scrollTop;
      }

      targetScrollTop = Math.max(0, Math.min(maxScroll, targetScrollTop + dampedDelta));

      if (rafId === null) {
        lastTime = 0;
        rafId = requestAnimationFrame(step);
      }
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    el.addEventListener('pointerdown', stopAnimation);
    el.addEventListener('touchstart', stopAnimation, { passive: true });

    return () => {
      el.removeEventListener('wheel', handleWheel);
      el.removeEventListener('pointerdown', stopAnimation);
      el.removeEventListener('touchstart', stopAnimation);
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
    };
  }, [ref, active]);
}

interface DateTimePickerInputProps {
  id?: string;
  value: string;
  onChange: (nextValue: string) => void;
  required?: boolean;
  ariaLabel?: string;
}

export const DateTimePickerInput: React.FC<DateTimePickerInputProps> = ({
  id,
  value,
  onChange,
  required = false,
  ariaLabel = 'Data e Hora',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [textValue, setTextValue] = useState(() => formatDisplayDateTime(value));
  const [isEditingText, setIsEditingText] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; ready: boolean }>({
    top: 0,
    left: 0,
    ready: false,
  });

  const triggerRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const hoursListRef = useRef<HTMLDivElement | null>(null);
  const minutesListRef = useRef<HTMLDivElement | null>(null);

  const parsed = useMemo(() => parseLocalDateTimeValue(value), [value]);

  const fallbackNow = useMemo(() => {
    const d = new Date();
    return {
      year: d.getFullYear(),
      month: d.getMonth(),
      day: d.getDate(),
      hour: d.getHours(),
      minute: d.getMinutes(),
    };
  }, []);

  const [viewYear, setViewYear] = useState(() => (parsed ?? fallbackNow).year);
  const [viewMonth, setViewMonth] = useState(() => (parsed ?? fallbackNow).month);

  useEffect(() => {
    if (!isEditingText) {
      setTextValue(formatDisplayDateTime(value));
    }
  }, [value, isEditingText]);

  useEffect(() => {
    if (isOpen && parsed) {
      setViewYear(parsed.year);
      setViewMonth(parsed.month);
    }
  }, [isOpen, parsed]);

  useSmoothWheelScroll(hoursListRef, isOpen);
  useSmoothWheelScroll(minutesListRef, isOpen);

  const updatePopoverPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const margin = 12;
    const popoverWidth = popoverRef.current?.offsetWidth || 384;
    const popoverHeight = popoverRef.current?.offsetHeight || 344;

    const spaceBelow = window.innerHeight - rect.bottom - margin;
    const spaceAbove = rect.top - margin;
    const openUpward = spaceBelow < popoverHeight && spaceAbove > spaceBelow;

    const rawTop = openUpward ? rect.top - popoverHeight - 6 : rect.bottom + 6;
    const clampedTop = Math.max(
      margin,
      Math.min(rawTop, window.innerHeight - popoverHeight - margin)
    );
    const clampedLeft = Math.max(
      margin,
      Math.min(rect.left, window.innerWidth - popoverWidth - margin)
    );

    setCoords({ top: clampedTop, left: clampedLeft, ready: true });
  }, []);

  useLayoutEffect(() => {
    if (!isOpen) return;
    updatePopoverPosition();

    const handleReposition = () => updatePopoverPosition();
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isOpen, updatePopoverPosition]);

  // Center selected hour & minute cleanly when opening
  useLayoutEffect(() => {
    if (!isOpen) return;
    const activeHour = parsed?.hour ?? 9;
    const activeMinute = parsed?.minute ?? 0;

    const centerSelected = (container: HTMLDivElement | null, attrValue: number) => {
      if (!container) return;
      const item = container.querySelector<HTMLButtonElement>(`[data-time-val="${attrValue}"]`);
      if (!item) return;
      const targetTop = item.offsetTop - container.clientHeight / 2 + item.clientHeight / 2;
      container.scrollTop = Math.max(0, targetTop);
    };

    centerSelected(hoursListRef.current, activeHour);
    centerSelected(minutesListRef.current, activeMinute);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      setIsOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const cells = useMemo(() => buildCalendarCells(viewYear, viewMonth), [viewYear, viewMonth]);
  const today = new Date();

  const applyParts = (next: Partial<DateTimeParts>) => {
    const base = parsed ?? {
      year: today.getFullYear(),
      month: today.getMonth(),
      day: today.getDate(),
      hour: today.getHours(),
      minute: 0,
    };
    const merged: DateTimeParts = { ...base, ...next };
    onChange(formatLocalDateTimeValue(merged));
  };

  const handleSelectHour = (h: number) => {
    applyParts({ hour: h });
    const container = hoursListRef.current;
    const item = container?.querySelector<HTMLButtonElement>(`[data-time-val="${h}"]`);
    if (container && item) {
      const targetTop = Math.max(
        0,
        item.offsetTop - container.clientHeight / 2 + item.clientHeight / 2
      );
      container.scrollTo({ top: targetTop, behavior: 'smooth' });
    }
  };

  const handleSelectMinute = (m: number) => {
    applyParts({ minute: m });
    const container = minutesListRef.current;
    const item = container?.querySelector<HTMLButtonElement>(`[data-time-val="${m}"]`);
    if (container && item) {
      const targetTop = Math.max(
        0,
        item.offsetTop - container.clientHeight / 2 + item.clientHeight / 2
      );
      container.scrollTo({ top: targetTop, behavior: 'smooth' });
    }
  };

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

  const handleToday = () => {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    applyParts({
      year: now.getFullYear(),
      month: now.getMonth(),
      day: now.getDate(),
    });
  };

  const handleNow = () => {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    onChange(
      formatLocalDateTimeValue({
        year: now.getFullYear(),
        month: now.getMonth(),
        day: now.getDate(),
        hour: now.getHours(),
        minute: now.getMinutes(),
      })
    );
  };

  const handleClear = () => {
    onChange('');
    setTextValue('');
  };

  const handleTextChange = (raw: string) => {
    setTextValue(raw);
    const parsedStr = parseDisplayDateTime(raw);
    if (parsedStr !== null) {
      onChange(parsedStr);
    }
  };

  const handleTextBlur = () => {
    setIsEditingText(false);
    const parsedStr = parseDisplayDateTime(textValue);
    if (parsedStr !== null) {
      if (parsedStr !== value) {
        onChange(parsedStr);
      }
      setTextValue(formatDisplayDateTime(parsedStr));
    } else {
      setTextValue(formatDisplayDateTime(value));
    }
  };

  const selectedDateLabel = parsed
    ? `${pad2(parsed.day)}/${pad2(parsed.month + 1)}/${parsed.year}`
    : 'Selecione';

  const selectedTimeLabel = parsed
    ? `${pad2(parsed.hour)}:${pad2(parsed.minute)}`
    : '--:--';

  const popover =
    isOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={popoverRef}
            data-datetime-popover="true"
            role="dialog"
            aria-label="Selecionar data e hora"
            style={{
              top: coords.top,
              left: coords.left,
              visibility: coords.ready ? 'visible' : 'hidden',
            }}
            className="fixed z-[9999] w-[384px] max-w-[calc(100vw-24px)] rounded-xl overflow-hidden select-none bg-[#FFFFFF] dark:bg-[#161F30] text-[#1E293B] dark:text-[#F1F5F9] border border-[#94A3B8] dark:border-[#334155] ring-1 ring-slate-900/10 dark:ring-white/10 shadow-[0_16px_38px_-6px_rgba(15,23,42,0.24),0_4px_12px_-2px_rgba(15,23,42,0.10)] dark:shadow-[0_20px_44px_-8px_rgba(0,0,0,0.72)]"
          >
            {/* Top Column Identifiers: Data | Hora | Minutos */}
            <div className="grid grid-cols-[1fr_64px_64px] bg-[#F1F5F9] dark:bg-[#111927] border-b border-[#CBD5E1] dark:border-[#233046]">
              <div className="px-3 py-2 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#003865] dark:text-[#7CC4FF]">
                  <Calendar className="w-3.5 h-3.5 text-[#0F62FE] dark:text-[#60A5FA]" />
                  <span>Data</span>
                </span>
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 tabular-nums">
                  {selectedDateLabel}
                </span>
              </div>

              <div className="px-1.5 py-2 border-l border-[#CBD5E1] dark:border-[#233046] flex items-center justify-center">
                <span className="text-[11px] font-semibold text-[#003865] dark:text-[#7CC4FF] whitespace-nowrap">
                  Hora
                </span>
              </div>

              <div className="px-1.5 py-2 border-l border-[#CBD5E1] dark:border-[#233046] flex items-center justify-center">
                <span className="text-[11px] font-semibold text-[#003865] dark:text-[#7CC4FF] whitespace-nowrap">
                  Minutos
                </span>
              </div>
            </div>

            {/* Body: Calendar | Hours | Minutes */}
            <div className="grid grid-cols-[1fr_64px_64px]">
              {/* Calendar column */}
              <div className="p-2.5">
                <div className="flex items-center justify-between gap-1 mb-2">
                  <button
                    type="button"
                    data-list-row-btn="true"
                    onClick={handlePrevMonth}
                    aria-label="Mês anterior"
                    className="p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] hover:text-[#003865] dark:hover:text-white transition-colors !opacity-100 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>

                  <span className="text-xs font-semibold text-[#003865] dark:text-[#F1F5F9] whitespace-nowrap">
                    {MONTH_NAMES[viewMonth]} de {viewYear}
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
                      className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 py-0.5"
                    >
                      {wd}
                    </span>
                  ))}
                </div>

                <div className="grid grid-cols-7 gap-0.5 text-center">
                  {cells.map((cell, idx) => {
                    const isSelected =
                      parsed !== null &&
                      parsed.year === cell.year &&
                      parsed.month === cell.month &&
                      parsed.day === cell.day;

                    const isToday =
                      today.getFullYear() === cell.year &&
                      today.getMonth() === cell.month &&
                      today.getDate() === cell.day;

                    return (
                      <button
                        key={`${cell.year}-${cell.month}-${cell.day}-${idx}`}
                        type="button"
                        data-list-row-btn="true"
                        onClick={() => {
                          setViewYear(cell.year);
                          setViewMonth(cell.month);
                          applyParts({
                            year: cell.year,
                            month: cell.month,
                            day: cell.day,
                          });
                        }}
                        className={`h-7 w-full rounded-md text-xs tabular-nums transition-colors !opacity-100 cursor-pointer ${
                          isSelected
                            ? 'bg-[#0F62FE] text-white font-semibold'
                            : isToday
                              ? 'border border-[#0F62FE] text-[#0F62FE] dark:text-[#60A5FA] font-semibold hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A]'
                              : cell.isCurrentMonth
                                ? 'text-[#1E293B] dark:text-[#E2E8F0] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A]'
                                : 'text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-[#1E2E4A]/70'
                        }`}
                      >
                        {cell.day}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Hours wheel column */}
              <div
                ref={hoursListRef}
                role="listbox"
                aria-label="Selecionar hora"
                className="h-[248px] overflow-y-auto overscroll-contain border-l border-[#E0E4EC] dark:border-[#233046] p-1.5 space-y-0.5 [scrollbar-width:thin]"
              >
                {HOURS.map((h) => {
                  const isSel = parsed?.hour === h;
                  return (
                    <button
                      key={h}
                      type="button"
                      role="option"
                      aria-selected={isSel}
                      data-time-val={h}
                      data-list-row-btn="true"
                      onClick={() => handleSelectHour(h)}
                      className={`w-full h-8 rounded-md text-xs tabular-nums flex items-center justify-center transition-colors !opacity-100 cursor-pointer ${
                        isSel
                          ? 'bg-[#0F62FE] text-white font-semibold'
                          : 'text-[#1E293B] dark:text-[#E2E8F0] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A]'
                      }`}
                    >
                      {pad2(h)}
                    </button>
                  );
                })}
              </div>

              {/* Minutes wheel column */}
              <div
                ref={minutesListRef}
                role="listbox"
                aria-label="Selecionar minutos"
                className="h-[248px] overflow-y-auto overscroll-contain border-l border-[#E0E4EC] dark:border-[#233046] p-1.5 space-y-0.5 [scrollbar-width:thin]"
              >
                {MINUTES.map((m) => {
                  const isSel = parsed?.minute === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      role="option"
                      aria-selected={isSel}
                      data-time-val={m}
                      data-list-row-btn="true"
                      onClick={() => handleSelectMinute(m)}
                      className={`w-full h-8 rounded-md text-xs tabular-nums flex items-center justify-center transition-colors !opacity-100 cursor-pointer ${
                        isSel
                          ? 'bg-[#0F62FE] text-white font-semibold'
                          : 'text-[#1E293B] dark:text-[#E2E8F0] hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A]'
                      }`}
                    >
                      {pad2(m)}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Footer */}
            <div className="px-3 py-2 bg-[#F1F5F9] dark:bg-[#111927] border-t border-[#CBD5E1] dark:border-[#233046] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-list-row-btn="true"
                  onClick={handleClear}
                  className="text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-[#DA1E28] dark:hover:text-rose-400 px-1.5 py-1 rounded transition-colors !opacity-100 cursor-pointer"
                >
                  Limpar
                </button>
                <button
                  type="button"
                  data-list-row-btn="true"
                  onClick={handleToday}
                  className="text-[11px] font-semibold text-[#0F62FE] dark:text-[#60A5FA] hover:underline px-1.5 py-1 rounded !opacity-100 cursor-pointer"
                >
                  Hoje
                </button>
                <button
                  type="button"
                  data-list-row-btn="true"
                  onClick={handleNow}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-[#0F62FE] dark:hover:text-[#60A5FA] px-1.5 py-1 rounded transition-colors !opacity-100 cursor-pointer"
                >
                  <Clock className="w-3 h-3" />
                  <span>Agora</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                  {selectedTimeLabel}
                </span>
                <button
                  type="button"
                  data-list-row-btn="true"
                  onClick={() => setIsOpen(false)}
                  className="px-2.5 py-1 text-[11px] font-semibold text-white bg-[#0F62FE] hover:bg-[#0043CE] rounded-md transition-colors !opacity-100 cursor-pointer"
                >
                  OK
                </button>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <div ref={triggerRef} className="relative">
      <input
        id={id}
        type="text"
        autoComplete="off"
        aria-autocomplete="none"
        required={required}
        aria-label={ariaLabel}
        value={textValue}
        placeholder="DD/MM/AAAA HH:mm"
        onFocus={() => {
          setIsEditingText(true);
          setIsOpen(true);
        }}
        onClick={() => setIsOpen(true)}
        onChange={(e) => handleTextChange(e.target.value)}
        onBlur={handleTextBlur}
        className="w-full h-9 rounded border border-[#CBD5E1] dark:border-[#334155] bg-[#FFFFFF] dark:bg-[#111927] pl-2.5 pr-8 text-xs text-[#1E293B] dark:text-[#F1F5F9] tabular-nums focus:border-[#0F62FE] focus:outline-none"
      />
      <button
        type="button"
        data-list-row-btn="true"
        aria-label="Abrir seletor de data e hora"
        aria-expanded={isOpen}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setIsOpen((prev) => !prev)}
        className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded text-slate-500 dark:text-slate-400 hover:text-[#0F62FE] dark:hover:text-[#60A5FA] hover:bg-slate-100 dark:hover:bg-[#1E2E4A] transition-colors !opacity-100 cursor-pointer"
      >
        <Calendar className="w-3.5 h-3.5" />
      </button>
      {popover}
    </div>
  );
};
