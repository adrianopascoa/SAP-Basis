import React from 'react';
import { useMenuViewportClamp } from './useMenuViewportClamp';
import {
  AlertCircle,
  BookOpen,
  Check,
  Film,
  Home,
  Lightbulb,
  Link2,
  Lock,
  MessageSquare,
  Music,
  PenTool,
  Phone,
  Send,
  Settings,
  Star,
  UserCheck,
  UserRound,
  X,
} from 'lucide-react';

export interface NotebookTagDefinition {
  id: string;
  label: string;
  shortcut?: string;
  shortcutDigit?: string;
  mode: 'task' | 'highlight' | 'badge';
  symbol: string;
  badgeBg: string;
  badgeFg: string;
  rowHighlightBg?: string;
  rowHighlightFg?: string;
  iconType:
    | 'todo'
    | 'star'
    | 'question'
    | 'highlight_yellow'
    | 'highlight_green'
    | 'highlighter'
    | 'contact'
    | 'address'
    | 'phone'
    | 'link_muted'
    | 'idea'
    | 'password'
    | 'critical'
    | 'project_a'
    | 'project_b'
    | 'movie'
    | 'book'
    | 'music'
    | 'source'
    | 'blog'
    | 'discuss_a'
    | 'discuss_b'
    | 'discuss_mgr'
    | 'email'
    | 'meeting'
    | 'callback'
    | 'prio_1'
    | 'prio_2'
    | 'client_req';
}

