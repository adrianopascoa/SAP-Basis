import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-600 dark:bg-amber-500/20 dark:border dark:border-amber-500/40 px-3.5 py-2 text-xs font-semibold text-white dark:text-amber-200 shadow-surface-menu"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Modo Offline — Geradores operando em cache local</span>
    </div>
  );
};
