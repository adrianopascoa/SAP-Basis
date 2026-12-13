import type { CSSProperties } from 'react';
import type {
  NotebookItem,
  NotebookPage,
  NotebookTabColor,
  PaperSizeOption,
  RuleLinesStyle,
} from '../types/notebook';
import { stripHtmlToPlainText } from './notebookEditor';

export type RecentEditRange =
  | 'today'
  | 'since_yesterday'
  | '7d'
  | '14d'
  | '30d'
  | '3m'
  | '6m'
  | 'all';

export const RECENT_EDIT_OPTIONS: Array<{ id: RecentEditRange; label: string }> = [
  { id: 'today', label: 'Hoje...' },
  { id: 'since_yesterday', label: 'Desde Ontem...' },
  { id: '7d', label: 'Últimos 7 Dias...' },
  { id: '14d', label: 'Últimos 14 Dias...' },
  { id: '30d', label: 'Últimos 30 Dias...' },
  { id: '3m', label: 'Últimos 3 Meses...' },
  { id: '6m', label: 'Últimos 6 Meses...' },
  { id: 'all', label: 'Todas as Páginas Classificadas por Data...' },
];

export type SpellLanguage = 'pt-BR' | 'en-US' | 'es-ES';

export const SPELL_LANGUAGE_OPTIONS: Array<{ id: SpellLanguage; label: string; short: string }> = [
  { id: 'pt-BR', label: 'Português (Brasil)', short: 'PT-BR' },
  { id: 'en-US', label: 'English (US)', short: 'EN-US' },
  { id: 'es-ES', label: 'Español', short: 'ES' },
];

export interface RecentEditEntry {
  tabId: string;
  tabName: string;
  tabColor: NotebookTabColor;
  page: NotebookPage;
  editedBy: string;
  updatedMs: number;
}

export function getRecentEditCutoffMs(range: RecentEditRange, nowMs: number = Date.now()): number {
  const d = new Date(nowMs);
  if (range === 'today') {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0).getTime();
  }
  if (range === 'since_yesterday') {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1, 0, 0, 0, 0).getTime();
  }
  const dayMs = 24 * 60 * 60 * 1000;
  if (range === '7d') return nowMs - 7 * dayMs;
  if (range === '14d') return nowMs - 14 * dayMs;
  if (range === '30d') return nowMs - 30 * dayMs;
  if (range === '3m') return nowMs - 90 * dayMs;
  if (range === '6m') return nowMs - 180 * dayMs;
  return 0;
}

export function filterPagesByRecentRange(
  notebook: NotebookItem | null,
  unlockedTabIds: Record<string, boolean>,
  range: RecentEditRange,
  defaultAuthor = 'Você',
  nowMs: number = Date.now()
): RecentEditEntry[] {
  if (!notebook) return [];
  const cutoff = getRecentEditCutoffMs(range, nowMs);
  const results: RecentEditEntry[] = [];

  for (const tab of notebook.tabs) {
    if (tab.passwordHash && !unlockedTabIds[tab.id]) continue;
    for (const page of tab.pages) {
      const updatedMs = new Date(page.updatedAt || page.createdAt).getTime();
      const safeMs = Number.isFinite(updatedMs) ? updatedMs : 0;
      if (range === 'all' || safeMs >= cutoff) {
        results.push({
          tabId: tab.id,
          tabName: tab.name,
          tabColor: tab.color,
          page,
          editedBy: page.lastEditedBy || defaultAuthor,
          updatedMs: safeMs,
        });
      }
    }
  }

  return results.sort((a, b) => b.updatedMs - a.updatedMs);
}

export function findPagesByAuthor(
  notebook: NotebookItem | null,
  unlockedTabIds: Record<string, boolean>,
  authorFilter = '',
  defaultAuthor = 'Você'
): RecentEditEntry[] {
  const all = filterPagesByRecentRange(notebook, unlockedTabIds, 'all', defaultAuthor);
  const q = authorFilter.trim().toLowerCase();
  if (!q) return all;
  return all.filter((entry) => entry.editedBy.toLowerCase().includes(q));
}

export function countUnreadPages(
  notebook: NotebookItem | null,
  unlockedTabIds: Record<string, boolean>
): number {
  if (!notebook) return 0;
  let count = 0;
  for (const tab of notebook.tabs) {
    if (tab.passwordHash && !unlockedTabIds[tab.id]) continue;
    for (const page of tab.pages) {
      if (page.isUnread) count += 1;
    }
  }
  return count;
}

export function findNextUnreadPage(
  notebook: NotebookItem | null,
  activeTabId: string,
  activePageId: string,
  unlockedTabIds: Record<string, boolean>
): { tabId: string; pageId: string } | null {
  if (!notebook) return null;
  const flat: Array<{ tabId: string; pageId: string; isUnread: boolean }> = [];
  for (const tab of notebook.tabs) {
    if (tab.passwordHash && !unlockedTabIds[tab.id]) continue;
    for (const page of tab.pages) {
      flat.push({ tabId: tab.id, pageId: page.id, isUnread: Boolean(page.isUnread) });
    }
  }
  if (flat.length === 0) return null;
  const startIdx = flat.findIndex((item) => item.tabId === activeTabId && item.pageId === activePageId);
  const offset = startIdx >= 0 ? startIdx : -1;
  for (let i = 1; i <= flat.length; i += 1) {
    const candidate = flat[(offset + i) % flat.length];
    if (candidate.isUnread) {
      return { tabId: candidate.tabId, pageId: candidate.pageId };
    }
  }
  return null;
}

// ---------- Ortografia ----------

export interface SpellSuggestionItem {
  word: string;
  synonyms?: string[];
}

export interface SpellIssue {
  id: string;
  word: string;
  suggestion: string;
  suggestions: SpellSuggestionItem[];
  reason: string;
  context: string;
  offset: number;
  length: number;
  kind: 'spelling' | 'repeated' | 'spacing';
  source?: 'online' | 'offline';
}

interface TypoEntry {
  suggestion: string;
  alternatives?: string[];
  reason: string;
}

