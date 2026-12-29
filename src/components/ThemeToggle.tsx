import React from 'react';
import { Contrast, Moon, Sun } from 'lucide-react';
import { THEME_LABELS, ThemeMode } from '../hooks/useTheme';

interface ThemeToggleProps {
  theme: ThemeMode;
  onToggle?: () => void;
  onSelectTheme?: (theme: ThemeMode) => void;
}

const THEME_OPTIONS: Array<{
  mode: ThemeMode;
  label: string;
  Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  activeClass: string;
}> = [
  {
    mode: 'light',
    label: THEME_LABELS.light,
    Icon: Sun,
    activeClass: 'bg-white text-amber-500 shadow-xs',
  },
  {
    mode: 'dark',
    label: THEME_LABELS.dark,
    Icon: Moon,
    activeClass: 'bg-[#0F62FE] text-white shadow-xs',
  },
  {
    mode: 'black',
    label: THEME_LABELS.black,
    Icon: Contrast,
    activeClass: 'bg-black text-white ring-1 ring-white/30 shadow-xs',
  },
];

export const ThemeToggle: React.FC<ThemeToggleProps> = ({
  theme,
  onToggle,
  onSelectTheme,
}) => {
  const handleSelect = (mode: ThemeMode) => {
    if (onSelectTheme) {
      onSelectTheme(mode);
    } else if (onToggle) {
      onToggle();
    }
  };

  return (
    <div
      id="theme-toggle-btn"
      role="radiogroup"
      aria-label="Selecionar tema"
      className="inline-flex items-center gap-0.5 p-1 bg-[#F1F5F9] dark:bg-[#1C273A] border border-slate-200/90 dark:border-[#334155] rounded-full transition-colors whitespace-nowrap shrink-0"
    >
      {THEME_OPTIONS.map(({ mode, label, Icon, activeClass }) => {
        const isActive = theme === mode;
        return (
          <button
            key={mode}
            type="button"
            role="radio"
            aria-checked={isActive}
            aria-label={label}
            title={label}
            data-list-row-btn="true"
            onClick={() => handleSelect(mode)}
            className={`w-6 h-6 rounded-full inline-flex items-center justify-center transition-all cursor-pointer !opacity-100 ${
              isActive
                ? activeClass
                : 'text-slate-500 dark:text-slate-400 hover:text-[#003865] dark:hover:text-white'
            }`}
          >
            <Icon className="w-3.5 h-3.5" aria-hidden={true} />
          </button>
        );
      })}
    </div>
  );
};
