import * as XLSX from 'xlsx';
import type {
  MonitoringTableColumn,
  MonitoringTestDefinition,
  MonitoringTestId,
  MonitoringTestResult,
} from '../types/monitoramentoGrc';

export const MONITORING_TESTS: MonitoringTestDefinition[] = [
  {
    id: 'teste-01',
    code: 'Teste 01',
    title: 'Inativos ZBO103 x ZBO104',
    fullTitle: 'Teste 01 - Inativos ZBO103 x ZBO104',
    description:
      'Cruza identidades inativas (Situação = I) da aba ZBO103 com a aba ZBO104 e lista registros cujo Status cta seja diferente de #N/D.',
    configured: true,
    requiredSheets: ['ZBO103', 'ZBO104'],
    requiredColumnsBySheet: {
      ZBO103: ['Identidade', 'Nome da Identidade', 'Situação'],
      ZBO104: ['Login', 'Identidade', 'Status cta'],
    },
  },
  {
    id: 'teste-02',
    code: 'Teste 02',
    title: 'Usuários sem Gestor',
    fullTitle: 'Teste 02 - Usuários sem Gestor',
    description:
      'Identifica usuários ativos (Situação = A) na AGR_USERS sem Id.Gestor preenchido, desconsiderando registros com APOSENTADO ou AFASTADO na coluna K.',
    configured: true,
    requiredSheets: ['AGR_USERS'],
    requiredColumnsBySheet: {
      AGR_USERS: ['Identidade', 'Nome da Identidade', 'Situação', 'Id.Gestor', 'Coluna K (11ª coluna)'],
    },
  },
  {
    id: 'teste-03',
    code: 'Teste 03',
    title: 'Validação Parâmetro ZGERENTE',
    fullTitle: 'Teste 03 - Validação Parâmetro ZGERENTE',
    description:
      'Verifica se todos os usuários presentes na AGR_USERS possuem o parâmetro ZGERENTE preenchido na aba USR05.',
    configured: true,
    requiredSheets: ['AGR_USERS', 'USR05'],
    requiredColumnsBySheet: {
      AGR_USERS: ['Nome usuário'],
      USR05: ['Nome usuário', 'ID parâmetro', 'Valor de parâmetro'],
    },
  },
  {
    id: 'teste-04',
    code: 'Teste 04',
    title: 'ZBO108 sem cadastro na AGR_USERS',
    fullTitle: 'Teste 04 - ZBO108 sem cadastro na AGR_USERS',
    description:
      'Lista logins válidos da aba ZBO108 que não foram encontrados na coluna Nome usuário da aba AGR_USERS.',
    configured: true,
    requiredSheets: ['ZBO108', 'AGR_USERS'],
    requiredColumnsBySheet: {
      ZBO108: ['Login'],
      AGR_USERS: ['Nome usuário'],
    },
  },
  {
    id: 'teste-05',
    code: 'Teste 05',
    title: 'Usuário Ativo na AGR ausente/inativo na ZBOT104',
    fullTitle: 'Teste 05 - Usuário Ativo na AGR porém ausente ou inativo na ZBOT104',
    description:
      'Compara usuários únicos da aba AGR_USERS com os logins válidos da aba ZBO108 e aponta os não encontrados.',
    configured: true,
    requiredSheets: ['AGR_USERS', 'ZBO108'],
    requiredColumnsBySheet: {
      AGR_USERS: ['Nome usuário'],
      ZBO108: ['Login do usuário (ou Login)'],
    },
  },
  {
    id: 'teste-06',
    code: 'Teste 06',
    title: 'Terceiros com perfis superiores a 90 dias',
    fullTitle: 'Teste 06 - Terceiros com perfis de acessos superiores a 90 dias',
    description:
      'Identifica usuários do tipo TERCEIRO na ZBO108 com perfis funcionais na AGR_USERS vencidos há mais de 90 dias ou com validade indeterminada (31/12/9999).',
    configured: true,
    requiredSheets: ['AGR_USERS', 'ZBO108'],
    requiredColumnsBySheet: {
      AGR_USERS: ['Função', 'Nome usuário', 'Dt.início', 'Data final'],
      ZBO108: ['Login', 'Tipo Identidade'],
    },
    rulesSummary:
      'Exclui prefixos ZF:AP_APROV, ZF:AP_APROVADOR_, ZF:CP_, ZF:GP_GERAL_PADRAO, ZF:GP_GERAL_PADRAO_FIREFIGHTER e termos INVENT, DEBUG, TEMP.',
  },
  {
    id: 'teste-07',
    code: 'Teste 07',
    title: 'Usuário Ativo na AGR ausente/inativo na ZBOT104',
    fullTitle: 'Teste 07 - Usuário Ativo na AGR porém ausente ou inativo na ZBOT104',
    description:
      'Executa a mesma validação de logins da AGR_USERS contra a aba ZBO108 (equivalente ao Teste 05).',
    configured: true,
    requiredSheets: ['AGR_USERS', 'ZBO108'],
    requiredColumnsBySheet: {
      AGR_USERS: ['Nome usuário'],
      ZBO108: ['Login do usuário (ou Login)'],
    },
  },
  {
    id: 'teste-08',
    code: 'Teste 08',
    title: 'Dois perfis funcionais ativos',
    fullTitle: 'Teste 08 - Dois perfis funcionais ativos',
    description:
      'Detecta usuários com dois ou mais perfis funcionais ativos na AGR_USERS após excluir perfis padrão/temporários e usuários técnicos.',
    configured: true,
    requiredSheets: ['AGR_USERS'],
    requiredColumnsBySheet: {
      AGR_USERS: ['Função', 'Nome usuário'],
    },
    rulesSummary:
      'Exclui perfis padrão/INVENT/DEBUG/TEMP e usuários iniciados por AARUNNER, FF ou SMTMSPA.',
  },
  {
    id: 'teste-09',
    code: 'Teste 09',
    title: 'Perfis Temporários acima de 90 dias',
    fullTitle: 'Teste 09 - Perfis Temporários acima de 90 dias',
    description:
      'Filtra funções contendo INVENT, TEMP ou DEBUG na AGR_USERS cuja diferença entre Data final e Dt.início seja superior a 90 dias.',
    configured: true,
    requiredSheets: ['AGR_USERS'],
    requiredColumnsBySheet: {
      AGR_USERS: ['Função', 'Nome usuário', 'Dt.início', 'Data final'],
    },
  },
  {
    id: 'teste-10',
    code: 'Teste 10',
    title: 'Perfis fora padrão governança',
    fullTitle: 'Teste 10 - Perfis fora padrão governança',
    description:
      'Verifica na AGR_DEFINE perfis criados a partir de 2024 por usuários diferentes dos técnicos autorizados.',
    configured: true,
    requiredSheets: ['AGR_DEFINE'],
    requiredColumnsBySheet: {
      AGR_DEFINE: ['Função', 'Usuário', 'Data'],
    },
    rulesSummary: 'Exclui usuários criadores: SAP, RFC.ADM, RFC.GRC, SAPADM e SM_ADMIN_ECP.',
  },
  {
    id: 'teste-11',
    code: 'Teste 11',
    title: 'Perfis criados incorretos',
    fullTitle: 'Teste 11 - Perfis criados incorretos',
    description: 'Teste reservado no catálogo original, ainda não configurado.',
    configured: false,
    requiredSheets: [],
    requiredColumnsBySheet: {},
  },
  {
    id: 'teste-12',
    code: 'Teste 12',
    title: 'Cargo SU01 diferente da ZBOT103',
    fullTitle: 'Teste 12 - Cargo SU01 diferente da ZBOT103',
    description:
      'Cruza logins da ZBO108 com Nome usuário da SUIM e aponta divergências entre Cargo do usuário (ZBO108) e Função (SUIM).',
    configured: true,
    requiredSheets: ['ZBO108', 'SUIM'],
    requiredColumnsBySheet: {
      ZBO108: ['Login', 'Identidade', 'Nome da Identidade', 'Cargo do usuário'],
      SUIM: ['Nome usuário', 'Nome completo', 'Função'],
    },
  },
  {
    id: 'teste-13',
    code: 'Teste 13',
    title: 'Usuários – Perfil Funcional - ABAP - ED1 110',
    fullTitle: 'Teste 13 - Usuários – Perfil Funcional - ABAP - ED1 110',
    description:
      'Identifica usuários duplicados na aba SAP e agrupa todos os perfis associados a cada usuário.',
    configured: true,
    requiredSheets: ['SAP'],
    requiredColumnsBySheet: {
      SAP: ['Perfis', 'Usuário', 'Nome completo'],
    },
  },
  {
    id: 'teste-14',
    code: 'Teste 14',
    title: 'Não configurado',
    fullTitle: 'Teste 14 - Não configurado',
    description: 'Teste reservado no catálogo original, ainda não configurado.',
    configured: false,
    requiredSheets: [],
    requiredColumnsBySheet: {},
  },
  {
    id: 'teste-15',
    code: 'Teste 15',
    title: 'Não configurado',
    fullTitle: 'Teste 15 - Não configurado',
    description: 'Teste reservado no catálogo original, ainda não configurado.',
    configured: false,
    requiredSheets: [],
    requiredColumnsBySheet: {},
  },
  {
    id: 'teste-16',
    code: 'Teste 16',
    title: 'Usuários com SAP_ALL - PRD',
    fullTitle: 'Teste 16 - Usuários com SAP_ALL - PRD',
    description:
      'Lista usuários na aba SAP que possuem perfil crítico (SAP_ALL em PRD) fora da lista de exceções técnicas autorizadas.',
    configured: true,
    requiredSheets: ['SAP'],
    requiredColumnsBySheet: {
      SAP: ['Nome usuário', 'Perfil'],
    },
    rulesSummary:
      'Exclui 15 contas técnicas de PRD (AP_WF, DDIC, RFC.ADM, RFC.GRC, SAP*, SAPADM, SAPJOB*, SAPSUPPORT, SAP_OSS1, SEV_BWF, SLLNFE, WF-BATCH, XI.COUPA).',
  },
  {
    id: 'teste-16-1',
    code: 'Teste 16.1',
    title: 'Usuários com SAP_ALL - DEV',
    fullTitle: 'Teste 16.1 - Usuários com SAP_ALL - DEV',
    description:
      'Lista usuários na aba SAP que possuem perfil crítico (SAP_ALL em DEV) fora da lista de exceções técnicas autorizadas para ambiente DEV.',
    configured: true,
    requiredSheets: ['SAP'],
    requiredColumnsBySheet: {
      SAP: ['Nome usuário', 'Perfil'],
    },
    rulesSummary:
      'Exclui 19 contas técnicas/suporte de DEV (incluindo AP_WF_ED1 e contas SUP*SAP).',
  },
  {
    id: 'teste-17',
    code: 'Teste 17',
    title: 'Não configurado',
    fullTitle: 'Teste 17 - Não configurado',
    description: 'Teste reservado no catálogo original, ainda não configurado.',
    configured: false,
    requiredSheets: [],
    requiredColumnsBySheet: {},
  },
  {
    id: 'teste-18',
    code: 'Teste 18',
    title: 'Inativo na 103 e presente na AGR_USERS',
    fullTitle: 'Teste 18 - Inativo na 103 e presente na AGR_USERS',
    description:
      'Cruza identidades da ZBO103 com ZBO104 para obter o Login e verifica quais logins ainda estão presentes na AGR_USERS.',
    configured: true,
    requiredSheets: ['ZBO103', 'ZBO104', 'AGR_USERS'],
    requiredColumnsBySheet: {
      ZBO103: ['Identidade'],
      ZBO104: ['Identidade', 'Login'],
      AGR_USERS: ['Nome usuário'],
    },
  },
];