const PT_TYPOS: Record<string, TypoEntry> = {
  nao: { suggestion: 'não', alternatives: ['nãos'], reason: 'Não consta no Dicionário' },
  voce: { suggestion: 'você', alternatives: ['vocês'], reason: 'Não consta no Dicionário' },
  voces: { suggestion: 'vocês', alternatives: ['você'], reason: 'Não consta no Dicionário' },
  tambem: { suggestion: 'também', reason: 'Não consta no Dicionário' },
  entao: { suggestion: 'então', reason: 'Não consta no Dicionário' },
  ja: { suggestion: 'já', reason: 'Não consta no Dicionário' },
  ate: { suggestion: 'até', reason: 'Não consta no Dicionário' },
  eh: { suggestion: 'é', reason: 'Não consta no Dicionário' },
  vc: { suggestion: 'você', alternatives: ['vocês'], reason: 'Abreviação informal' },
  pq: { suggestion: 'porque', alternatives: ['por quê', 'por que'], reason: 'Abreviação informal' },
  obg: { suggestion: 'obrigado', alternatives: ['obrigada'], reason: 'Abreviação informal' },
  qdo: { suggestion: 'quando', reason: 'Abreviação informal' },
  mto: { suggestion: 'muito', alternatives: ['muitos', 'muita'], reason: 'Abreviação informal' },
  tbm: { suggestion: 'também', reason: 'Abreviação informal' },
  apilido: { suggestion: 'apelido', alternatives: ['apelidos', 'apelidou'], reason: 'Não consta no Dicionário' },
  apilidos: { suggestion: 'apelidos', alternatives: ['apelido', 'apelidou'], reason: 'Não consta no Dicionário' },
  apilidou: { suggestion: 'apelidou', alternatives: ['apelido', 'apelidos'], reason: 'Não consta no Dicionário' },
  caza: { suggestion: 'casa', alternatives: ['caça', 'casas'], reason: 'Não consta no Dicionário' },
  pajina: { suggestion: 'página', alternatives: ['páginas'], reason: 'Não consta no Dicionário' },
  exenplo: { suggestion: 'exemplo', alternatives: ['exemplos'], reason: 'Não consta no Dicionário' },
  problma: { suggestion: 'problema', alternatives: ['problemas'], reason: 'Não consta no Dicionário' },
  sistenma: { suggestion: 'sistema', alternatives: ['sistemas'], reason: 'Não consta no Dicionário' },
  computdor: { suggestion: 'computador', alternatives: ['computadores'], reason: 'Não consta no Dicionário' },
  reuniao: { suggestion: 'reunião', alternatives: ['reuniões'], reason: 'Não consta no Dicionário' },
  reunioes: { suggestion: 'reuniões', alternatives: ['reunião'], reason: 'Não consta no Dicionário' },
  duvida: { suggestion: 'dúvida', alternatives: ['dúvidas'], reason: 'Não consta no Dicionário' },
  duvidas: { suggestion: 'dúvidas', alternatives: ['dúvida'], reason: 'Não consta no Dicionário' },
  anotacao: { suggestion: 'anotação', alternatives: ['anotações'], reason: 'Não consta no Dicionário' },
  anotacoes: { suggestion: 'anotações', alternatives: ['anotação'], reason: 'Não consta no Dicionário' },
  informacao: { suggestion: 'informação', alternatives: ['informações'], reason: 'Não consta no Dicionário' },
  informacoes: { suggestion: 'informações', alternatives: ['informação'], reason: 'Não consta no Dicionário' },
  configuracao: { suggestion: 'configuração', alternatives: ['configurações'], reason: 'Não consta no Dicionário' },
  configuracoes: { suggestion: 'configurações', alternatives: ['configuração'], reason: 'Não consta no Dicionário' },
  implementacao: { suggestion: 'implementação', alternatives: ['implementações'], reason: 'Não consta no Dicionário' },
  producao: { suggestion: 'produção', alternatives: ['produções'], reason: 'Não consta no Dicionário' },
  homologacao: { suggestion: 'homologação', alternatives: ['homologações'], reason: 'Não consta no Dicionário' },
  autorizacao: { suggestion: 'autorização', alternatives: ['autorizações'], reason: 'Não consta no Dicionário' },
  documentacao: { suggestion: 'documentação', alternatives: ['documentações'], reason: 'Não consta no Dicionário' },
  observacao: { suggestion: 'observação', alternatives: ['observações'], reason: 'Não consta no Dicionário' },
  solicitacao: { suggestion: 'solicitação', alternatives: ['solicitações'], reason: 'Não consta no Dicionário' },
  manutencao: { suggestion: 'manutenção', alternatives: ['manutenções'], reason: 'Não consta no Dicionário' },
  verificacao: { suggestion: 'verificação', alternatives: ['verificações'], reason: 'Não consta no Dicionário' },
  revisao: { suggestion: 'revisão', alternatives: ['revisões'], reason: 'Não consta no Dicionário' },
  secao: { suggestion: 'seção', alternatives: ['seções'], reason: 'Não consta no Dicionário' },
  disponivel: { suggestion: 'disponível', alternatives: ['disponíveis'], reason: 'Não consta no Dicionário' },
  possiveis: { suggestion: 'possíveis', alternatives: ['possível'], reason: 'Não consta no Dicionário' },
  necessario: { suggestion: 'necessário', alternatives: ['necessários', 'necessária'], reason: 'Não consta no Dicionário' },
  usuario: { suggestion: 'usuário', alternatives: ['usuários', 'usuária'], reason: 'Não consta no Dicionário' },
  usuarios: { suggestion: 'usuários', alternatives: ['usuário'], reason: 'Não consta no Dicionário' },
  relatorio: { suggestion: 'relatório', alternatives: ['relatórios'], reason: 'Não consta no Dicionário' },
  numero: { suggestion: 'número', alternatives: ['números'], reason: 'Não consta no Dicionário' },
  codigo: { suggestion: 'código', alternatives: ['códigos'], reason: 'Não consta no Dicionário' },
  modulo: { suggestion: 'módulo', alternatives: ['módulos'], reason: 'Não consta no Dicionário' },
  analise: { suggestion: 'análise', alternatives: ['análises'], reason: 'Não consta no Dicionário' },
  historico: { suggestion: 'histórico', alternatives: ['históricos', 'histórica'], reason: 'Não consta no Dicionário' },
  pagina: { suggestion: 'página', alternatives: ['páginas'], reason: 'Não consta no Dicionário' },
  titulo: { suggestion: 'título', alternatives: ['títulos'], reason: 'Não consta no Dicionário' },
  valido: { suggestion: 'válido', alternatives: ['válidos', 'válida'], reason: 'Não consta no Dicionário' },
  publico: { suggestion: 'público', alternatives: ['públicos', 'pública'], reason: 'Não consta no Dicionário' },
  atencao: { suggestion: 'atenção', reason: 'Não consta no Dicionário' },
  excecao: { suggestion: 'exceção', alternatives: ['exceções'], reason: 'Não consta no Dicionário' },
  excessao: { suggestion: 'exceção', alternatives: ['exceções'], reason: 'Não consta no Dicionário' },
  analizar: { suggestion: 'analisar', alternatives: ['analisado', 'analisa'], reason: 'Não consta no Dicionário' },
  pesquiza: { suggestion: 'pesquisa', alternatives: ['pesquisas', 'pesquisar'], reason: 'Não consta no Dicionário' },
  beneficio: { suggestion: 'benefício', alternatives: ['benefícios'], reason: 'Não consta no Dicionário' },
  horario: { suggestion: 'horário', alternatives: ['horários'], reason: 'Não consta no Dicionário' },
  calendario: { suggestion: 'calendário', alternatives: ['calendários'], reason: 'Não consta no Dicionário' },
  faser: { suggestion: 'fazer', alternatives: ['fase', 'fazerem'], reason: 'Não consta no Dicionário' },
  menas: { suggestion: 'menos', alternatives: ['meninas', 'minas'], reason: 'Não consta no Dicionário' },
  concerteza: { suggestion: 'com certeza', reason: 'Não consta no Dicionário' },
  derrepente: { suggestion: 'de repente', reason: 'Não consta no Dicionário' },
  dicionario: { suggestion: 'dicionário', alternatives: ['dicionários'], reason: 'Não consta no Dicionário' },
  sinonimo: { suggestion: 'sinônimo', alternatives: ['sinônimos'], reason: 'Não consta no Dicionário' },
  sinonimos: { suggestion: 'sinônimos', alternatives: ['sinônimo'], reason: 'Não consta no Dicionário' },
  solucao: { suggestion: 'solução', alternatives: ['soluções'], reason: 'Não consta no Dicionário' },
  solucoes: { suggestion: 'soluções', alternatives: ['solução'], reason: 'Não consta no Dicionário' },
  concluido: { suggestion: 'concluído', alternatives: ['concluídos', 'concluída'], reason: 'Não consta no Dicionário' },
  rapido: { suggestion: 'rápido', alternatives: ['rápidos', 'rápida'], reason: 'Não consta no Dicionário' },
  dificil: { suggestion: 'difícil', alternatives: ['difíceis'], reason: 'Não consta no Dicionário' },
  facil: { suggestion: 'fácil', alternatives: ['fáceis'], reason: 'Não consta no Dicionário' },
  proximo: { suggestion: 'próximo', alternatives: ['próximos', 'próxima'], reason: 'Não consta no Dicionário' },
  ultimo: { suggestion: 'último', alternatives: ['últimos', 'última'], reason: 'Não consta no Dicionário' },
  unico: { suggestion: 'único', alternatives: ['únicos', 'única'], reason: 'Não consta no Dicionário' },
  otimo: { suggestion: 'ótimo', alternatives: ['ótimos', 'ótima'], reason: 'Não consta no Dicionário' },
  alguem: { suggestion: 'alguém', reason: 'Não consta no Dicionário' },
  ninguem: { suggestion: 'ninguém', reason: 'Não consta no Dicionário' },
  porem: { suggestion: 'porém', reason: 'Não consta no Dicionário' },
  alem: { suggestion: 'além', reason: 'Não consta no Dicionário' },
  atraves: { suggestion: 'através', reason: 'Não consta no Dicionário' },
  apos: { suggestion: 'após', reason: 'Não consta no Dicionário' },
  sera: { suggestion: 'será', alternatives: ['serão'], reason: 'Não consta no Dicionário' },
  esta: { suggestion: 'está', alternatives: ['esta', 'estão'], reason: 'Verifique a acentuação' },
  estao: { suggestion: 'estão', reason: 'Não consta no Dicionário' },
};

