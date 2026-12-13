import React from 'react';

interface FormatPainterIconProps {
  className?: string;
}

/**
 * Angled paintbrush icon with warm amber bristles matching OneNote's
 * "Pincel de Formatação" button.
 */
export const FormatPainterIcon: React.FC<FormatPainterIconProps> = ({
  className = 'w-3.5 h-3.5',
}) => (
  <svg
    viewBox="0 0 24 24"
    className={className}
    fill="none"
    aria-hidden="true"
  >
    {/* Handle */}
    <path
      d="M15.4 3.4a1.6 1.6 0 0 1 2.26 0l2.94 2.94a1.6 1.6 0 0 1 0 2.26l-4.5 4.5-5.2-5.2 4.5-4.5z"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    {/* Ferrule band */}
    <path
      d="M10.9 7.9l5.2 5.2-1.8 1.8-5.2-5.2 1.8-1.8z"
      fill="currentColor"
      fillOpacity="0.22"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinejoin="round"
    />
    {/* Bristles with amber/gold paint tip */}
    <path
      d="M9.1 9.7l5.2 5.2c-1.8 2.2-4.4 4.1-7.9 4.8-.8.16-1.5-.55-1.34-1.35.72-3.48 2.18-6.25 4.04-8.65z"
      fill="#F59E0B"
      fillOpacity="0.28"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />
    <path
      d="M5.4 17.6c1.9-.45 3.65-1.35 5.15-2.65l1.6 1.6c-1.55 1.45-3.45 2.45-5.7 2.95-.68.15-1.22-.39-1.05-1.9z"
      fill="#F59E0B"
    />
  </svg>
);
