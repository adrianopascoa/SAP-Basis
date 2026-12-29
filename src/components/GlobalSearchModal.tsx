import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  Copy,
  ExternalLink,
  FileSearch,
  FileText,
  Globe,
  History,
  Layers,
  Link2,
  NotebookPen,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  AppRoute,
  CustomGeneralLogTemplate,
  GeneralLogId,
  ImportantLinkItem,
  LogHistoryEntry,
} from '../types/sapLogs';
import type { MonitoringTestId } from '../types/monitoramentoGrc';
import { GENERAL_LOG_TEMPLATES } from '../utils/generalLogs';
import { DEFAULT_IMPORTANT_LINKS } from '../utils/importantLinks';
import { MONITORING_TESTS } from '../utils/monitoramentoGrcCatalog';
import { loadNotebookWorkspaceForUser } from '../utils/notebookStorage';
import { sanitizeHttpUrl } from '../utils/storageValidation';
import {
  buildContentMatchSnippet,
  extractNotebookPageBodyText,
  normalizeSearchText,
} from '../utils/globalSearchHelpers';
import type { ReminderNavigationRequest } from './notebook/GlobalReminderWatcher';

interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  userKey: string;
  customGeneralTemplates: CustomGeneralLogTemplate[];
  customImportantLinks: ImportantLinkItem[];
  history: LogHistoryEntry[];
  onNavigateRoute: (route: AppRoute) => void;
  onSelectGeneralLog: (id: GeneralLogId) => void;
  onSelectMonitoringTest: (testId: MonitoringTestId) => void;
  onNavigateNotebookPage: (request: ReminderNavigationRequest) => void;
  onCopyHistoryEntry: (entry: LogHistoryEntry) => void;
}

interface NotebookPageSearchItem {
  notebookId: string;
  notebookTitle: string;
  tabId: string;
  tabName: string;
  pageId: string;
  pageTitle: string;
  bodyText: string;
}

type SearchResultItem =
  | {
      id: string;
      group: 'Módulos';
      title: string;
      subtitle: string;
      kind: 'route';
      route: AppRoute;
      keywords: string;
    }
  | {
      id: string;
      group: 'Monitoramento GRC';
      title: string;
      subtitle: string;
      kind: 'monitoring-test';
      testId: MonitoringTestId;
      keywords: string;
    }
  | {
      id: string;
      group: 'Logs Gerais';
      title: string;
      subtitle: string;
      kind: 'general-log';
      templateId: GeneralLogId;
      keywords: string;
    }
  | {
      id: string;
      group: 'BasisNote';
      title: string;
      subtitle: string;
      kind: 'notebook-page';
      notebookId: string;
      tabId: string;
      pageId: string;
      bodyText: string;
      keywords: string;
    }
  | {
      id: string;
      group: 'Links Importantes';
      title: string;
      subtitle: string;
      kind: 'link';
      url: string;
      keywords: string;
    }
  | {
      id: string;
      group: 'Histórico Recente';
      title: string;
      subtitle: string;
      kind: 'history';
      entry: LogHistoryEntry;
      keywords: string;
    };

type IndexedSearchItem = SearchResultItem & { normalizedHaystack: string };

const notebookSearchIndexCache = new Map<
  string,
  { updatedAt: string; pages: NotebookPageSearchItem[] }
>();

function withNormalizedIndex(item: SearchResultItem): IndexedSearchItem {
  return {
    ...item,
    normalizedHaystack: normalizeSearchText(`${item.title} ${item.subtitle} ${item.keywords}`),
  };
}