export const MONITORING_TEST_BY_ID: Record<MonitoringTestId, MonitoringTestDefinition> =
  MONITORING_TESTS.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<MonitoringTestId, MonitoringTestDefinition>
  );

const EXCLUDED_ROLE_PREFIXES = [
  'ZF:AP_APROV',
  'ZF:AP_APROVADOR_',
  'ZF:CP_',
  'ZF:GP_GERAL_PADRAO',
  'ZF:GP_GERAL_PADRAO_FIREFIGHTER',
];

const EXCLUDED_ROLE_TERMS = ['INVENT', 'DEBUG', 'TEMP'];

const TESTE_10_EXCLUDED_USERS = new Set(['SAP', 'RFC.ADM', 'RFC.GRC', 'SAPADM', 'SM_ADMIN_ECP']);

const TESTE_16_PRD_EXCLUDED_USERS = new Set([
  'AP_WF',
  'DDIC',
  'RFC.ADM',
  'RFC.GRC',
  'SAP*',
  'SAPADM',
  'SAPJOB',
  'SAPJOBLEDGER',
  'SAPJOBUSER',
  'SAPSUPPORT',
  'SAP_OSS1',
  'SEV_BWF',
  'SLLNFE',
  'WF-BATCH',
  'XI.COUPA',
]);

const TESTE_16_1_DEV_EXCLUDED_USERS = new Set([
  'AP_WF',
  'DDIC',
  'RFC.ADM',
  'RFC.GRC',
  'SAP*',
  'SAPADM',
  'SAPJOB',
  'SAPJOBLEDGER',
  'SAPJOBUSER',
  'SAPSUPPORT',
  'SAP_OSS1',
  'SEV_BWF',
  'SLLNFE',
  'WF-BATCH',
  'AP_WF_ED1',
  'SUPBRNSAP',
  'SUPCSMSAP',
  'SUPHYPSAP',
  'SUPMYSAP',
]);

const MS_PER_DAY = 86_400_000;
const FORMULA_PREFIX_REGEX = /^[=+\-@\t\r]/;

interface ParsedSheetRow {
  record: Record<string, string>;
  cells: string[];
}

interface ParsedSheet {
  sheetName: string;
  headers: string[];
  headerSet: Set<string>;
  rows: ParsedSheetRow[];
}

