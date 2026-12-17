import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import {
  MONITORING_TESTS,
  MONITORING_TEST_BY_ID,
  getWorkbookSheetCompatibility,
  parseSapDate,
  parseWorkbookFromArrayBuffer,
  runMonitoringTest,
} from './monitoramentoGrcEngine';

function createWorkbook(sheets: Record<string, Array<Array<string | number | null>>>): XLSX.WorkBook {
  const wb = XLSX.utils.book_new();
  for (const [name, aoa] of Object.entries(sheets)) {
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    XLSX.utils.book_append_sheet(wb, ws, name);
  }
  return wb;
}

test('MONITORING_TESTS exposes all 19 catalog entries (15 configured, 4 unconfigured)', () => {
  assert.equal(MONITORING_TESTS.length, 19);
  const configured = MONITORING_TESTS.filter((t) => t.configured);
  const unconfigured = MONITORING_TESTS.filter((t) => !t.configured);
  assert.equal(configured.length, 15);
  assert.equal(unconfigured.length, 4);
  assert.deepEqual(
    unconfigured.map((t) => t.id),
    ['teste-11', 'teste-14', 'teste-15', 'teste-17']
  );
});

test('parseSapDate handles DD/MM/YYYY, DD.MM.YYYY, ISO YYYY-MM-DD, and 31/12/9999', () => {
  const d1 = parseSapDate('03/06/2026');
  assert.ok(d1);
  assert.equal(d1.formatted, '03/06/2026');
  assert.equal(d1.isIndeterminate, false);

  const d2 = parseSapDate('31.12.9999');
  assert.ok(d2);
  assert.equal(d2.formatted, '31/12/9999');
  assert.equal(d2.isIndeterminate, true);

  const d3 = parseSapDate('2025-11-20 00:00:00');
  assert.ok(d3);
  assert.equal(d3.formatted, '20/11/2025');

  assert.equal(parseSapDate('31/02/2026'), null);
  assert.equal(parseSapDate('invalida'), null);
});

test('parseWorkbookFromArrayBuffer decodes Excel serial date cells without timezone drift', () => {
  const wb = XLSX.utils.book_new();
  const ws: XLSX.WorkSheet = {
    A1: { t: 's', v: 'Função' },
    B1: { t: 's', v: 'Nome usuário' },
    C1: { t: 's', v: 'Dt.início' },
    D1: { t: 's', v: 'Data final' },
    A2: { t: 's', v: 'ZF:FI_ANALISTA' },
    B2: { t: 's', v: 'TERCEIRO01' },
    // Excel serial 45658 = 01/01/2025, 2958465 = 31/12/9999
    C2: { t: 'n', v: 45658, z: 'dd/mm/yyyy' },
    D2: { t: 'n', v: 2958465, z: 'dd/mm/yyyy' },
    '!ref': 'A1:D2',
  };
  const wsZbo = XLSX.utils.aoa_to_sheet([
    ['Login', 'Tipo Identidade'],
    ['terceiro01', 'TERCEIRO'],
  ]);
  XLSX.utils.book_append_sheet(wb, ws, 'AGR_USERS');
  XLSX.utils.book_append_sheet(wb, wsZbo, 'ZBO108');

  const buf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  const reparsed = parseWorkbookFromArrayBuffer(buf);
  const res = runMonitoringTest('teste-06', reparsed, 'serial.xlsx', {
    referenceDate: new Date(2026, 10, 25),
  });

  assert.equal(res.findingsCount, 1);
  assert.match(res.text, /Data início: 01\/01\/2025/);
  assert.match(res.text, /Data final: 31\/12\/9999/);
  assert.match(res.text, /TERCEIRO COM VALIDADE INDETERMINADA/);
});