export const NOTEBOOK_TAGS: NotebookTagDefinition[] = [
  {
    id: 'tarefas_pendentes',
    label: 'Tarefas Pendentes',
    shortcut: 'Ctrl+1',
    shortcutDigit: '1',
    mode: 'task',
    symbol: '☑',
    badgeBg: '#F3E8FF',
    badgeFg: '#6B21A8',
    iconType: 'todo',
  },
  {
    id: 'importante',
    label: 'Importante',
    shortcut: 'Ctrl+2',
    shortcutDigit: '2',
    mode: 'badge',
    symbol: '★',
    badgeBg: '#FEF3C7',
    badgeFg: '#B45309',
    iconType: 'star',
  },
  {
    id: 'pergunta',
    label: 'Pergunta',
    shortcut: 'Ctrl+3',
    shortcutDigit: '3',
    mode: 'badge',
    symbol: '?',
    badgeBg: '#F3E8FF',
    badgeFg: '#7E22CE',
    iconType: 'question',
  },
  {
    id: 'lembrar_depois',
    label: 'Lembrar para depois',
    shortcut: 'Ctrl+4',
    shortcutDigit: '4',
    mode: 'highlight',
    symbol: '⚑',
    badgeBg: '#FEF08A',
    badgeFg: '#1E293B',
    rowHighlightBg: '#FFFF00',
    rowHighlightFg: '#111827',
    iconType: 'highlight_yellow',
  },
  {
    id: 'definicao',
    label: 'Definição',
    shortcut: 'Ctrl+5',
    shortcutDigit: '5',
    mode: 'highlight',
    symbol: '📘',
    badgeBg: '#86EFAC',
    badgeFg: '#14532D',
    rowHighlightBg: '#00FF00',
    rowHighlightFg: '#111827',
    iconType: 'highlight_green',
  },
  {
    id: 'realce',
    label: 'Realce',
    shortcut: 'Ctrl+6',
    shortcutDigit: '6',
    mode: 'highlight',
    symbol: '🖍',
    badgeBg: '#FECACA',
    badgeFg: '#991B1B',
    iconType: 'highlighter',
  },
  {
    id: 'contato',
    label: 'Contato',
    shortcut: 'Ctrl+7',
    shortcutDigit: '7',
    mode: 'badge',
    symbol: '👤',
    badgeBg: '#E2E8F0',
    badgeFg: '#1E293B',
    iconType: 'contact',
  },
  {
    id: 'endereco',
    label: 'Endereço',
    shortcut: 'Ctrl+8',
    shortcutDigit: '8',
    mode: 'badge',
    symbol: '🏠',
    badgeBg: '#E0F2FE',
    badgeFg: '#075985',
    iconType: 'address',
  },
  {
    id: 'telefone',
    label: 'Telefone',
    shortcut: 'Ctrl+9',
    shortcutDigit: '9',
    mode: 'badge',
    symbol: '📞',
    badgeBg: '#ECFDF5',
    badgeFg: '#065F46',
    iconType: 'phone',
  },
  {
    id: 'visitar_site',
    label: 'Visitar site',
    mode: 'badge',
    symbol: '🔗',
    badgeBg: '#E0F2FE',
    badgeFg: '#0369A1',
    iconType: 'link_muted',
  },
  {
    id: 'ideia',
    label: 'Ideia',
    mode: 'badge',
    symbol: '💡',
    badgeBg: '#FEF9C3',
    badgeFg: '#854D0E',
    iconType: 'idea',
  },
  {
    id: 'senha',
    label: 'Senha',
    mode: 'badge',
    symbol: '🔒',
    badgeBg: '#F1F5F9',
    badgeFg: '#334155',
    iconType: 'password',
  },
  {
    id: 'critico',
    label: 'Crítico',
    mode: 'badge',
    symbol: '!',
    badgeBg: '#FEE2E2',
    badgeFg: '#B91C1C',
    iconType: 'critical',
  },
  {
    id: 'projeto_a',
    label: 'Projeto A',
    mode: 'badge',
    symbol: '■',
    badgeBg: '#FEE2E2',
    badgeFg: '#C2410C',
    iconType: 'project_a',
  },
  {
    id: 'projeto_b',
    label: 'Projeto B',
    mode: 'badge',
    symbol: '■',
    badgeBg: '#FEF3C7',
    badgeFg: '#A16207',
    iconType: 'project_b',
  },
  {
    id: 'ver_filme',
    label: 'Ver filme',
    mode: 'badge',
    symbol: '🎞',
    badgeBg: '#F1F5F9',
    badgeFg: '#1E293B',
    iconType: 'movie',
  },
  {
    id: 'ler_livro',
    label: 'Ler livro',
    mode: 'badge',
    symbol: '📖',
    badgeBg: '#EFF6FF',
    badgeFg: '#1D4ED8',
    iconType: 'book',
  },
  {
    id: 'escutar_musica',
    label: 'Escutar música',
    mode: 'badge',
    symbol: '♪',
    badgeBg: '#E0F2FE',
    badgeFg: '#0284C7',
    iconType: 'music',
  },
  {
    id: 'fonte_artigo',
    label: 'Fonte para artigo',
    mode: 'badge',
    symbol: '🔗',
    badgeBg: '#F1F5F9',
    badgeFg: '#475569',
    iconType: 'source',
  },
  {
    id: 'lembrar_blog',
    label: 'Lembrar para o blog',
    mode: 'badge',
    symbol: '💬',
    badgeBg: '#F1F5F9',
    badgeFg: '#334155',
    iconType: 'blog',
  },
  {
    id: 'discutir_pessoa_a',
    label: 'Discutir com <Pessoa A>',
    mode: 'task',
    symbol: '👤',
    badgeBg: '#E0F2FE',
    badgeFg: '#0369A1',
    iconType: 'discuss_a',
  },
  {
    id: 'discutir_pessoa_b',
    label: 'Discutir com <Pessoa B>',
    mode: 'task',
    symbol: '👤',
    badgeBg: '#E0F2FE',
    badgeFg: '#0369A1',
    iconType: 'discuss_b',
  },
  {
    id: 'discutir_gerente',
    label: 'Discutir com o gerente',
    mode: 'task',
    symbol: '👔',
    badgeBg: '#FEF3C7',
    badgeFg: '#B45309',
    iconType: 'discuss_mgr',
  },
  {
    id: 'enviar_email',
    label: 'Enviar por email',
    mode: 'badge',
    symbol: '✉',
    badgeBg: '#EFF6FF',
    badgeFg: '#1D4ED8',
    iconType: 'email',
  },
  {
    id: 'agendar_reuniao',
    label: 'Agendar reunião',
    mode: 'task',
    symbol: '📅',
    badgeBg: '#E0F2FE',
    badgeFg: '#0369A1',
    iconType: 'meeting',
  },
  {
    id: 'retorno_chamada',
    label: 'Retorno de chamada',
    mode: 'task',
    symbol: '📲',
    badgeBg: '#E0F2FE',
    badgeFg: '#0369A1',
    iconType: 'callback',
  },
  {
    id: 'prioridade_1',
    label: 'Prioridade 1 de tarefas pendentes',
    mode: 'task',
    symbol: '1',
    badgeBg: '#FEE2E2',
    badgeFg: '#B91C1C',
    iconType: 'prio_1',
  },
  {
    id: 'prioridade_2',
    label: 'Prioridade 2 de tarefas pendentes',
    mode: 'task',
    symbol: '2',
    badgeBg: '#FEF3C7',
    badgeFg: '#B45309',
    iconType: 'prio_2',
  },
  {
    id: 'solicitacao_cliente',
    label: 'Solicitação do cliente',
    mode: 'task',
    symbol: '!',
    badgeBg: '#FEE2E2',
    badgeFg: '#B91C1C',
    iconType: 'client_req',
  },
];

