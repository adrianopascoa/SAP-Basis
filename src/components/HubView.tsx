import React from 'react';
import { OneNoteWorkspace } from './notebook/OneNoteWorkspace';
import type { ReminderNavigationRequest } from './notebook/GlobalReminderWatcher';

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
  pendingReminderNav?: ReminderNavigationRequest | null;
  onConsumePendingReminderNav?: () => void;
}

export const HubView: React.FC<HubViewProps> = ({
  userKey,
  userId,
  userEmail,
  isDark,
  onToggleTheme,
  onNotify,
  pendingReminderNav,
  onConsumePendingReminderNav,
}) => {
  return (
    <OneNoteWorkspace
      userKey={userKey}
      userId={userId}
      userEmail={userEmail}
      isDark={isDark}
      onToggleTheme={onToggleTheme}
      onNotify={onNotify}
      pendingReminderNav={pendingReminderNav}
      onConsumePendingReminderNav={onConsumePendingReminderNav}
    />
  );
};