export interface ParsedSapDate {
  year: number;
  month: number;
  day: number;
  utcMs: number;
  formatted: string;
  isIndeterminate: boolean;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function pad4(n: number): string {
  return String(n).padStart(4, '0');
}

function isEmptyOrNd(value: string): boolean {
  const upper = value.trim().toUpperCase();
  return (
    upper === '' ||
    upper === '#N/D' ||
    upper === '#N/A' ||
    upper === 'N/D' ||
    upper === 'NAN'
  );
}

function isNdToken(value: string): boolean {
  const upper = value.trim().toUpperCase();
  return upper === '#N/D' || upper === '#N/A';
}

function shouldExcludeFunctionalRole(roleName: string): boolean {
  const upper = roleName.trim().toUpperCase();
  if (EXCLUDED_ROLE_PREFIXES.some((prefix) => upper.startsWith(prefix))) {
    return true;
  }
  if (EXCLUDED_ROLE_TERMS.some((term) => upper.includes(term))) {
    return true;
  }
  return false;
}

function getXlsxSsf(): typeof XLSX.SSF | undefined {
  const mod = XLSX as typeof XLSX & { default?: typeof XLSX };
  return mod.SSF ?? mod.default?.SSF;
}

function isExcelDateCell(cell: XLSX.CellObject): boolean {
  if (cell.t !== 'n' || typeof cell.v !== 'number' || !Number.isFinite(cell.v)) {
    return false;
  }
  if (cell.z === undefined || cell.z === null || cell.z === 'General') {
    return false;
  }
  const ssf = getXlsxSsf();
  try {
    const fmt =
      typeof cell.z === 'number'
        ? ssf?.get_table()[cell.z]
        : String(cell.z);
    if (!fmt || fmt === 'General') return false;
    if (ssf && typeof ssf.is_date === 'function') {
      return ssf.is_date(fmt);
    }
    return /[dmy]/i.test(fmt.replace(/"[^"]*"/g, ''));
  } catch {
    return false;
  }
}

function extractCellString(cell: XLSX.CellObject | undefined): string {
  if (!cell || cell.v === undefined || cell.v === null) {
    return '';
  }

  if (cell.t === 'e') {
    return String(cell.w ?? cell.v).trim();
  }

  if (cell.v instanceof Date && !Number.isNaN(cell.v.getTime())) {
    const d = cell.v.getUTCDate();
    const m = cell.v.getUTCMonth() + 1;
    const y = cell.v.getUTCFullYear();
    return `${pad2(d)}/${pad2(m)}/${pad4(y)}`;
  }

  if (cell.t === 'n' && typeof cell.v === 'number') {
    if (isExcelDateCell(cell)) {
      const ssf = getXlsxSsf();
      const parsed = ssf?.parse_date_code?.(cell.v);
      if (parsed && parsed.y > 0 && parsed.m >= 1 && parsed.m <= 12 && parsed.d >= 1 && parsed.d <= 31) {
        return `${pad2(parsed.d)}/${pad2(parsed.m)}/${pad4(parsed.y)}`;
      }
      const serialDays = Math.floor(cell.v);
      if (serialDays > 0) {
        const dt = new Date(Date.UTC(1899, 11, 30) + serialDays * MS_PER_DAY);
        if (!Number.isNaN(dt.getTime())) {
          return `${pad2(dt.getUTCDate())}/${pad2(dt.getUTCMonth() + 1)}/${pad4(dt.getUTCFullYear())}`;
        }
      }
    }
    return String(cell.v).trim();
  }

  return String(cell.v).trim();
}

export function parseWorkbookFromArrayBuffer(buffer: ArrayBuffer): XLSX.WorkBook {
  return XLSX.read(buffer, {
    type: 'array',
    cellNF: true,
    cellText: true,
    cellDates: false,
  });
}

export function parseSapDate(raw: string): ParsedSapDate | null {
  const clean = raw.trim();
  if (!clean) return null;

  const datePart = clean.split(/[T\s]+/)[0];
  let year = 0;
  let month = 0;
  let day = 0;

  const dmyMatch = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(datePart);
  if (dmyMatch) {
    day = Number(dmyMatch[1]);
    month = Number(dmyMatch[2]);
    year = Number(dmyMatch[3]);
  } else {
    const ymdMatch = /^(\d{4})[./-](\d{1,2})[./-](\d{1,2})$/.exec(datePart);
    if (!ymdMatch) return null;
    year = Number(ymdMatch[1]);
    month = Number(ymdMatch[2]);
    day = Number(ymdMatch[3]);
  }

  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1) {
    return null;
  }

  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    Number.isNaN(probe.getTime()) ||
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }

  const isIndeterminate = year === 9999 && month === 12 && day === 31;

  return {
    year,
    month,
    day,
    utcMs: probe.getTime(),
    formatted: `${pad2(day)}/${pad2(month)}/${pad4(year)}`,
    isIndeterminate,
  };
}

function getTodayUtcMidnight(referenceDate?: Date): number {
  const now = referenceDate ?? new Date();
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
}

export function findSheetName(workbook: XLSX.WorkBook, expectedName: string): string | null {
  if (workbook.SheetNames.includes(expectedName)) {
    return expectedName;
  }
  const trimmedExpected = expectedName.trim();
  const matched = workbook.SheetNames.find((name) => name.trim() === trimmedExpected);
  return matched ?? null;
}

export function getWorkbookSheetCompatibility(
  workbookSheetNames: string[],
  definition: MonitoringTestDefinition
): { compatible: boolean; presentSheets: string[]; missingSheets: string[] } {
  const trimmedSet = new Set(workbookSheetNames.map((s) => s.trim()));
  const presentSheets: string[] = [];
  const missingSheets: string[] = [];

  for (const req of definition.requiredSheets) {
    if (workbookSheetNames.includes(req) || trimmedSet.has(req.trim())) {
      presentSheets.push(req);
    } else {
      missingSheets.push(req);
    }
  }

  return {
    compatible: definition.configured && missingSheets.length === 0,
    presentSheets,
    missingSheets,
  };
}

function readSheet(workbook: XLSX.WorkBook, expectedSheetName: string): ParsedSheet {
  const actualName = findSheetName(workbook, expectedSheetName);
  if (!actualName) {
    const available =
      workbook.SheetNames.length > 0 ? workbook.SheetNames.join(', ') : 'nenhuma';
    throw new Error(
      `A planilha não possui a aba "${expectedSheetName}". Abas encontradas: ${available}.`
    );
  }

  const sheet = workbook.Sheets[actualName];
  if (!sheet || !sheet['!ref']) {
    return {
      sheetName: expectedSheetName,
      headers: [],
      headerSet: new Set(),
      rows: [],
    };
  }

  const range = XLSX.utils.decode_range(sheet['!ref']);
  const headers: string[] = [];
  const headerSet = new Set<string>();

  for (let c = range.s.c; c <= range.e.c; c += 1) {
    const addr = XLSX.utils.encode_cell({ r: range.s.r, c });
    const header = extractCellString(sheet[addr]);
    headers.push(header);
    if (header) {
      headerSet.add(header);
    }
  }

  const rows: ParsedSheetRow[] = [];

  for (let r = range.s.r + 1; r <= range.e.r; r += 1) {
    const cells: string[] = [];
    const record: Record<string, string> = {};
    let hasAnyValue = false;

    for (let c = range.s.c; c <= range.e.c; c += 1) {
      const colOffset = c - range.s.c;
      const addr = XLSX.utils.encode_cell({ r, c });
      const value = extractCellString(sheet[addr]);
      cells.push(value);
      if (value !== '') {
        hasAnyValue = true;
      }
      const header = headers[colOffset];
      if (header && !(header in record)) {
        record[header] = value;
      }
    }

    if (hasAnyValue) {
      rows.push({ record, cells });
    }
  }

  return {
    sheetName: expectedSheetName,
    headers,
    headerSet,
    rows,
  };
}

function assertRequiredColumns(sheet: ParsedSheet, requiredColumns: string[]): void {
  const missing = requiredColumns.filter((col) => !sheet.headerSet.has(col));
  if (missing.length > 0) {
    throw new Error(
      `A aba ${sheet.sheetName} não possui a(s) coluna(s): ${missing.join(', ')}`
    );
  }
}

