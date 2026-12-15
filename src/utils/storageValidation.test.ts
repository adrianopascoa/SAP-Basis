import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_HISTORY_ENTRIES,
  mergeHistoryEntries,
  parseImportedHistoryBackup,
  parseStoredCustomTemplates,
  parseStoredHistory,
  parseStoredImportantLinks,
  parseStoredStringArray,
  sanitizeHttpUrl,
} from './storageValidation';

test('parseStoredHistory accepts valid entries and rejects corrupted/non-array payloads', () => {
  assert.deepEqual(parseStoredHistory(null), []);
  assert.deepEqual(parseStoredHistory('{invalid json'), []);
  assert.deepEqual(parseStoredHistory('{}'), []);
  assert.deepEqual(parseStoredHistory('123'), []);

  const payload = JSON.stringify([
    {
      id: '1',
      createdAt: '2026-11-22T10:00:00.000Z',
      area: 'ARM',
      moduleLabel: 'ARM · Criação',
      actionLabel: 'Log ARM',
      chamado: 'RITM0001',
      solicitante: 'Maria',
      content: 'Conteúdo seguro',
      formSnapshot: {
        area: 'GERAIS',
        templateId: 'custom-1',
        greetingMode: 'auto',
        customFieldValues: {
          Nome: 'Maria',
          __proto__: 'evil',
        },
      },
    },
    {
      id: '2',
      createdAt: '2026-11-22T10:00:00.000Z',
      area: 'INVALID_AREA',
      moduleLabel: 'X',
      actionLabel: 'Y',
      chamado: 'Z',
      solicitante: 'W',
      content: 'bad area',
    },
    null,
    { id: 99, content: 'missing fields' },
  ]);

  const parsed = parseStoredHistory(payload);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].id, '1');
  assert.equal(parsed[0].formSnapshot?.area, 'GERAIS');
  if (parsed[0].formSnapshot?.area === 'GERAIS') {
    assert.equal(parsed[0].formSnapshot.customFieldValues?.Nome, 'Maria');
    assert.equal(
      Object.prototype.hasOwnProperty.call(
        parsed[0].formSnapshot.customFieldValues || {},
        '__proto__'
      ),
      false
    );
  }
});

test('MAX_HISTORY_ENTRIES supports 100 entries and parseImportedHistoryBackup + mergeHistoryEntries handle backups safely', () => {
  assert.equal(MAX_HISTORY_ENTRIES, 100);

  const invalid = parseImportedHistoryBackup('{bad json');
  assert.ok(invalid.error);
  assert.equal(invalid.entries.length, 0);

  const emptyBackup = parseImportedHistoryBackup(JSON.stringify({ entries: [] }));
  assert.ok(emptyBackup.error);

  const validBackup = parseImportedHistoryBackup(
    JSON.stringify({
      exportedAt: '2026-11-22T12:00:00.000Z',
      totalEntries: 3,
      entries: [
        {
          id: 'imp-1',
          createdAt: '2026-11-20T10:00:00.000Z',
          area: 'BRM',
          moduleLabel: 'BRM · Manutenção de Função',
          actionLabel: 'Log Técnico',
          chamado: 'TASK100',
          solicitante: 'João',
          content: 'Log técnico 100',
        },
        {
          id: 'imp-2',
          createdAt: '2026-11-22T11:00:00.000Z',
          area: 'ARM',
          moduleLabel: 'ARM · Criação de usuário',
          actionLabel: 'Log ARM',
          chamado: 'RITM200',
          solicitante: 'Ana',
          content: 'Log ARM 200',
        },
        {
          id: 'bad-entry',
          createdAt: 'not-a-date',
          area: 'ARM',
          moduleLabel: 'ARM',
          actionLabel: 'Log',
          chamado: 'X',
          solicitante: 'Y',
          content: 'Z',
        },
      ],
    })
  );

  assert.equal(validBackup.error, undefined);
  assert.equal(validBackup.entries.length, 2);
  assert.equal(validBackup.skippedCount, 1);

  const existing = [
    {
      id: 'imp-2',
      createdAt: '2026-11-22T11:00:00.000Z',
      area: 'ARM' as const,
      moduleLabel: 'ARM · Criação de usuário',
      actionLabel: 'Log ARM',
      chamado: 'RITM200',
      solicitante: 'Ana',
      content: 'Log ARM 200',
    },
    {
      id: 'cur-1',
      createdAt: '2026-11-23T09:00:00.000Z',
      area: 'GERAIS' as const,
      moduleLabel: 'Logs Gerais',
      actionLabel: 'Solicitação SU53',
      chamado: 'REQ300',
      solicitante: 'Paulo',
      content: 'SU53',
    },
  ];

  const merged = mergeHistoryEntries(existing, validBackup.entries);
  assert.equal(merged.addedCount, 1);
  assert.equal(merged.duplicateCount, 1);
  assert.equal(merged.merged.length, 3);
  assert.deepEqual(
    merged.merged.map((e) => e.id),
    ['cur-1', 'imp-2', 'imp-1']
  );
});

test('parseStoredStringArray filters non-strings, empties, and duplicates', () => {
  assert.deepEqual(parseStoredStringArray('{"a": 1}'), []);
  assert.deepEqual(
    parseStoredStringArray(JSON.stringify(['para-senha', 42, '', null, 'para-senha', 'su53'])),
    ['para-senha', 'su53']
  );
});

test('parseStoredCustomTemplates validates template structure and discards malformed entries', () => {
  assert.deepEqual(parseStoredCustomTemplates('not-json'), []);
  assert.deepEqual(parseStoredCustomTemplates('{"__proto__": {"polluted": true}}'), []);

  const payload = JSON.stringify([
    {
      id: 'custom-1',
      title: 'Modelo Seguro',
      description: 'Desc',
      hasGreeting: false,
      bodyTemplate: 'Olá {{Nome}}',
      updatedAt: '2026-11-22T10:00:00.000Z',
    },
    {
      id: 'custom-bad',
      title: '',
      bodyTemplate: 'sem título',
    },
    {
      id: 123,
      title: 'ID numérico inválido',
      bodyTemplate: 'abc',
    },
  ]);

  const parsed = parseStoredCustomTemplates(payload);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].id, 'custom-1');
  assert.equal(parsed[0].hasGreeting, false);
});

test('sanitizeHttpUrl and parseStoredImportantLinks only permit valid http/https links', () => {
  assert.equal(sanitizeHttpUrl('https://portal.empresa.com/sap'), 'https://portal.empresa.com/sap');
  assert.equal(sanitizeHttpUrl('portal.empresa.com/sap'), 'https://portal.empresa.com/sap');
  assert.equal(sanitizeHttpUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeHttpUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(sanitizeHttpUrl('https://empresa.com@evil.example/login'), null);
  assert.equal(sanitizeHttpUrl('   '), null);

  const payload = JSON.stringify([
    { id: 'link-1', label: 'Portal BTP', url: 'https://ae1tmgugt.accounts.ondemand.com/admin/' },
    { id: 'link-xss', label: 'Malicioso', url: 'javascript:alert(1)' },
    { id: 'link-phish', label: 'Credencial em URL', url: 'https://sap.hypera.com@attacker.example/' },
    { id: 'link-empty', label: '', url: 'https://example.com' },
  ]);

  const parsed = parseStoredImportantLinks(payload);
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].id, 'link-1');
  assert.equal(parsed[0].isCustom, true);
});