export interface CustomNotebookTag {
  id: string;
  label: string;
  symbol: string;
  badgeBg: string;
  badgeFg: string;
  mode: 'badge' | 'task';
}

/**
 * Shared icon for "Rótulos" button in both the Ribbon and SelectionMiniToolbar
 * (matches the OneNote checkbox + amber star icon from the selected text toolbar screenshot).
 */
export const NoteTagButtonIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 20 20"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`shrink-0 ${className}`}
    aria-hidden="true"
  >
    <rect
      x="2.2"
      y="2.5"
      width="11"
      height="11"
      rx="1.5"
      stroke="currentColor"
      strokeWidth="1.5"
    />
    <path
      d="M4.8 8.1L6.9 10.1L10.6 5.9"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M14.2 8.2L15.4 11.1L18.5 11.4L16.1 13.4L16.9 16.5L14.2 14.8L11.5 16.5L12.3 13.4L9.9 11.4L13 11.1L14.2 8.2Z"
      fill="#F59E0B"
      stroke="#B45309"
      strokeWidth="0.6"
      strokeLinejoin="round"
    />
  </svg>
);

const CheckboxBadgeIcon: React.FC<{
  borderColor: string;
  cornerText?: string;
  cornerBg?: string;
  hasUser?: boolean;
  userColor?: string;
  hasArrow?: boolean;
}> = ({ borderColor, cornerText, cornerBg, hasUser, userColor = '#0EA5E9', hasArrow }) => (
  <span className="relative inline-flex items-center justify-center w-4 h-4 shrink-0">
    <span
      className="w-3.5 h-3.5 rounded-[2px] bg-white border flex items-center justify-center"
      style={{ borderColor }}
    >
      <Check className="w-2.5 h-2.5 text-rose-600 stroke-[3]" />
    </span>
    {hasUser && (
      <span
        className="absolute -top-0.5 -left-0.5 w-2 h-2 rounded-full border border-white dark:border-[#161F30]"
        style={{ backgroundColor: userColor }}
      />
    )}
    {hasArrow && (
      <span className="absolute -top-0.5 -left-0.5 text-[8px] font-bold leading-none text-[#0F62FE] dark:text-sky-400">
        →
      </span>
    )}
    {cornerText && (
      <span
        className="absolute -top-0.5 -left-0.5 px-0.5 text-[7px] font-extrabold leading-none rounded-xs text-white"
        style={{ backgroundColor: cornerBg || '#DC2626' }}
      >
        {cornerText}
      </span>
    )}
  </span>
);

