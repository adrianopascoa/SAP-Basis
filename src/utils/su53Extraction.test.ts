import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractUserCandidateFromText,
  isOcrUsuarioWord,
  OcrLine,
  OcrWord,
  parseSu53Lines,
  sanitizeUserCandidate,
  stripDiacritics,
} from './su53TextEngine';
import {
  buildCriticalSet,
  createSafeUserValuesMap,
  filterExtractedObjects,
  formatBytes,
  formatPlainSU53Output,
  isCriticalToken,
  parsePlainSU53OutputToObjects,
  projectObjectsForUser,
  reapplyCriticalRules,
} from './su53Parser';
import type { BatchExtractionResult, ExtractedObject } from '../types/su53';

function makeWord(text: string, x0: number, x1: number, y0 = 100, y1 = 114): OcrWord {
  return { text, x0, x1, y0, y1, h: y1 - y0, confidence: 96 };
}

function makeLine(words: OcrWord[], y0?: number, y1?: number): OcrLine {
  const minX = words.length ? Math.min(...words.map((w) => w.x0)) : 0;
  const maxX = words.length ? Math.max(...words.map((w) => w.x1)) : 0;
  const top = y0 ?? (words[0]?.y0 ?? 0);
  const bottom = y1 ?? (words[0]?.y1 ?? 14);
  return {
    text: words.map((w) => w.text).join(' '),
    x0: minX,
    x1: maxX,
    y0: top,
    y1: bottom,
    words,
  };
}

test('stripDiacritics and isOcrUsuarioWord handle accents and common OCR variants', () => {
  assert.equal(stripDiacritics('Usuário Autorização Crítico'), 'Usuario Autorizacao Critico');
  assert.equal(isOcrUsuarioWord('usuario'), true);
  assert.equal(isOcrUsuarioWord('usudrio'), true);
  assert.equal(isOcrUsuarioWord('usuano'), true);
  assert.equal(isOcrUsuarioWord('benutzer'), true);
  assert.equal(isOcrUsuarioWord('objeto'), false);
});

test('sanitizeUserCandidate accepts valid SAP usernames and rejects metadata/instance noise', () => {
  assert.equal(sanitizeUserCandidate('apascoa'), 'APASCOA');
  assert.equal(sanitizeUserCandidate('[maria.silva]'), 'MARIA.SILVA');
  assert.equal(sanitizeUserCandidate('US_01'), 'US_01');

  assert.equal(sanitizeUserCandidate('SISTEMA'), undefined);
  assert.equal(sanitizeUserCandidate('OBJETO'), undefined);
  assert.equal(sanitizeUserCandidate('123456'), undefined);
  assert.equal(sanitizeUserCandidate('vhhyhecpai02_ECP_00'), undefined);
  assert.equal(sanitizeUserCandidate('UTC-3'), undefined);
  assert.equal(sanitizeUserCandidate('usudrio'), undefined);
});

test('extractUserCandidateFromText extracts user across inline, title, and columnar lines', () => {
  assert.equal(
    extractUserCandidateFromText('Exibir dados de autorização para usuário JSMITH'),
    'JSMITH'
  );
  assert.equal(
    extractUserCandidateFromText('Sistema ECP Mandante 400\nNome do usuário: MARIA.SILVA'),
    'MARIA.SILVA'
  );
  assert.equal(
    extractUserCandidateFromText('Buffer do usuário\nNome do usuário\n\nCSILVA\nObjeto Campo Valor'),
    'CSILVA'
  );
  assert.equal(
    extractUserCandidateFromText('Verificação para usuário\nBuffer do usuário'),
    undefined
  );
});

