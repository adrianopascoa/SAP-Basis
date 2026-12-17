import React from 'react';
import { ThemeMode } from '../../hooks/useTheme';
import { ThemeToggle } from '../ThemeToggle';

interface AuthLayoutProps {
  children: React.ReactNode;
  theme?: ThemeMode;
  onToggleTheme?: () => void;
}

export const AuthLayout: React.FC<AuthLayoutProps> = ({ children, theme, onToggleTheme }) => {
  return (
    <div className="min-h-screen w-full flex flex-col justify-between items-center bg-[#F4F6F9] dark:bg-[#090E17] text-[#1E293B] dark:text-[#F1F5F9] antialiased p-4 sm:p-6 lg:p-8 selection:bg-blue-100 selection:text-blue-900 dark:selection:bg-[#0067DF] dark:selection:text-white">
      {/* Card principal centralizado vertical e horizontalmente com logo acima */}
      <main className="relative w-full max-w-md my-auto py-4 flex flex-col justify-center items-center">
        <div className="relative w-full flex items-center justify-center mb-4">
          <img
            src="/basis-logo.png"
            alt="BASIS"
            className="h-16 w-16 sm:h-20 sm:w-20 object-contain shrink-0"
          />
          {theme && onToggleTheme ? (
            <div className="absolute right-0 top-0">
              <ThemeToggle theme={theme} onToggle={onToggleTheme} />
            </div>
          ) : null}
        </div>
        {children}
      </main>

      {/* Rodapé discreto */}
      <footer className="w-full max-w-md text-center pt-4 pb-2 text-xs text-slate-400 dark:text-slate-500 shrink-0">
        <p>Acesso Corporativo · SAP BASIS</p>
      </footer>
    </div>
  );
};