function renderTagIcon(tag: NotebookTagDefinition): React.ReactNode {
  switch (tag.iconType) {
    case 'todo':
      return (
        <span className="w-4 h-4 rounded-full bg-[#9333EA] text-white inline-flex items-center justify-center shrink-0">
          <Check className="w-2.5 h-2.5 stroke-[3]" />
        </span>
      );
    case 'star':
      return <Star className="w-4 h-4 text-[#F97316] fill-[#F97316] shrink-0" />;
    case 'question':
      return (
        <span className="w-4 h-4 inline-flex items-center justify-center text-sm font-serif font-bold text-[#A855F7] shrink-0">
          ?
        </span>
      );
    case 'highlight_yellow':
    case 'highlight_green':
      return <span className="w-4 h-4 shrink-0" />;
    case 'highlighter':
      return <PenTool className="w-3.5 h-3.5 text-rose-500 shrink-0" />;
    case 'contact':
      return <UserCheck className="w-3.5 h-3.5 text-slate-700 dark:text-slate-200 shrink-0" />;
    case 'address':
      return <Home className="w-3.5 h-3.5 text-slate-700 dark:text-slate-100 shrink-0" />;
    case 'phone':
      return <Phone className="w-3.5 h-3.5 text-slate-700 dark:text-slate-100 shrink-0" />;
    case 'link_muted':
    case 'source':
      return <Link2 className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />;
    case 'idea':
      return (
        <Lightbulb className="w-3.5 h-3.5 text-amber-500 fill-amber-400 dark:text-slate-100 dark:fill-slate-100 shrink-0" />
      );
    case 'password':
      return <Lock className="w-3.5 h-3.5 text-slate-700 dark:text-slate-100 shrink-0" />;
    case 'critical':
      return <AlertCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />;
    case 'project_a':
      return <span className="w-3.5 h-3.5 rounded-[2px] bg-[#E06C58] shrink-0" />;
    case 'project_b':
      return <span className="w-3.5 h-3.5 rounded-[2px] bg-[#F3D687] shrink-0" />;
    case 'movie':
      return <Film className="w-3.5 h-3.5 text-slate-700 dark:text-slate-100 shrink-0" />;
    case 'book':
      return <BookOpen className="w-3.5 h-3.5 text-slate-700 dark:text-slate-100 shrink-0" />;
    case 'music':
      return <Music className="w-3.5 h-3.5 text-[#0F62FE] dark:text-sky-400 shrink-0" />;
    case 'blog':
      return (
        <MessageSquare className="w-3.5 h-3.5 text-slate-600 fill-slate-500/20 dark:text-slate-100 dark:fill-slate-100 shrink-0" />
      );
    case 'discuss_a':
    case 'discuss_b':
      return <CheckboxBadgeIcon borderColor="#0EA5E9" hasUser userColor="#38BDF8" />;
    case 'discuss_mgr':
      return <CheckboxBadgeIcon borderColor="#F59E0B" hasUser userColor="#F59E0B" />;
    case 'email':
      return <Send className="w-3.5 h-3.5 text-slate-700 dark:text-slate-200 shrink-0" />;
    case 'meeting':
    case 'callback':
      return <CheckboxBadgeIcon borderColor="#0EA5E9" hasArrow />;
    case 'prio_1':
      return <CheckboxBadgeIcon borderColor="#0EA5E9" cornerText="1" cornerBg="#0284C7" />;
    case 'prio_2':
      return <CheckboxBadgeIcon borderColor="#F59E0B" cornerText="2" cornerBg="#D97706" />;
    case 'client_req':
      return <CheckboxBadgeIcon borderColor="#F59E0B" cornerText="!" cornerBg="#DC2626" />;
  }
}

interface NoteTagsDropdownProps {
  customTags?: CustomNotebookTag[];
  personAName?: string;
  personBName?: string;
  onSelectTag: (tag: NotebookTagDefinition) => void;
  onSelectCustomTag?: (tag: CustomNotebookTag) => void;
  onOpenCustomize: () => void;
  onRemoveTag: () => void;
  onKeepFocus: (e: React.MouseEvent) => void;
  align?: 'left' | 'right';
}