function buildResult(
  testId: MonitoringTestId,
  fileName: string,
  params: {
    configured?: boolean;
    text: string;
    findingsCount: number;
    totalAnalyzed?: number;
    columns: MonitoringTableColumn[];
    rows: Array<Record<string, string | number>>;
  }
): MonitoringTestResult {
  return {
    testId,
    executedAt: new Date().toISOString(),
    fileName,
    configured: params.configured ?? true,
    text: params.text,
    findingsCount: params.findingsCount,
    totalAnalyzed: params.totalAnalyzed,
    columns: params.columns,
    rows: params.rows,
  };
}

function runTeste01(workbook: XLSX.WorkBook, fileName: string): MonitoringTestResult {
  const zbo103 = readSheet(workbook, 'ZBO103');
  const zbo104 = readSheet(workbook, 'ZBO104');

  assertRequiredColumns(zbo103, ['Identidade', 'Nome da Identidade', 'Situação']);
  assertRequiredColumns(zbo104, ['Login', 'Identidade', 'Status cta']);

  const inativos = zbo103.rows.filter(
    (row) => (row.record['Situação'] ?? '').toUpperCase() === 'I'
  );
  const totalInativos = inativos.length;

  const indice104 = new Map<string, { statusCta: string; login: string }>();
  for (const row of zbo104.rows) {
    const identidade = row.record['Identidade'] ?? '';
    if (!indice104.has(identidade)) {
      indice104.set(identidade, {
        statusCta: row.record['Status cta'] ?? '',
        login: row.record['Login'] ?? '',
      });
    }
  }

  const encontrados: Array<{
    identidade: string;
    nome: string;
    statusCta: string;
    login: string;
  }> = [];

  for (const row of inativos) {
    const identidade = row.record['Identidade'] ?? '';
    const match = indice104.get(identidade);
    const status104 = match ? match.statusCta : '#N/D';
    const login104 = match ? match.login : '';

    if (!isNdToken(status104)) {
      encontrados.push({
        identidade,
        nome: row.record['Nome da Identidade'] ?? '',
        statusCta: status104,
        login: login104,
      });
    }
  }

  const linhas = [
    `Total de inativos analisados na ZBO103: ${totalInativos}`,
    `Total encontrados na ZBO104 (Status diferente de #N/D): ${encontrados.length}\n`,
  ];

  if (encontrados.length === 0) {
    linhas.push('Nenhuma inconsistência encontrada.');
  } else {
    for (const item of encontrados) {
      linhas.push(`Identidade: ${item.identidade}`);
      linhas.push(`Nome: ${item.nome}`);
      linhas.push(`Status cta (ZBO104): ${item.statusCta}`);
      linhas.push(`Login (ZBO104): ${item.login}`);
      linhas.push('------------------------------------------');
    }
  }

  return buildResult('teste-01', fileName, {
    text: linhas.join('\n'),
    findingsCount: encontrados.length,
    totalAnalyzed: totalInativos,
    columns: [
      { key: 'Identidade', label: 'Identidade' },
      { key: 'Nome', label: 'Nome' },
      { key: 'Status cta (ZBO104)', label: 'Status cta (ZBO104)' },
      { key: 'Login (ZBO104)', label: 'Login (ZBO104)' },
    ],
    rows: encontrados.map((item) => ({
      Identidade: item.identidade,
      Nome: item.nome,
      'Status cta (ZBO104)': item.statusCta,
      'Login (ZBO104)': item.login,
    })),
  });
}

function runTeste02(workbook: XLSX.WorkBook, fileName: string): MonitoringTestResult {
  const agrUsers = readSheet(workbook, 'AGR_USERS');
  assertRequiredColumns(agrUsers, ['Situação', 'Id.Gestor', 'Identidade', 'Nome da Identidade']);

  if (agrUsers.headers.length < 11) {
    throw new Error(
      'A aba AGR_USERS não possui a coluna K (11ª coluna) necessária para verificar APOSENTADO/AFASTADO.'
    );
  }

  const semGestor = agrUsers.rows.filter((row) => {
    const situacao = (row.record['Situação'] ?? '').toUpperCase();
    const idGestor = row.record['Id.Gestor'] ?? '';
    if (situacao !== 'A' || idGestor !== '') return false;
    const colunaK = (row.cells[10] ?? '').toUpperCase();
    return !/APOSENTADO|AFASTADO/.test(colunaK);
  });

  const linhas = [`Usuários encontrados: ${semGestor.length}\n`];
  for (const row of semGestor) {
    linhas.push(`Identidade: ${row.record['Identidade'] ?? ''}`);
    linhas.push(`Nome: ${row.record['Nome da Identidade'] ?? ''}`);
    linhas.push('----------------------------');
  }

  return buildResult('teste-02', fileName, {
    text: linhas.join('\n'),
    findingsCount: semGestor.length,
    columns: [
      { key: 'Identidade', label: 'Identidade' },
      { key: 'Nome', label: 'Nome' },
    ],
    rows: semGestor.map((row) => ({
      Identidade: row.record['Identidade'] ?? '',
      Nome: row.record['Nome da Identidade'] ?? '',
    })),
  });
}

function runTeste03(workbook: XLSX.WorkBook, fileName: string): MonitoringTestResult {
  const agrUsers = readSheet(workbook, 'AGR_USERS');
  const usr05 = readSheet(workbook, 'USR05');

  assertRequiredColumns(agrUsers, ['Nome usuário']);
  assertRequiredColumns(usr05, ['Nome usuário', 'ID parâmetro', 'Valor de parâmetro']);

  const zgerenteByUser = new Map<string, string>();
  for (const row of usr05.rows) {
    if ((row.record['ID parâmetro'] ?? '').trim().toUpperCase() !== 'ZGERENTE') {
      continue;
    }
    const nomeUsuario = row.record['Nome usuário'] ?? '';
    if (!zgerenteByUser.has(nomeUsuario)) {
      zgerenteByUser.set(nomeUsuario, row.record['Valor de parâmetro'] ?? '');
    }
  }

  const problemas: Array<{ nomeUsuario: string; problema: string }> = [];
  for (const row of agrUsers.rows) {
    const nomeUsuario = row.record['Nome usuário'] ?? '';
    if (!zgerenteByUser.has(nomeUsuario)) {
      problemas.push({
        nomeUsuario,
        problema: 'Não possui parâmetro ZGERENTE',
      });
      continue;
    }
    const valor = zgerenteByUser.get(nomeUsuario) ?? '';
    if (isEmptyOrNd(valor)) {
      problemas.push({
        nomeUsuario,
        problema: 'Valor do parâmetro ZGERENTE vazio',
      });
    }
  }

  if (problemas.length === 0) {
    return buildResult('teste-03', fileName, {
      text: 'Todos os usuários estão corretos.',
      findingsCount: 0,
      columns: [
        { key: 'Usuário', label: 'Usuário' },
        { key: 'Problema', label: 'Problema' },
      ],
      rows: [],
    });
  }

  const linhas = [`Usuários encontrados: ${problemas.length}\n`];
  for (const item of problemas) {
    linhas.push(`Usuário: ${item.nomeUsuario}`);
    linhas.push(`Problema: ${item.problema}`);
    linhas.push('------------------------------------------');
  }

  return buildResult('teste-03', fileName, {
    text: linhas.join('\n'),
    findingsCount: problemas.length,
    columns: [
      { key: 'Usuário', label: 'Usuário' },
      { key: 'Problema', label: 'Problema' },
    ],
    rows: problemas.map((item) => ({
      Usuário: item.nomeUsuario,
      Problema: item.problema,
    })),
  });
}

