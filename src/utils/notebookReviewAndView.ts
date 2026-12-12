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

export interface SpellIssue {
  id: string;
  word: string;
  suggestion: string;
  reason: string;
  context: string;
  kind: 'spelling' | 'repeated' | 'spacing';
}

const PT_TYPOS: Record<string, { suggestion: string; reason: string }> = {
  nao: { suggestion: 'não', reason: 'Acentuação (til)' },
  voce: { suggestion: 'você', reason: 'Acentuação circunflexa' },
  voces: { suggestion: 'vocês', reason: 'Acentuação circunflexa' },
  tambem: { suggestion: 'também', reason: 'Acentuação aguda' },
  entao: { suggestion: 'então', reason: 'Acentuação (til)' },
  ja: { suggestion: 'já', reason: 'Acentuação aguda' },
  ate: { suggestion: 'até', reason: 'Acentuação aguda' },
  eh: { suggestion: 'é', reason: 'Forma verbal acentuada' },
  vc: { suggestion: 'você', reason: 'Abreviação informal' },
  pq: { suggestion: 'porque', reason: 'Abreviação informal' },
  obg: { suggestion: 'obrigado', reason: 'Abreviação informal' },
  qdo: { suggestion: 'quando', reason: 'Abreviação informal' },
  mto: { suggestion: 'muito', reason: 'Abreviação informal' },
  informacao: { suggestion: 'informação', reason: 'Cedilha e til' },
  informacoes: { suggestion: 'informações', reason: 'Cedilha e til' },
  configuracao: { suggestion: 'configuração', reason: 'Cedilha e til' },
  configuracoes: { suggestion: 'configurações', reason: 'Cedilha e til' },
  implementacao: { suggestion: 'implementação', reason: 'Cedilha e til' },
  producao: { suggestion: 'produção', reason: 'Cedilha e til' },
  homologacao: { suggestion: 'homologação', reason: 'Cedilha e til' },
  autorizacao: { suggestion: 'autorização', reason: 'Cedilha e til' },
  documentacao: { suggestion: 'documentação', reason: 'Cedilha e til' },
  observacao: { suggestion: 'observação', reason: 'Cedilha e til' },
  solicitacao: { suggestion: 'solicitação', reason: 'Cedilha e til' },
  manutencao: { suggestion: 'manutenção', reason: 'Cedilha e til' },
  verificacao: { suggestion: 'verificação', reason: 'Cedilha e til' },
  revisao: { suggestion: 'revisão', reason: 'Acentuação (til)' },
  secao: { suggestion: 'seção', reason: 'Cedilha e til' },
  disponivel: { suggestion: 'disponível', reason: 'Acentuação aguda' },
  possiveis: { suggestion: 'possíveis', reason: 'Acentuação aguda' },
  necessario: { suggestion: 'necessário', reason: 'Acentuação aguda' },
  usuario: { suggestion: 'usuário', reason: 'Acentuação aguda' },
  usuarios: { suggestion: 'usuários', reason: 'Acentuação aguda' },
  relatorio: { suggestion: 'relatório', reason: 'Acentuação aguda' },
  numero: { suggestion: 'número', reason: 'Acentuação proparoxítona' },
  codigo: { suggestion: 'código', reason: 'Acentuação proparoxítona' },
  modulo: { suggestion: 'módulo', reason: 'Acentuação proparoxítona' },
  analise: { suggestion: 'análise', reason: 'Acentuação proparoxítona' },
  historico: { suggestion: 'histórico', reason: 'Acentuação proparoxítona' },
  pagina: { suggestion: 'página', reason: 'Acentuação proparoxítona' },
  titulo: { suggestion: 'título', reason: 'Acentuação proparoxítona' },
  valido: { suggestion: 'válido', reason: 'Acentuação proparoxítona' },
  publico: { suggestion: 'público', reason: 'Acentuação proparoxítona' },
  atencao: { suggestion: 'atenção', reason: 'Cedilha e til' },
  excecao: { suggestion: 'exceção', reason: 'Cedilha e til' },
  excessao: { suggestion: 'exceção', reason: 'Grafia correta com ç' },
  analizar: { suggestion: 'analisar', reason: 'Grafia correta com s' },
  pesquiza: { suggestion: 'pesquisa', reason: 'Grafia correta com s' },
  beneficio: { suggestion: 'benefício', reason: 'Acentuação aguda' },
  horario: { suggestion: 'horário', reason: 'Acentuação aguda' },
  calendario: { suggestion: 'calendário', reason: 'Acentuação aguda' },
};

