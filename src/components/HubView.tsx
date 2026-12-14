import React from 'react';
import { OneNoteWorkspace } from './notebook/OneNoteWorkspace';
import type { ReminderNavigationRequest } from './notebook/GlobalReminderWatcher';

interface HubViewProps {
  userKey: string;
  userId?: string;
  userEmail?: string;
  isActive?: boolean;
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
  isActive = true,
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
      isActive={isActive}
      isDark={isDark}
      onToggleTheme={onToggleTheme}
      onNotify={onNotify}
      pendingReminderNav={pendingReminderNav}
      onConsumePendingReminderNav={onConsumePendingReminderNav}
    />
  );
};
