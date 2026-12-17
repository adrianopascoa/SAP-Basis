import type { MonitoringTestDefinition, MonitoringTestId } from '../types/monitoramentoGrc';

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