export const NoteTagsDropdown: React.FC<NoteTagsDropdownProps> = ({
  customTags = [],
  personAName,
  personBName,
  onSelectTag,
  onSelectCustomTag,
  onOpenCustomize,
  onRemoveTag,
  onKeepFocus,
  align = 'left',
}) => {
  const { menuRef, shiftX, openUp, maxHeight } = useMenuViewportClamp([align, customTags.length]);

  const resolveLabel = (tag: NotebookTagDefinition) => {
    if (tag.id === 'discutir_pessoa_a' && personAName?.trim()) {
      return `Discutir com ${personAName.trim()}`;
    }
    if (tag.id === 'discutir_pessoa_b' && personBName?.trim()) {
      return `Discutir com ${personBName.trim()}`;
    }
    return tag.label;
  };

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="Marcas e rótulos"
      style={{
        transform: shiftX !== 0 ? `translateX(${Math.round(shiftX)}px)` : undefined,
        maxHeight: maxHeight ? `${Math.round(maxHeight)}px` : undefined,
      }}
      className={`absolute ${align === 'right' ? 'right-0' : 'left-0'} ${
        openUp ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
      } z-[9999] w-72 max-w-[calc(100vw-16px)] bg-white dark:bg-[#161F30] text-[#1E293B] dark:text-slate-100 border border-[#CBD5E1] dark:border-[#334155] rounded-lg shadow-xl dark:shadow-2xl overflow-y-auto overflow-x-hidden text-xs select-none`}
    >
      <div className="px-3 py-2 border-b border-[#E0E4EC] dark:border-[#233046] bg-[#F8FAFC] dark:bg-[#111927] font-semibold text-[11px] tracking-wide text-[#003865] dark:text-[#7CC4FF]">
        Marcas
      </div>

      <div className="max-h-80 overflow-y-auto py-1 divide-y divide-transparent">
        {NOTEBOOK_TAGS.map((tag) => {
          const displayLabel = resolveLabel(tag);
          const hasRowHighlight = Boolean(tag.rowHighlightBg);
          return (
            <button
              key={tag.id}
              type="button"
              role="menuitem"
              data-list-row-btn="true"
              onMouseDown={onKeepFocus}
              onClick={() => onSelectTag({ ...tag, label: displayLabel })}
              className="w-full text-left px-2.5 py-1.5 hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] flex items-center gap-2.5 transition-colors !opacity-100"
            >
              {renderTagIcon(tag)}
              {hasRowHighlight ? (
                <span
                  className="flex-1 px-1.5 py-0.5 rounded-xs font-medium truncate flex items-center justify-between"
                  style={{
                    backgroundColor: tag.rowHighlightBg,
                    color: tag.rowHighlightFg || '#111827',
                  }}
                >
                  <span className="truncate">{displayLabel}</span>
                  {tag.shortcut && (
                    <span className="text-[11px] opacity-80 ml-1 shrink-0">({tag.shortcut})</span>
                  )}
                </span>
              ) : (
                <span className="flex-1 truncate text-[#1E293B] dark:text-slate-100">
                  {displayLabel}
                  {tag.shortcut && (
                    <span className="text-slate-500 dark:text-slate-400 ml-1">({tag.shortcut})</span>
                  )}
                </span>
              )}
            </button>
          );
        })}

        {customTags.length > 0 && (
          <div className="pt-1 mt-1 border-t border-[#E0E4EC] dark:border-[#233046]">
            {customTags.map((ct) => (
              <button
                key={ct.id}
                type="button"
                role="menuitem"
                data-list-row-btn="true"
                onMouseDown={onKeepFocus}
                onClick={() => onSelectCustomTag?.(ct)}
                className="w-full text-left px-2.5 py-1.5 hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] flex items-center gap-2.5 transition-colors !opacity-100"
              >
                <span
                  className="w-4 h-4 rounded text-[10px] font-bold inline-flex items-center justify-center shrink-0"
                  style={{ backgroundColor: ct.badgeBg, color: ct.badgeFg }}
                >
                  {ct.symbol}
                </span>
                <span className="flex-1 truncate text-[#1E293B] dark:text-slate-100">{ct.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="border-t border-[#E0E4EC] dark:border-[#233046] bg-[#F8FAFC] dark:bg-[#111927] py-1">
        <button
          type="button"
          role="menuitem"
          data-list-row-btn="true"
          onMouseDown={onKeepFocus}
          onClick={onOpenCustomize}
          className="w-full text-left px-3 py-1.5 hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] flex items-center gap-2.5 text-[#1E293B] dark:text-slate-100 transition-colors !opacity-100"
        >
          <span className="relative w-4 h-4 inline-flex items-center justify-center shrink-0 text-slate-500 dark:text-slate-300">
            <UserRound className="w-3.5 h-3.5 opacity-0" />
            <Settings className="w-3.5 h-3.5 text-[#0F62FE] dark:text-[#60A5FA]" />
          </span>
          <span>
            <u>P</u>ersonalizar Marcas...
          </span>
        </button>

        <button
          type="button"
          role="menuitem"
          data-list-row-btn="true"
          onMouseDown={onKeepFocus}
          onClick={onRemoveTag}
          className="w-full text-left px-3 py-1.5 hover:bg-[#EFF5FF] dark:hover:bg-[#1E2E4A] flex items-center gap-2.5 text-slate-600 dark:text-slate-300 hover:text-[#1E293B] dark:hover:text-white transition-colors !opacity-100"
        >
          <X className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
          <span>
            Remo<u>v</u>er Marca
          </span>
        </button>
      </div>
    </div>
  );
};
