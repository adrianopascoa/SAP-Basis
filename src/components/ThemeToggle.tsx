import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { ThemeMode } from '../hooks/useTheme';

interface ThemeToggleProps {
  theme: ThemeMode;
  onToggle: () => void;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({ theme, onToggle }) => {
  const isDark = theme === 'dark';

  return (
    <button
      id="theme-toggle-btn"
      type="button"
      data-list-row-btn="true"
      onClick={onToggle}
      aria-pressed={isDark}
      aria-label={isDark ? 'Ativar modo claro' : 'Ativar modo escuro'}
      title={isDark ? 'Mudar para modo claro' : 'Mudar para modo escuro'}
      className="inline-flex items-center gap-1 p-1 bg-[#F1F5F9] dark:bg-[#1C273A] hover:bg-slate-200/80 dark:hover:bg-[#233046] border border-slate-200/90 dark:border-[#334155] rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer !opacity-100"
    >
      <span
        className={`w-6 h-6 rounded-full inline-flex items-center justify-center transition-colors ${
          !isDark
            ? 'bg-white text-amber-500 shadow-xs'
            : 'text-slate-400'
        }`}
      >
        <Sun className="w-3.5 h-3.5" aria-hidden="true" />
      </span>
      <span
        className={`w-6 h-6 rounded-full inline-flex items-center justify-center transition-colors ${
          isDark
            ? 'bg-[#0F62FE] text-white shadow-xs'
            : 'text-slate-500'
        }`}
      >
        <Moon className="w-3.5 h-3.5" aria-hidden="true" />
      </span>
    </button>
  );
};
