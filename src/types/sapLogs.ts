export type AuthRoute =
  | 'login'
  | 'cadastro'
  | 'recuperar-senha'
  | 'email-enviado'
  | 'redefinir-senha';

export type AppRoute =
  | 'hub'
  | 'arm-grc'
  | 'brm-manutencao'
  | 'logs-gerais'
  | 'historico'
  | 'links'
  | 'extrator-su53'
  | 'monitoramento-grc'
  | AuthRoute;

export type BuiltInGeneralLogId =
  | 'envio-brm-grc'
  | 'perfil-transportado-prod'
  | 'falta-aprovacao'
  | 'para-senha'
  | 'encerramento-falta-retorno'
  | 'falso-positivo'
  | 'falso-positivo-funcional'
  | 'tecnico-perfil-aprovador'
  | 'criacao-perfil-aprovador'
  | 'encerramento-remediacao'
  | 'solicitacao-su53'
  | 'solicitacao-questionario'
  | 'troca-dono-perfil'
  | 'aprovadores-arm'
  | 'encerramento-arm';

export type GeneralLogId = BuiltInGeneralLogId | (string & {});

export interface CustomGeneralLogTemplate {
  id: string;
  title: string;
  description: string;
  hasGreeting: boolean;
  bodyTemplate: string;
  updatedAt: string;
}

export interface ImportantLinkItem {
  id: string;
  label: string;
  url: string;
  isCustom?: boolean;
}

export interface GeneralLogValues {
  solicitante: string;
  donoPerfil: string;
  donosRisco: string;
  perfil: string;
  data: string;
  usuario: string;
  senha: string;
  solicitacao: string;
  colaborador: string;
  novoPerfil: string;
  perfilAprovador: string;
  perfis: string;
  donoAnterior: string;
  aprovador1: string;
  aprovador2: string;
  dataLimiteAprovacao: string;
}

export type ArmRequestType =
  | 'Criação de usuário'
  | 'Troca de perfil'
  | 'Delegação de aprovações'
  | 'Prorrogação de acesso'
  | 'Atribuição de perfil'
  | 'Remoção de perfil';

export interface ArmFormState {
  requestType: ArmRequestType;
  terceiro: boolean;
  temporario: boolean;
  porData: boolean;
  emDias: boolean;
  dataDe: string;
  dataAte: string;
  dias: string;

  // Requester & Ticket
  abertoPor: string;
  cargoSolicitante: string;
  deptSolicitante: string;
  chamado: string;
  grcRequestNumber: string;
  aprovador1: string;
  aprovador2: string;

  // Standard User / Profile / Delegation fields
  usuarioCopiaSap: string;
  usuarioSap: string;
  nomeCompleto: string;
  cargo: string;
  departamento: string;
  perfil: string;
  dePerfil: string;
  paraPerfil: string;
  prorrogarPerfil: string;

  // Delegation fields
  usuarioAtualAprovador: string;
  usuarioNovoAprovador: string;
  nomeAtualAprovadorCargo: string;
  nomeNovoAprovadorCargo: string;
  delegarPerfil: string;

  ambiente: string;
  questionario: string;

  // AD / SNC
  usuarioAd: string;
  adDomain: string;

  // Closure (Encerramento)
  textoEmailEncerramento: string;
  reprovado: boolean;
  expirado: boolean;
  portal: boolean;
}

export type BrmMaintenanceType =
  | 'Modificar função Mestre'
  | 'Modificar função derivada'
  | 'Remediação CI'
  | 'Remediação Keyuser';

export interface BrmFormState {
  nomeSolicitante: string;
  numeroChamado: string;
  usuarioSap: string;
  tipo: BrmMaintenanceType;
  transacoesUtilizadas: string;
  transacoes: string;
  alteracaoSomenteNivelOrg: boolean;
  objetoNivelOrg: string;
  perfilMestre: string;
  perfilDerivado: string;
  ambiente: string;
  detalhesServiceNow: string;
}

export interface ArmLegadosState {
  sistemaLegado: string;
  chamado: string;
  abertoPor: string;
  cargoSolicitante: string;
  deptSolicitante: string;
  nomeCompleto: string;
  loginUsuario: string;
  cargo: string;
  departamento: string;
  perfilAcesso: string;
  tipoAcao: 'Criação' | 'Alteração' | 'Bloqueio' | 'Prorrogação';
  terceiro: boolean;
  observacoes: string;
}

export interface MultiUserRow {
  id: string;
  nomeCompleto: string;
  usuarioSap: string;
  cargo: string;
  departamento: string;
  perfil: string;
  usuarioCopia: string;
}

export interface ArmMultiploState {
  chamado: string;
  grcRequestNumber: string;
  abertoPor: string;
  cargoSolicitante: string;
  deptSolicitante: string;
  ambiente: string;
  tipoSolicitacao: ArmRequestType;
  terceiro: boolean;
  linhas: MultiUserRow[];
}

export interface EncerramentoStandaloneState {
  modulo: 'ARM' | 'BRM';
  chamado: string;
  solicitante: string;
  usuarioSap: string;
  ambiente: string;
  perfisOuFuncoes: string;
  status: 'Concluído' | 'Reprovado' | 'Expirado' | 'Cancelado';
  portal: boolean;
  textoBase: string;
}

export type LogHistoryFormSnapshot =
  | {
      area: 'ARM';
      mode: 'log' | 'anexo' | 'servnow' | 'encerramento' | 'snc';
      form: ArmFormState;
    }
  | {
      area: 'BRM';
      mode: 'manutencao' | 'legados';
      action: 'tecnico' | 'cobranca';
      form: BrmFormState;
    }
  | {
      area: 'GERAIS';
      templateId: GeneralLogId;
      greetingMode: 'auto' | 'Bom dia' | 'Boa tarde' | 'Boa noite';
      values?: GeneralLogValues;
      customFieldValues?: Record<string, string>;
    };

export interface LogHistoryEntry {
  id: string;
  createdAt: string;
  area: 'ARM' | 'BRM' | 'GERAIS';
  moduleLabel: string;
  actionLabel: string;
  chamado: string;
  solicitante: string;
  content: string;
  formSnapshot?: LogHistoryFormSnapshot;
}