function runTeste04(workbook: XLSX.WorkBook, fileName: string): MonitoringTestResult {
  const zbo108 = readSheet(workbook, 'ZBO108');
  const agrUsers = readSheet(workbook, 'AGR_USERS');

  assertRequiredColumns(zbo108, ['Login']);
  assertRequiredColumns(agrUsers, ['Nome usuário']);

  const usuariosAgr = new Set(agrUsers.rows.map((row) => row.record['Nome usuário'] ?? ''));

  const seenLogins = new Set<string>();
  const naoEncontrados: string[] = [];

  for (const row of zbo108.rows) {
    const login = row.record['Login'] ?? '';
    if (isEmptyOrNd(login) || seenLogins.has(login)) {
      continue;
    }
    seenLogins.add(login);
    if (!usuariosAgr.has(login)) {
      naoEncontrados.push(login);
    }
  }

  if (naoEncontrados.length === 0) {
    return buildResult('teste-04', fileName, {
      text: 'Todos os usuários da ZBO108 foram encontrados na AGR_USERS.',
      findingsCount: 0,
      columns: [
        { key: 'Login', label: 'Login' },
        { key: 'Problema', label: 'Problema' },
      ],
      rows: [],
    });
  }

  const linhas = [`Usuários encontrados: ${naoEncontrados.length}\n`];
  for (const login of naoEncontrados) {
    linhas.push(`Login: ${login}`);
    linhas.push('Problema: Não encontrado na AGR_USERS');
    linhas.push('------------------------------------------');
  }

  return buildResult('teste-04', fileName, {
    text: linhas.join('\n'),
    findingsCount: naoEncontrados.length,
    columns: [
      { key: 'Login', label: 'Login' },
      { key: 'Problema', label: 'Problema' },
    ],
    rows: naoEncontrados.map((login) => ({
      Login: login,
      Problema: 'Não encontrado na AGR_USERS',
    })),
  });
}

function runValidacaoLoginBo(
  testId: 'teste-05' | 'teste-07',
  workbook: XLSX.WorkBook,
  fileName: string
): MonitoringTestResult {
  const agrUsers = readSheet(workbook, 'AGR_USERS');
  const zbo108 = readSheet(workbook, 'ZBO108');

  assertRequiredColumns(agrUsers, ['Nome usuário']);

  const colLogin =
    zbo108.headers.find((h) =>
      ['login do usuário', 'login do usuario', 'login'].includes(h.toLowerCase())
    ) ?? 'Login do usuário';

  assertRequiredColumns(zbo108, [colLogin]);

  const logins = new Set<string>();
  for (const row of zbo108.rows) {
    const value = row.record[colLogin] ?? '';
    if (!isEmptyOrNd(value)) {
      logins.add(value);
    }
  }

  const seenUsers = new Set<string>();
  const problemas: string[] = [];

  for (const row of agrUsers.rows) {
    const nomeUsuario = row.record['Nome usuário'] ?? '';
    if (seenUsers.has(nomeUsuario)) continue;
    seenUsers.add(nomeUsuario);
    if (!logins.has(nomeUsuario)) {
      problemas.push(nomeUsuario);
    }
  }

  if (problemas.length === 0) {
    return buildResult(testId, fileName, {
      text: 'Todos os usuários foram encontrados na ZBO108.',
      findingsCount: 0,
      columns: [
        { key: 'Usuário', label: 'Usuário' },
        { key: 'Problema', label: 'Problema' },
      ],
      rows: [],
    });
  }

  const linhas = [`Usuários encontrados: ${problemas.length}\n`];
  for (const usuario of problemas) {
    linhas.push(`Usuário: ${usuario}`);
    linhas.push('Problema: Login não encontrado na ZBO108');
    linhas.push('------------------------------------------');
  }

  return buildResult(testId, fileName, {
    text: linhas.join('\n'),
    findingsCount: problemas.length,
    columns: [
      { key: 'Usuário', label: 'Usuário' },
      { key: 'Problema', label: 'Problema' },
    ],
    rows: problemas.map((usuario) => ({
      Usuário: usuario,
      Problema: 'Login não encontrado na ZBO108',
    })),
  });
}

function runTeste06(
  workbook: XLSX.WorkBook,
  fileName: string,
  referenceDate?: Date
): MonitoringTestResult {
  const agrUsers = readSheet(workbook, 'AGR_USERS');
  const zbo108 = readSheet(workbook, 'ZBO108');

  assertRequiredColumns(agrUsers, ['Função', 'Nome usuário', 'Dt.início', 'Data final']);
  assertRequiredColumns(zbo108, ['Login', 'Tipo Identidade']);

  const indiceTipo = new Map<string, string>();
  for (const row of zbo108.rows) {
    const loginNorm = (row.record['Login'] ?? '').trim().toLowerCase();
    if (!loginNorm || indiceTipo.has(loginNorm)) continue;
    indiceTipo.set(loginNorm, row.record['Tipo Identidade'] ?? '');
  }

  const todayUtc = getTodayUtcMidnight(referenceDate);

  interface TerceiroFinding {
    funcao: string;
    usuario: string;
    tipoIdentidade: string;
    dataInicioFormatted: string;
    dataFinalFormatted: string;
    validadeIndeterminada: boolean;
    dias: number;
  }

  const terceiros: TerceiroFinding[] = [];

  for (const row of agrUsers.rows) {
    const funcao = row.record['Função'] ?? '';
    if (shouldExcludeFunctionalRole(funcao)) continue;

    const nomeUsuario = row.record['Nome usuário'] ?? '';
    const loginNorm = nomeUsuario.trim().toLowerCase();
    const tipoIdentidade = indiceTipo.get(loginNorm) ?? '';
    if (tipoIdentidade.trim().toUpperCase() !== 'TERCEIRO') continue;

    const dtInicio = parseSapDate(row.record['Dt.início'] ?? '');
    if (!dtInicio) continue;

    const dataFinalRaw = (row.record['Data final'] ?? '').trim();
    const dtFinal = parseSapDate(dataFinalRaw);
    const isIndeterminada =
      dataFinalRaw.replace(/\./g, '/') === '31/12/9999' ||
      Boolean(dtFinal?.isIndeterminate);

    if (!dtFinal && !isIndeterminada) continue;

    const dias = isIndeterminada
      ? 999999
      : Math.floor((todayUtc - (dtFinal as ParsedSapDate).utcMs) / MS_PER_DAY);

    if (dias > 90 || isIndeterminada) {
      terceiros.push({
        funcao,
        usuario: nomeUsuario,
        tipoIdentidade,
        dataInicioFormatted: dtInicio.formatted,
        dataFinalFormatted: isIndeterminada ? '31/12/9999' : (dtFinal as ParsedSapDate).formatted,
        validadeIndeterminada: isIndeterminada,
        dias,
      });
    }
  }

  terceiros.sort((a, b) => b.dias - a.dias);

  const columns: MonitoringTableColumn[] = [
    { key: 'Função', label: 'Função' },
    { key: 'Usuário', label: 'Usuário' },
    { key: 'Tipo Identidade', label: 'Tipo Identidade' },
    { key: 'Data início', label: 'Data início' },
    { key: 'Data final', label: 'Data final' },
    { key: 'Dias vencidos', label: 'Dias vencidos' },
    { key: 'Situação', label: 'Situação' },
  ];

  if (terceiros.length === 0) {
    return buildResult('teste-06', fileName, {
      text: 'Nenhum terceiro encontrado com acesso vencido há mais de 90 dias ou com validade indeterminada.',
      findingsCount: 0,
      columns,
      rows: [],
    });
  }

  const linhas = [`Usuários encontrados: ${terceiros.length}\n`];
  for (const item of terceiros) {
    linhas.push(`Função: ${item.funcao}`);
    linhas.push(`Usuário: ${item.usuario}`);
    linhas.push(`Tipo Identidade: ${item.tipoIdentidade}`);
    linhas.push(`Data início: ${item.dataInicioFormatted}`);

    if (item.validadeIndeterminada) {
      linhas.push('Data final: 31/12/9999');
      linhas.push('Período: validade indeterminada');
      linhas.push('Situação: TERCEIRO COM VALIDADE INDETERMINADA');
    } else {
      linhas.push(`Data final: ${item.dataFinalFormatted}`);
      linhas.push(`Dias vencidos: ${item.dias}`);
      linhas.push('Situação: VENCIDO HÁ MAIS DE 90 DIAS');
    }

    linhas.push('------------------------------------------');
  }

  return buildResult('teste-06', fileName, {
    text: linhas.join('\n'),
    findingsCount: terceiros.length,
    columns,
    rows: terceiros.map((item) => ({
      Função: item.funcao,
      Usuário: item.usuario,
      'Tipo Identidade': item.tipoIdentidade,
      'Data início': item.dataInicioFormatted,
      'Data final': item.dataFinalFormatted,
      'Dias vencidos': item.validadeIndeterminada ? 'Validade indeterminada' : item.dias,
      Situação: item.validadeIndeterminada
        ? 'TERCEIRO COM VALIDADE INDETERMINADA'
        : 'VENCIDO HÁ MAIS DE 90 DIAS',
    })),
  });
}

