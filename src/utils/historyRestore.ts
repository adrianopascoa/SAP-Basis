import type {
  ArmFormState,
  ArmRequestType,
  BrmFormState,
  BrmMaintenanceType,
  CustomGeneralLogTemplate,
  GeneralLogId,
  GeneralLogValues,
  LogHistoryEntry,
} from '../types/sapLogs';
import {
  DEFAULT_GENERAL_LOG_VALUES,
  GENERAL_LOG_TEMPLATES,
  type GreetingShift,
} from './generalLogs';
import { DEFAULT_ARM_STATE, DEFAULT_BRM_STATE, parseServiceNowText } from './logGenerators';

export type RestoredFormTarget =
  | {
      route: 'arm-grc';
      form: ArmFormState;
      fromSnapshot: boolean;
    }
  | {
      route: 'brm-manutencao';
      form: BrmFormState;
      fromSnapshot: boolean;
    }
  | {
      route: 'logs-gerais';
      templateId: GeneralLogId;
      greetingMode: 'auto' | GreetingShift;
      values?: GeneralLogValues;
      customFieldValues?: Record<string, string>;
      fromSnapshot: boolean;
    };

const ARM_REQUEST_TYPES: ArmRequestType[] = [
  'Criação de usuário',
  'Troca de perfil',
  'Delegação de aprovações',
  'Prorrogação de acesso',
  'Atribuição de perfil',
  'Remoção de perfil',
];

const BRM_TYPES: BrmMaintenanceType[] = [
  'Modificar função Mestre',
  'Modificar função derivada',
  'Remediação CI',
  'Remediação Keyuser',
];

