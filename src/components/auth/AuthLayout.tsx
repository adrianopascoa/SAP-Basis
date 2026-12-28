import React from 'react';
import { ThemeMode } from '../../hooks/useTheme';
import { ThemeToggle } from '../ThemeToggle';

interface AuthLayoutProps {
  children: React.ReactNode;
  theme?: ThemeMode;
  onToggleTheme?: () => void;
  onSelectTheme?: (theme: ThemeMode) => void;
}

export const AuthLayout: React.FC<AuthLayoutProps> = ({
  children,
  theme,
  onToggleTheme,
  onSelectTheme,
}) => {
  return (
    <div className="min-h-screen w-full flex flex-col justify-between items-center bg-[#F4F6F9] dark:bg-[#090E17] text-[#1E293B] dark:text-[#F1F5F9] antialiased px-4 py-2.5 sm:px-6 sm:py-3 selection:bg-blue-100 selection:text-blue-900 dark:selection:bg-[#0067DF] dark:selection:text-white">
      {/* Card principal centralizado vertical e horizontalmente com logo acima */}
      <main className="relative w-full max-w-md my-auto py-1 flex flex-col justify-center items-center">
        <div className="relative w-full flex items-center justify-center mb-2.5">
          <img
            src="/basis-logo.png"
            alt="BASIS"
            className="h-11 w-11 sm:h-12 sm:w-12 object-contain shrink-0"
          />
          {theme && (onSelectTheme || onToggleTheme) ? (
            <div className="absolute right-0 top-1/2 -translate-y-1/2">
              <ThemeToggle
                theme={theme}
                onSelectTheme={onSelectTheme}
                onToggle={onToggleTheme}
              />
            </div>
          ) : null}
        </div>
        {children}
      </main>

      {/* Rodapé discreto */}
      <footer className="w-full max-w-md text-center pt-2 pb-0.5 text-[11px] text-slate-400 dark:text-slate-500 shrink-0">
        <p>Acesso Corporativo · SAP BASIS</p>
      </footer>
    </div>
  );
};

