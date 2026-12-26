import { router } from 'expo-router';
import { FolderArchive } from 'lucide-react-native';
import React, { useState } from 'react';

import { RestoreEngine, RestoreSessionStore } from '@/backup/RestoreEngine';
import { BackupRecord } from '@/backup/types';
import { formatFileSize, formatShortDate } from '@/core/format';
import { useAppI18n } from '@/core/i18n';
import { formatVerificationStatus } from '@/features/backup/backupFormatters';
import {
  SettingsActionButton,
  SettingsBanner,
  SettingsDivider,
  SettingsGroup,
  SettingsRow,
  SettingsSubmenuLayout,
} from '@/features/profile/components/SettingsPrimitives';
import { TeleDriveIcons, useTeleDriveTheme } from '@/ui/tokens';

/**
 * Local Backup Import Screen.
 * Opens Android file picker, enforces `.tdbackup` format & SHA-256 verification,
 * then hands off to Restore Authentication without inspecting encrypted content.
 */
export default function ImportLocalBackupScreen() {
  const theme = useTeleDriveTheme();
  const { t } = useAppI18n();
  const [busy, setBusy] = useState(false);
  const [imported, setImported] = useState<{
    record: BackupRecord;
    fileUri: string;
  } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handlePickFile = async () => {
    if (busy) return;
    setBusy(true);
    setErrorMessage(null);
    try {
      const result = await RestoreEngine.pickAndInspectLocalBackup();
      if (result) {
        setImported(result);
        RestoreSessionStore.selectBackup(result.record, result.fileUri);
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Failed to validate selected .tdbackup file.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsSubmenuLayout title={t.backup.importTitle}>
      {errorMessage ? <SettingsBanner message={errorMessage} tone="error" /> : null}

      <SettingsGroup footer={t.backup.localFileHint}>
        <SettingsActionButton
          label={t.backup.pickLocalFile}
          disabled={busy}
          icon={
            <FolderArchive
              size={18}
              color={theme.onAccent}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
          }
          onPress={() => {
            void handlePickFile();
          }}
        />
      </SettingsGroup>

      {imported ? (
        <>
          <SettingsGroup title={t.backup.detailsTitle}>
            <SettingsRow label={t.backup.identifier} value={imported.record.name} />
            <SettingsDivider />
            <SettingsRow
              label={t.backup.creationDate}
              value={formatShortDate(imported.record.createdAt)}
            />
            <SettingsDivider />
            <SettingsRow
              label={t.backup.backupSize}
              value={formatFileSize(imported.record.sizeBytes)}
            />
            <SettingsDivider />
            <SettingsRow
              label={t.backup.formatVersion}
              value={`v${imported.record.formatVersion}`}
            />
            <SettingsDivider />
            <SettingsRow
              label={t.backup.verificationStatus}
              value={formatVerificationStatus(
                imported.record.verificationStatus,
                t,
              )}
            />
          </SettingsGroup>

          <SettingsActionButton
            label={t.backup.authTitle}
            onPress={() => router.push('/settings/backup/restore/auth')}
          />
        </>
      ) : null}
    </SettingsSubmenuLayout>
  );
}