function runTeste08(workbook: XLSX.WorkBook, fileName: string): MonitoringTestResult {
  const agrUsers = readSheet(workbook, 'AGR_USERS');
  assertRequiredColumns(agrUsers, ['Função', 'Nome usuário']);

  const filtered: Array<{ nomeUsuario: string; funcao: string }> = [];
  const counts = new Map<string, number>();

  for (const row of agrUsers.rows) {
    const funcao = row.record['Função'] ?? '';
    const nomeUsuario = row.record['Nome usuário'] ?? '';
    if (shouldExcludeFunctionalRole(funcao)) continue;

    const nomeUpper = nomeUsuario.toUpperCase();
    if (
      nomeUpper.startsWith('AARUNNER') ||
      nomeUpper.startsWith('FF') ||
      nomeUpper.startsWith('SMTMSPA')
    ) {
      continue;
    }

    filtered.push({ nomeUsuario, funcao });
    counts.set(nomeUsuario, (counts.get(nomeUsuario) ?? 0) + 1);
  }

  const duplicados = filtered
    .filter((item) => (counts.get(item.nomeUsuario) ?? 0) > 1)
    .sort((a, b) => a.nomeUsuario.localeCompare(b.nomeUsuario));

  const columns: MonitoringTableColumn[] = [
    { key: 'Nome usuário', label: 'Nome usuário' },
    { key: 'Função', label: 'Função' },
  ];

  if (duplicados.length === 0) {
    return buildResult('teste-08', fileName, {
      text: 'Nenhum usuário com dois ou mais perfis funcionais ativos encontrado.',
      findingsCount: 0,
      columns,
      rows: [],
    });
  }

  const uniqueUsers = new Set(duplicados.map((item) => item.nomeUsuario)).size;
  const linhas = [`Usuários encontrados: ${uniqueUsers}\n`];

  for (const item of duplicados) {
    linhas.push(`Nome usuário: ${item.nomeUsuario}`);
    linhas.push(`Função: ${item.funcao}`);
    linhas.push('------------------------------------------');
  }

  return buildResult('teste-08', fileName, {
    text: linhas.join('\n'),
    findingsCount: uniqueUsers,
    columns,
    rows: duplicados.map((item) => ({
      'Nome usuário': item.nomeUsuario,
      Função: item.funcao,
    })),
  });
}

function runTeste09(workbook: XLSX.WorkBook, fileName: string): MonitoringTestResult {
  const agrUsers = readSheet(workbook, 'AGR_USERS');
  assertRequiredColumns(agrUsers, ['Função', 'Nome usuário', 'Dt.início', 'Data final']);

  const encontrados: Array<{
    usuario: string;
    funcao: string;
    dataInicio: string;
    dataFinal: string;
    dias: number;
  }> = [];

  for (const row of agrUsers.rows) {
    const funcao = row.record['Função'] ?? '';
    if (!/invent|temp|debug/i.test(funcao)) continue;

    const dtInicio = parseSapDate(row.record['Dt.início'] ?? '');
    const dtFinal = parseSapDate(row.record['Data final'] ?? '');
    if (!dtInicio || !dtFinal) continue;

    const dias = Math.floor((dtFinal.utcMs - dtInicio.utcMs) / MS_PER_DAY);
    if (dias > 90) {
      encontrados.push({
        usuario: row.record['Nome usuário'] ?? '',
        funcao,
        dataInicio: dtInicio.formatted,
        dataFinal: dtFinal.formatted,
        dias,
      });
    }
  }

  const columns: MonitoringTableColumn[] = [
    { key: 'Usuário', label: 'Usuário' },
    { key: 'Função', label: 'Função' },
    { key: 'Data início', label: 'Data início' },
    { key: 'Data final', label: 'Data final' },
    { key: 'Dias', label: 'Dias' },
  ];

  if (encontrados.length === 0) {
    return buildResult('teste-09', fileName, {
      text: 'Nenhum usuário encontrado.',
      findingsCount: 0,
      columns,
      rows: [],
    });
  }

  const linhas = [`Usuários encontrados: ${encontrados.length}\n`];
  for (const item of encontrados) {
    linhas.push(`Usuário: ${item.usuario}`);
    linhas.push(`Função: ${item.funcao}`);
    linhas.push(`Data início: ${item.dataInicio}`);
    linhas.push(`Data final: ${item.dataFinal}`);
    linhas.push(`Dias: ${item.dias}`);
    linhas.push('---------------------------------------------');
  }

  return buildResult('teste-09', fileName, {
    text: linhas.join('\n'),
    findingsCount: encontrados.length,
    columns,
    rows: encontrados.map((item) => ({
      Usuário: item.usuario,
      Função: item.funcao,
      'Data início': item.dataInicio,
      'Data final': item.dataFinal,
      Dias: item.dias,
    })),
  });
}

