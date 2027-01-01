import { router } from 'expo-router';
import React from 'react';

import { RestoreSessionStore } from '@/backup/RestoreEngine';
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
 * Restore Result Screen.
 * Reports exact counts of restored records, missing Telegram files,
 * unavailable references, skipped duplicates, and failures without claiming
 * missing files were restored.
 */
export default function RestoreResultScreen() {
  const { t } = useAppI18n();
  const result = RestoreSessionStore.getState().lastResult;

  const handleReturnToLibrary = () => {
    RestoreSessionStore.reset();
    router.replace('/files');
  };

  return (
    <SettingsSubmenuLayout title={t.backup.resultTitle}>
      {!result ? (
        <SettingsBanner message={t.backup.noBackupsTitle} tone="info" />
      ) : (
        <>
          {result.status === 'failed' && result.errorMessage ? (
            <SettingsBanner message={result.errorMessage} tone="error" />
          ) : null}

          {result.missingTelegramFiles > 0 || result.unavailableReferences > 0 ? (
            <SettingsBanner
              message={t.backup.missingFilesNotice}
              tone="info"
            />
          ) : null}

          <SettingsGroup>
            <SettingsRow
              label={t.backup.finalStatus}
              value={
                result.status === 'completed'
                  ? t.backup.stageCompleted
                  : result.status === 'partial'
                    ? t.backup.stagePartial
                    : t.backup.stageFailed
              }
            />
            <SettingsDivider />
            <SettingsRow
              label={t.backup.restoredFilesCount}
              value={String(result.restoredFiles)}
            />
            <SettingsDivider />
            <SettingsRow
              label={t.backup.restoredFoldersCount}
              value={String(result.restoredFolders)}
            />
            <SettingsDivider />
            <SettingsRow
              label={t.backup.missingTelegramFilesCount}
              value={String(result.missingTelegramFiles)}
            />
            <SettingsDivider />
            <SettingsRow
              label={t.backup.unavailableRefsCount}
              value={String(result.unavailableReferences)}
            />
            <SettingsDivider />
            <SettingsRow
              label={t.backup.duplicatesSkippedCount}
              value={String(result.duplicatesSkipped)}
            />
            <SettingsDivider />
            <SettingsRow
              label={t.backup.failedRecordsCount}
              value={String(result.failedRecords)}
            />
          </SettingsGroup>
        </>
      )}

      <SettingsActionButton
        label={t.backup.returnToLibrary}
        onPress={handleReturnToLibrary}
      />
    </SettingsSubmenuLayout>
  );
}