const EN_TYPOS: Record<string, TypoEntry> = {
  teh: { suggestion: 'the', reason: 'Not in Dictionary' },
  recieve: { suggestion: 'receive', alternatives: ['received', 'receiver'], reason: 'Not in Dictionary' },
  seperate: { suggestion: 'separate', alternatives: ['separated', 'separates'], reason: 'Not in Dictionary' },
  occured: { suggestion: 'occurred', alternatives: ['occurs', 'occur'], reason: 'Not in Dictionary' },
  definately: { suggestion: 'definitely', reason: 'Not in Dictionary' },
  accomodate: { suggestion: 'accommodate', alternatives: ['accommodated'], reason: 'Not in Dictionary' },
  untill: { suggestion: 'until', reason: 'Not in Dictionary' },
  thier: { suggestion: 'their', alternatives: ['there'], reason: 'Not in Dictionary' },
  wich: { suggestion: 'which', alternatives: ['witch', 'wish'], reason: 'Not in Dictionary' },
  becuase: { suggestion: 'because', reason: 'Not in Dictionary' },
};

const ES_TYPOS: Record<string, TypoEntry> = {
  tambien: { suggestion: 'también', reason: 'No está en el diccionario' },
  informacion: { suggestion: 'información', reason: 'No está en el diccionario' },
  configuracion: { suggestion: 'configuración', reason: 'No está en el diccionario' },
  pagina: { suggestion: 'página', alternatives: ['páginas'], reason: 'No está en el diccionario' },
  numero: { suggestion: 'número', alternatives: ['números'], reason: 'No está en el diccionario' },
  codigo: { suggestion: 'código', alternatives: ['códigos'], reason: 'No está en el diccionario' },
  revision: { suggestion: 'revisión', alternatives: ['revisiones'], reason: 'No está en el diccionario' },
  mas: { suggestion: 'más', reason: 'Adverbio de cantidad' },
};

// Core PT-BR lexicon for offline fuzzy Damerau-Levenshtein detection (catches 1-edit typos like "apilido", "bibliotca", "documnto")
const PT_CORE_WORDS: string[] = [
  'apelido', 'apelidos', 'apelidou', 'apelidar',
  'anotação', 'anotações', 'anotar', 'arquivo', 'arquivos',
  'acesso', 'acessos', 'acessibilidade', 'agenda', 'agendar',
  'alterar', 'alteração', 'amigo', 'amigos', 'análise', 'analisar',
  'aprovar', 'aprovação', 'atenção', 'atualizar', 'atualização',
  'autorização', 'autorizar', 'backup', 'benefício', 'biblioteca',
  'bloco', 'blocos', 'buscar', 'cadastro', 'caderno', 'cadernos',
  'calendário', 'caminho', 'campo', 'campos', 'capítulo', 'carta',
  'casa', 'casas', 'categoria', 'celular', 'chamado', 'chamados',
  'chave', 'cidade', 'cliente', 'clientes', 'código', 'códigos',
  'colaborador', 'coluna', 'comentário', 'compartilhar', 'computador',
  'computadores', 'concluir', 'concluído', 'configurar', 'configuração',
  'confirmar', 'consulta', 'contato', 'conteúdo', 'controle', 'copiar',
  'corrigir', 'correção', 'criar', 'criação', 'curso', 'dados',
  'data', 'defeito', 'definir', 'descrição', 'detalhe', 'detalhes',
  'dicionário', 'diferença', 'difícil', 'direito', 'disponível',
  'documento', 'documentos', 'documentação', 'dúvida', 'dúvidas',
  'edição', 'editar', 'email', 'empresa', 'encontrar', 'endereço',
  'enviar', 'equipe', 'erro', 'erros', 'escrever', 'escritório',
  'espaço', 'estudo', 'estudos', 'evento', 'examinar', 'exceção',
  'excluir', 'exclusão', 'executar', 'exemplo', 'exemplos', 'exibir',
  'exportar', 'fácil', 'falha', 'fazer', 'ferramenta', 'filosofia',
  'finalizar', 'formato', 'formatação', 'formulário', 'função',
  'geral', 'gerenciar', 'grupo', 'grupos', 'história', 'histórico',
  'homologação', 'horário', 'idioma', 'imagem', 'imagens',
  'implementar', 'implementação', 'importante', 'importar', 'imprimir',
  'incidente', 'informação', 'informações', 'início', 'inserir',
  'instalar', 'internet', 'janela', 'leitura', 'lembrete', 'lembretes',
  'linha', 'linhas', 'lista', 'livro', 'livros', 'lixeira', 'local',
  'manual', 'manutenção', 'marcador', 'melhorar', 'memória', 'mensagem',
  'mensagens', 'método', 'minuto', 'modelo', 'modelos', 'módulo',
  'módulos', 'mudança', 'necessário', 'nome', 'nomes', 'nota', 'notas',
  'notificação', 'número', 'números', 'objetivo', 'obrigado',
  'observação', 'opção', 'opções', 'ordem', 'organizar', 'ortografia',
  'padrão', 'página', 'páginas', 'painel', 'palavra', 'palavras',
  'papel', 'parágrafo', 'parâmetro', 'parte', 'pasta', 'pedido',
  'pendente', 'perfil', 'período', 'permissão', 'pesquisa', 'pesquisar',
  'pessoa', 'pessoas', 'planilha', 'plano', 'ponto', 'português',
  'posição', 'possível', 'prazo', 'preciso', 'preferência', 'preparo',
  'presente', 'principal', 'prioridade', 'privado', 'problema',
  'problemas', 'processo', 'produção', 'produto', 'professor',
  'programa', 'projeto', 'projetos', 'proteção', 'público', 'quadro',
  'qualidade', 'questão', 'rápido', 'rascunho', 'receber', 'recurso',
  'referência', 'registro', 'regra', 'relatório', 'relatórios',
  'remover', 'renomear', 'reproduzir', 'requisito', 'resposta',
  'restaurar', 'resultado', 'resumo', 'reunião', 'reuniões', 'revisão',
  'revisar', 'rotina', 'salvar', 'seção', 'seções', 'segurança',
  'seguro', 'seleção', 'selecionar', 'semana', 'senha', 'serviço',
  'servidor', 'símbolo', 'simples', 'sincronizar', 'sinônimo',
  'sinônimos', 'sistema', 'sistemas', 'situação', 'software',
  'solicitação', 'solução', 'soluções', 'subpágina', 'sugestão',
  'sugestões', 'suporte', 'tabela', 'tabelas', 'tamanho', 'tarefa',
  'tarefas', 'teclado', 'técnico', 'telefone', 'tema', 'tempo',
  'termo', 'teste', 'testes', 'texto', 'textos', 'tipo', 'título',
  'títulos', 'trabalho', 'tradução', 'traduzir', 'transação',
  'transporte', 'último', 'unidade', 'urgente', 'usuário', 'usuários',
  'validar', 'validação', 'válido', 'valor', 'versão', 'versões',
  'verificação', 'verificar', 'vídeo', 'visão', 'visualizar', 'voz',
];

const PT_CORE_WORD_SET = new Set(PT_CORE_WORDS);

// ---------- Dicionário de Sinônimos ----------