function runTeste10(workbook: XLSX.WorkBook, fileName: string): MonitoringTestResult {
  const agrDefine = readSheet(workbook, 'AGR_DEFINE');
  assertRequiredColumns(agrDefine, ['Função', 'Usuário', 'Data']);

  const filtrados: Array<{ funcao: string; usuario: string; data: string }> = [];

  for (const row of agrDefine.rows) {
    const parsedDate = parseSapDate(row.record['Data'] ?? '');
    if (!parsedDate || parsedDate.year < 2024) continue;

    const usuario = row.record['Usuário'] ?? '';
    if (TESTE_10_EXCLUDED_USERS.has(usuario.toUpperCase())) continue;

    filtrados.push({
      funcao: row.record['Função'] ?? '',
      usuario,
      data: parsedDate.formatted,
    });
  }

  const columns: MonitoringTableColumn[] = [
    { key: 'Função', label: 'Função' },
    { key: 'Usuário', label: 'Usuário' },
    { key: 'Data', label: 'Data' },
  ];

  if (filtrados.length === 0) {
    return buildResult('teste-10', fileName, {
      text: 'Nenhum perfil criado incorretamente foi encontrado.',
      findingsCount: 0,
      columns,
      rows: [],
    });
  }

  const linhas = [`Perfis encontrados: ${filtrados.length}\n`];
  for (const item of filtrados) {
    linhas.push(`Função: ${item.funcao}`);
    linhas.push(`Usuário: ${item.usuario}`);
    linhas.push(`Data: ${item.data}`);
    linhas.push('------------------------------------------');
  }

  return buildResult('teste-10', fileName, {
    text: linhas.join('\n'),
    findingsCount: filtrados.length,
    columns,
    rows: filtrados.map((item) => ({
      Função: item.funcao,
      Usuário: item.usuario,
      Data: item.data,
    })),
  });
}

function runTeste12(workbook: XLSX.WorkBook, fileName: string): MonitoringTestResult {
  const zbo108 = readSheet(workbook, 'ZBO108');
  const suim = readSheet(workbook, 'SUIM');

  assertRequiredColumns(zbo108, ['Login', 'Identidade', 'Nome da Identidade', 'Cargo do usuário']);
  assertRequiredColumns(suim, ['Nome usuário', 'Nome completo', 'Função']);

  const indiceSuim = new Map<string, string>();
  for (const row of suim.rows) {
    const nomeUsuario = row.record['Nome usuário'] ?? '';
    if (!indiceSuim.has(nomeUsuario)) {
      indiceSuim.set(nomeUsuario, row.record['Função'] ?? '');
    }
  }

  const encontrados: Array<{
    login: string;
    identidade: string;
    nome: string;
    cargo108: string;
    funcaoSuim: string;
  }> = [];

  for (const row of zbo108.rows) {
    const login = row.record['Login'] ?? '';
    if (!indiceSuim.has(login)) continue;
    const funcaoSuim = indiceSuim.get(login) ?? '';
    const cargo108 = row.record['Cargo do usuário'] ?? '';
    if (cargo108.toUpperCase() !== funcaoSuim.toUpperCase()) {
      encontrados.push({
        login,
        identidade: row.record['Identidade'] ?? '',
        nome: row.record['Nome da Identidade'] ?? '',
        cargo108,
        funcaoSuim,
      });
    }
  }

  const columns: MonitoringTableColumn[] = [
    { key: 'Login', label: 'Login' },
    { key: 'Identidade', label: 'Identidade' },
    { key: 'Nome', label: 'Nome' },
    { key: 'Cargo do usuário (ZBO108)', label: 'Cargo do usuário (ZBO108)' },
    { key: 'Função (SUIM)', label: 'Função (SUIM)' },
  ];

  if (encontrados.length === 0) {
    return buildResult('teste-12', fileName, {
      text: 'Nenhuma divergência encontrada entre Cargo do usuário e Função.',
      findingsCount: 0,
      columns,
      rows: [],
    });
  }

  const linhas = [`Divergências encontradas: ${encontrados.length}\n`];
  for (const item of encontrados) {
    linhas.push(`Login: ${item.login}`);
    linhas.push(`Identidade: ${item.identidade}`);
    linhas.push(`Nome: ${item.nome}`);
    linhas.push(`Cargo do usuário (ZBO108): ${item.cargo108}`);
    linhas.push(`Função (SUIM): ${item.funcaoSuim}`);
    linhas.push('------------------------------------------');
  }

  return buildResult('teste-12', fileName, {
    text: linhas.join('\n'),
    findingsCount: encontrados.length,
    columns,
    rows: encontrados.map((item) => ({
      Login: item.login,
      Identidade: item.identidade,
      Nome: item.nome,
      'Cargo do usuário (ZBO108)': item.cargo108,
      'Função (SUIM)': item.funcaoSuim,
    })),
  });
}

function runTeste13(workbook: XLSX.WorkBook, fileName: string): MonitoringTestResult {
  const sap = readSheet(workbook, 'SAP');
  assertRequiredColumns(sap, ['Perfis', 'Usuário', 'Nome completo']);

  const counts = new Map<string, number>();
  for (const row of sap.rows) {
    const usuario = row.record['Usuário'] ?? '';
    counts.set(usuario, (counts.get(usuario) ?? 0) + 1);
  }

  const duplicados = sap.rows
    .filter((row) => (counts.get(row.record['Usuário'] ?? '') ?? 0) > 1)
    .map((row) => ({
      usuario: row.record['Usuário'] ?? '',
      nomeCompleto: row.record['Nome completo'] ?? '',
      perfil: row.record['Perfis'] ?? '',
    }))
    .sort((a, b) => {
      const userCmp = a.usuario.localeCompare(b.usuario);
      return userCmp !== 0 ? userCmp : a.perfil.localeCompare(b.perfil);
    });

  const columns: MonitoringTableColumn[] = [
    { key: 'Usuário', label: 'Usuário' },
    { key: 'Nome completo', label: 'Nome completo' },
    { key: 'Perfil', label: 'Perfil' },
  ];

  if (duplicados.length === 0) {
    return buildResult('teste-13', fileName, {
      text: 'Nenhum usuário duplicado encontrado.',
      findingsCount: 0,
      columns,
      rows: [],
    });
  }

  const grouped = new Map<string, { nomeCompleto: string; perfis: string[] }>();
  for (const item of duplicados) {
    const existing = grouped.get(item.usuario);
    if (!existing) {
      grouped.set(item.usuario, { nomeCompleto: item.nomeCompleto, perfis: [item.perfil] });
    } else {
      existing.perfis.push(item.perfil);
    }
  }

  const linhas = [`Usuários encontrados: ${grouped.size}\n`];
  for (const [usuario, grupo] of grouped.entries()) {
    linhas.push(`Usuário: ${usuario}`);
    linhas.push(`Nome completo: ${grupo.nomeCompleto}`);
    for (const perfil of grupo.perfis) {
      linhas.push(`Perfil: ${perfil}`);
    }
    linhas.push('------------------------------------------');
    linhas.push('');
  }

  return buildResult('teste-13', fileName, {
    text: linhas.join('\n'),
    findingsCount: grouped.size,
    columns,
    rows: duplicados.map((item) => ({
      Usuário: item.usuario,
      'Nome completo': item.nomeCompleto,
      Perfil: item.perfil,
    })),
  });
}