test('parseSu53Lines extracts metadata and multi-column ALV table rows accurately', () => {
  const lines: OcrLine[] = [
    makeLine([makeWord('Sistema:', 10, 60, 10, 24), makeWord('ECP', 70, 100, 10, 24), makeWord('Mandante:', 120, 180, 10, 24), makeWord('400', 190, 220, 10, 24)], 10, 24),
    makeLine([makeWord('Nome', 10, 40, 30, 44), makeWord('do', 45, 60, 30, 44), makeWord('usuário:', 65, 115, 30, 44), makeWord('APASCOA', 125, 195, 30, 44)], 30, 44),
    makeLine(
      [
        makeWord('Objeto', 10, 70, 60, 74),
        makeWord('Campo', 100, 150, 60, 74),
        makeWord('1', 154, 162, 60, 74),
        makeWord('Valor', 200, 245, 60, 74),
        makeWord('1', 249, 257, 60, 74),
        makeWord('Campo', 300, 350, 60, 74),
        makeWord('2', 354, 362, 60, 74),
        makeWord('Valor', 400, 445, 60, 74),
        makeWord('2', 449, 457, 60, 74),
      ],
      60,
      74
    ),
    makeLine(
      [
        makeWord('S_TCODE', 10, 75, 85, 99),
        makeWord('TCD', 100, 130, 85, 99),
        makeWord('SU01', 200, 240, 85, 99),
      ],
      85,
      99
    ),
    makeLine(
      [
        makeWord('S_USER_GRP', 10, 85, 105, 119),
        makeWord('ACTVT..02', 100, 198, 105, 119),
        makeWord('CLASS', 300, 345, 105, 119),
        makeWord('*', 400, 410, 105, 119),
      ],
      105,
      119
    ),
  ];

  const fullText = lines.map((l) => l.text).join('\n');
  const extracted = parseSu53Lines(lines, fullText);

  assert.equal(extracted.user, 'APASCOA');
  assert.equal(extracted.system, 'ECP');
  assert.equal(extracted.client, '400');
  assert.equal(extracted.rowCount, 2);
  assert.equal(extracted.entries.length, 2);
  assert.deepEqual(extracted.entries[0], {
    objectName: 'S_TCODE',
    fields: [{ fieldName: 'TCD', values: ['SU01'] }],
  });
  assert.deepEqual(extracted.entries[1], {
    objectName: 'S_USER_GRP',
    fields: [
      { fieldName: 'ACTVT', values: ['02'] },
      { fieldName: 'CLASS', values: ['*'] },
    ],
  });
});

test('parseSu53Lines falls back to spatial ALV rows and tree format when header is absent', () => {
  const spatialLines: OcrLine[] = [
    makeLine([makeWord('Sistema', 10, 55, 10, 24), makeWord('PRD', 65, 95, 10, 24)], 10, 24),
    makeLine(
      [
        makeWord('20261206', 10, 70, 50, 64),
        makeWord('10:15:00', 80, 140, 50, 64),
        makeWord('4', 155, 165, 50, 64),
        makeWord('SHSM_M_MEKKH', 180, 260, 50, 64),
        makeWord('M_BEST_EKG', 280, 355, 50, 64),
        makeWord('ACTVT', 370, 415, 50, 64),
        makeWord('03', 430, 450, 50, 64),
      ],
      50,
      64
    ),
  ];

  const spatialResult = parseSu53Lines(spatialLines, spatialLines.map((l) => l.text).join('\n'));
  assert.equal(spatialResult.entries.length, 1);
  assert.equal(spatialResult.entries[0].objectName, 'M_BEST_EKG');
  assert.deepEqual(spatialResult.entries[0].fields, [{ fieldName: 'ACTVT', values: ['03'] }]);

  const treeLines: OcrLine[] = [
    makeLine([makeWord('Objeto', 10, 50, 10, 24), makeWord('de', 55, 70, 10, 24), makeWord('autorização:', 75, 150, 10, 24), makeWord('S_TABU_DIS', 160, 230, 10, 24)], 10, 24),
    makeLine([makeWord('ACTVT', 20, 60, 30, 44), makeWord('=', 65, 72, 30, 44), makeWord('02', 78, 95, 30, 44)], 30, 44),
  ];
  const treeResult = parseSu53Lines(treeLines, treeLines.map((l) => l.text).join('\n'));
  assert.equal(treeResult.entries.length, 1);
  assert.equal(treeResult.entries[0].objectName, 'S_TABU_DIS');
  assert.deepEqual(treeResult.entries[0].fields, [{ fieldName: 'ACTVT', values: ['02'] }]);
});

