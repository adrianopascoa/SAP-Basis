import React from 'react';
import { OneNoteWorkspace } from './notebook/OneNoteWorkspace';

interface HubViewProps {
  userKey: string;
  userId?: string;
  userEmail?: string;
  isDark?: boolean;
  onToggleTheme?: () => void;
  onNotify?: (
    type: 'success' | 'warning' | 'error' | 'info',
    title: string,
    description?: string
  ) => void;
}

export const HubView: React.FC<HubViewProps> = ({
  userKey,
  userId,
  userEmail,
  isDark,
  onToggleTheme,
  onNotify,
}) => {
  return (
    <OneNoteWorkspace
      userKey={userKey}
      userId={userId}
      userEmail={userEmail}
      isDark={isDark}
      onToggleTheme={onToggleTheme}
      onNotify={onNotify}
    />
  );
};
