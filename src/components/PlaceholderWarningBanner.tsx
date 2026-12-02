import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { PlaceholderDetectionResult } from '../utils/generalLogs';

export function formatPlaceholderWarningDetails(check: PlaceholderDetectionResult): string {
  const parts: string[] = [];
  if (check.tokens.length > 0) {
    parts.push(`Placeholders no texto: ${check.tokens.join(', ')}`);
  }
  if (check.missingFields.length > 0) {
    parts.push(`Campos em aberto: ${check.missingFields.join(', ')}`);
  }
  return parts.join(' · ');
}

interface PlaceholderWarningBannerProps {
  check: PlaceholderDetectionResult;
}

export const PlaceholderWarningBanner: React.FC<PlaceholderWarningBannerProps> = ({ check }) => {
  if (check.tokens.length === 0 && check.missingFields.length === 0) {
    return null;
  }

  return (
    <div
      role="status"
      data-testid="placeholder-warning-banner"
      className="flex items-start gap-2.5 rounded-lg border border-amber-300 dark:border-amber-500/40 bg-amber-50 px-4 py-3 text-xs text-amber-950 dark:text-amber-100"
    >
      <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
      <div className="min-w-0 leading-relaxed">
        <p className="font-semibold text-amber-950 dark:text-amber-100">
          Atenção: há campos ou placeholders em aberto antes da cópia
        </p>
        <p className="text-amber-900 dark:text-amber-200 mt-0.5">
          {formatPlaceholderWarningDetails(check)}
        </p>
      </div>
    </div>
  );
};