const PT_SYNONYMS: Record<string, string[]> = {
  apelido: ['alcunha', 'nome', 'alcunho', 'codinome', 'epíteto'],
  apelidos: ['alcunhas', 'nomes', 'antonomásias', 'codinomes'],
  apelidou: ['alcunhou', 'apodou', 'cognominou', 'chamou'],
  analisar: ['examinar', 'avaliar', 'investigar', 'verificar', 'inspecionar', 'estudar'],
  analise: ['exame', 'avaliação', 'estudo', 'investigação', 'inspeção'],
  verificar: ['conferir', 'checar', 'validar', 'examinar', 'confirmar', 'auditar'],
  verificacao: ['conferência', 'checagem', 'validação', 'auditoria', 'inspeção'],
  corrigir: ['retificar', 'ajustar', 'reparar', 'emendar', 'solucionar', 'sanar'],
  erro: ['falha', 'equívoco', 'inconsistência', 'desvio', 'defeito', 'anomalia'],
  problema: ['questão', 'incidente', 'obstáculo', 'contratempo', 'dificuldade', 'impasse'],
  solucao: ['resolução', 'resposta', 'saída', 'alternativa', 'remédio', 'desfecho'],
  implementar: ['executar', 'aplicar', 'implantar', 'instalar', 'efetivar', 'desenvolver'],
  implementacao: ['implantação', 'execução', 'aplicação', 'instalação'],
  melhorar: ['aprimorar', 'otimizar', 'aperfeiçoar', 'elevar', 'refinar', 'progredir'],
  importante: ['relevante', 'essencial', 'fundamental', 'crucial', 'prioritário', 'significativo'],
  urgente: ['imediato', 'prioritário', 'inadiável', 'premente', 'crítico', 'emergencial'],
  pendente: ['aguardando', 'em aberto', 'inconcluso', 'suspenso', 'restante'],
  concluido: ['finalizado', 'encerrado', 'terminado', 'completo', 'realizado', 'efetuado'],
  documentar: ['registrar', 'anotar', 'protocolar', 'relatar', 'formalizar', 'catalogar'],
  documentacao: ['registro', 'arquivo', 'acervo', 'manual', 'relatório'],
  revisar: ['reler', 'conferir', 'examinar', 'atualizar', 'auditar', 'corrigir'],
  revisao: ['conferência', 'exame', 'inspeção', 'verificação', 'correção'],
  validar: ['confirmar', 'homologar', 'aprovar', 'ratificar', 'comprovar', 'atestar'],
  criar: ['elaborar', 'desenvolver', 'construir', 'gerar', 'produzir', 'originar'],
  remover: ['excluir', 'eliminar', 'retirar', 'suprimir', 'apagar', 'descartar'],
  atualizar: ['renovar', 'modernizar', 'revisar', 'sincronizar', 'adequar', 'alterar'],
  acesso: ['permissão', 'autorização', 'entrada', 'ingresso', 'privilégio', 'credencial'],
  autorizacao: ['permissão', 'aprovação', 'consentimento', 'licença', 'aval'],
  sistema: ['plataforma', 'ambiente', 'aplicação', 'estrutura', 'software', 'ferramenta'],
  relatorio: ['laudo', 'parecer', 'boletim', 'informe', 'sumário', 'registro'],
  rapido: ['ágil', 'célere', 'veloz', 'pronto', 'imediato', 'expedito'],
  seguro: ['protegido', 'confiável', 'estável', 'resguardado', 'blindado', 'íntegro'],
  alterar: ['modificar', 'mudar', 'ajustar', 'transformar', 'editar', 'trocar'],
  enviar: ['remeter', 'encaminhar', 'transmitir', 'despachar', 'submeter', 'mandar'],
  aprovar: ['autorizar', 'consentir', 'deferir', 'validar', 'homologar', 'aceitar'],
  configurar: ['parametrizar', 'ajustar', 'preparar', 'estruturar', 'definir', 'organizar'],
  configuracao: ['parametrização', 'ajuste', 'arranjo', 'estruturação', 'definição'],
  bom: ['ótimo', 'satisfatório', 'adequado', 'positivo', 'excelente', 'eficaz'],
  grande: ['amplo', 'extenso', 'vasto', 'expressivo', 'elevado', 'considerável'],
  pequeno: ['reduzido', 'compacto', 'breve', 'limitado', 'modesto', 'mínimo'],
  novo: ['recente', 'atual', 'inédito', 'moderno', 'inaugural', 'adicional'],
  claro: ['nítido', 'evidente', 'transparente', 'explícito', 'compreensível', 'objetivo'],
  dificil: ['complexo', 'árduo', 'desafiador', 'complicado', 'trabalhoso', 'intricado'],
  facil: ['simples', 'prático', 'acessível', 'descomplicado', 'intuitivo', 'direto'],
  nota: ['anotação', 'observação', 'apontamento', 'registro', 'lembrete', 'comentário'],
  anotacao: ['nota', 'apontamento', 'registro', 'observação', 'comentário'],
  texto: ['conteúdo', 'redação', 'trecho', 'passagem', 'escrito', 'documento'],
  pagina: ['folha', 'seção', 'ficha', 'registro', 'documento'],
  usuario: ['colaborador', 'solicitante', 'operador', 'cliente', 'integrante'],
  informacao: ['dado', 'notícia', 'esclarecimento', 'informe', 'conhecimento'],
  reuniao: ['encontro', 'sessão', 'assembleia', 'conferência', 'comitê'],
  duvida: ['incerteza', 'questionamento', 'indagação', 'pergunta', 'receio'],
  exemplo: ['modelo', 'amostra', 'ilustração', 'referência', 'caso'],
  casa: ['residência', 'lar', 'moradia', 'habitação', 'domicílio'],
  excecao: ['ressalva', 'particularidade', 'anomalia', 'desvio', 'raridade'],
  pesquisa: ['busca', 'investigação', 'consulta', 'levantamento', 'estudo'],
  atencao: ['cuidado', 'foco', 'concentração', 'zelo', 'observação'],
  historico: ['registro', 'crônica', 'arquivo', 'memória', 'retrospecto'],
  titulo: ['cabeçalho', 'denominação', 'nome', 'rótulo', 'epígrafe'],
  codigo: ['identificador', 'chave', 'cifra', 'norma', 'referência'],
  numero: ['algarismo', 'dígito', 'quantidade', 'índice', 'numeral'],
  modulo: ['componente', 'unidade', 'bloco', 'seção', 'pacote'],
  secao: ['divisão', 'parte', 'segmento', 'capítulo', 'setor'],
  disponivel: ['acessível', 'livre', 'pronto', 'aberto', 'desocupado'],
  necessario: ['indispensável', 'essencial', 'obrigatório', 'preciso', 'fundamental'],
  beneficio: ['vantagem', 'ganho', 'proveito', 'favor', 'utilidade'],
  horario: ['horário', 'agenda', 'turno', 'expediente', 'cronograma'],
  calendario: ['agenda', 'almanaque', 'cronograma', 'folhinha'],
  computador: ['máquina', 'estação', 'micro', 'terminal', 'equipamento'],
  biblioteca: ['acervo', 'coleção', 'repositório', 'arquivo'],
  documento: ['arquivo', 'registro', 'termo', 'laudo', 'escrito'],
  mensagem: ['recado', 'comunicado', 'aviso', 'informe', 'nota'],
  trabalho: ['atividade', 'tarefa', 'ofício', 'serviço', 'emprego'],
  projeto: ['plano', 'iniciativa', 'empreendimento', 'proposta', 'programa'],
  tarefa: ['atividade', 'afazer', 'dever', 'missão', 'obrigação'],
  lembrete: ['aviso', 'alerta', 'nota', 'memorando', 'recordação'],
  nome: ['denominação', 'designação', 'apelido', 'título', 'identificação'],
  obrigado: ['grato', 'agradecido', 'reconhecido'],
  solicitacao: ['pedido', 'requisição', 'demanda', 'requerimento'],
  manutencao: ['conservação', 'suporte', 'reparo', 'preservação'],
  observacao: ['comentário', 'nota', 'reparo', 'apontamento', 'consideração'],
  producao: ['fabricação', 'execução', 'elaboração', 'operação'],
  homologacao: ['aprovação', 'validação', 'confirmação', 'ratificação'],
  valido: ['legítimo', 'vigente', 'eficaz', 'aceito', 'autêntico'],
  publico: ['coletivo', 'aberto', 'comum', 'geral', 'notório'],
};

function stripAccents(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

export function lookupOfflineSynonyms(query: string): string[] {
  const key = stripAccents(query);
  if (!key) return [];
  if (PT_SYNONYMS[key]) return PT_SYNONYMS[key];

  // Reverse lookup: if user searches one of the synonyms, return related words
  for (const [root, list] of Object.entries(PT_SYNONYMS)) {
    if (list.some((item) => stripAccents(item) === key)) {
      return [root, ...list.filter((item) => stripAccents(item) !== key)];
    }
  }
  return [];
}

function preserveCase(original: string, target: string): string {
  if (!original) return target;
  if (original === original.toUpperCase() && original.length > 1) {
    return target.toUpperCase();
  }
  if (original[0] === original[0].toUpperCase()) {
    return target.charAt(0).toUpperCase() + target.slice(1);
  }
  return target;
}

function formatSuggestionSynonyms(word: string, language: SpellLanguage): string[] | undefined {
  if (language !== 'pt-BR') return undefined;
  const syns = lookupOfflineSynonyms(word);
  if (syns.length === 0) return undefined;
  const cleanWord = stripAccents(word);
  const filtered = syns
    .filter((s) => stripAccents(s) !== cleanWord)
    .slice(0, 3)
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1));
  return filtered.length > 0 ? filtered : undefined;
}

