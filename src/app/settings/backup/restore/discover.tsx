import { router, useFocusEffect } from 'expo-router';
import { FolderArchive, RefreshCw, Search } from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { RestoreEngine, RestoreSessionStore } from '@/backup/RestoreEngine';
import { BACKUP_FORMAT_VERSION, BackupRecord, DiscoveryResult } from '@/backup/types';
import { formatFileSize, formatShortDate } from '@/core/format';
import { useAppI18n } from '@/core/i18n';
import { isWebPreviewMode, PREVIEW_BACKUP_RECORDS } from '@/core/webPreviewData';
import {
  formatBackupDestination,
  formatVerificationStatus,
} from '@/features/backup/backupFormatters';
import {
  SettingsBanner,
  SettingsDivider,
  SettingsGroup,
  SettingsNavigationRow,
  SettingsRow,
  SettingsSubmenuLayout,
} from '@/features/profile/components/SettingsPrimitives';
import {
  TeleDriveIcons,
  TeleDriveSpacing,
  TeleDriveTypography,
  useTeleDriveTheme,
} from '@/ui/tokens';

/**
 * Restore Discovery Screen.
 * Searches Telegram storage channel + local backups, handles disconnected,
 * missing channel, network errors, empty states, unsupported versions, and corrupted files.
 */
export default function DiscoverBackupsScreen() {
  const theme = useTeleDriveTheme();
  const { t } = useAppI18n();
  const [discovery, setDiscovery] = useState<DiscoveryResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectionError, setSelectionError] = useState<string | null>(null);

  const runDiscovery = useCallback(async () => {
    setLoading(true);
    setSelectionError(null);
    try {
      if (isWebPreviewMode()) {
        setDiscovery({
          backups: PREVIEW_BACKUP_RECORDS,
          telegramConnected: true,
          channelAvailable: true,
        });
        return;
      }
      const result = await RestoreEngine.discoverBackups();
      setDiscovery(result);
    } catch (error) {
      setDiscovery({
        backups: [],
        telegramConnected: false,
        channelAvailable: false,
        errorCode: 'UNKNOWN_ERROR',
        errorMessage:
          error instanceof Error ? error.message : 'Discovery failed.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void runDiscovery();
    }, [runDiscovery]),
  );

  const handleSelectBackup = (record: BackupRecord) => {
    setSelectionError(null);
    if (record.formatVersion !== BACKUP_FORMAT_VERSION) {
      setSelectionError(
        `Unsupported backup format version (v${record.formatVersion}).`,
      );
      return;
    }
    if (record.verificationStatus === 'corrupted') {
      setSelectionError('This backup file appears corrupted.');
      return;
    }
    RestoreSessionStore.selectBackup(record);
    router.push('/settings/backup/restore/auth');
  };

  return (
    <SettingsSubmenuLayout title={t.backup.discoverTitle}>
      {discovery?.errorMessage ? (
        <SettingsBanner message={discovery.errorMessage} tone="info" />
      ) : null}
      {selectionError ? (
        <SettingsBanner message={selectionError} tone="error" />
      ) : null}

      <SettingsGroup>
        <SettingsRow
          icon={
            <RefreshCw
              size={19}
              color={theme.accent}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
          }
          label={t.backup.refreshList}
          disabled={loading}
          onPress={() => {
            void runDiscovery();
          }}
        />
        <SettingsDivider insetWithIcon />
        <SettingsNavigationRow
          icon={
            <FolderArchive
              size={19}
              color={theme.accent}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
          }
          label={t.backup.importLocalBackup}
          onPress={() => router.push('/settings/backup/restore/import')}
        />
      </SettingsGroup>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={theme.accent} />
        </View>
      ) : !discovery || discovery.backups.length === 0 ? (
        <SettingsGroup>
          <View style={styles.emptyBox}>
            <Search
              size={24}
              color={theme.textMuted}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
            <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>
              {t.backup.noBackupsTitle}
            </Text>
            <Text style={[styles.emptyBody, { color: theme.textMuted }]}>
              {t.backup.noBackupsBody}
            </Text>
          </View>
        </SettingsGroup>
      ) : (
        <SettingsGroup title={t.backup.availableBackups}>
          {discovery.backups.map((rec, idx) => (
            <React.Fragment key={rec.id}>
              <SettingsNavigationRow
                label={rec.name}
                subtitle={`${formatShortDate(rec.createdAt)} · ${formatFileSize(rec.sizeBytes)} · v${rec.formatVersion} · ${formatBackupDestination(rec.destination, t)} · ${formatVerificationStatus(rec.verificationStatus, t)}`}
                onPress={() => handleSelectBackup(rec)}
              />
              {idx < discovery.backups.length - 1 ? <SettingsDivider /> : null}
            </React.Fragment>
          ))}
        </SettingsGroup>
      )}
    </SettingsSubmenuLayout>
  );
}

const styles = StyleSheet.create({
  center: {
    paddingVertical: TeleDriveSpacing.xl,
    alignItems: 'center',
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: TeleDriveSpacing.xl,
    paddingHorizontal: TeleDriveSpacing.lg,
    gap: TeleDriveSpacing.xs,
  },
  emptyTitle: {
    ...TeleDriveTypography.headline,
  },
  emptyBody: {
    ...TeleDriveTypography.caption,
    textAlign: 'center',
  },
});