function runTesteSapAll(
  testId: 'teste-16' | 'teste-16-1',
  envLabel: 'PRD' | 'DEV',
  excludedUsers: Set<string>,
  workbook: XLSX.WorkBook,
  fileName: string
): MonitoringTestResult {
  const sap = readSheet(workbook, 'SAP');
  assertRequiredColumns(sap, ['Nome usuário', 'Perfil']);

  const filtrados = sap.rows
    .filter((row) => !excludedUsers.has((row.record['Nome usuário'] ?? '').toUpperCase()))
    .map((row) => ({
      nomeUsuario: row.record['Nome usuário'] ?? '',
      perfil: row.record['Perfil'] ?? '',
    }));

  const columns: MonitoringTableColumn[] = [
    { key: 'Nome usuário', label: 'Nome usuário' },
    { key: 'Perfil', label: 'Perfil' },
  ];

  if (filtrados.length === 0) {
    return buildResult(testId, fileName, {
      text: `Nenhum usuário com SAP_ALL - ${envLabel} encontrado.`,
      findingsCount: 0,
      columns,
      rows: [],
    });
  }

  const linhas = [`Usuários encontrados: ${filtrados.length}\n`];
  for (const item of filtrados) {
    linhas.push(`Nome usuário: ${item.nomeUsuario}`);
    linhas.push(`Perfil: ${item.perfil}`);
    linhas.push('------------------------------------------');
  }

  return buildResult(testId, fileName, {
    text: linhas.join('\n'),
    findingsCount: filtrados.length,
    columns,
    rows: filtrados.map((item) => ({
      'Nome usuário': item.nomeUsuario,
      Perfil: item.perfil,
    })),
  });
}

function runTeste18(workbook: XLSX.WorkBook, fileName: string): MonitoringTestResult {
  const zbo103 = readSheet(workbook, 'ZBO103');
  const zbo104 = readSheet(workbook, 'ZBO104');
  const agrUsers = readSheet(workbook, 'AGR_USERS');

  assertRequiredColumns(zbo103, ['Identidade']);
  assertRequiredColumns(zbo104, ['Identidade', 'Login']);
  assertRequiredColumns(agrUsers, ['Nome usuário']);

  const usuariosAgr = new Set(agrUsers.rows.map((row) => row.record['Nome usuário'] ?? ''));

  const indice104 = new Map<string, string>();
  for (const row of zbo104.rows) {
    const identidade = row.record['Identidade'] ?? '';
    if (identidade !== '') {
      indice104.set(identidade, row.record['Login'] ?? '');
    }
  }

  const resultados: Array<{ identidade: string; login: string }> = [];
  for (const row of zbo103.rows) {
    const identidade = row.record['Identidade'] ?? '';
    if (!indice104.has(identidade)) continue;
    const login = indice104.get(identidade) ?? '';
    if (usuariosAgr.has(login)) {
      resultados.push({ identidade, login });
    }
  }

  const columns: MonitoringTableColumn[] = [
    { key: 'Identidade', label: 'Identidade' },
    { key: 'Login', label: 'Login' },
  ];

  if (resultados.length === 0) {
    return buildResult('teste-18', fileName, {
      text: 'Nenhuma identidade da ZBO103 foi encontrada na ZBO104.',
      findingsCount: 0,
      columns,
      rows: [],
    });
  }

  const linhas = [`Registros encontrados: ${resultados.length}\n`];
  for (const item of resultados) {
    linhas.push(`Identidade: ${item.identidade}`);
    linhas.push(`Login: ${item.login}`);
    linhas.push('------------------------------------------');
  }

  return buildResult('teste-18', fileName, {
    text: linhas.join('\n'),
    findingsCount: resultados.length,
    columns,
    rows: resultados.map((item) => ({
      Identidade: item.identidade,
      Login: item.login,
    })),
  });
}

function runNotConfigured(
  testId: MonitoringTestId,
  fileName: string
): MonitoringTestResult {
  return buildResult(testId, fileName, {
    configured: false,
    text: 'Este teste ainda não foi configurado.',
    findingsCount: 0,
    columns: [],
    rows: [],
  });
}

export function runMonitoringTest(
  testId: MonitoringTestId,
  workbook: XLSX.WorkBook,
  fileName: string,
  options?: { referenceDate?: Date }
): MonitoringTestResult {
  switch (testId) {
    case 'teste-01':
      return runTeste01(workbook, fileName);
    case 'teste-02':
      return runTeste02(workbook, fileName);
    case 'teste-03':
      return runTeste03(workbook, fileName);
    case 'teste-04':
      return runTeste04(workbook, fileName);
    case 'teste-05':
      return runValidacaoLoginBo('teste-05', workbook, fileName);
    case 'teste-06':
      return runTeste06(workbook, fileName, options?.referenceDate);
    case 'teste-07':
      return runValidacaoLoginBo('teste-07', workbook, fileName);
    case 'teste-08':
      return runTeste08(workbook, fileName);
    case 'teste-09':
      return runTeste09(workbook, fileName);
    case 'teste-10':
      return runTeste10(workbook, fileName);
    case 'teste-12':
      return runTeste12(workbook, fileName);
    case 'teste-13':
      return runTeste13(workbook, fileName);
    case 'teste-16':
      return runTesteSapAll('teste-16', 'PRD', TESTE_16_PRD_EXCLUDED_USERS, workbook, fileName);
    case 'teste-16-1':
      return runTesteSapAll('teste-16-1', 'DEV', TESTE_16_1_DEV_EXCLUDED_USERS, workbook, fileName);
    case 'teste-18':
      return runTeste18(workbook, fileName);
    case 'teste-11':
    case 'teste-14':
    case 'teste-15':
    case 'teste-17':
      return runNotConfigured(testId, fileName);
  }
}

function sanitizeSpreadsheetCell(value: string | number): string | number {
  if (typeof value !== 'string') return value;
  return FORMULA_PREFIX_REGEX.test(value) ? `'${value}` : value;
}

function sanitizeFileSlug(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);
}

export function exportMonitoringResultToExcel(
  definition: MonitoringTestDefinition,
  result: MonitoringTestResult
): void {
  const wb = XLSX.utils.book_new();

  const sanitizedRows =
    result.rows.length > 0
      ? result.rows.map((row) => {
          const safeRow: Record<string, string | number> = {};
          for (const col of result.columns) {
            const val = row[col.key] ?? '';
            safeRow[col.label] = sanitizeSpreadsheetCell(val);
          }
          return safeRow;
        })
      : [{ Resultado: sanitizeSpreadsheetCell(result.text) }];

  const resultSheet = XLSX.utils.json_to_sheet(sanitizedRows);
  if (result.rows.length > 0 && result.columns.length > 0) {
    resultSheet['!cols'] = result.columns.map((col) => ({
      wch: Math.max(18, Math.min(44, col.label.length + 10)),
    }));
    const lastCol = XLSX.utils.encode_col(result.columns.length - 1);
    resultSheet['!autofilter'] = {
      ref: `A1:${lastCol}${sanitizedRows.length + 1}`,
    };
  } else {
    resultSheet['!cols'] = [{ wch: 70 }];
  }
  XLSX.utils.book_append_sheet(wb, resultSheet, 'Resultado');

  const summaryRows: Array<{ Métrica: string; Valor: string | number }> = [
    { Métrica: 'Teste', Valor: sanitizeSpreadsheetCell(definition.fullTitle) },
    { Métrica: 'Planilha analisada', Valor: sanitizeSpreadsheetCell(result.fileName) },
    { Métrica: 'Registros encontrados', Valor: result.findingsCount },
    { Métrica: 'Executado em', Valor: new Date(result.executedAt).toLocaleString('pt-BR') },
  ];
  if (typeof result.totalAnalyzed === 'number') {
    summaryRows.splice(2, 0, { Métrica: 'Total analisado', Valor: result.totalAnalyzed });
  }

  const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
  summarySheet['!cols'] = [{ wch: 24 }, { wch: 56 }];
  XLSX.utils.book_append_sheet(wb, summarySheet, 'Resumo');

  const buffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  const dateStamp = new Date().toISOString().slice(0, 10);
  anchor.href = url;
  anchor.download = `${sanitizeFileSlug(definition.code)}-${dateStamp}.xlsx`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
