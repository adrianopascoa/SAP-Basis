import type { Session } from '@supabase/supabase-js';
import type { AppRoute } from '../types/sapLogs';

export function getUserInitials(currentSession: Session | null): string {
  const fullName =
    typeof currentSession?.user?.user_metadata?.full_name === 'string'
      ? currentSession.user.user_metadata.full_name.trim()
      : '';
  if (fullName) {
    const parts = fullName.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
    }
    return fullName.slice(0, 2).toUpperCase();
  }
  const emailLocal = (currentSession?.user?.email || '').split('@')[0] || '';
  const cleaned = emailLocal.replace(/[^a-zA-Z0-9]/g, '');
  if (cleaned.length >= 2) return cleaned.slice(0, 2).toUpperCase();
  if (cleaned.length === 1) return cleaned.toUpperCase();
  return 'US';
}

export function isAuthRoute(r: AppRoute): boolean {
  return (
    r === 'login' ||
    r === 'cadastro' ||
    r === 'recuperar-senha' ||
    r === 'email-enviado' ||
    r === 'redefinir-senha'
  );
}

export function getRouteOrder(r: AppRoute): number {
  if (r === 'hub') return 0;
  if (r === 'arm-grc') return 1;
  if (r === 'brm-manutencao') return 2;
  if (r === 'logs-gerais') return 3;
  if (r === 'extrator-su53') return 4;
  if (r === 'monitoramento-grc') return 5;
  if (r === 'links') return 6;
  if (r === 'historico') return 7;
  return -1;
}

const KNOWN_ROUTE_HASHES = [
  'login',
  'cadastro',
  'recuperar-senha',
  'email-enviado',
  'redefinir-senha',
  'hub',
  'arm-grc',
  'brm-manutencao',
  'logs-gerais',
  'historico',
  'links',
  'extrator-su53',
  'monitoramento-grc',
  'monitoramento',
];

export function parseRouteFromLocation(
  location: Pick<Location, 'pathname' | 'hash'>,
  hasSession: boolean
): AppRoute {
  const rawHash = location.hash ? location.hash.replace(/^#/, '') : '';
  const isRouteHash =
    rawHash.startsWith('/') || KNOWN_ROUTE_HASHES.some((r) => rawHash.startsWith(r));

  const candidatePath =
    rawHash && isRouteHash
      ? rawHash.startsWith('/')
        ? rawHash
        : `/${rawHash}`
      : location.pathname;
  const pathWithoutQuery = candidatePath.split('?')[0] || '/';
  const clean = pathWithoutQuery.toLowerCase().replace(/\/+$/, '') || '/';

  if (clean === '/cadastro' || clean === '/register' || clean === '/auth/cadastro') {
    return 'cadastro';
  }
  if (
    clean === '/recuperar-senha' ||
    clean === '/forgot-password' ||
    clean === '/auth/recuperar-senha'
  ) {
    return 'recuperar-senha';
  }
  if (clean === '/email-enviado' || clean === '/auth/email-enviado') {
    return 'email-enviado';
  }
  if (
    clean === '/redefinir-senha' ||
    clean === '/reset-password' ||
    clean === '/auth/redefinir-senha'
  ) {
    return 'redefinir-senha';
  }
  if (clean === '/login' || clean === '/auth/login') {
    return hasSession ? 'hub' : 'login';
  }

  // Rota raiz '/': se tem sessão vai para o hub, senão login
  if (clean === '/') {
    return hasSession ? 'hub' : 'login';
  }

  // Rotas internas protegidas: sem sessão redireciona para login
  if (!hasSession) {
    return 'login';
  }

  if (clean === '/arm-grc') return 'arm-grc';
  if (clean === '/brm-manutencao') return 'brm-manutencao';
  if (clean === '/logs-gerais') return 'logs-gerais';
  if (clean === '/historico') return 'historico';
  if (clean === '/links') return 'links';
  if (clean === '/extrator-su53') return 'extrator-su53';
  if (clean === '/monitoramento-grc' || clean === '/monitoramento') return 'monitoramento-grc';
  return 'hub';
}
