import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARM_CLIPBOARD_PREFIX,
  BRM_CLIPBOARD_PREFIX,
  decodeArmImportPayload,
  encodeArmImportPayload,
  encodeBrmImportPayload,
  extractArmImportFromLocation,
  extractBrmImportFromLocation,
  parseArmClipboardText,
  parseBrmClipboardText,
  stripArmImportQueryFromHash,
} from './armExtensionImport';
import { parseRouteFromLocation } from './appRouting';

test('encodeArmImportPayload and decodeArmImportPayload round-trip Portuguese characters and fields', () => {
  const encoded = encodeArmImportPayload({
    requestType: 'Prorrogação de acesso',
    fields: {
      abertoPor: 'Fernando Parra Honorato',
      cargoSolicitante: 'GTE SISTEMAS E PROCESSOS',
      deptSolicitante: 'DIGITAL SOLUÇÕES - COE SAP',
      chamado: 'TASK1535538',
      perfil: 'ZF:FI_ANALISTA\nZF:MM_COMPRADOR',
    },
    source: 'extensao-servicenow',
  });

  const decoded = decodeArmImportPayload(encoded);
  assert.ok(decoded);
  assert.equal(decoded.requestType, 'Prorrogação de acesso');
  assert.equal(decoded.fields.abertoPor, 'Fernando Parra Honorato');
  assert.equal(decoded.fields.cargoSolicitante, 'GTE SISTEMAS E PROCESSOS');
  assert.equal(decoded.fields.deptSolicitante, 'DIGITAL SOLUÇÕES - COE SAP');
  assert.equal(decoded.fields.chamado, 'TASK1535538');
  assert.equal(decoded.fields.perfil, 'ZF:FI_ANALISTA\nZF:MM_COMPRADOR');
});

test('decodeArmImportPayload ignores unknown keys and invalid requestType', () => {
  const raw = btoa(
    JSON.stringify({
      requestType: 'Tipo Inexistente',
      fields: {
        chamado: '  RITM001  ',
        unknownField: 'should-be-dropped',
      },
    })
  );

  const decoded = decodeArmImportPayload(raw);
  assert.ok(decoded);
  assert.equal(decoded.requestType, undefined);
  assert.deepEqual(decoded.fields, { chamado: 'RITM001' });
});

test('extractArmImportFromLocation reads hash armImport and parseRouteFromLocation resolves arm-grc', () => {
  const encoded = encodeArmImportPayload({
    requestType: 'Criação de usuário',
    fields: {
      chamado: 'TASK999',
      abertoPor: 'Maria Silva',
    },
  });

  const loc = { pathname: '/', hash: `#/arm-grc?armImport=${encoded}`, search: '' };
  assert.equal(parseRouteFromLocation(loc, true), 'arm-grc');

  const extracted = extractArmImportFromLocation(loc);
  assert.ok(extracted);
  assert.equal(extracted.requestType, 'Criação de usuário');
  assert.equal(extracted.fields.chamado, 'TASK999');
  assert.equal(extracted.fields.abertoPor, 'Maria Silva');

  assert.equal(stripArmImportQueryFromHash(loc.hash), '#/arm-grc');
});

test('parseArmClipboardText parses SAPBASIS_ARM: tagged payload and rejects plain text', () => {
  const encoded = encodeArmImportPayload({
    requestType: 'Atribuição de perfil',
    fields: {
      chamado: 'TASK1535538',
      abertoPor: 'Fernando Parra Honorato',
    },
  });

  assert.equal(parseArmClipboardText('texto comum'), null);

  const parsed = parseArmClipboardText(`  ${ARM_CLIPBOARD_PREFIX}${encoded}  `);
  assert.ok(parsed);
  assert.equal(parsed.requestType, 'Atribuição de perfil');
  assert.equal(parsed.fields.chamado, 'TASK1535538');
  assert.equal(parsed.fields.abertoPor, 'Fernando Parra Honorato');
});

test('BRM import helpers round-trip URL hash and clipboard payload', () => {
  const encoded = encodeBrmImportPayload({
    tipo: 'Modificar função derivada',
    fields: {
      nomeSolicitante: 'Fernando Parra Honorato',
      numeroChamado: 'TASK1535538',
      perfilDerivado: 'ZF:FI_ANALISTA_01',
      usuarioSap: 'FHONORATO',
      transacoes: 'FB03, FBL1N',
    },
  });

  const loc = { pathname: '/', hash: `#/brm-manutencao?brmImport=${encoded}`, search: '' };
  assert.equal(parseRouteFromLocation(loc, true), 'brm-manutencao');

  const fromUrl = extractBrmImportFromLocation(loc);
  assert.ok(fromUrl);
  assert.equal(fromUrl.tipo, 'Modificar função derivada');
  assert.equal(fromUrl.fields.numeroChamado, 'TASK1535538');
  assert.equal(fromUrl.fields.perfilDerivado, 'ZF:FI_ANALISTA_01');
  assert.equal(stripArmImportQueryFromHash(loc.hash), '#/brm-manutencao');

  const fromClip = parseBrmClipboardText(`${BRM_CLIPBOARD_PREFIX}${encoded}`);
  assert.ok(fromClip);
  assert.equal(fromClip.fields.usuarioSap, 'FHONORATO');
  assert.equal(parseBrmClipboardText('outro texto'), null);
});
