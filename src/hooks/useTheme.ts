import { useCallback, useEffect, useState } from 'react';

/**
 * Internal storage keys remain 'light' | 'dark' | 'black' for backwards compatibility
 * with existing localStorage and cloud preferences.
 * Public UI labels: 'light' = Modo Light, 'dark' = Modo Navy, 'black' = Modo Dark.
 */
export type ThemeMode = 'light' | 'dark' | 'black';

export const THEME_STORAGE_KEY = 'sap_basis_theme_v1';

export const THEME_LABELS: Record<ThemeMode, string> = {
  light: 'Modo Light',
  dark: 'Modo Navy',
  black: 'Modo Dark',
};

export function isDarkTheme(theme: ThemeMode): boolean {
  return theme === 'dark' || theme === 'black';
}

export function getThemeLabel(theme: ThemeMode): string {
  return THEME_LABELS[theme];
}

export function getNextThemeMode(theme: ThemeMode): ThemeMode {
  if (theme === 'light') return 'dark';
  if (theme === 'dark') return 'black';
  return 'light';
}

export function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'black') {
      return saved;
    }
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  } catch {
    // Ignore storage access errors
  }
  return 'light';
}

export function applyTheme(theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const dark = isDarkTheme(theme);

  root.classList.toggle('dark', dark);
  root.classList.toggle('theme-black', theme === 'black');
  root.dataset.theme = theme;
  root.style.colorScheme = dark ? 'dark' : 'light';

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute(
      'content',
      theme === 'black' ? '#000000' : theme === 'dark' ? '#0F172A' : '#003865'
    );
  }
}

export function useTheme() {
  const [theme, setTheme] = useState<ThemeMode>(() => getInitialTheme());

  useEffect(() => {
    applyTheme(theme);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage quota errors
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => getNextThemeMode(prev));
  }, []);

  return {
    theme,
    isDark: isDarkTheme(theme),
    isBlack: theme === 'black',
    setTheme,
    toggleTheme,
  };
}
