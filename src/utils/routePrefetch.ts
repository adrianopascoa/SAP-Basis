import { AppRoute } from '../types/sapLogs';

const prefetched = new Set<string>();

export function prefetchRoute(route: AppRoute): void {
  if (prefetched.has(route)) return;
  prefetched.add(route);

  switch (route) {
    case 'arm-grc':
      void import('../components/ArmGrcView');
      break;
    case 'arm-legados':
    case 'arm-multiplo':
    case 'arm-encerramento':
    case 'brm-encerramento':
      void import('../components/ArmExtraViews');
      break;
    case 'brm-manutencao':
    case 'brm-legados':
      void import('../components/BrmView');
      break;
    case 'logs-gerais':
      void import('../components/LogsGeraisView');
      break;
    case 'historico':
      void import('../components/HistoryView');
      break;
    case 'links':
      void import('../components/LinksView');
      break;
    case 'extrator-su53':
      void import('../components/ExtratorSu53View');
      break;
    default:
      break;
  }
}