const EN_TYPOS: Record<string, { suggestion: string; reason: string }> = {
  teh: { suggestion: 'the', reason: 'Common transposition typo' },
  recieve: { suggestion: 'receive', reason: 'Spelling ("i" before "e" except after "c")' },
  seperate: { suggestion: 'separate', reason: 'Spelling correction' },
  occured: { suggestion: 'occurred', reason: 'Double consonant required' },
  definately: { suggestion: 'definitely', reason: 'Spelling correction' },
  accomodate: { suggestion: 'accommodate', reason: 'Double consonant required' },
  untill: { suggestion: 'until', reason: 'Single "l" at end' },
  thier: { suggestion: 'their', reason: 'Spelling correction' },
  wich: { suggestion: 'which', reason: 'Missing "h"' },
  becuase: { suggestion: 'because', reason: 'Letter transposition' },
};

const ES_TYPOS: Record<string, { suggestion: string; reason: string }> = {
  tambien: { suggestion: 'también', reason: 'Acentuación aguda' },
  informacion: { suggestion: 'información', reason: 'Acentuación aguda' },
  configuracion: { suggestion: 'configuración', reason: 'Acentuación aguda' },
  pagina: { suggestion: 'página', reason: 'Esdrújula' },
  numero: { suggestion: 'número', reason: 'Esdrújula' },
  codigo: { suggestion: 'código', reason: 'Esdrújula' },
  revision: { suggestion: 'revisión', reason: 'Acentuación aguda' },
  historial: { suggestion: 'historial', reason: 'Correcto' },
  mas: { suggestion: 'más', reason: 'Adverbio de cantidad' },
};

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

  // 1. Dictionary & typo matches
  const wordRegex = /\b([A-Za-zÀ-ÿ]{2,})\b/g;
  let match: RegExpExecArray | null;
  while ((match = wordRegex.exec(text)) !== null) {
    const rawWord = match[1];
    const lower = rawWord.toLowerCase();
    if (dictSet.has(lower)) continue;
    const hit = typoMap[lower];
    if (hit && hit.suggestion !== lower) {
      issues.push({
        id: `sp-${match.index}-${lower}`,
        word: rawWord,
        suggestion: preserveCase(rawWord, hit.suggestion),
        reason: hit.reason,
        context: extractContext(match.index, rawWord.length),
        kind: 'spelling',
      });
    }
  }

  // 2. Repeated consecutive words
  const repeatRegex = /\b([A-Za-zÀ-ÿ]{2,})\s+\1\b/gi;
  while ((match = repeatRegex.exec(text)) !== null) {
    const full = match[0];
    const single = match[1];
    issues.push({
      id: `rep-${match.index}`,
      word: full,
      suggestion: single,
      reason: 'Palavra repetida em sequência',
      context: extractContext(match.index, full.length),
      kind: 'repeated',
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
      reason: 'Espaço extra antes de pontuação',
      context: extractContext(match.index, full.length),
      kind: 'spacing',
    });
  }

  return issues.slice(0, 60);
}

// ---------- Dicionário de Sinônimos ----------