function buildSuggestionItems(
  rawWord: string,
  candidates: string[],
  language: SpellLanguage
): SpellSuggestionItem[] {
  const seen = new Set<string>();
  const items: SpellSuggestionItem[] = [];
  for (const cand of candidates) {
    const clean = cand.trim();
    if (!clean) continue;
    const cased = preserveCase(rawWord, clean);
    const key = cased.toLowerCase();
    if (seen.has(key) || key === rawWord.toLowerCase()) continue;
    seen.add(key);
    items.push({
      word: cased,
      synonyms: formatSuggestionSynonyms(clean, language),
    });
    if (items.length >= 5) break;
  }
  return items;
}

function damerauLevenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > 2) return 3;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i += 1) dp[i][0] = i;
  for (let j = 0; j <= n; j += 1) dp[0][j] = j;
  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + cost);
      }
      dp[i][j] = val;
    }
  }
  return dp[m][n];
}

function findOfflineFuzzyPtCandidates(lowerWord: string): string[] {
  if (lowerWord.length < 5) return [];
  if (PT_CORE_WORD_SET.has(lowerWord)) return [];
  const stripped = stripAccents(lowerWord);

  // First check exact accentless match (e.g. "bibliotéca" or missing accent)
  const accentMatches: string[] = [];
  const dist1: Array<{ word: string; score: number }> = [];

  for (const candidate of PT_CORE_WORDS) {
    if (candidate === lowerWord) return [];
    const candStripped = stripAccents(candidate);
    if (candStripped === stripped) {
      accentMatches.push(candidate);
      continue;
    }
    if (Math.abs(candStripped.length - stripped.length) > 1) continue;
    const d = damerauLevenshtein(stripped, candStripped);
    if (d === 1) {
      // Prefer same starting letter
      const bonus = candStripped[0] === stripped[0] ? 0 : 0.4;
      dist1.push({ word: candidate, score: d + bonus });
    }
  }

  if (accentMatches.length > 0) {
    return accentMatches.slice(0, 4);
  }

  if (dist1.length > 0) {
    dist1.sort((a, b) => a.score - b.score || a.word.length - b.word.length);
    const bestRoot = dist1[0].word;
    const results = dist1.map((d) => d.word);
    // Include morphological siblings (e.g., apelido -> apelidos, apelidou)
    const rootStem = bestRoot.slice(0, Math.max(4, bestRoot.length - 1));
    for (const candidate of PT_CORE_WORDS) {
      if (candidate.startsWith(rootStem) && !results.includes(candidate)) {
        results.push(candidate);
      }
    }
    return results.slice(0, 4);
  }

  return [];
}

function isTechnicalAcronym(rawWord: string): boolean {
  return rawWord.length >= 2 && rawWord.length <= 6 && rawWord === rawWord.toUpperCase() && /^[A-Z]+$/.test(rawWord);
}

export function scanTextForSpellIssues(
  text: string,
  language: SpellLanguage = 'pt-BR',
  customDictionary: string[] = []
): SpellIssue[] {
  const issues: SpellIssue[] = [];
  const dictSet = new Set(customDictionary.map((w) => w.trim().toLowerCase()).filter(Boolean));
  const typoMap =
    language === 'en-US' ? EN_TYPOS : language === 'es-ES' ? ES_TYPOS : PT_TYPOS;

  const extractContext = (idx: number, len: number): string => {
    const start = Math.max(0, idx - 18);
    const end = Math.min(text.length, idx + len + 18);
    return `${start > 0 ? '…' : ''}${text.slice(start, end).trim()}${end < text.length ? '…' : ''}`;
  };

  // 1. Dictionary, typo table & fuzzy PT-BR matches
  const wordRegex = /(?<![A-Za-zÀ-ÿ0-9_])([A-Za-zÀ-ÿ]{2,})(?![A-Za-zÀ-ÿ0-9_])/g;
  let match: RegExpExecArray | null;
  while ((match = wordRegex.exec(text)) !== null) {
    const rawWord = match[1];
    const lower = rawWord.toLowerCase();
    if (dictSet.has(lower) || isTechnicalAcronym(rawWord)) continue;

    const hit = typoMap[lower];
    if (hit && hit.suggestion.toLowerCase() !== lower) {
      const suggestions = buildSuggestionItems(
        rawWord,
        [hit.suggestion, ...(hit.alternatives || [])],
        language
      );
      if (suggestions.length > 0) {
        issues.push({
          id: `sp-${match.index}-${lower}`,
          word: rawWord,
          suggestion: suggestions[0].word,
          suggestions,
          reason: hit.reason,
          context: extractContext(match.index, rawWord.length),
          offset: match.index,
          length: rawWord.length,
          kind: 'spelling',
          source: 'offline',
        });
      }
      continue;
    }

    if (language === 'pt-BR') {
      const fuzzy = findOfflineFuzzyPtCandidates(lower);
      if (fuzzy.length > 0) {
        const suggestions = buildSuggestionItems(rawWord, fuzzy, language);
        if (suggestions.length > 0) {
          issues.push({
            id: `sp-${match.index}-${lower}`,
            word: rawWord,
            suggestion: suggestions[0].word,
            suggestions,
            reason: 'Não consta no Dicionário',
            context: extractContext(match.index, rawWord.length),
            offset: match.index,
            length: rawWord.length,
            kind: 'spelling',
            source: 'offline',
          });
        }
      }
    }
  }

  // 2. Repeated consecutive words
  const repeatRegex = /(?<![A-Za-zÀ-ÿ])([A-Za-zÀ-ÿ]{2,})\s+\1(?![A-Za-zÀ-ÿ])/gi;
  while ((match = repeatRegex.exec(text)) !== null) {
    const full = match[0];
    const single = match[1];
    issues.push({
      id: `rep-${match.index}`,
      word: full,
      suggestion: single,
      suggestions: [{ word: single }],
      reason: 'Palavra repetida em sequência',
      context: extractContext(match.index, full.length),
      offset: match.index,
      length: full.length,
      kind: 'repeated',
      source: 'offline',
    });
  }

  // 3. Space before punctuation
  const spacePunctRegex = /(\w)\s+([,.;:!?])/g;
  while ((match = spacePunctRegex.exec(text)) !== null) {
    const full = match[0];
    const fixed = `${match[1]}${match[2]}`;
    issues.push({
      id: `spc-${match.index}`,
      word: full,
      suggestion: fixed,
      suggestions: [{ word: fixed }],
      reason: 'Espaço extra antes de pontuação',
      context: extractContext(match.index, full.length),
      offset: match.index,
      length: full.length,
      kind: 'spacing',
      source: 'offline',
    });
  }

  return issues.sort((a, b) => a.offset - b.offset).slice(0, 60);
}

interface LanguageToolMatch {
  message?: string;
  shortMessage?: string;
  offset?: number;
  length?: number;
  replacements?: Array<{ value?: string }>;
  rule?: {
    id?: string;
    issueType?: string;
    category?: { id?: string; name?: string };
  };
}