function extractArmFallbackFromContent(entry: LogHistoryEntry): ArmFormState {
  const form: ArmFormState = { ...DEFAULT_ARM_STATE };
  const text = entry.content || '';
  const lines = text.split(/\r?\n/);

  const modMatch = entry.moduleLabel.match(/ARM\s*·\s*(.+)$/i);
  if (modMatch) {
    const candidateType = modMatch[1].trim();
    const matched = ARM_REQUEST_TYPES.find((t) => t.toLowerCase() === candidateType.toLowerCase());
    if (matched) form.requestType = matched;
  }

  if (entry.chamado && entry.chamado !== '-') {
    form.chamado = entry.chamado;
  }

  // Common ticket / requester / environment patterns
  const anexoHeader = text.match(
    /Recebemos o chamado\s+(\S+),\s+relatado por\s+(.+?)(?:\s+\((.+?)\))?\s+com solicitação\s+(.+?)\s+ao ambiente SAP\s+([^\n,]+)/i
  );
  if (anexoHeader) {
    form.chamado = anexoHeader[1].trim();
    form.abertoPor = anexoHeader[2].trim();
    if (anexoHeader[3]) {
      const metaParts = anexoHeader[3].split(/\s+-\s+/);
      form.cargoSolicitante = (metaParts[0] || '').trim();
      if (metaParts.length > 1) {
        form.deptSolicitante = metaParts.slice(1).join(' - ').trim();
      }
    }
    const reqMatch = ARM_REQUEST_TYPES.find(
      (t) => t.toLowerCase() === anexoHeader[4].trim().toLowerCase()
    );
    if (reqMatch) form.requestType = reqMatch;
    form.ambiente = anexoHeader[5].replace(/,\s*conforme indicado abaixo:?$/i, '').trim();
  }

  const servNowHeader = text.match(/^Prezado\(a\)\s+(.+?)\./m);
  if (servNowHeader && !form.abertoPor) {
    form.abertoPor = servNowHeader[1].trim();
  }

  const grcMatch =
    text.match(/Foi aberto no GRC AC a solicitação\s+(\S+)/i) ||
    text.match(/Solicitação GRC:\s*(\S+)/i);
  if (grcMatch) {
    form.grcRequestNumber = grcMatch[1].trim();
  }

  const approver1Match = text.match(/1º Aprovador\s*[–-]\s*(.+?)\s*-\s*Aguardando aprovação/i);
  if (approver1Match && approver1Match[1].trim() !== 'NOME') {
    form.aprovador1 = approver1Match[1].trim();
  }
  const approver2Match = text.match(/2º Aprovador\s*[–-]\s*(.+?)\s*-\s*Aguardando aprovação/i);
  if (approver2Match && approver2Match[1].trim() !== 'NOME') {
    form.aprovador2 = approver2Match[1].trim();
  }

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    if (/^Nome\/Usuário:\s*/i.test(trimmed)) {
      const val = trimmed.replace(/^Nome\/Usuário:\s*/i, '');
      const parts = val.split(/\s*\/\s*/);
      if (parts[0]) form.nomeCompleto = parts[0].trim();
      if (parts[1]) form.usuarioSap = parts[1].trim();
    } else if (/^Nome:\s*/i.test(trimmed)) {
      const val = trimmed.replace(/^Nome:\s*/i, '');
      const parts = val.split(/\s*\/\s*/);
      if (parts[0]) form.nomeCompleto = parts[0].trim();
      if (parts[1]) form.usuarioSap = parts[1].trim();
    } else if (/^Usuário SAP:\s*/i.test(trimmed)) {
      form.usuarioSap = trimmed.replace(/^Usuário SAP:\s*/i, '').trim();
    } else if (/^Cargo(?:\/Departamento)?:\s*/i.test(trimmed)) {
      const val = trimmed.replace(/^Cargo(?:\/Departamento)?:\s*/i, '');
      const commaIdx = val.indexOf(',');
      if (commaIdx >= 0) {
        form.cargo = val.slice(0, commaIdx).trim();
        form.departamento = val.slice(commaIdx + 1).trim();
      } else {
        form.cargo = val.trim();
      }
    } else if (/^Usuário c[óo]pia:\s*/i.test(trimmed)) {
      form.usuarioCopiaSap = trimmed.replace(/^Usuário c[óo]pia:\s*/i, '').trim();
    } else if (/^Tipo do colaborador:\s*Terceiro/i.test(trimmed)) {
      form.terceiro = true;
    } else if (/^De perfil:\s*/i.test(trimmed)) {
      form.dePerfil = trimmed.replace(/^De perfil:\s*/i, '').trim();
    } else if (/^Para perfil:\s*/i.test(trimmed)) {
      form.paraPerfil = trimmed.replace(/^Para perfil:\s*/i, '').trim();
    } else if (/^Prorrogar perfil:\s*/i.test(trimmed)) {
      form.prorrogarPerfil = trimmed.replace(/^Prorrogar perfil:\s*/i, '').trim();
    } else if (/^Delegar perfil:\s*/i.test(trimmed)) {
      form.delegarPerfil = trimmed.replace(/^Delegar perfil:\s*/i, '').trim();
    } else if (/^(?:Perfis|Perfil|Remover perfil|Perfil\/Função):\s*/i.test(trimmed)) {
      form.perfil = trimmed.replace(/^(?:Perfis|Perfil|Remover perfil|Perfil\/Função):\s*/i, '').trim();
    } else if (/^Ambiente:\s*/i.test(trimmed)) {
      form.ambiente = trimmed.replace(/^Ambiente:\s*/i, '').trim();
    } else if (/^Portal:\s*Sim/i.test(trimmed)) {
      form.portal = true;
    } else if (/^Período:\s*(\d+)\s*dias/i.test(trimmed)) {
      const m = trimmed.match(/^Período:\s*(\d+)\s*dias/i);
      if (m) {
        form.emDias = true;
        form.dias = m[1];
      }
    } else if (/^Período:\s*De\s+(\d{2}\.\d{2}\.\d{4})\s+até\s+(\d{2}\.\d{2}\.\d{4})/i.test(trimmed)) {
      const m = trimmed.match(/^Período:\s*De\s+(\d{2}\.\d{2}\.\d{4})\s+até\s+(\d{2}\.\d{2}\.\d{4})/i);
      if (m) {
        form.porData = true;
        form.dataDe = m[1];
        form.dataAte = m[2];
      }
    }
  }

  if (/^p:CN=/i.test(text.trim())) {
    const adMatch = text.trim().match(/^p:CN=([^@]+)@(.+)$/i);
    if (adMatch) {
      form.usuarioAd = adMatch[1].toLowerCase();
      form.adDomain = adMatch[2].toUpperCase();
    }
  }

  if (/\bREPROVADA\b/i.test(text)) form.reprovado = true;
  if (/\bEXPIRADA\b/i.test(text)) form.expirado = true;
  if (/incluindo acesso ao Portal/i.test(text)) form.portal = true;

  if (!form.abertoPor && entry.solicitante && entry.solicitante !== '-') {
    form.abertoPor = entry.solicitante;
  }

  return form;
}