test('Teste 01 identifies ZBO103 inactive identities present in ZBO104 with non-#N/D status', () => {
  const wb = createWorkbook({
    ZBO103: [
      [' Identidade ', 'Nome da Identidade', 'Situação'],
      ['ID001', 'Maria Silva', 'I'],
      ['ID002', 'João Souza', 'I'],
      ['ID003', 'Carlos Lima', 'I'],
      ['ID004', 'Ana Costa', 'A'],
    ],
    ZBO104: [
      ['Login', 'Identidade', 'Status cta'],
      ['MSILVA', 'ID001', 'Ativo'],
      ['MSILVA_DUP', 'ID001', 'Bloqueado'],
      ['JSOUZA', 'ID002', '#N/D'],
      ['ACOSTA', 'ID004', 'Ativo'],
    ],
  });

  const res = runMonitoringTest('teste-01', wb, 'planilha.xlsx');
  assert.equal(res.totalAnalyzed, 3);
  assert.equal(res.findingsCount, 1);
  assert.match(res.text, /Total de inativos analisados na ZBO103: 3/);
  assert.match(res.text, /Total encontrados na ZBO104 \(Status diferente de #N\/D\): 1/);
  assert.match(res.text, /Identidade: ID001/);
  assert.match(res.text, /Login \(ZBO104\): MSILVA/);
  assert.doesNotMatch(res.text, /MSILVA_DUP/);
});

test('Teste 02 filters active users without manager excluding APOSENTADO/AFASTADO in column K', () => {
  const wb = createWorkbook({
    AGR_USERS: [
      ['Identidade', 'Nome da Identidade', 'Situação', 'Id.Gestor', 'C5', 'C6', 'C7', 'C8', 'C9', 'C10', 'Status RH'],
      ['1001', 'Usuario Sem Gestor', 'A', '', '', '', '', '', '', '', 'ATIVO'],
      ['1002', 'Usuario Afastado', 'A', '', '', '', '', '', '', '', 'Afastado INSS'],
      ['1003', 'Usuario Aposentado', 'A', '', '', '', '', '', '', '', 'APOSENTADO'],
      ['1004', 'Usuario Com Gestor', 'A', 'GEST01', '', '', '', '', '', '', 'ATIVO'],
      ['1005', 'Usuario Inativo', 'I', '', '', '', '', '', '', '', 'ATIVO'],
    ],
  });

  const res = runMonitoringTest('teste-02', wb, 'agr.xlsx');
  assert.equal(res.findingsCount, 1);
  assert.match(res.text, /Usuários encontrados: 1/);
  assert.match(res.text, /Identidade: 1001/);
  assert.doesNotMatch(res.text, /1002|1003|1004|1005/);
});

test('Teste 03 detects missing or empty ZGERENTE parameter in USR05', () => {
  const wb = createWorkbook({
    AGR_USERS: [
      ['Nome usuário'],
      ['USER_OK'],
      ['USER_SEM_PARAM'],
      ['USER_VAZIO'],
      ['USER_ND'],
    ],
    USR05: [
      ['Nome usuário', 'ID parâmetro', 'Valor de parâmetro'],
      ['USER_OK', 'ZGERENTE', 'GER01'],
      ['USER_VAZIO', 'ZGERENTE', ''],
      ['USER_ND', 'zgerente', '#N/D'],
      ['USER_SEM_PARAM', 'OUTRO', '123'],
    ],
  });

  const res = runMonitoringTest('teste-03', wb, 'zgerente.xlsx');
  assert.equal(res.findingsCount, 3);
  assert.match(res.text, /Usuário: USER_SEM_PARAM\nProblema: Não possui parâmetro ZGERENTE/);
  assert.match(res.text, /Usuário: USER_VAZIO\nProblema: Valor do parâmetro ZGERENTE vazio/);
  assert.match(res.text, /Usuário: USER_ND\nProblema: Valor do parâmetro ZGERENTE vazio/);
});

test('Teste 04 lists unique valid ZBO108 logins absent from AGR_USERS', () => {
  const wb = createWorkbook({
    ZBO108: [
      ['Login'],
      ['USER_A'],
      ['USER_MISSING'],
      ['USER_MISSING'],
      ['#N/D'],
      [''],
    ],
    AGR_USERS: [['Nome usuário'], ['USER_A']],
  });

  const res = runMonitoringTest('teste-04', wb, 't4.xlsx');
  assert.equal(res.findingsCount, 1);
  assert.match(res.text, /Login: USER_MISSING/);
  assert.match(res.text, /Não encontrado na AGR_USERS/);
});

test('Testes 05 and 07 validate unique AGR_USERS logins against ZBO108 Login do usuário or Login', () => {
  const wb = createWorkbook({
    AGR_USERS: [['Nome usuário'], ['U1'], ['U2'], ['U2']],
    ZBO108: [['Login do usuário'], ['U1'], ['#N/D']],
  });

  const res5 = runMonitoringTest('teste-05', wb, 't5.xlsx');
  const res7 = runMonitoringTest('teste-07', wb, 't7.xlsx');
  assert.equal(res5.findingsCount, 1);
  assert.equal(res7.findingsCount, 1);
  assert.equal(res5.text, res7.text);
  assert.match(res5.text, /Usuário: U2/);
});

test('Teste 06 evaluates third-party users expired > 90 days or indeterminate (31/12/9999) with role exclusions', () => {
  const wb = createWorkbook({
    AGR_USERS: [
      ['Função', 'Nome usuário', 'Dt.início', 'Data final'],
      ['ZF:MM_COMPRADOR', 'TERC_VENC', '01/01/2025', '03/06/2026'],
      ['ZF:SD_VENDAS', 'TERC_INDET', '01/01/2025', '31.12.9999'],
      ['ZF:MM_COMPRADOR', 'TERC_RECENTE', '01/01/2025', '01/10/2026'],
      ['ZF:GP_GERAL_PADRAO', 'TERC_VENC', '01/01/2025', '01/01/2020'],
      ['ZF:FI_TEMP_01', 'TERC_VENC', '01/01/2025', '01/01/2020'],
      ['ZF:MM_COMPRADOR', 'INTERNO01', '01/01/2025', '01/01/2020'],
    ],
    ZBO108: [
      ['Login', 'Tipo Identidade'],
      ['terc_venc', 'Terceiro'],
      ['terc_indet', 'TERCEIRO'],
      ['terc_recente', 'TERCEIRO'],
      ['interno01', 'INTERNO'],
    ],
  });

  // Reference date: 25/11/2026 -> 03/06/2026 is 175 days expired; 01/10/2026 is 55 days expired
  const res = runMonitoringTest('teste-06', wb, 't6.xlsx', {
    referenceDate: new Date(2026, 10, 25),
  });

  assert.equal(res.findingsCount, 2);
  assert.equal(res.rows[0]['Usuário'], 'TERC_INDET');
  assert.equal(res.rows[1]['Usuário'], 'TERC_VENC');
  assert.equal(res.rows[1]['Dias vencidos'], 175);
  assert.match(res.text, /Dias vencidos: 175/);
  assert.match(res.text, /TERCEIRO COM VALIDADE INDETERMINADA/);
});

test('Teste 08 detects users with 2+ functional roles while excluding technical users and excluded roles', () => {
  const wb = createWorkbook({
    AGR_USERS: [
      ['Função', 'Nome usuário'],
      ['ZF:FI_ANALISTA', 'JOAO'],
      ['ZF:MM_COMPRADOR', 'JOAO'],
      ['ZF:CP_COMUM', 'MARIA'],
      ['ZF:FI_ANALISTA', 'MARIA'],
      ['ZF:FI_ANALISTA', 'FF_ADMIN'],
      ['ZF:MM_COMPRADOR', 'FF_ADMIN'],
      ['ZF:FI_ANALISTA', 'AARUNNER01'],
      ['ZF:MM_COMPRADOR', 'AARUNNER01'],
    ],
  });

  const res = runMonitoringTest('teste-08', wb, 't8.xlsx');
  assert.equal(res.findingsCount, 1);
  assert.equal(res.rows.length, 2);
  assert.match(res.text, /Usuários encontrados: 1/);
  assert.match(res.text, /Nome usuário: JOAO/);
  assert.doesNotMatch(res.text, /MARIA|FF_ADMIN|AARUNNER01/);
});

test('Teste 09 detects INVENT/TEMP/DEBUG roles with duration strictly greater than 90 days', () => {
  const wb = createWorkbook({
    AGR_USERS: [
      ['Função', 'Nome usuário', 'Dt.início', 'Data final'],
      ['ZF:FI_TEMP_AUDIT', 'USR1', '01/01/2026', '01/05/2026'], // 120 days
      ['ZF:MM_DEBUG', 'USR2', '01/01/2026', '01/04/2026'], // 90 days (not > 90)
      ['ZF:FI_NORMAL', 'USR3', '01/01/2026', '31/12/2026'],
    ],
  });

  const res = runMonitoringTest('teste-09', wb, 't9.xlsx');
  assert.equal(res.findingsCount, 1);
  assert.equal(res.rows[0]['Dias'], 120);
  assert.match(res.text, /Usuário: USR1/);
  assert.match(res.text, /Dias: 120/);
});

test('Teste 10 flags roles created from 2024 onwards by non-governance users', () => {
  const wb = createWorkbook({
    AGR_DEFINE: [
      ['Função', 'Usuário', 'Data'],
      ['ZF:NOVO_PERFIL', 'ADRIANO', '15/03/2025'],
      ['ZF:PERFIL_SAP', 'RFC.GRC', '15/03/2025'],
      ['ZF:PERFIL_ANTIGO', 'ADRIANO', '10/10/2023'],
    ],
  });

  const res = runMonitoringTest('teste-10', wb, 't10.xlsx');
  assert.equal(res.findingsCount, 1);
  assert.match(res.text, /Perfis encontrados: 1/);
  assert.match(res.text, /Função: ZF:NOVO_PERFIL/);
  assert.match(res.text, /Data: 15\/03\/2025/);
});

test('Teste 12 detects case-insensitive mismatch between ZBO108 Cargo and SUIM Função', () => {
  const wb = createWorkbook({
    ZBO108: [
      ['Login', 'Identidade', 'Nome da Identidade', 'Cargo do usuário'],
      ['USR1', 'ID1', 'Pedro', 'Analista Sr'],
      ['USR2', 'ID2', 'Lucia', 'Gerente'],
      ['USR3', 'ID3', 'Fora Suim', 'Diretor'],
    ],
    SUIM: [
      ['Nome usuário', 'Nome completo', 'Função'],
      ['USR1', 'Pedro', 'ANALISTA SR'],
      ['USR2', 'Lucia', 'Coordenador'],
    ],
  });

  const res = runMonitoringTest('teste-12', wb, 't12.xlsx');
  assert.equal(res.findingsCount, 1);
  assert.match(res.text, /Divergências encontradas: 1/);
  assert.match(res.text, /Login: USR2/);
  assert.match(res.text, /Cargo do usuário \(ZBO108\): Gerente/);
  assert.match(res.text, /Função \(SUIM\): Coordenador/);
});

test('Teste 13 groups duplicate users in SAP sheet and sorts their profiles', () => {
  const wb = createWorkbook({
    SAP: [
      ['Perfis', 'Usuário', 'Nome completo'],
      ['ZF:B_PERFIL', 'DEV01', 'Dev Um'],
      ['ZF:A_PERFIL', 'DEV01', 'Dev Um'],
      ['ZF:UNICO', 'DEV02', 'Dev Dois'],
    ],
  });

  const res = runMonitoringTest('teste-13', wb, 't13.xlsx');
  assert.equal(res.findingsCount, 1);
  assert.equal(res.rows.length, 2);
  assert.match(res.text, /Usuários encontrados: 1/);
  assert.match(res.text, /Perfil: ZF:A_PERFIL\nPerfil: ZF:B_PERFIL/);
});

test('Testes 16 (PRD) and 16.1 (DEV) apply their distinct SAP_ALL exclusion lists', () => {
  const wb = createWorkbook({
    SAP: [
      ['Nome usuário', 'Perfil'],
      ['XI.COUPA', 'SAP_ALL'],
      ['SUPBRNSAP', 'SAP_ALL'],
      ['DDIC', 'SAP_ALL'],
      ['USR_INDEVIDO', 'SAP_ALL'],
    ],
  });

  const prd = runMonitoringTest('teste-16', wb, 'sap.xlsx');
  // In PRD: XI.COUPA and DDIC excluded -> SUPBRNSAP and USR_INDEVIDO remain
  assert.equal(prd.findingsCount, 2);
  assert.match(prd.text, /SUPBRNSAP/);
  assert.match(prd.text, /USR_INDEVIDO/);
  assert.doesNotMatch(prd.text, /XI\.COUPA/);

  const dev = runMonitoringTest('teste-16-1', wb, 'sap.xlsx');
  // In DEV: SUPBRNSAP and DDIC excluded -> XI.COUPA and USR_INDEVIDO remain
  assert.equal(dev.findingsCount, 2);
  assert.match(dev.text, /XI\.COUPA/);
  assert.match(dev.text, /USR_INDEVIDO/);
  assert.doesNotMatch(dev.text, /SUPBRNSAP/);
});

test('Teste 18 crosses ZBO103 -> ZBO104 -> AGR_USERS', () => {
  const wb = createWorkbook({
    ZBO103: [['Identidade'], ['ID10'], ['ID20'], ['ID30']],
    ZBO104: [
      ['Identidade', 'Login'],
      ['ID10', 'LOGIN10'],
      ['ID20', 'LOGIN20'],
    ],
    AGR_USERS: [['Nome usuário'], ['LOGIN10']],
  });

  const res = runMonitoringTest('teste-18', wb, 't18.xlsx');
  assert.equal(res.findingsCount, 1);
  assert.match(res.text, /Registros encontrados: 1/);
  assert.match(res.text, /Identidade: ID10\nLogin: LOGIN10/);
});

test('Unconfigured tests and missing sheet/column errors behave cleanly', () => {
  const emptyWb = createWorkbook({ OUTRA: [['Col']] });

  const t11 = runMonitoringTest('teste-11', emptyWb, 'x.xlsx');
  assert.equal(t11.configured, false);
  assert.equal(t11.text, 'Este teste ainda não foi configurado.');

  assert.throws(
    () => runMonitoringTest('teste-01', emptyWb, 'x.xlsx'),
    /A planilha não possui a aba "ZBO103"/
  );

  const missingColWb = createWorkbook({
    ZBO103: [['Identidade']],
    ZBO104: [['Login', 'Identidade', 'Status cta']],
  });
  assert.throws(
    () => runMonitoringTest('teste-01', missingColWb, 'x.xlsx'),
    /A aba ZBO103 não possui a\(s\) coluna\(s\): Nome da Identidade, Situação/
  );

  const compat = getWorkbookSheetCompatibility(
    ['ZBO103', 'ZBO104'],
    MONITORING_TEST_BY_ID['teste-01']
  );
  assert.equal(compat.compatible, true);
  assert.deepEqual(compat.missingSheets, []);
});