export async function checkSpellingWithFallback(
  text: string,
  language: SpellLanguage = 'pt-BR',
  customDictionary: string[] = [],
  externalSignal?: AbortSignal
): Promise<{ issues: SpellIssue[]; source: 'online' | 'offline' }> {
  const localIssues = scanTextForSpellIssues(text, language, customDictionary);
  const trimmed = text.trim();
  if (!trimmed || typeof fetch !== 'function') {
    return { issues: localIssues, source: 'offline' };
  }

  const dictSet = new Set(customDictionary.map((w) => w.trim().toLowerCase()).filter(Boolean));
  const ltLanguage = language === 'es-ES' ? 'es' : language;
  const sample = text.slice(0, 8000);

  try {
    const controller = new AbortController();
    const onExternalAbort = () => controller.abort();
    externalSignal?.addEventListener('abort', onExternalAbort, { once: true });
    const timer =
      typeof window !== 'undefined'
        ? window.setTimeout(() => controller.abort(), 4500)
        : null;

    const body = new URLSearchParams();
    body.set('text', sample);
    body.set('language', ltLanguage);

    const resp = await fetch('https://api.languagetool.org/v2/check', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        Accept: 'application/json',
      },
      body: body.toString(),
      signal: controller.signal,
    });

    if (timer !== null && typeof window !== 'undefined') {
      window.clearTimeout(timer);
    }
    externalSignal?.removeEventListener('abort', onExternalAbort);

    if (!resp.ok) {
      return { issues: localIssues, source: 'offline' };
    }

    const data = (await resp.json()) as { matches?: LanguageToolMatch[] };
    const matches = Array.isArray(data.matches) ? data.matches : [];
    const onlineIssues: SpellIssue[] = [];

    for (const m of matches) {
      const offset = typeof m.offset === 'number' ? m.offset : -1;
      const length = typeof m.length === 'number' ? m.length : 0;
      if (offset < 0 || length <= 0 || offset + length > sample.length) continue;

      const rawWord = sample.slice(offset, offset + length);
      const lower = rawWord.trim().toLowerCase();
      if (!lower || dictSet.has(lower)) continue;

      const ruleId = m.rule?.id || '';
      const issueType = (m.rule?.issueType || '').toLowerCase();
      const categoryId = (m.rule?.category?.id || '').toUpperCase();

      // Skip noisy whitespace/typography rules that don't reflect real spelling errors
      if (ruleId === 'WHITESPACE_RULE' || categoryId === 'TYPOGRAPHY') continue;

      const isSpelling =
        issueType === 'misspelling' ||
        categoryId === 'TYPOS' ||
        ruleId.includes('MORFOLOGIK') ||
        ruleId.includes('HUNSPELL') ||
        ruleId.includes('SPELLING');

      if (isSpelling && isTechnicalAcronym(rawWord.trim())) continue;

      const isRepeated = issueType === 'duplication' || ruleId.includes('REPEAT');
      const kind: SpellIssue['kind'] = isRepeated
        ? 'repeated'
        : isSpelling
        ? 'spelling'
        : 'spelling';

      const rawReplacements = (m.replacements || [])
        .map((r) => (typeof r.value === 'string' ? r.value : ''))
        .filter(Boolean);

      const suggestions = buildSuggestionItems(rawWord, rawReplacements, language);
      const start = Math.max(0, offset - 18);
      const end = Math.min(sample.length, offset + length + 18);
      const context = `${start > 0 ? '…' : ''}${sample.slice(start, end).trim()}${
        end < sample.length ? '…' : ''
      }`;

      const defaultReason =
        language === 'en-US'
          ? 'Not in Dictionary'
          : language === 'es-ES'
          ? 'No está en el diccionario'
          : 'Não consta no Dicionário';

      const reason = isSpelling
        ? defaultReason
        : (m.shortMessage || m.message || defaultReason).trim();

      onlineIssues.push({
        id: `lt-${offset}-${length}-${lower}`,
        word: rawWord,
        suggestion: suggestions[0]?.word || rawWord,
        suggestions,
        reason,
        context,
        offset,
        length,
        kind,
        source: 'online',
      });
    }

    // Merge local issues that do not overlap with LanguageTool matches
    const merged: SpellIssue[] = [...onlineIssues];
    for (const local of localIssues) {
      const overlaps = onlineIssues.some(
        (on) => local.offset < on.offset + on.length && local.offset + local.length > on.offset
      );
      if (!overlaps) {
        merged.push(local);
      }
    }

    merged.sort((a, b) => a.offset - b.offset);
    return { issues: merged.slice(0, 60), source: 'online' };
  } catch {
    return { issues: localIssues, source: 'offline' };
  }
}

export async function fetchSynonymsWithFallback(
  word: string,
  language: SpellLanguage = 'pt-BR'
): Promise<{ synonyms: string[]; source: 'online' | 'offline' }> {
  const offline = lookupOfflineSynonyms(word);
  if (offline.length > 0 && language === 'pt-BR') {
    return { synonyms: offline, source: 'offline' };
  }

  const clean = word.trim();
  if (!clean) return { synonyms: [], source: 'offline' };

  if (language === 'en-US' && typeof fetch === 'function') {
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 3500);
      const resp = await fetch(
        `https://api.datamuse.com/words?rel_syn=${encodeURIComponent(clean)}&max=12`,
        { signal: controller.signal }
      );
      window.clearTimeout(timer);
      if (resp.ok) {
        const data = (await resp.json()) as Array<{ word?: string }>;
        const words = data.map((d) => d.word).filter((w): w is string => Boolean(w));
        if (words.length > 0) {
          return { synonyms: words, source: 'online' };
        }
      }
    } catch {
      // Fallback gracefully
    }
  }

  return { synonyms: offline, source: 'offline' };
}

// ---------- Verificar Acessibilidade ----------

export interface AccessibilityIssue {
  id: string;
  severity: 'error' | 'warning';
  kind: 'missing-title' | 'img-alt' | 'vague-link' | 'table-header' | 'heading-order';
  message: string;
  detail: string;
  fixHint: string;
  elementIndex?: number;
}

const VAGUE_LINK_LABELS = new Set([
  'clique aqui',
  'aqui',
  'saiba mais',
  'link',
  'leia mais',
  'click here',
  'here',
]);

export function auditPageAccessibility(title: string, htmlContent: string): AccessibilityIssue[] {
  const issues: AccessibilityIssue[] = [];

  if (!title.trim()) {
    issues.push({
      id: 'acc-missing-title',
      severity: 'warning',
      kind: 'missing-title',
      message: 'Página sem título definido',
      detail: 'Títulos claros facilitam leitores de tela e navegação pela barra lateral.',
      fixHint: 'Preencha o campo de título no topo da página.',
    });
  }

  const checkImgTag = (alt: string | null, src: string, idx: number) => {
    if (!alt || !alt.trim() || alt.trim().toLowerCase() === 'imagem') {
      issues.push({
        id: `acc-img-${idx}`,
        severity: 'error',
        kind: 'img-alt',
        elementIndex: idx,
        message: `Imagem #${idx + 1} sem texto alternativo descritivo`,
        detail: src.startsWith('data:')
          ? 'Imagem incorporada sem atributo alt descritivo.'
          : `Origem: ${src.slice(0, 60)}`,
        fixHint: 'Adicione uma descrição breve (alt) explicando o conteúdo da imagem.',
      });
    }
  };

  const checkAnchor = (href: string, label: string, idx: number) => {
    const clean = label.trim().toLowerCase();
    if (!clean || VAGUE_LINK_LABELS.has(clean)) {
      issues.push({
        id: `acc-link-vague-${idx}`,
        severity: 'warning',
        kind: 'vague-link',
        elementIndex: idx,
        message: `Link #${idx + 1} com texto pouco descritivo ("${label.trim() || 'vazio'}")`,
        detail: `Destino: ${href.slice(0, 60)}`,
        fixHint: 'Substitua por um texto que descreva o destino do link.',
      });
    } else if (/^https?:\/\//i.test(label.trim()) && label.trim().length > 42) {
      issues.push({
        id: `acc-link-url-${idx}`,
        severity: 'warning',
        kind: 'vague-link',
        elementIndex: idx,
        message: `Link #${idx + 1} exibe URL longa diretamente`,
        detail: label.trim().slice(0, 65),
        fixHint: 'Use um rótulo legível em vez de exibir o endereço completo.',
      });
    }
  };

  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(`<div>${htmlContent || ''}</div>`, 'text/html');
    const root = doc.body.firstElementChild;
    if (root) {
      Array.from(root.querySelectorAll('img')).forEach((img, idx) => {
        checkImgTag(img.getAttribute('alt'), img.getAttribute('src') || '', idx);
      });

      Array.from(root.querySelectorAll('a')).forEach((a, idx) => {
        checkAnchor(a.getAttribute('href') || '', a.textContent || '', idx);
      });

      Array.from(root.querySelectorAll('table')).forEach((tbl, idx) => {
        if (!tbl.querySelector('th')) {
          issues.push({
            id: `acc-tbl-${idx}`,
            severity: 'warning',
            kind: 'table-header',
            elementIndex: idx,
            message: `Tabela #${idx + 1} sem células de cabeçalho (<th>)`,
            detail: 'Cabeçalhos estruturais ajudam leitores de tela a relacionar colunas.',
            fixHint: 'Promova a primeira linha para cabeçalho da tabela.',
          });
        }
      });

      const headings = Array.from(root.querySelectorAll('h1, h2, h3, h4, h5, h6'));
      let prevLevel = 0;
      headings.forEach((h, idx) => {
        const level = Number(h.tagName.slice(1));
        if (prevLevel > 0 && level > prevLevel + 1) {
          issues.push({
            id: `acc-hdg-${idx}`,
            severity: 'warning',
            kind: 'heading-order',
            elementIndex: idx,
            message: `Salto de hierarquia de título (H${prevLevel} → H${level})`,
            detail: `Trecho: "${(h.textContent || '').trim().slice(0, 45)}"`,
            fixHint: `Use H${prevLevel + 1} antes de H${level} para manter sequência lógica.`,
          });
        }
        prevLevel = level;
      });
    }
    return issues;
  }

  // Regex fallback for non-DOM environments (Node unit tests)
  const imgRegex = /<img\b([^>]*)>/gi;
  let m: RegExpExecArray | null;
  let imgIdx = 0;
  while ((m = imgRegex.exec(htmlContent)) !== null) {
    const attrs = m[1] || '';
    const altMatch = attrs.match(/\balt=["']([^"']*)["']/i);
    const srcMatch = attrs.match(/\bsrc=["']([^"']*)["']/i);
    checkImgTag(altMatch ? altMatch[1] : null, srcMatch ? srcMatch[1] : '', imgIdx++);
  }

  const linkRegex = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let linkIdx = 0;
  while ((m = linkRegex.exec(htmlContent)) !== null) {
    const attrs = m[1] || '';
    const hrefMatch = attrs.match(/\bhref=["']([^"']*)["']/i);
    checkAnchor(hrefMatch ? hrefMatch[1] : '', stripHtmlToPlainText(m[2] || ''), linkIdx++);
  }

  const tableRegex = /<table\b[^>]*>([\s\S]*?)<\/table>/gi;
  let tblIdx = 0;
  while ((m = tableRegex.exec(htmlContent)) !== null) {
    if (!/<th\b/i.test(m[1] || '')) {
      issues.push({
        id: `acc-tbl-${tblIdx}`,
        severity: 'warning',
        kind: 'table-header',
        elementIndex: tblIdx,
        message: `Tabela #${tblIdx + 1} sem células de cabeçalho (<th>)`,
        detail: 'Cabeçalhos estruturais ajudam leitores de tela a relacionar colunas.',
        fixHint: 'Promova a primeira linha para cabeçalho da tabela.',
      });
    }
    tblIdx += 1;
  }

  return issues;
}

