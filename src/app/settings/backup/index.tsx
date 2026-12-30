import { router, useFocusEffect } from 'expo-router';
import {
  Download,
  FolderArchive,
  History,
  KeyRound,
  Search,
  Settings,
  ShieldCheck,
  UploadCloud,
} from 'lucide-react-native';
import React, { useCallback, useState } from 'react';

import { BackupRepository } from '@/backup/BackupRepository';
import { BackupRecord } from '@/backup/types';
import { useTeleDriveState } from '@/core/AppStateProvider';
import { formatFileSize, formatShortDate } from '@/core/format';
import { useAppI18n } from '@/core/i18n';
import {
  formatBackupDestination,
  formatVerificationStatus,
} from '@/features/backup/backupFormatters';
import {
  SettingsActionButton,
  SettingsDivider,
  SettingsGroup,
  SettingsNavigationRow,
  SettingsRow,
  SettingsSubmenuLayout,
} from '@/features/profile/components/SettingsPrimitives';
import { TeleDriveIcons, useTeleDriveTheme } from '@/ui/tokens';

/**
 * Main Backup & Restore Overview Screen.
 * Shows real Backup Overview metrics from BackupRepository, Restore discovery/import
 * entry points, and Security Overview without revealing encrypted contents.
 */
export default function BackupOverviewScreen() {
  const theme = useTeleDriveTheme();
  const { t } = useAppI18n();
  const { settings } = useTeleDriveState();
  const [lastBackup, setLastBackup] = useState<BackupRecord | null>(null);
  const [recordCount, setRecordCount] = useState(0);

  const loadOverview = useCallback(async () => {
    const records = await BackupRepository.listRecords();
    setRecordCount(records.length);
    const verified = await BackupRepository.getLastVerifiedBackup();
    setLastBackup(verified ?? records[0] ?? null);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadOverview();
    }, [loadOverview]),
  );

  return (
    <SettingsSubmenuLayout title={t.backup.mainTitle}>
      {/* Backup Overview */}
      <SettingsGroup title={t.backup.sectionOverview}>
        <SettingsRow
          label={t.backup.lastBackup}
          value={
            lastBackup ? formatShortDate(lastBackup.createdAt) : t.backup.never
          }
        />
        <SettingsDivider />
        <SettingsRow
          label={t.backup.status}
          value={
            lastBackup
              ? formatVerificationStatus(lastBackup.verificationStatus, t)
              : t.backup.never
          }
        />
        <SettingsDivider />
        <SettingsRow
          label={t.backup.backupSize}
          value={lastBackup ? formatFileSize(lastBackup.sizeBytes) : '—'}
        />
        <SettingsDivider />
        <SettingsRow
          label={t.backup.destination}
          value={
            lastBackup
              ? formatBackupDestination(lastBackup.destination, t)
              : formatBackupDestination(settings.backupDestination, t)
          }
        />
        <SettingsDivider />
        <SettingsRow
          label={t.backup.formatVersion}
          value={lastBackup ? `v${lastBackup.formatVersion}` : 'v1'}
        />
      </SettingsGroup>

      <SettingsActionButton
        label={t.backup.createNow}
        icon={
          <UploadCloud
            size={18}
            color={theme.onAccent}
            strokeWidth={TeleDriveIcons.strokeWidth}
          />
        }
        onPress={() => router.push('/settings/backup/create')}
      />

      <SettingsGroup>
        <SettingsNavigationRow
          icon={
            <Settings
              size={20}
              color={theme.accent}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
          }
          label={t.backup.backupSettings}
          value={
            settings.autoBackupEnabled
              ? t.backup.configured
              : undefined
          }
          onPress={() => router.push('/settings/backup/settings')}
        />
        <SettingsDivider insetWithIcon />
        <SettingsNavigationRow
          icon={
            <History
              size={20}
              color={theme.accent}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
          }
          label={t.backup.backupHistory}
          value={recordCount > 0 ? String(recordCount) : undefined}
          onPress={() => router.push('/settings/backup/history')}
        />
      </SettingsGroup>

      {/* Restore Overview */}
      <SettingsGroup title={t.backup.sectionRestoreOverview}>
        <SettingsNavigationRow
          icon={
            <Search
              size={20}
              color={theme.accent}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
          }
          label={t.backup.findTelegramBackups}
          onPress={() => router.push('/settings/backup/restore/discover')}
        />
        <SettingsDivider insetWithIcon />
        <SettingsNavigationRow
          icon={
            <FolderArchive
              size={20}
              color={theme.accent}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
          }
          label={t.backup.importLocalBackup}
          onPress={() => router.push('/settings/backup/restore/import')}
        />
        <SettingsDivider insetWithIcon />
        <SettingsRow
          icon={
            <Download
              size={20}
              color={theme.accent}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
          }
          label={t.backup.availableBackups}
          value={recordCount > 0 ? String(recordCount) : t.backup.never}
          onPress={() => router.push('/settings/backup/restore/discover')}
        />
      </SettingsGroup>

      {/* Security Overview */}
      <SettingsGroup
        title={t.backup.sectionSecurityOverview}
        footer={t.backup.recoveryInstructions}
      >
        <SettingsRow
          icon={
            <ShieldCheck
              size={20}
              color={theme.accent}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
          }
          label={t.backup.passwordStatus}
          value={
            settings.backupPasswordConfigured
              ? t.backup.configured
              : t.backup.notConfigured
          }
        />
        <SettingsDivider insetWithIcon />
        <SettingsNavigationRow
          icon={
            <KeyRound
              size={20}
              color={theme.accent}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
          }
          label={t.backup.recoveryKeyStatus}
          value={
            settings.recoveryKeyConfigured
              ? t.backup.configured
              : t.backup.notConfigured
          }
          onPress={() => router.push('/settings/backup/recovery-key')}
        />
      </SettingsGroup>
    </SettingsSubmenuLayout>
  );
}
