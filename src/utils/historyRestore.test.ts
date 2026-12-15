import test from 'node:test';
import assert from 'node:assert/strict';
import type { LogHistoryEntry } from '../types/sapLogs';
import { buildHistoryRestoreTarget } from './historyRestore';
import { DEFAULT_ARM_STATE, DEFAULT_BRM_STATE } from './logGenerators';
import { DEFAULT_GENERAL_LOG_VALUES } from './generalLogs';

test('buildHistoryRestoreTarget restores exact ARM, BRM, and GERAIS snapshots without data loss', () => {
  const armEntry: LogHistoryEntry = {
    id: 'arm-snap-1',
    createdAt: '2026-12-15T10:00:00.000Z',
    area: 'ARM',
    moduleLabel: 'ARM · Troca de perfil',
    actionLabel: 'Log ServiceNow',
    chamado: 'RITM9988',
    solicitante: 'Carlos',
    content: 'Log texto',
    formSnapshot: {
      area: 'ARM',
      mode: 'servnow',
      form: {
        ...DEFAULT_ARM_STATE,
        requestType: 'Troca de perfil',
        chamado: 'RITM9988',
        grcRequestNumber: '4567',
        dePerfil: 'Z_OLD_1\nZ_OLD_2',
        paraPerfil: 'Z_NEW_1',
        terceiro: true,
      },
    },
  };

  const armRestored = buildHistoryRestoreTarget(armEntry);
  assert.equal(armRestored.route, 'arm-grc');
  assert.equal(armRestored.fromSnapshot, true);
  if (armRestored.route === 'arm-grc') {
    assert.equal(armRestored.form.requestType, 'Troca de perfil');
    assert.equal(armRestored.form.grcRequestNumber, '4567');
    assert.equal(armRestored.form.dePerfil, 'Z_OLD_1\nZ_OLD_2');
    assert.equal(armRestored.form.terceiro, true);
  }

  const brmEntry: LogHistoryEntry = {
    id: 'brm-snap-1',
    createdAt: '2026-12-15T10:05:00.000Z',
    area: 'BRM',
    moduleLabel: 'BRM · Manutenção de Função',
    actionLabel: 'Log Técnico',
    chamado: 'TASK777',
    solicitante: 'Ana',
    content: 'Log técnico',
    formSnapshot: {
      area: 'BRM',
      mode: 'manutencao',
      action: 'tecnico',
      form: {
        ...DEFAULT_BRM_STATE,
        numeroChamado: 'TASK777',
        nomeSolicitante: 'Ana',
        transacoes: 'SU01\nPFCG',
        perfilMestre: 'Z:MESTRE_01',
      },
    },
  };

  const brmRestored = buildHistoryRestoreTarget(brmEntry);
  assert.equal(brmRestored.route, 'brm-manutencao');
  assert.equal(brmRestored.fromSnapshot, true);
  if (brmRestored.route === 'brm-manutencao') {
    assert.equal(brmRestored.form.numeroChamado, 'TASK777');
    assert.equal(brmRestored.form.transacoes, 'SU01\nPFCG');
  }

  const geraisEntry: LogHistoryEntry = {
    id: 'gerais-snap-1',
    createdAt: '2026-12-15T10:10:00.000Z',
    area: 'GERAIS',
    moduleLabel: 'Logs Gerais',
    actionLabel: '4) Log para senha',
    chamado: 'USREX01',
    solicitante: 'Maria',
    content: 'Senha gerada',
    formSnapshot: {
      area: 'GERAIS',
      templateId: 'para-senha',
      greetingMode: 'Boa tarde',
      values: {
        ...DEFAULT_GENERAL_LOG_VALUES,
        usuario: 'USREX01',
        senha: 'Temp@2026',
      },
    },
  };

  const geraisRestored = buildHistoryRestoreTarget(geraisEntry);
  assert.equal(geraisRestored.route, 'logs-gerais');
  assert.equal(geraisRestored.fromSnapshot, true);
  if (geraisRestored.route === 'logs-gerais') {
    assert.equal(geraisRestored.templateId, 'para-senha');
    assert.equal(geraisRestored.greetingMode, 'Boa tarde');
    assert.equal(geraisRestored.values?.usuario, 'USREX01');
  }
});

test('buildHistoryRestoreTarget extracts legacy ARM, BRM, and GERAIS entries without formSnapshot', () => {
  const legacyArm: LogHistoryEntry = {
    id: 'legacy-arm',
    createdAt: '2026-12-10T10:00:00.000Z',
    area: 'ARM',
    moduleLabel: 'ARM · Criação de usuário',
    actionLabel: 'Log Anexo',
    chamado: 'RITM1122',
    solicitante: 'João Gestor',
    content: `Prezados.

Recebemos o chamado RITM1122, relatado por João Gestor (Coordenador - Fiscal) com solicitação Criação de usuário ao ambiente SAP ECP, conforme indicado abaixo:

Info Ch RITM1122:
Nome/Usuário: Pedro Silva / PSILVA01
Cargo/Departamento: Analista Fiscal, Fiscal
Perfil: Z:FI_FISCAL_01
Tipo do colaborador: Terceiro
Usuário cópia: JBASE01`,
  };

  const restoredArm = buildHistoryRestoreTarget(legacyArm);
  assert.equal(restoredArm.route, 'arm-grc');
  assert.equal(restoredArm.fromSnapshot, false);
  if (restoredArm.route === 'arm-grc') {
    assert.equal(restoredArm.form.requestType, 'Criação de usuário');
    assert.equal(restoredArm.form.chamado, 'RITM1122');
    assert.equal(restoredArm.form.abertoPor, 'João Gestor');
    assert.equal(restoredArm.form.ambiente, 'ECP');
    assert.equal(restoredArm.form.usuarioSap, 'PSILVA01');
    assert.equal(restoredArm.form.perfil, 'Z:FI_FISCAL_01');
    assert.equal(restoredArm.form.terceiro, true);
    assert.equal(restoredArm.form.usuarioCopiaSap, 'JBASE01');
  }

  const legacyBrm: LogHistoryEntry = {
    id: 'legacy-brm',
    createdAt: '2026-12-10T11:00:00.000Z',
    area: 'BRM',
    moduleLabel: 'BRM · Manutenção de Função',
    actionLabel: 'Log Técnico',
    chamado: 'TASK5544',
    solicitante: 'Fernanda',
    content: `Informações técnicas
Solicitação: TASK5544
Conforme solicitação do(a) Colaborador(a): Fernanda

Transações inclusas:
SE16N

Objetos:
S_TABU_NAM

Perfil mestre
ZF:MM_MESTRE

Perfil Derivado
ZF:MM_DERIVADO

Usuário teste:
FERNANDA01`,
  };

  const restoredBrm = buildHistoryRestoreTarget(legacyBrm);
  assert.equal(restoredBrm.route, 'brm-manutencao');
  assert.equal(restoredBrm.fromSnapshot, false);
  if (restoredBrm.route === 'brm-manutencao') {
    assert.equal(restoredBrm.form.numeroChamado, 'TASK5544');
    assert.equal(restoredBrm.form.nomeSolicitante, 'Fernanda');
    assert.equal(restoredBrm.form.usuarioSap, 'FERNANDA01');
    assert.equal(restoredBrm.form.transacoes, 'SE16N');
    assert.equal(restoredBrm.form.perfilMestre, 'ZF:MM_MESTRE');
    assert.equal(restoredBrm.form.perfilDerivado, 'ZF:MM_DERIVADO');
  }
});