// ---------- Tradução ----------

const OFFLINE_PHRASE_DICT: Record<string, Record<SpellLanguage, string>> = {
  ola: { 'pt-BR': 'olá', 'en-US': 'hello', 'es-ES': 'hola' },
  bomdia: { 'pt-BR': 'bom dia', 'en-US': 'good morning', 'es-ES': 'buenos días' },
  obrigado: { 'pt-BR': 'obrigado', 'en-US': 'thank you', 'es-ES': 'gracias' },
  atenciosamente: { 'pt-BR': 'atenciosamente', 'en-US': 'best regards', 'es-ES': 'atentamente' },
  pendente: { 'pt-BR': 'pendente', 'en-US': 'pending', 'es-ES': 'pendiente' },
  concluido: { 'pt-BR': 'concluído', 'en-US': 'completed', 'es-ES': 'completado' },
  aprovacao: { 'pt-BR': 'aprovação', 'en-US': 'approval', 'es-ES': 'aprobación' },
  chamado: { 'pt-BR': 'chamado', 'en-US': 'ticket', 'es-ES': 'ticket' },
  usuario: { 'pt-BR': 'usuário', 'en-US': 'user', 'es-ES': 'usuario' },
  erro: { 'pt-BR': 'erro', 'en-US': 'error', 'es-ES': 'error' },
  sistema: { 'pt-BR': 'sistema', 'en-US': 'system', 'es-ES': 'sistema' },
  acesso: { 'pt-BR': 'acesso', 'en-US': 'access', 'es-ES': 'acceso' },
};

