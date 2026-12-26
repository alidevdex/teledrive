import {
  Bell,
  CalendarClock,
  HardDrive,
  RefreshCw,
  Wifi,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';

import { useTeleDriveState } from '@/core/AppStateProvider';
import { useAppI18n } from '@/core/i18n';
import {
  BackupDestinationMode,
  BackupFrequency,
  TeleDriveSettings,
} from '@/domain/models';
import {
  formatBackupDestination,
  formatBackupFrequency,
} from '@/features/backup/backupFormatters';
import {
  SettingsBanner,
  SettingsBottomSheet,
  SettingsDivider,
  SettingsGroup,
  SettingsNavigationRow,
  SettingsSelection,
  SettingsSubmenuLayout,
  SettingsSwitchRow,
} from '@/features/profile/components/SettingsPrimitives';
import { TransferNotificationManager } from '@/storage/TransferNotificationManager';
import { TeleDriveIcons, useTeleDriveTheme } from '@/ui/tokens';

/**
 * Backup Settings Screen.
 * Contains ONLY supported controls: Automatic Backup, Backup Frequency,
 * Wi-Fi Only, Backup Destination, and Backup Notifications.
 */
export default function BackupSettingsScreen() {
  const theme = useTeleDriveTheme();
  const { settings, updateSettings } = useTeleDriveState();
  const { t } = useAppI18n();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activePicker, setActivePicker] = useState<
    'frequency' | 'destination' | null
  >(null);

  const frequencyOptions = useMemo(
    () => [
      { key: 'daily', label: t.backup.freqDaily },
      { key: 'weekly', label: t.backup.freqWeekly },
      { key: 'monthly', label: t.backup.freqMonthly },
    ],
    [t],
  );

  const destinationOptions = useMemo(
    () => [
      { key: 'telegram', label: t.backup.destTelegram },
      { key: 'local', label: t.backup.destLocal },
      { key: 'both', label: t.backup.destBoth },
    ],
    [t],
  );

  const persistPatch = async (patch: Partial<TeleDriveSettings>) => {
    setErrorMessage(null);
    setActivePicker(null);
    try {
      if (patch.backupNotifications === true) {
        const granted = await TransferNotificationManager.requestPermission();
        if (!granted) {
          setErrorMessage(t.settings.notificationPermissionDenied);
          return;
        }
      }
      await updateSettings(patch);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Failed to save backup settings.',
      );
    }
  };

  return (
    <SettingsSubmenuLayout title={t.backup.settingsTitle}>
      {errorMessage ? <SettingsBanner message={errorMessage} tone="error" /> : null}

      <SettingsGroup footer={t.backup.backgroundLimitationFooter}>
        <SettingsSwitchRow
          icon={
            <RefreshCw
              size={20}
              color={theme.accent}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
          }
          label={t.backup.autoBackup}
          subtitle={t.backup.autoBackupSubtitle}
          value={settings.autoBackupEnabled}
          onValueChange={(next) => {
            void persistPatch({ autoBackupEnabled: next });
          }}
        />
        <SettingsDivider insetWithIcon />
        <SettingsNavigationRow
          icon={
            <CalendarClock
              size={20}
              color={theme.accent}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
          }
          label={t.backup.backupFrequency}
          value={formatBackupFrequency(settings.backupFrequency, t)}
          onPress={() => setActivePicker('frequency')}
        />
        <SettingsDivider insetWithIcon />
        <SettingsSwitchRow
          icon={
            <Wifi
              size={20}
              color={theme.accent}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
          }
          label={t.backup.wifiOnly}
          subtitle={t.backup.wifiOnlySubtitle}
          value={settings.wifiOnlyBackup}
          onValueChange={(next) => {
            void persistPatch({ wifiOnlyBackup: next });
          }}
        />
        <SettingsDivider insetWithIcon />
        <SettingsNavigationRow
          icon={
            <HardDrive
              size={20}
              color={theme.accent}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
          }
          label={t.backup.backupDestinationLabel}
          value={formatBackupDestination(settings.backupDestination, t)}
          onPress={() => setActivePicker('destination')}
        />
      </SettingsGroup>

      <SettingsGroup title={t.settings.groupTransferNotifications}>
        <SettingsSwitchRow
          icon={
            <Bell
              size={20}
              color={theme.accent}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
          }
          label={t.backup.backupNotifications}
          subtitle={t.backup.backupNotificationsSubtitle}
          value={settings.backupNotifications}
          onValueChange={(next) => {
            void persistPatch({ backupNotifications: next });
          }}
        />
      </SettingsGroup>

      <SettingsBottomSheet
        visible={activePicker === 'frequency'}
        title={t.backup.backupFrequency}
        onClose={() => setActivePicker(null)}
      >
        <SettingsSelection
          options={frequencyOptions}
          selectedKey={settings.backupFrequency}
          onSelect={(key) => {
            void persistPatch({ backupFrequency: key as BackupFrequency });
          }}
        />
      </SettingsBottomSheet>

      <SettingsBottomSheet
        visible={activePicker === 'destination'}
        title={t.backup.backupDestinationLabel}
        onClose={() => setActivePicker(null)}
      >
        <SettingsSelection
          options={destinationOptions}
          selectedKey={settings.backupDestination}
          onSelect={(key) => {
            void persistPatch({
              backupDestination: key as BackupDestinationMode,
            });
          }}
        />
      </SettingsBottomSheet>
    </SettingsSubmenuLayout>
  );
}
