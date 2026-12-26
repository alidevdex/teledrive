import { router } from 'expo-router';
import React, { useState } from 'react';

import { RestoreSessionStore } from '@/backup/RestoreEngine';
import { RestoreMode } from '@/backup/types';
import { useAppI18n } from '@/core/i18n';
import {
  SettingsActionButton,
  SettingsBanner,
  SettingsDialog,
  SettingsDivider,
  SettingsGroup,
  SettingsSelectableRow,
  SettingsSubmenuLayout,
} from '@/features/profile/components/SettingsPrimitives';

/**
 * Restore Mode Selection Screen (Merge vs Replace).
 * Explains both modes honestly, protects Replace with explicit confirmation,
 * and preserves existing local data until validation succeeds.
 */
export default function RestoreModeScreen() {
  const { t } = useAppI18n();
  const { authenticatedManifest, preview } = RestoreSessionStore.getState();
  const [mode, setMode] = useState<RestoreMode>(
    RestoreSessionStore.getState().selectedMode,
  );
  const [confirmReplace, setConfirmReplace] = useState(false);

  const launchProgress = (chosenMode: RestoreMode) => {
    RestoreSessionStore.setMode(chosenMode);
    router.replace('/settings/backup/restore/progress');
  };

  const handleContinue = () => {
    if (mode === 'replace') {
      setConfirmReplace(true);
      return;
    }
    launchProgress('merge');
  };

  return (
    <SettingsSubmenuLayout title={t.backup.modeTitle}>
      {!authenticatedManifest || !preview ? (
        <>
          <SettingsBanner message={t.backup.enterPasswordOrKey} tone="error" />
          <SettingsActionButton
            label={t.backup.authTitle}
            onPress={() => router.replace('/settings/backup/restore/auth')}
          />
        </>
      ) : (
        <>
          <SettingsGroup>
            <SettingsSelectableRow
              label={t.backup.modeMerge}
              subtitle={t.backup.modeMergeBody}
              selected={mode === 'merge'}
              onPress={() => setMode('merge')}
            />
            <SettingsDivider />
            <SettingsSelectableRow
              label={t.backup.modeReplace}
              subtitle={t.backup.modeReplaceBody}
              selected={mode === 'replace'}
              onPress={() => setMode('replace')}
            />
          </SettingsGroup>

          <SettingsActionButton
            label={t.backup.startRestore}
            onPress={handleContinue}
          />
        </>
      )}

      <SettingsDialog
        visible={confirmReplace}
        title={t.backup.confirmReplaceTitle}
        message={t.backup.confirmReplaceBody}
        onDismiss={() => setConfirmReplace(false)}
        actions={[
          {
            label: t.backup.modeReplace,
            role: 'destructive',
            onPress: () => {
              setConfirmReplace(false);
              launchProgress('replace');
            },
          },
          {
            label: t.actions.cancel,
            role: 'cancel',
            onPress: () => setConfirmReplace(false),
          },
        ]}
      />
    </SettingsSubmenuLayout>
  );
}
