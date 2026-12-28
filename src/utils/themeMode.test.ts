import assert from 'node:assert/strict';
import test from 'node:test';
import {
  THEME_STORAGE_KEY,
  applyTheme,
  getInitialTheme,
  getNextThemeMode,
  getThemeLabel,
  isDarkTheme,
} from '../hooks/useTheme';

test('theme helpers support light, dark, and black modes consistently', () => {
  assert.equal(isDarkTheme('light'), false);
  assert.equal(isDarkTheme('dark'), true);
  assert.equal(isDarkTheme('black'), true);

  assert.equal(getThemeLabel('light'), 'Modo Light');
  assert.equal(getThemeLabel('dark'), 'Modo Navy');
  assert.equal(getThemeLabel('black'), 'Modo Dark');

  assert.equal(getNextThemeMode('light'), 'dark');
  assert.equal(getNextThemeMode('dark'), 'black');
  assert.equal(getNextThemeMode('black'), 'light');
});

test('getInitialTheme restores saved black theme from localStorage', () => {
  const prevWindow = globalThis.window;
  try {
    const store = new Map<string, string>([[THEME_STORAGE_KEY, 'black']]);
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        localStorage: {
          getItem: (key: string) => store.get(key) ?? null,
        },
        matchMedia: () => ({ matches: false }),
      },
    });

    assert.equal(getInitialTheme(), 'black');

    store.set(THEME_STORAGE_KEY, 'dark');
    assert.equal(getInitialTheme(), 'dark');

    store.set(THEME_STORAGE_KEY, 'light');
    assert.equal(getInitialTheme(), 'light');
  } finally {
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: prevWindow,
    });
  }
});

test('applyTheme toggles dark and theme-black classes, data-theme, colorScheme, and theme-color', () => {
  const prevDocument = globalThis.document;
  try {
    const classes = new Set<string>();
    const dataset: Record<string, string> = {};
    const style: Record<string, string> = {};
    let themeColor = '#003865';

    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: {
        documentElement: {
          classList: {
            toggle: (token: string, force?: boolean) => {
              if (force) classes.add(token);
              else classes.delete(token);
            },
          },
          dataset,
          style,
        },
        querySelector: (selector: string) =>
          selector === 'meta[name="theme-color"]'
            ? {
                setAttribute: (_name: string, value: string) => {
                  themeColor = value;
                },
              }
            : null,
      },
    });

    applyTheme('black');
    assert.equal(classes.has('dark'), true);
    assert.equal(classes.has('theme-black'), true);
    assert.equal(dataset.theme, 'black');
    assert.equal(style.colorScheme, 'dark');
    assert.equal(themeColor, '#000000');

    applyTheme('dark');
    assert.equal(classes.has('dark'), true);
    assert.equal(classes.has('theme-black'), false);
    assert.equal(dataset.theme, 'dark');
    assert.equal(style.colorScheme, 'dark');
    assert.equal(themeColor, '#0F172A');

    applyTheme('light');
    assert.equal(classes.has('dark'), false);
    assert.equal(classes.has('theme-black'), false);
    assert.equal(dataset.theme, 'light');
    assert.equal(style.colorScheme, 'light');
    assert.equal(themeColor, '#003865');
  } finally {
    Object.defineProperty(globalThis, 'document', {
      configurable: true,
      value: prevDocument,
    });
  }
});
