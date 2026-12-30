import { router, useFocusEffect } from 'expo-router';
import {
  CheckCircle2,
  Download,
  Eye,
  FileUp,
  History,
  MoreVertical,
  ShieldCheck,
  Trash2,
} from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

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
  SettingsBottomSheet,
  SettingsDialog,
  SettingsDivider,
  SettingsGroup,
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
 * Backup History Screen.
 * Displays actual recorded `.tdbackup` entries with View Details, Verify,
 * Restore, Export, and Delete actions protected by confirmations.
 */
export default function BackupHistoryScreen() {
  const theme = useTeleDriveTheme();
  const { t } = useAppI18n();
  const [records, setRecords] = useState<BackupRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState<BackupRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BackupRecord | null>(null);
  const [feedback, setFeedback] = useState<{
    message: string;
    tone: 'info' | 'success' | 'error';
  } | null>(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const list = await BackupRepository.listRecords();
      setRecords(list);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadHistory();
    }, [loadHistory]),
  );

  const handleVerify = async (record: BackupRecord) => {
    setSelectedRecord(null);
    setBusy(true);
    setFeedback(null);
    try {
      const updated = await BackupEngine.verifyBackupRecord(record);
      await loadHistory();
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

  const handleExport = async (record: BackupRecord) => {
    setSelectedRecord(null);
    setBusy(true);
    setFeedback(null);
    try {
      await BackupEngine.exportBackup(record);
      setFeedback({ message: t.backup.exportSuccess, tone: 'success' });
    } catch (error) {
      setFeedback({
        message: error instanceof Error ? error.message : 'Export cancelled.',
        tone: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = (record: BackupRecord) => {
    setSelectedRecord(null);
    RestoreSessionStore.selectBackup(record);
    router.push('/settings/backup/restore/auth');
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    setBusy(true);
    setFeedback(null);
    try {
      await BackupEngine.deleteBackup(target);
      await loadHistory();
    } catch (error) {
      setFeedback({
        message: error instanceof Error ? error.message : 'Failed to delete backup.',
        tone: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsSubmenuLayout title={t.backup.historyTitle}>
      {feedback ? (
        <SettingsBanner message={feedback.message} tone={feedback.tone} />
      ) : null}

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator color={theme.accent} />
        </View>
      ) : records.length === 0 ? (
        <>
          <SettingsGroup>
            <View style={styles.emptyBox}>
              <History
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
          <SettingsActionButton
            label={t.backup.createNow}
            onPress={() => router.push('/settings/backup/create')}
          />
        </>
      ) : (
        <SettingsGroup title={t.backup.availableBackups}>
          {records.map((rec, idx) => (
            <React.Fragment key={rec.id}>
              <SettingsRow
                label={rec.name}
                subtitle={`${formatShortDate(rec.createdAt)} · ${formatFileSize(rec.sizeBytes)} · ${formatBackupDestination(rec.destination, t)} · v${rec.formatVersion} · ${formatVerificationStatus(rec.verificationStatus, t)}`}
                trailing={
                  <MoreVertical
                    size={18}
                    color={theme.textMuted}
                    strokeWidth={TeleDriveIcons.strokeWidth}
                  />
                }
                disabled={busy}
                onPress={() => setSelectedRecord(rec)}
              />
              {idx < records.length - 1 ? <SettingsDivider /> : null}
            </React.Fragment>
          ))}
        </SettingsGroup>
      )}

      <SettingsBottomSheet
        visible={selectedRecord !== null}
        title={selectedRecord?.name}
        onClose={() => setSelectedRecord(null)}
      >
        {selectedRecord ? (
          <>
            <SettingsRow
              icon={
                <Eye
                  size={18}
                  color={theme.accent}
                  strokeWidth={TeleDriveIcons.strokeWidth}
                />
              }
              label={t.backup.viewDetails}
              onPress={() => {
                const id = selectedRecord.id;
                setSelectedRecord(null);
                router.push({
                  pathname: '/settings/backup/details',
                  params: { backupId: id },
                });
              }}
            />
            <SettingsDivider />
            <SettingsRow
              icon={
                <ShieldCheck
                  size={18}
                  color={theme.accent}
                  strokeWidth={TeleDriveIcons.strokeWidth}
                />
              }
              label={t.backup.verifyBackup}
              onPress={() => {
                void handleVerify(selectedRecord);
              }}
            />
            <SettingsDivider />
            <SettingsRow
              icon={
                <Download
                  size={18}
                  color={theme.accent}
                  strokeWidth={TeleDriveIcons.strokeWidth}
                />
              }
              label={t.backup.restoreBackup}
              onPress={() => handleRestore(selectedRecord)}
            />
            <SettingsDivider />
            <SettingsRow
              icon={
                <FileUp
                  size={18}
                  color={theme.accent}
                  strokeWidth={TeleDriveIcons.strokeWidth}
                />
              }
              label={t.backup.exportBackup}
              onPress={() => {
                void handleExport(selectedRecord);
              }}
            />
            <SettingsDivider />
            <SettingsRow
              icon={
                <Trash2
                  size={18}
                  color={theme.danger}
                  strokeWidth={TeleDriveIcons.strokeWidth}
                />
              }
              label={t.backup.deleteBackup}
              onPress={() => {
                const target = selectedRecord;
                setSelectedRecord(null);
                setDeleteTarget(target);
              }}
            />
          </>
        ) : null}
      </SettingsBottomSheet>

      <SettingsDialog
        visible={deleteTarget !== null}
        title={t.backup.confirmDeleteTitle}
        message={t.backup.confirmDeleteBody}
        onDismiss={() => setDeleteTarget(null)}
        actions={[
          {
            label: t.backup.deleteBackup,
            role: 'destructive',
            onPress: () => {
              void confirmDelete();
            },
          },
          {
            label: t.actions.cancel,
            role: 'cancel',
            onPress: () => setDeleteTarget(null),
          },
        ]}
      />
    </SettingsSubmenuLayout>
  );
}

const styles = StyleSheet.create({
  centerBox: {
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
