import { AppRoute } from '../types/sapLogs';

const prefetched = new Set<string>();

export function prefetchRoute(route: AppRoute): void {
  if (prefetched.has(route)) return;
  prefetched.add(route);

  const load = (importer: () => Promise<unknown>) => {
    void importer().catch(() => {
      prefetched.delete(route);
    });
  };

  switch (route) {
    case 'hub':
      load(() => import('../components/HubView'));
      break;
    case 'arm-grc':
      load(() => import('../components/ArmGrcView'));
      break;
    case 'brm-manutencao':
      load(() => import('../components/BrmView'));
      break;
    case 'logs-gerais':
      load(() => import('../components/LogsGeraisView'));
      break;
    case 'historico':
      load(() => import('../components/HistoryView'));
      break;
    case 'links':
      load(() => import('../components/LinksView'));
      break;
    case 'extrator-su53':
      load(() => import('../components/ExtratorSu53View'));
      break;
    case 'monitoramento-grc':
      load(() => import('../components/MonitoramentoGrcView'));
      break;
    default:
      break;
  }
}