export async function translateTextWithFallback(
  text: string,
  sourceLang: SpellLanguage,
  targetLang: SpellLanguage
): Promise<{ translated: string; source: 'online' | 'offline' | 'same' }> {
  const clean = text.trim();
  if (!clean) return { translated: '', source: 'offline' };
  if (sourceLang === targetLang) return { translated: clean, source: 'same' };

  const toPairCode = (lang: SpellLanguage) =>
    lang === 'pt-BR' ? 'pt' : lang === 'en-US' ? 'en' : 'es';

  if (typeof fetch === 'function') {
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 5000);
      const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
        clean.slice(0, 500)
      )}&langpair=${toPairCode(sourceLang)}|${toPairCode(targetLang)}`;
      const resp = await fetch(url, { signal: controller.signal });
      window.clearTimeout(timer);
      if (resp.ok) {
        const json = (await resp.json()) as {
          responseData?: { translatedText?: string };
        };
        const out = json.responseData?.translatedText?.trim();
        if (out) return { translated: out, source: 'online' };
      }
    } catch {
      // Fallback to offline glossary
    }
  }

  // Offline word-by-word best-effort glossary
  const mapped = clean.replace(/\b([A-Za-zÀ-ÿ]+)\b/g, (word) => {
    const key = stripAccents(word).replace(/\s+/g, '');
    const entry = OFFLINE_PHRASE_DICT[key];
    return entry ? preserveCase(word, entry[targetLang]) : word;
  });
  return { translated: mapped, source: 'offline' };
}

// ---------- Exibir: Linhas da Régua, Cores & Zoom ----------

export interface RuleLineColorOption {
  id: string;
  label: string;
  lightStroke: string;
  darkStroke: string;
  swatch: string | null;
}

export const RULE_LINE_COLORS: RuleLineColorOption[] = [
  { id: 'none', label: '<nenhuma>', lightStroke: 'transparent', darkStroke: 'transparent', swatch: null },
  { id: 'azul_claro', label: 'Azul Claro', lightStroke: '#CFE5FA', darkStroke: 'rgba(96, 165, 250, 0.22)', swatch: '#7AB8F5' },
  { id: 'azul', label: 'Azul', lightStroke: '#9CC7F2', darkStroke: 'rgba(59, 130, 246, 0.28)', swatch: '#2B7DE9' },
  { id: 'amarelo', label: 'Amarelo', lightStroke: '#EFE094', darkStroke: 'rgba(250, 204, 21, 0.22)', swatch: '#E6C229' },
  { id: 'verde', label: 'Verde', lightStroke: '#B7E1C6', darkStroke: 'rgba(52, 211, 153, 0.22)', swatch: '#2BA866' },
  { id: 'vermelho', label: 'Vermelho', lightStroke: '#F5B8B8', darkStroke: 'rgba(248, 113, 113, 0.24)', swatch: '#E04B4B' },
  { id: 'roxo', label: 'Roxo', lightStroke: '#D8BFF2', darkStroke: 'rgba(192, 132, 252, 0.24)', swatch: '#9353D3' },
  { id: 'ciano', label: 'Ciano', lightStroke: '#B4E8EF', darkStroke: 'rgba(34, 211, 238, 0.22)', swatch: '#00A9C2' },
  { id: 'laranja', label: 'Laranja', lightStroke: '#F7CEAD', darkStroke: 'rgba(251, 146, 60, 0.24)', swatch: '#EA7224' },
  { id: 'magenta', label: 'Magenta', lightStroke: '#EFC2EB', darkStroke: 'rgba(232, 121, 249, 0.22)', swatch: '#C445B8' },
  { id: 'nevoa_azul', label: 'Névoa Azul', lightStroke: '#C9D9EE', darkStroke: 'rgba(125, 211, 252, 0.2)', swatch: '#6B9BD2' },
  { id: 'nevoa_lilas', label: 'Névoa Lilás', lightStroke: '#DCD6EE', darkStroke: 'rgba(167, 139, 250, 0.2)', swatch: '#8E82C4' },
  { id: 'marrom_claro', label: 'Marrom-claro', lightStroke: '#E3D3BF', darkStroke: 'rgba(214, 180, 140, 0.22)', swatch: '#B38E63' },
  { id: 'limao', label: 'Limão', lightStroke: '#D7E7A9', darkStroke: 'rgba(163, 230, 53, 0.2)', swatch: '#8BB826' },
  { id: 'maca', label: 'Maçã', lightStroke: '#BDE6C5', darkStroke: 'rgba(74, 222, 128, 0.2)', swatch: '#29B85A' },
  { id: 'azul_petroleo', label: 'Azul-petróleo', lightStroke: '#B2DFDB', darkStroke: 'rgba(45, 212, 191, 0.22)', swatch: '#008B82' },
  { id: 'giz_vermelho', label: 'Giz Vermelho', lightStroke: '#E9C5C7', darkStroke: 'rgba(251, 113, 133, 0.22)', swatch: '#B6464D' },
  { id: 'prata', label: 'Prata', lightStroke: '#D7DCE2', darkStroke: 'rgba(148, 163, 184, 0.22)', swatch: '#94A3B8' },
];

export interface PageColorOption {
  id: string;
  label: string;
  lightBg: string;
  darkBg: string;
  swatch: string;
}

export const PAGE_COLOR_OPTIONS: PageColorOption[] = [
  { id: 'none', label: 'Sem Cor (Padrão)', lightBg: '#FFFFFF', darkBg: '#111927', swatch: 'transparent' },
  { id: 'azul_gelo', label: 'Azul Gelo', lightBg: '#F0F6FF', darkBg: '#111D30', swatch: '#DCEBFF' },
  { id: 'menta', label: 'Verde Menta', lightBg: '#F0FAF4', darkBg: '#10211B', swatch: '#D6F3E1' },
  { id: 'areia', label: 'Amarelo Papiro', lightBg: '#FFFBEB', darkBg: '#1E1B12', swatch: '#FEF0C3' },
  { id: 'rosa', label: 'Rosa Suave', lightBg: '#FFF3F5', darkBg: '#23151B', swatch: '#FADCE3' },
  { id: 'lavanda', label: 'Lavanda', lightBg: '#F6F3FF', darkBg: '#1A172B', swatch: '#E7DEFF' },
  { id: 'ciano_suave', label: 'Ciano Suave', lightBg: '#EFFBFC', darkBg: '#0F2026', swatch: '#D2F1F5' },
  { id: 'pessego', label: 'Pêssego Editorial', lightBg: '#FFF6EF', darkBg: '#221914', swatch: '#FCE1CE' },
  { id: 'cinza_papel', label: 'Cinza Papel', lightBg: '#F5F7FA', darkBg: '#151B26', swatch: '#E4E8EE' },
];

export function getPageSurfaceColor(pageColorId: string | undefined, isDark: boolean): string | undefined {
  if (!pageColorId || pageColorId === 'none') return undefined;
  const opt = PAGE_COLOR_OPTIONS.find((c) => c.id === pageColorId);
  if (!opt) return undefined;
  return isDark ? opt.darkBg : opt.lightBg;
}

const RULED_SPACING_MAP: Partial<Record<RuleLinesStyle, number>> = {
  ruled_narrow: 22,
  ruled_standard: 28,
  ruled_wide: 36,
  ruled_college: 44,
};

const GRID_SPACING_MAP: Partial<Record<RuleLinesStyle, number>> = {
  grid_sm: 16,
  grid_md: 24,
  grid_lg: 32,
  grid_xl: 44,
};

export function isRuledMarginLineActive(
  ruleLines: RuleLinesStyle | undefined,
  ruleLineColorId: string | undefined
): boolean {
  if (!ruleLines || ruleLines === 'none' || ruleLineColorId === 'none') {
    return false;
  }
  return Boolean(RULED_SPACING_MAP[ruleLines]);
}

export function getRuleLinesMarginBackgroundStyle(
  ruleLines: RuleLinesStyle | undefined,
  ruleLineColorId: string | undefined,
  isDark: boolean
): CSSProperties {
  if (!isRuledMarginLineActive(ruleLines, ruleLineColorId)) {
    return {};
  }
  const marginStroke = isDark ? 'rgba(244, 63, 94, 0.35)' : 'rgba(225, 29, 72, 0.28)';
  return {
    backgroundImage: `linear-gradient(90deg, transparent 42px, ${marginStroke} 42px, ${marginStroke} 43px, transparent 43px)`,
    backgroundSize: '100% 100%',
    backgroundPosition: '0 0',
  };
}

export function getRuleLinesBodyBackgroundStyle(
  ruleLines: RuleLinesStyle | undefined,
  ruleLineColorId: string | undefined,
  isDark: boolean
): CSSProperties {
  if (!ruleLines || ruleLines === 'none' || ruleLineColorId === 'none') {
    return {};
  }

  const colorOpt =
    RULE_LINE_COLORS.find((c) => c.id === (ruleLineColorId || 'azul_claro')) ||
    RULE_LINE_COLORS[1];
  const stroke = isDark ? colorOpt.darkStroke : colorOpt.lightStroke;

  const ruledStep = RULED_SPACING_MAP[ruleLines];
  if (ruledStep) {
    return {
      backgroundImage: `repeating-linear-gradient(to bottom, ${stroke} 0, ${stroke} 1px, transparent 1px, transparent ${ruledStep}px)`,
      backgroundSize: `100% ${ruledStep}px`,
      backgroundPosition: '0 0',
    };
  }

  const gridStep = GRID_SPACING_MAP[ruleLines];
  if (gridStep) {
    return {
      backgroundImage: `linear-gradient(to right, ${stroke} 1px, transparent 1px), linear-gradient(to bottom, ${stroke} 1px, transparent 1px)`,
      backgroundSize: `${gridStep}px ${gridStep}px`,
      backgroundPosition: '0 0',
    };
  }

  return {};
}

export function getRuleLinesBackgroundStyle(
  ruleLines: RuleLinesStyle | undefined,
  ruleLineColorId: string | undefined,
  isDark: boolean
): CSSProperties {
  if (!ruleLines || ruleLines === 'none' || ruleLineColorId === 'none') {
    return {};
  }

  const colorOpt =
    RULE_LINE_COLORS.find((c) => c.id === (ruleLineColorId || 'azul_claro')) ||
    RULE_LINE_COLORS[1];
  const stroke = isDark ? colorOpt.darkStroke : colorOpt.lightStroke;
  const marginStroke = isDark ? 'rgba(244, 63, 94, 0.35)' : 'rgba(225, 29, 72, 0.28)';

  const ruledStep = RULED_SPACING_MAP[ruleLines];
  if (ruledStep) {
    return {
      backgroundImage: `linear-gradient(90deg, transparent 42px, ${marginStroke} 42px, ${marginStroke} 43px, transparent 43px), repeating-linear-gradient(to bottom, transparent 0, transparent ${ruledStep - 1}px, ${stroke} ${ruledStep - 1}px, ${stroke} ${ruledStep}px)`,
      backgroundSize: `100% 100%, 100% ${ruledStep}px`,
      backgroundPosition: '0 0, 0 12px',
    };
  }

  const gridStep = GRID_SPACING_MAP[ruleLines];
  if (gridStep) {
    return {
      backgroundImage: `linear-gradient(to right, ${stroke} 1px, transparent 1px), linear-gradient(to bottom, ${stroke} 1px, transparent 1px)`,
      backgroundSize: `${gridStep}px ${gridStep}px`,
      backgroundPosition: '0 0',
    };
  }

  return {};
}

export const ZOOM_PRESETS = [50, 75, 100, 125, 150, 200] as const;

export const PAPER_SIZE_OPTIONS: Array<{
  id: PaperSizeOption;
  label: string;
  description: string;
  maxWidthPx?: number;
}> = [
  {
    id: 'auto',
    label: 'Automático (Tela Contínua)',
    description: 'Preenche toda a largura disponível sem restrição de folha.',
  },
  {
    id: 'a4',
    label: 'A4 (210 × 297 mm)',
    description: 'Largura editorial padrão A4 centralizada para impressão.',
    maxWidthPx: 794,
  },
  {
    id: 'letter',
    label: 'Carta / Letter (216 × 279 mm)',
    description: 'Formato norte-americano padrão centralizado.',
    maxWidthPx: 816,
  },
];