function extractBrmFallbackFromContent(entry: LogHistoryEntry): BrmFormState {
  const form: BrmFormState = { ...DEFAULT_BRM_STATE };
  const text = entry.content || '';
  const parsedSn = parseServiceNowText(text);

  if (parsedSn.numeroChamado) form.numeroChamado = parsedSn.numeroChamado;
  if (parsedSn.nomeSolicitante) form.nomeSolicitante = parsedSn.nomeSolicitante;
  if (parsedSn.usuarioSap) form.usuarioSap = parsedSn.usuarioSap;
  if (parsedSn.ambiente) form.ambiente = parsedSn.ambiente;
  if (parsedSn.perfilMestre) form.perfilMestre = parsedSn.perfilMestre;
  if (parsedSn.perfilDerivado) form.perfilDerivado = parsedSn.perfilDerivado;

  if (entry.chamado && entry.chamado !== '-' && !form.numeroChamado) {
    form.numeroChamado = entry.chamado;
  }
  if (entry.solicitante && entry.solicitante !== '-' && !form.nomeSolicitante) {
    form.nomeSolicitante = entry.solicitante;
  }

  const solMatch = text.match(/^Solicitação:\s*(.+)$/m) || text.match(/referente à solicitação\s+(\S+)/i);
  if (solMatch) form.numeroChamado = solMatch[1].trim();

  const colabMatch =
    text.match(/Colaborador\(a\):\s*(.+)$/m) || text.match(/^Prezado\(a\)\s+(.+?)\./m);
  if (colabMatch) form.nomeSolicitante = colabMatch[1].trim();

  const userBlockMatch = text.match(/Usuário teste:\s*\n([^\n]+)/i);
  if (userBlockMatch) form.usuarioSap = userBlockMatch[1].trim();

  const envBlockMatch = text.match(/no ambiente\s*-\s*([^\n.]+)/i);
  if (envBlockMatch) form.ambiente = envBlockMatch[1].trim();

  const motivoTypeMatch = text.match(/Motivo da Manutenção\s*[—-]\s*(.+)$/m);
  if (motivoTypeMatch) {
    const matched = BRM_TYPES.find(
      (t) => t.toLowerCase() === motivoTypeMatch[1].trim().toLowerCase()
    );
    if (matched) form.tipo = matched;
  }

  const transBlockMatch = text.match(
    /Transações inclusas:\s*\n([\s\S]*?)(?:\n\n(?:Objetos:|Perfil mestre)|$)/i
  );
  if (transBlockMatch) form.transacoes = transBlockMatch[1].trim();

  const objBlockMatch = text.match(/Objetos:\s*\n([\s\S]*?)(?:\n\nPerfil mestre|$)/i);
  if (objBlockMatch) form.objetoNivelOrg = objBlockMatch[1].trim();

  const masterBlockMatch = text.match(/Perfil mestre\s*\n([^\n]+)/i);
  if (masterBlockMatch) form.perfilMestre = masterBlockMatch[1].trim();

  const derivedBlockMatch = text.match(/Perfil Derivado\s*\n([^\n]+)/i);
  if (derivedBlockMatch) form.perfilDerivado = derivedBlockMatch[1].trim();

  return form;
}

export function buildHistoryRestoreTarget(
  entry: LogHistoryEntry,
  customGeneralTemplates: CustomGeneralLogTemplate[] = []
): RestoredFormTarget {
  if (entry.formSnapshot) {
    if (entry.formSnapshot.area === 'ARM') {
      return {
        route: 'arm-grc',
        form: { ...DEFAULT_ARM_STATE, ...entry.formSnapshot.form },
        fromSnapshot: true,
      };
    }
    if (entry.formSnapshot.area === 'BRM') {
      return {
        route: 'brm-manutencao',
        form: { ...DEFAULT_BRM_STATE, ...entry.formSnapshot.form },
        fromSnapshot: true,
      };
    }
    return {
      route: 'logs-gerais',
      templateId: entry.formSnapshot.templateId,
      greetingMode: entry.formSnapshot.greetingMode,
      values: entry.formSnapshot.values
        ? { ...DEFAULT_GENERAL_LOG_VALUES, ...entry.formSnapshot.values }
        : undefined,
      customFieldValues: entry.formSnapshot.customFieldValues,
      fromSnapshot: true,
    };
  }

  if (entry.area === 'ARM') {
    return {
      route: 'arm-grc',
      form: extractArmFallbackFromContent(entry),
      fromSnapshot: false,
    };
  }

  if (entry.area === 'BRM') {
    return {
      route: 'brm-manutencao',
      form: extractBrmFallbackFromContent(entry),
      fromSnapshot: false,
    };
  }

  const normalizedAction = entry.actionLabel.trim().toLowerCase();
  const customMatch = customGeneralTemplates.find(
    (tpl) => tpl.title.trim().toLowerCase() === normalizedAction
  );
  const builtInMatch = GENERAL_LOG_TEMPLATES.find(
    (tpl) => tpl.title.trim().toLowerCase() === normalizedAction
  );

  return {
    route: 'logs-gerais',
    templateId: customMatch?.id || builtInMatch?.id || 'envio-brm-grc',
    greetingMode: 'auto',
    fromSnapshot: false,
  };
}