test('createSafeUserValuesMap strips prototype-pollution keys and preserves valid arrays', () => {
  const malicious = JSON.parse(
    '{"__proto__":["evil"],"constructor":["bad"],"APASCOA":["03","02"]}'
  ) as Record<string, string[]>;
  const safe = createSafeUserValuesMap(malicious);

  assert.equal(Object.getPrototypeOf(safe), null);
  assert.equal(Object.prototype.hasOwnProperty.call(safe, '__proto__'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(safe, 'constructor'), false);
  assert.deepEqual(safe.APASCOA, ['03', '02']);
});

test('critical rules, user projection, filtering, and plain-text round-trip work accurately', () => {
  const criticalSet = buildCriticalSet(['s_develop', 'su01', '  ']);
  assert.equal(isCriticalToken('S_DEVELOP', criticalSet), true);
  assert.equal(isCriticalToken('SU01', criticalSet), true);
  assert.equal(isCriticalToken('SU53', criticalSet), false);
  assert.equal(formatBytes(0), '0 Bytes');
  assert.equal(formatBytes(1536, 1), '1.5 KB');

  const objects: ExtractedObject[] = [
    {
      name: 'S_TCODE',
      users: ['USER1', 'USER2'],
      isCriticalName: false,
      hasCriticalContent: true,
      fields: [
        {
          name: 'TCD',
          values: ['SU01', 'ME21N'],
          valuesByUser: createSafeUserValuesMap({
            USER1: ['SU01'],
            USER2: ['ME21N'],
          }),
        },
      ],
    },
    {
      name: 'S_DEVELOP',
      users: ['USER2'],
      isCriticalName: true,
      hasCriticalContent: true,
      fields: [
        {
          name: 'ACTVT',
          values: ['03'],
          valuesByUser: createSafeUserValuesMap({
            USER2: ['03'],
          }),
        },
      ],
    },
  ];

  const user1Projected = projectObjectsForUser(objects, 'USER1', criticalSet);
  assert.equal(user1Projected.length, 1);
  assert.equal(user1Projected[0].name, 'S_TCODE');
  assert.deepEqual(user1Projected[0].fields[0].values, ['SU01']);
  assert.equal(user1Projected[0].hasCriticalContent, true);

  const user2Projected = projectObjectsForUser(objects, 'USER2', criticalSet);
  assert.equal(user2Projected.length, 2);
  assert.equal(user2Projected[0].hasCriticalContent, false);
  assert.equal(user2Projected[1].hasCriticalContent, true);

  assert.equal(filterExtractedObjects(objects, 'ME21N', false).length, 1);
  assert.equal(filterExtractedObjects(objects, '', true, ['S_DEVELOP']).length, 1);

  const formatted = formatPlainSU53Output(objects);
  assert.ok(formatted.includes('S_TCODE\n  TCD: SU01, ME21N'));

  const reparsed = parsePlainSU53OutputToObjects(
    'S_TCODE [CRÍTICO]\n  TCD: SU01, SE38\n\nZ_CUSTOM\n  ACTVT: (vazio)',
    objects,
    criticalSet,
    'USER1'
  );
  assert.equal(reparsed.length, 2);
  assert.deepEqual(reparsed[0].fields[0].values, ['SU01', 'SE38']);
  assert.deepEqual(reparsed[0].fields[0].valuesByUser?.USER1, ['SU01', 'SE38']);
  assert.deepEqual(reparsed[1].fields[0].values, []);

  const batch: BatchExtractionResult = {
    objects,
    metadata: {
      user: 'USER1, USER2',
      users: ['USER1', 'USER2'],
      sys: 'ECP / 400',
      objectCount: 2,
      fileCount: 1,
      rowCount: 2,
      rowLabel: '1 arq. / 2 lin.',
    },
    detectedCriticals: ['SU01', 'S_DEVELOP'],
  };
  const updatedBatch = reapplyCriticalRules(batch, ['ME21N']);
  assert.deepEqual(updatedBatch.detectedCriticals, ['ME21N']);
  assert.equal(updatedBatch.objects[0].hasCriticalContent, true);
  assert.equal(updatedBatch.objects[1].isCriticalName, false);
  assert.equal(updatedBatch.objects[1].hasCriticalContent, false);
});
