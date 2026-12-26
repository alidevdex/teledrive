import { router } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { RestoreEngine, RestoreSessionStore } from '@/backup/RestoreEngine';
import { RestoreProgressUpdate, RestoreStage } from '@/backup/types';
import { useTeleDriveState } from '@/core/AppStateProvider';
import { useAppI18n } from '@/core/i18n';
import { formatRestoreStage } from '@/features/backup/backupFormatters';
import {
  SettingsActionButton,
  SettingsBanner,
  SettingsDivider,
  SettingsGroup,
  SettingsRow,
  SettingsSubmenuLayout,
} from '@/features/profile/components/SettingsPrimitives';
import { TeleDriveSpacing, TeleDriveTypography, useTeleDriveTheme } from '@/ui/tokens';

const ORDERED_STAGES: RestoreStage[] = [
  'downloading_backup',
  'authenticating_backup',
  'decrypting_metadata',
  'validating_manifest',
  'checking_telegram_references',
  'rebuilding_library',
  'verifying_restoration',
];

/**
 * Restore Progress Screen.
 * Runs `RestoreEngine.executeRestore` once with duplicate-job prevention, displays
 * real stage-by-stage state, and advances to Restore Result only on verified completion.
 */
export default function RestoreProgressScreen() {
  const theme = useTeleDriveTheme();
  const { t } = useAppI18n();
  const { refreshAll } = useTeleDriveState();
  const startedRef = useRef(false);

  const [update, setUpdate] = useState<RestoreProgressUpdate>({
    stage: 'downloading_backup',
    progress: 0.05,
  });
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (startedRef.current) return;
    const { authenticatedManifest, selectedMode } = RestoreSessionStore.getState();
    if (!authenticatedManifest || RestoreEngine.isRestoreRunning()) {
      return;
    }
    startedRef.current = true;

    (async () => {
      try {
        await RestoreEngine.executeRestore({
          mode: selectedMode,
          onProgress: setUpdate,
        });
        await refreshAll();
        router.replace('/settings/backup/restore/result');
      } catch (error) {
        setErrorMessage(
          error instanceof Error ? error.message : 'Restoration failed.',
        );
      }
    })();
  }, [refreshAll]);

  const currentIdx = ORDERED_STAGES.indexOf(update.stage);

  return (
    <SettingsSubmenuLayout title={t.backup.progressTitle}>
      {errorMessage ? <SettingsBanner message={errorMessage} tone="error" /> : null}

      <SettingsGroup title={formatRestoreStage(update.stage, t)}>
        <View style={styles.progressBox}>
          {!errorMessage ? (
            <ActivityIndicator size="large" color={theme.accent} />
          ) : null}
          <Text style={[styles.pctText, { color: theme.textPrimary }]}>
            {`${Math.round(update.progress * 100)}%`}
          </Text>
        </View>
      </SettingsGroup>

      <SettingsGroup>
        {ORDERED_STAGES.map((stage, idx) => {
          const stateLabel =
            errorMessage && idx === currentIdx
              ? t.backup.stageFailed
              : currentIdx > idx || update.stage === 'completed'
                ? '✓'
                : idx === currentIdx
                  ? '...'
                  : '—';
          return (
            <React.Fragment key={stage}>
              <SettingsRow
                label={formatRestoreStage(stage, t)}
                value={stateLabel}
              />
              {idx < ORDERED_STAGES.length - 1 ? <SettingsDivider /> : null}
            </React.Fragment>
          );
        })}
      </SettingsGroup>

      {errorMessage ? (
        <SettingsActionButton
          label={t.backup.done}
          onPress={() => router.replace('/settings/backup')}
        />
      ) : null}
    </SettingsSubmenuLayout>
  );
}

const styles = StyleSheet.create({
  progressBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: TeleDriveSpacing.lg,
    gap: TeleDriveSpacing.sm,
  },
  pctText: {
    ...TeleDriveTypography.titleMedium,
  },
});
