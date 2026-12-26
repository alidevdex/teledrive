import { router, useLocalSearchParams } from 'expo-router';
import {
  Download,
  FileUp,
  ShieldCheck,
  Trash2,
} from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { BackupEngine } from '@/backup/BackupEngine';
import { BackupRepository } from '@/backup/BackupRepository';
import { RestoreSessionStore } from '@/backup/RestoreEngine';
import { BackupRecord } from '@/backup/types';
import { formatFileSize, formatShortDate } from '@/core/format';
import { useAppI18n } from '@/core/i18n';
import {
  formatBackupDestination,
  formatVerificationStatus,
} from '@/features/backup/backupFormatters';
import {
  SettingsActionButton,
  SettingsBanner,
  SettingsDialog,
  SettingsDivider,
  SettingsGroup,
  SettingsRow,
  SettingsSubmenuLayout,
} from '@/features/profile/components/SettingsPrimitives';
import { TeleDriveIcons, TeleDriveSpacing, useTeleDriveTheme } from '@/ui/tokens';

/**
 * Backup Details Screen.
 * Shows envelope metadata ONLY—never reveals encrypted file/folder metadata
 * prior to explicit Restore Authentication.
 */
export default function BackupDetailsScreen() {
  const { backupId } = useLocalSearchParams<{ backupId?: string }>();
  const theme = useTeleDriveTheme();
  const { t } = useAppI18n();
  const [record, setRecord] = useState<BackupRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [feedback, setFeedback] = useState<{
    message: string;
    tone: 'info' | 'success' | 'error';
  } | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const rec = backupId
          ? await BackupRepository.getById(backupId)
          : RestoreSessionStore.getState().selectedBackup;
        if (active) setRecord(rec);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [backupId]);

  const handleVerify = async () => {
    if (!record || busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const updated = await BackupEngine.verifyBackupRecord(record);
      setRecord(updated);
      setFeedback({
        message: formatVerificationStatus(updated.verificationStatus, t),
        tone: updated.verificationStatus === 'verified' ? 'success' : 'error',
      });
    } catch (error) {
      setFeedback({
        message:
          error instanceof Error ? error.message : t.backup.failedLabel,
        tone: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleExport = async () => {
    if (!record || busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      await BackupEngine.exportBackup(record);
      setFeedback({ message: t.backup.exportSuccess, tone: 'success' });
    } catch (error) {
      setFeedback({
        message: error instanceof Error ? error.message : 'Export failed.',
        tone: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!record || busy) return;
    setConfirmDelete(false);
    setBusy(true);
    try {
      await BackupEngine.deleteBackup(record);
      router.back();
    } catch (error) {
      setFeedback({
        message: error instanceof Error ? error.message : 'Delete failed.',
        tone: 'error',
      });
      setBusy(false);
    }
  };

  return (
    <SettingsSubmenuLayout title={t.backup.detailsTitle}>
      {feedback ? (
        <SettingsBanner message={feedback.message} tone={feedback.tone} />
      ) : null}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={theme.accent} />
        </View>
      ) : !record ? (
        <SettingsBanner message={t.backup.noBackupsTitle} tone="error" />
      ) : (
        <>
          <SettingsGroup>
            <SettingsRow label={t.backup.identifier} value={record.id} />
            <SettingsDivider />
            <SettingsRow
              label={t.backup.creationDate}
              value={formatShortDate(record.createdAt)}
            />
            <SettingsDivider />
            <SettingsRow
              label={t.backup.backupSize}
              value={formatFileSize(record.sizeBytes)}
            />
            <SettingsDivider />
            <SettingsRow
              label={t.backup.destination}
              value={formatBackupDestination(record.destination, t)}
            />
            <SettingsDivider />
            <SettingsRow
              label={t.backup.formatVersion}
              value={`v${record.formatVersion}`}
            />
            <SettingsDivider />
            <SettingsRow
              label={t.backup.encryptionAlgorithm}
              value={record.algorithm}
            />
            <SettingsDivider />
            <SettingsRow
              label={t.backup.verificationStatus}
              value={formatVerificationStatus(record.verificationStatus, t)}
            />
          </SettingsGroup>

          <SettingsActionButton
            label={t.backup.restoreBackup}
            disabled={busy}
            icon={
              <Download
                size={18}
                color={theme.onAccent}
                strokeWidth={TeleDriveIcons.strokeWidth}
              />
            }
            onPress={() => {
              RestoreSessionStore.selectBackup(record);
              router.push('/settings/backup/restore/auth');
            }}
          />

          <SettingsGroup>
            <SettingsRow
              icon={
                <ShieldCheck
                  size={20}
                  color={theme.accent}
                  strokeWidth={TeleDriveIcons.strokeWidth}
                />
              }
              label={t.backup.verifyBackup}
              disabled={busy}
              onPress={() => {
                void handleVerify();
              }}
            />
            <SettingsDivider insetWithIcon />
            <SettingsRow
              icon={
                <FileUp
                  size={20}
                  color={theme.accent}
                  strokeWidth={TeleDriveIcons.strokeWidth}
                />
              }
              label={t.backup.exportBackup}
              disabled={busy}
              onPress={() => {
                void handleExport();
              }}
            />
            <SettingsDivider insetWithIcon />
            <SettingsActionButton
              label={t.backup.deleteBackup}
              variant="destructive"
              disabled={busy}
              icon={
                <Trash2
                  size={18}
                  color={theme.danger}
                  strokeWidth={TeleDriveIcons.strokeWidth}
                />
              }
              onPress={() => setConfirmDelete(true)}
            />
          </SettingsGroup>
        </>
      )}

      <SettingsDialog
        visible={confirmDelete}
        title={t.backup.confirmDeleteTitle}
        message={t.backup.confirmDeleteBody}
        onDismiss={() => setConfirmDelete(false)}
        actions={[
          {
            label: t.backup.deleteBackup,
            role: 'destructive',
            onPress: () => {
              void handleDelete();
            },
          },
          {
            label: t.actions.cancel,
            role: 'cancel',
            onPress: () => setConfirmDelete(false),
          },
        ]}
      />
    </SettingsSubmenuLayout>
  );
}

const styles = StyleSheet.create({
  center: {
    paddingVertical: TeleDriveSpacing.xl,
    alignItems: 'center',
  },
});