const ROUTE_ITEMS: SearchResultItem[] = [
  {
    id: 'route-hub',
    group: 'Módulos',
    title: 'BasisNote',
    subtitle: 'Cadernos, anotações, checklists e lembretes',
    kind: 'route',
    route: 'hub',
    keywords: 'basisnote notas caderno bloco anotacoes lembrete hub',
  },
  {
    id: 'route-arm',
    group: 'Módulos',
    title: 'ARM — Solicitação de Acesso GRC',
    subtitle: 'Criação, troca, delegação, prorrogação, atribuição e SNC',
    kind: 'route',
    route: 'arm-grc',
    keywords: 'arm grc acesso criacao usuario perfil snc delegacao prorrogacao',
  },
  {
    id: 'route-brm',
    group: 'Módulos',
    title: 'BRM — Manutenção de Perfis',
    subtitle: 'Log técnico e e-mail de cobrança de testes',
    kind: 'route',
    route: 'brm-manutencao',
    keywords: 'brm manutencao perfil mestre derivado transacoes objetos cobranca',
  },
  {
    id: 'route-logs',
    group: 'Módulos',
    title: 'Logs Gerais',
    subtitle: 'Modelos prontos e personalizados de mensagens e logs',
    kind: 'route',
    route: 'logs-gerais',
    keywords: 'logs gerais modelos templates mensagem email servicenow',
  },
  {
    id: 'route-su53',
    group: 'Módulos',
    title: 'Extrator SU53',
    subtitle: 'Extrair e consolidar HTML, PDF e prints de autorização SAP',
    kind: 'route',
    route: 'extrator-su53',
    keywords: 'su53 extrator autorizacao objetos criticos ocr pdf html',
  },
  {
    id: 'route-monitoramento',
    group: 'Módulos',
    title: 'Monitoramento GRC',
    subtitle: 'Executar testes de auditoria em planilhas Excel (ZBO103, ZBO104, ZBO108, AGR_USERS, SAP_ALL)',
    kind: 'route',
    route: 'monitoramento-grc',
    keywords: 'monitoramento grc auditoria planilha excel zbo103 zbo104 zbo108 agr_users usr05 agr_define suim sap_all zgerente terceiros',
  },
  {
    id: 'route-links',
    group: 'Módulos',
    title: 'Links Importantes',
    subtitle: 'Atalhos corporativos e links personalizados',
    kind: 'route',
    route: 'links',
    keywords: 'links atalhos portais urls',
  },
  {
    id: 'route-history',
    group: 'Módulos',
    title: 'Histórico de Logs',
    subtitle: 'Consultar, copiar e exportar registros gerados',
    kind: 'route',
    route: 'historico',
    keywords: 'historico chamados registros backup exportar',
  },
];

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  isOpen,
  onClose,
  userKey,
  customGeneralTemplates,
  customImportantLinks,
  history,
  onNavigateRoute,
  onSelectGeneralLog,
  onSelectMonitoringTest,
  onNavigateNotebookPage,
  onCopyHistoryEntry,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [notebookPages, setNotebookPages] = useState<NotebookPageSearchItem[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setActiveIndex(0);
    window.setTimeout(() => inputRef.current?.focus(), 20);

    let cancelled = false;
    void loadNotebookWorkspaceForUser(userKey)
      .then((ws) => {
        if (cancelled) return;
        const cached = notebookSearchIndexCache.get(userKey);
        if (cached && cached.updatedAt === ws.updatedAt) {
          setNotebookPages(cached.pages);
          return;
        }
        const pages: NotebookPageSearchItem[] = [];
        for (const nb of ws.notebooks) {
          for (const tab of nb.tabs) {
            if (tab.passwordHash) continue;
            for (const page of tab.pages) {
              pages.push({
                notebookId: nb.id,
                notebookTitle: nb.title,
                tabId: tab.id,
                tabName: tab.name,
                pageId: page.id,
                pageTitle: page.title || 'Página sem título',
                bodyText: extractNotebookPageBodyText(page),
              });
            }
          }
        }
        notebookSearchIndexCache.set(userKey, { updatedAt: ws.updatedAt, pages });
        setNotebookPages(pages);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [isOpen, userKey]);

  const allItems = useMemo<IndexedSearchItem[]>(() => {
    const items: SearchResultItem[] = [...ROUTE_ITEMS];

    for (const test of MONITORING_TESTS) {
      const sheetSummary =
        test.requiredSheets.length > 0 ? `Abas: ${test.requiredSheets.join(' · ')}` : '';
      const subtitle = !test.configured
        ? 'Teste reservado (não configurado)'
        : sheetSummary
          ? `${sheetSummary} · ${test.description}`
          : test.description;

      items.push({
        id: `mon-${test.id}`,
        group: 'Monitoramento GRC',
        title: `${test.code} — ${test.title}`,
        subtitle,
        kind: 'monitoring-test',
        testId: test.id,
        keywords: [
          test.code,
          test.id,
          test.title,
          test.fullTitle,
          test.description,
          test.rulesSummary ?? '',
          ...test.requiredSheets,
          'monitoramento grc auditoria',
        ].join(' '),
      });
    }

    for (const tpl of GENERAL_LOG_TEMPLATES) {
      items.push({
        id: `tpl-${tpl.id}`,
        group: 'Logs Gerais',
        title: tpl.title,
        subtitle: tpl.description,
        kind: 'general-log',
        templateId: tpl.id,
        keywords: `${tpl.title} ${tpl.description}`,
      });
    }

    for (const custom of customGeneralTemplates) {
      items.push({
        id: `custom-tpl-${custom.id}`,
        group: 'Logs Gerais',
        title: custom.title,
        subtitle: custom.description || 'Modelo personalizado',
        kind: 'general-log',
        templateId: custom.id,
        keywords: `${custom.title} ${custom.description} personalizado`,
      });
    }

    for (const p of notebookPages) {
      items.push({
        id: `nb-${p.notebookId}-${p.tabId}-${p.pageId}`,
        group: 'BasisNote',
        title: p.pageTitle,
        subtitle: `${p.notebookTitle} / ${p.tabName}`,
        kind: 'notebook-page',
        notebookId: p.notebookId,
        tabId: p.tabId,
        pageId: p.pageId,
        bodyText: p.bodyText,
        keywords: `${p.pageTitle} ${p.tabName} ${p.notebookTitle} ${p.bodyText}`,
      });
    }

    for (const link of [...DEFAULT_IMPORTANT_LINKS, ...customImportantLinks]) {
      items.push({
        id: `link-${link.id}`,
        group: 'Links Importantes',
        title: link.label,
        subtitle: link.url,
        kind: 'link',
        url: link.url,
        keywords: `${link.label} ${link.url}`,
      });
    }

    for (const entry of history.slice(0, 40)) {
      items.push({
        id: `hist-${entry.id}`,
        group: 'Histórico Recente',
        title: `${entry.chamado && entry.chamado !== '-' ? `${entry.chamado} · ` : ''}${entry.actionLabel}`,
        subtitle: `${entry.moduleLabel}${entry.solicitante && entry.solicitante !== '-' ? ` · ${entry.solicitante}` : ''}`,
        kind: 'history',
        entry,
        keywords: `${entry.chamado} ${entry.solicitante} ${entry.actionLabel} ${entry.moduleLabel} ${entry.content.slice(0, 200)}`,
      });
    }

    return items.map(withNormalizedIndex);
  }, [customGeneralTemplates, notebookPages, customImportantLinks, history]);

  const filteredItems = useMemo(() => {
    const clean = normalizeSearchText(query.trim());
    if (!clean) {
      // Show quick access mix when empty: all modules + first 5 templates + first 4 recent history
      const modules = allItems.filter((i) => i.group === 'Módulos');
      const templates = allItems.filter((i) => i.group === 'Logs Gerais').slice(0, 5);
      const recent = allItems.filter((i) => i.group === 'Histórico Recente').slice(0, 4);
      return [...modules, ...recent, ...templates];
    }
    const tokens = clean.split(/\s+/).filter(Boolean);
    return allItems
      .filter((item) => tokens.every((tok) => item.normalizedHaystack.includes(tok)))
      .slice(0, 30);
  }, [allItems, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!isOpen) return;
    const activeEl = listRef.current?.querySelector<HTMLElement>(
      `[data-search-index="${activeIndex}"]`
    );
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, isOpen]);

  const executeItem = (item: SearchResultItem) => {
    if (item.kind === 'route') {
      onNavigateRoute(item.route);
      onClose();
      return;
    }
    if (item.kind === 'monitoring-test') {
      onSelectMonitoringTest(item.testId);
      onClose();
      return;
    }
    if (item.kind === 'general-log') {
      onSelectGeneralLog(item.templateId);
      onClose();
      return;
    }
    if (item.kind === 'notebook-page') {
      onNavigateNotebookPage({
        type: 'page',
        notebookId: item.notebookId,
        tabId: item.tabId,
        pageId: item.pageId,
      });
      onClose();
      return;
    }
    if (item.kind === 'history') {
      onCopyHistoryEntry(item.entry);
      onClose();
      return;
    }
    if (item.kind === 'link') {
      const safeUrl = sanitizeHttpUrl(item.url);
      if (safeUrl) {
        const anchor = document.createElement('a');
        anchor.href = safeUrl;
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
        anchor.click();
      }
      onClose();
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActiveIndex((prev) =>
          filteredItems.length > 0 ? (prev + 1) % filteredItems.length : 0
        );
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActiveIndex((prev) =>
          filteredItems.length > 0
            ? (prev - 1 + filteredItems.length) % filteredItems.length
            : 0
        );
      } else if (event.key === 'Enter') {
        const selected = filteredItems[activeIndex];
        if (selected) {
          event.preventDefault();
          executeItem(selected);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, filteredItems, activeIndex, onClose]);

  if (!isOpen) return null;

  const renderIcon = (item: SearchResultItem) => {
    if (item.kind === 'route') {
      if (item.route === 'hub') return <NotebookPen className="w-4 h-4 text-[#0F62FE]" />;
      if (item.route === 'arm-grc') return <Layers className="w-4 h-4 text-[#0F62FE]" />;
      if (item.route === 'brm-manutencao') return <Briefcase className="w-4 h-4 text-[#0F62FE]" />;
      if (item.route === 'logs-gerais') return <FileText className="w-4 h-4 text-[#0F62FE]" />;
      if (item.route === 'extrator-su53') return <FileSearch className="w-4 h-4 text-[#0F62FE]" />;
      if (item.route === 'monitoramento-grc') return <ShieldCheck className="w-4 h-4 text-[#0F62FE]" />;
      if (item.route === 'links') return <Link2 className="w-4 h-4 text-[#0F62FE]" />;
      return <History className="w-4 h-4 text-[#0F62FE]" />;
    }
    if (item.kind === 'monitoring-test') return <ShieldCheck className="w-4 h-4 text-[#0F62FE]" />;
    if (item.kind === 'general-log') return <FileText className="w-4 h-4 text-[#0F62FE]" />;
    if (item.kind === 'notebook-page') return <NotebookPen className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />;
    if (item.kind === 'link') return <Globe className="w-4 h-4 text-sky-600 dark:text-sky-400" />;
    return <History className="w-4 h-4 text-amber-600 dark:text-amber-400" />;
  };

  let lastGroup = '';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Busca rápida global"
      onClick={onClose}
      className="modal-backdrop-enter fixed inset-0 z-[80] bg-slate-950/60 flex items-start justify-center pt-[9vh] p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="modal-panel-enter w-full max-w-2xl rounded-xl bg-[#FFFFFF] dark:bg-[#161F30] border border-[#94A3B8] dark:border-[#334155] ring-1 ring-slate-900/10 dark:ring-white/10 shadow-surface-modal overflow-hidden"
      >
        {/* Search Input */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#E0E4EC] dark:border-[#233046] bg-[#F8FAFC] dark:bg-[#111927]">
          <Search className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            autoComplete="off"
            aria-autocomplete="none"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar modelos, testes GRC, páginas do BasisNote, links ou chamados..."
            aria-label="Buscar em todo o sistema"
            className="flex-1 bg-transparent text-sm text-[#1E293B] dark:text-[#F1F5F9] placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Limpar busca"
              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar busca rápida"
            className="px-1.5 py-0.5 text-[11px] font-mono text-slate-500 dark:text-slate-400 border border-[#CBD5E1] dark:border-[#334155] rounded hover:bg-slate-100 dark:hover:bg-[#1E2E4A]"
          >
            Esc
          </button>
        </div>

        {/* Results */}
        <div ref={listRef} className="max-h-[58vh] overflow-y-auto py-2">
          {filteredItems.length === 0 ? (
            <div className="px-6 py-10 text-center space-y-1">
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                Nenhum resultado encontrado para "{query}".
              </p>
              <p className="text-xs text-slate-400 dark:text-slate-500">
                Tente buscar por SU53, SAP_ALL, ZGERENTE, um chamado, título ou conteúdo de uma nota.
              </p>
            </div>
          ) : (
            filteredItems.map((item, idx) => {
              const showGroupHeader = item.group !== lastGroup;
              lastGroup = item.group;
              const isSelected = idx === activeIndex;
              const contentSnippet =
                item.kind === 'notebook-page' && query.trim()
                  ? buildContentMatchSnippet(item.bodyText, query)
                  : null;

              return (
                <React.Fragment key={item.id}>
                  {showGroupHeader && (
                    <div className="px-4 pt-2.5 pb-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {item.group}
                    </div>
                  )}
                  <button
                    type="button"
                    data-search-index={idx}
                    data-list-row-btn="true"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => executeItem(item)}
                    className={`w-full text-left px-4 py-2.5 flex items-center justify-between gap-3 transition-colors cursor-pointer !opacity-100 ${
                      isSelected
                        ? 'bg-[#EFF5FF] dark:bg-[#1E2E4A] text-[#003865] dark:text-[#F8FAFC]'
                        : 'text-[#1E293B] dark:text-[#E2E8F0] hover:bg-slate-50 dark:hover:bg-[#1E2E4A]/60'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-7 h-7 rounded-md bg-slate-100 dark:bg-[#111927] border border-[#E0E4EC] dark:border-[#233046] flex items-center justify-center shrink-0">
                        {renderIcon(item)}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-semibold truncate">{item.title}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {item.subtitle}
                        </p>
                        {contentSnippet && (
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate mt-0.5 italic">
                            “{contentSnippet}”
                          </p>
                        )}
                      </div>
                    </div>

                    <span className="text-[11px] text-slate-400 dark:text-slate-500 inline-flex items-center gap-1 shrink-0">
                      {item.kind === 'link' ? (
                        <>
                          <span>Abrir</span>
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </>
                      ) : item.kind === 'history' ? (
                        <>
                          <span>Copiar</span>
                          <Copy className="w-3 h-3" aria-hidden="true" />
                        </>
                      ) : (
                        <span>Ir</span>
                      )}
                    </span>
                  </button>
                </React.Fragment>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 bg-[#F8FAFC] dark:bg-[#111927] border-t border-[#E0E4EC] dark:border-[#233046] flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
          <span>↑↓ navegar · Enter selecionar · Esc fechar</span>
          <span className="tabular-nums">{filteredItems.length} item(ns)</span>
        </div>
      </div>
    </div>
  );
};
