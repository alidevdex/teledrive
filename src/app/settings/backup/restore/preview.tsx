import { router } from 'expo-router';
import React from 'react';

import { RestoreSessionStore } from '@/backup/RestoreEngine';
import { formatFileSize, formatShortDate } from '@/core/format';
import { useAppI18n } from '@/core/i18n';
import {
  SettingsActionButton,
  SettingsBanner,
  SettingsDivider,
  SettingsGroup,
  SettingsRow,
  SettingsSubmenuLayout,
} from '@/features/profile/components/SettingsPrimitives';

/**
 * Restore Preview Screen.
 * Strictly guarded by authenticated `RestoreSessionStore.preview`—never exposes
 * file/folder metadata before password/Recovery Key authentication succeeds.
 */
export default function RestorePreviewScreen() {
  const { t } = useAppI18n();
  const { preview, authenticatedManifest } = RestoreSessionStore.getState();

  return (
    <SettingsSubmenuLayout title={t.backup.previewTitle}>
      {!preview || !authenticatedManifest ? (
        <>
          <SettingsBanner message={t.backup.enterPasswordOrKey} tone="error" />
          <SettingsActionButton
            label={t.backup.authTitle}
            onPress={() => router.replace('/settings/backup/restore/auth')}
          />
        </>
      ) : (
        <>
          <SettingsGroup title={t.backup.previewSummarySection}>
            <SettingsRow
              label={t.backup.creationDate}
              value={formatShortDate(preview.backupCreatedAt)}
            />
            <SettingsDivider />
            <SettingsRow
              label={t.backup.filesCount}
              value={String(preview.fileCount)}
            />
            <SettingsDivider />
            <SettingsRow
              label={t.backup.foldersCount}
              value={String(preview.folderCount)}
            />
            <SettingsDivider />
            <SettingsRow
              label={t.backup.totalIndexedSize}
              value={formatFileSize(preview.totalIndexedSizeBytes)}
            />
            <SettingsDivider />
            <SettingsRow
              label={t.backup.availableRefs}
              value={String(preview.availableTelegramReferences)}
            />
            <SettingsDivider />
            <SettingsRow
              label={t.backup.missingFiles}
              value={String(preview.missingFiles)}
            />
            <SettingsDivider />
            <SettingsRow
              label={t.backup.duplicateRecords}
              value={String(preview.duplicateRecords)}
            />
          </SettingsGroup>

          {preview.missingFiles > 0 ? (
            <SettingsBanner
              message={t.backup.missingFilesNotice}
              tone="info"
            />
          ) : null}

          <SettingsActionButton
            label={t.backup.continueRestore}
            onPress={() => router.push('/settings/backup/restore/mode')}
          />
        </>
      )}
    </SettingsSubmenuLayout>
  );
}