const PT_SYNONYMS: Record<string, string[]> = {
  analisar: ['examinar', 'avaliar', 'investigar', 'verificar', 'inspecionar', 'estudar'],
  verificar: ['conferir', 'checar', 'validar', 'examinar', 'confirmar', 'auditar'],
  corrigir: ['retificar', 'ajustar', 'reparar', 'emendar', 'solucionar', 'sanar'],
  erro: ['falha', 'equívoco', 'inconsistência', 'desvio', 'defeito', 'anomalia'],
  problema: ['questão', 'incidente', 'obstáculo', 'contratempo', 'dificuldade', 'impasse'],
  solucao: ['resolução', 'resposta', 'saída', 'alternativa', 'remédio', 'desfecho'],
  implementar: ['executar', 'aplicar', 'implantar', 'instalar', 'efetivar', 'desenvolver'],
  melhorar: ['aprimorar', 'otimizar', 'aperfeiçoar', 'elevar', 'refinar', 'progredir'],
  importante: ['relevante', 'essencial', 'fundamental', 'crucial', 'prioritário', 'significativo'],
  urgente: ['imediato', 'prioritário', 'inadiável', 'premente', 'crítico', 'emergencial'],
  pendente: ['aguardando', 'em aberto', 'inconcluso', 'suspenso', 'restante'],
  concluido: ['finalizado', 'encerrado', 'terminado', 'completo', 'realizado', 'efetuado'],
  documentar: ['registrar', 'anotar', 'protocolar', 'relatar', 'formalizar', 'catalogar'],
  revisar: ['reler', 'conferir', 'examinar', 'atualizar', 'auditar', 'corrigir'],
  validar: ['confirmar', 'homologar', 'aprovar', 'ratificar', 'comprovar', 'atestar'],
  criar: ['elaborar', 'desenvolver', 'construir', 'gerar', 'produzir', 'originar'],
  remover: ['excluir', 'eliminar', 'retirar', 'suprimir', 'apagar', 'descartar'],
  atualizar: ['renovar', 'modernizar', 'revisar', 'sincronizar', 'adequar', 'alterar'],
  acesso: ['permissão', 'autorização', 'entrada', 'ingresso', 'privilégio', 'credencial'],
  sistema: ['plataforma', 'ambiente', 'aplicação', 'estrutura', 'software', 'ferramenta'],
  relatorio: ['laudo', 'parecer', 'boletim', 'informe', 'sumário', 'registro'],
  rapido: ['ágil', 'célere', 'veloz', 'pronto', 'imediato', 'expedito'],
  seguro: ['protegido', 'confiável', 'estável', 'resguardado', 'blindado', 'íntegro'],
  alterar: ['modificar', 'mudar', 'ajustar', 'transformar', 'editar', 'trocar'],
  enviar: ['remeter', 'encaminhar', 'transmitir', 'despachar', 'submeter', 'mandar'],
  aprovar: ['autorizar', 'consentir', 'deferir', 'validar', 'homologar', 'aceitar'],
  configurar: ['parametrizar', 'ajustar', 'preparar', 'estruturar', 'definir', 'organizar'],
  bom: ['ótimo', 'satisfatório', 'adequado', 'positivo', 'excelente', 'eficaz'],
  grande: ['amplo', 'extenso', 'vasto', 'expressivo', 'elevado', 'considerável'],
  pequeno: ['reduzido', 'compacto', 'breve', 'limitado', 'modesto', 'mínimo'],
  novo: ['recente', 'atual', 'inédito', 'moderno', 'inaugural', 'adicional'],
  claro: ['nítido', 'evidente', 'transparente', 'explícito', 'compreensível', 'objetivo'],
  dificil: ['complexo', 'árduo', 'desafiador', 'complicado', 'trabalhoso', 'intricado'],
  facil: ['simples', 'prático', 'acessível', 'descomplicado', 'intuitivo', 'direto'],
  nota: ['anotação', 'observação', 'apontamento', 'registro', 'lembrete', 'comentário'],
  texto: ['conteúdo', 'redação', 'trecho', 'passagem', 'escrito', 'documento'],
  pagina: ['folha', 'seção', 'ficha', 'registro', 'documento'],
  usuario: ['colaborador', 'solicitante', 'operador', 'cliente', 'integrante'],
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

  const ruledSpacingMap: Partial<Record<RuleLinesStyle, number>> = {
    ruled_narrow: 22,
    ruled_standard: 28,
    ruled_wide: 36,
    ruled_college: 44,
  };
  const gridSpacingMap: Partial<Record<RuleLinesStyle, number>> = {
    grid_sm: 16,
    grid_md: 24,
    grid_lg: 32,
    grid_xl: 44,
  };

  const ruledStep = ruledSpacingMap[ruleLines];
  if (ruledStep) {
    return {
      backgroundImage: `linear-gradient(90deg, transparent 42px, ${marginStroke} 42px, ${marginStroke} 43px, transparent 43px), repeating-linear-gradient(to bottom, transparent 0, transparent ${ruledStep - 1}px, ${stroke} ${ruledStep - 1}px, ${stroke} ${ruledStep}px)`,
      backgroundSize: `100% 100%, 100% ${ruledStep}px`,
      backgroundPosition: '0 0, 0 12px',
    };
  }

  const gridStep = gridSpacingMap[ruleLines];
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
