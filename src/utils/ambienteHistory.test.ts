import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARM_AMBIENTE_STORAGE_KEY,
  DEFAULT_ARM_AMBIENTE_PRESETS,
  clearAmbienteHistory,
  loadAmbienteHistory,
  removeAmbienteFromHistory,
  saveAmbienteToHistory,
} from './ambienteHistory';

function setupMockLocalStorage(initial: Record<string, string> = {}) {
  const store = new Map<string, string>(Object.entries(initial));
  const mock = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, val: string) => store.set(key, val),
    removeItem: (key: string) => store.delete(key),
    clear: () => store.clear(),
  };
  (globalThis as any).window = { localStorage: mock };
  (globalThis as any).localStorage = mock;
  return store;
}

test('loadAmbienteHistory returns presets by default when storage is empty', () => {
  setupMockLocalStorage();
  const list = loadAmbienteHistory();
  assert.ok(list.length >= DEFAULT_ARM_AMBIENTE_PRESETS.length);
  assert.equal(list[0], 'ECP/EQ1/ED1/ACP/ACQ/ACD');
  assert.ok(list.includes('ECP'));
  assert.ok(list.includes('EQ1'));
});

test('saveAmbienteToHistory prepends custom environment and deduplicates case-insensitively', () => {
  const store = setupMockLocalStorage();
  const updated = saveAmbienteToHistory('PRD_NOVO_01');
  assert.equal(updated[0], 'PRD_NOVO_01');

  // Second save with same name in lower case moves it to top with new casing
  const updated2 = saveAmbienteToHistory('prd_novo_01');
  assert.equal(updated2[0], 'prd_novo_01');
  assert.equal(updated2.filter((x) => x.toLowerCase() === 'prd_novo_01').length, 1);

  // Check stored in mock localStorage
  const raw = store.get(ARM_AMBIENTE_STORAGE_KEY);
  assert.ok(raw);
  const parsed = JSON.parse(raw!);
  assert.equal(parsed[0], 'prd_novo_01');
});

test('removeAmbienteFromHistory removes matching item and updates storage', () => {
  setupMockLocalStorage({
    [ARM_AMBIENTE_STORAGE_KEY]: JSON.stringify(['CUSTOM_SYS', 'ECP', 'EQ1']),
  });

  const next = removeAmbienteFromHistory('CUSTOM_SYS');
  assert.ok(!next.includes('CUSTOM_SYS'));
  assert.ok(next.includes('ECP'));
});

test('clearAmbienteHistory removes key from storage and reverts to defaults', () => {
  const store = setupMockLocalStorage({
    [ARM_AMBIENTE_STORAGE_KEY]: JSON.stringify(['SYS_A', 'SYS_B']),
  });

  const reverted = clearAmbienteHistory();
  assert.equal(store.has(ARM_AMBIENTE_STORAGE_KEY), false);
  assert.ok(reverted.includes('ECP'));
});

test('loadAmbienteHistory seeds from existing log history when dedicated storage is empty', () => {
  setupMockLocalStorage({
    sap_basis_log_history_v1: JSON.stringify([
      {
        formSnapshot: {
          area: 'ARM',
          form: { ambiente: 'SEEDED_FROM_SNAPSHOT' },
        },
      },
      {
        content: 'Recebemos o chamado RITM123 ao ambiente SAP SEEDED_FROM_REGEX, conforme indicado',
      },
    ]),
  });

  const list = loadAmbienteHistory();
  assert.ok(list.includes('SEEDED_FROM_SNAPSHOT'));
  assert.ok(list.includes('SEEDED_FROM_REGEX'));
  assert.ok(list.includes('ECP'));
});
