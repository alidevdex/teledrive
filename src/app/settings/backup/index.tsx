import { router, useFocusEffect } from 'expo-router';
import {
  Download,
  Eye,
  FolderArchive,
  History,
  KeyRound,
  MoreVertical,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  UploadCloud,
} from 'lucide-react-native';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { BackupEngine } from '@/backup/BackupEngine';
import { BackupRepository } from '@/backup/BackupRepository';
import { RestoreSessionStore } from '@/backup/RestoreEngine';
import { BackupRecord } from '@/backup/types';
import { useTeleDriveState } from '@/core/AppStateProvider';
import { formatFileSize, formatShortDate } from '@/core/format';
import { useAppI18n } from '@/core/i18n';
import { isWebPreviewMode, PREVIEW_BACKUP_RECORDS } from '@/core/webPreviewData';
import {
  formatVerificationStatus,
} from '@/features/backup/backupFormatters';
import {
  SettingsActionButton,
  SettingsBanner,
  SettingsBottomSheet,
  SettingsDialog,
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
 * Redesigned Material 3 Backup & Restore Main Screen.
 *
 * - Backup Overview (real last successful backup metadata, or clean empty state)
 * - Single prominent Create Backup primary action
 * - Inline Backup History list with three-dot (⋮) menu (Restore, View details, Verify integrity, Delete)
 * - Focused Restore & Security navigation without duplicate buttons
 */
export default function BackupOverviewScreen() {
  const theme = useTeleDriveTheme();
  const { isArabic, t } = useAppI18n();
  const { settings } = useTeleDriveState();
  const [records, setRecords] = useState<BackupRecord[]>([]);
  const [lastBackup, setLastBackup] = useState<BackupRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState<BackupRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BackupRecord | null>(null);
  const [feedback, setFeedback] = useState<{
    message: string;
    tone: 'info' | 'success' | 'error';
  } | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      if (isWebPreviewMode()) {
        setRecords((prev) => (prev.length > 0 ? prev : PREVIEW_BACKUP_RECORDS));
        setLastBackup((prev) => prev ?? PREVIEW_BACKUP_RECORDS[0] ?? null);
        return;
      }
      const list = await BackupRepository.listRecords();
      setRecords(list);
      const verified = await BackupRepository.getLastVerifiedBackup();
      setLastBackup(verified ?? list[0] ?? null);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadOverview();
    }, [loadOverview]),
  );

  const handleVerify = async (record: BackupRecord) => {
    setSelectedRecord(null);
    if (isWebPreviewMode()) {
      setFeedback({
        message: isArabic
          ? 'تم التحقق من سلامة النسخة (وضع المعاينة)'
          : 'Integrity verified (Preview Mode)',
        tone: 'success',
      });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const updated = await BackupEngine.verifyBackupRecord(record);
      await loadOverview();
      setFeedback({
        message: formatVerificationStatus(updated.verificationStatus, t),
        tone: updated.verificationStatus === 'verified' ? 'success' : 'error',
      });
    } catch (error) {
      setFeedback({
        message: error instanceof Error ? error.message : t.backup.failedLabel,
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
    if (isWebPreviewMode()) {
      setRecords((prev) => {
        const next = prev.filter((r) => r.id !== target.id);
        setLastBackup(next[0] ?? null);
        return next;
      });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await BackupEngine.deleteBackup(target);
      await loadOverview();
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
    <SettingsSubmenuLayout title={t.backup.mainTitle}>
      {feedback ? (
        <SettingsBanner message={feedback.message} tone={feedback.tone} />
      ) : null}

      {/* 1. Backup Overview */}
      <SettingsGroup title={t.backup.sectionOverview}>
        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator color={theme.accent} />
          </View>
        ) : lastBackup ? (
          <>
            <SettingsRow
              label={t.backup.lastBackup}
              value={formatShortDate(lastBackup.createdAt)}
            />
            <SettingsDivider />
            <SettingsRow
              label={t.backup.backupSize}
              value={formatFileSize(lastBackup.sizeBytes)}
            />
            <SettingsDivider />
            <SettingsRow
              label={t.backup.status}
              value={formatVerificationStatus(lastBackup.verificationStatus, t)}
            />
            <SettingsDivider />
            <SettingsRow
              label={t.backup.formatVersion}
              value={`v${lastBackup.formatVersion} · ${lastBackup.algorithm}`}
            />
          </>
        ) : (
          <View style={styles.emptyBox}>
            <FolderArchive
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
        )}
      </SettingsGroup>

      {/* 2. Primary Action */}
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

      {/* 3. Backup History with 3-dot Menu */}
      {records.length > 0 ? (
        <SettingsGroup title={t.backup.backupHistory}>
          {records.slice(0, 5).map((rec, idx) => (
            <React.Fragment key={rec.id}>
              {idx > 0 ? <SettingsDivider /> : null}
              <SettingsRow
                label={rec.name}
                subtitle={`${formatShortDate(rec.createdAt)} · ${formatFileSize(rec.sizeBytes)} · v${rec.formatVersion} · ${formatVerificationStatus(rec.verificationStatus, t)}`}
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
            </React.Fragment>
          ))}
          {records.length > 5 ? (
            <>
              <SettingsDivider />
              <SettingsNavigationRow
                icon={
                  <History
                    size={18}
                    color={theme.accent}
                    strokeWidth={TeleDriveIcons.strokeWidth}
                  />
                }
                label={isArabic ? 'عرض كل النسخ' : 'View all backups'}
                value={String(records.length)}
                onPress={() => router.push('/settings/backup/history')}
              />
            </>
          ) : null}
        </SettingsGroup>
      ) : null}

      {/* 4. Restore */}
      <SettingsGroup title={t.backup.sectionRestoreOverview}>
        <SettingsNavigationRow
          icon={
            <Search
              size={19}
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
              size={19}
              color={theme.accent}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
          }
          label={t.backup.importLocalBackup}
          onPress={() => router.push('/settings/backup/restore/import')}
        />
      </SettingsGroup>

      {/* 5. Settings & Recovery Key */}
      <SettingsGroup title={t.backup.sectionSecurityOverview}>
        <SettingsNavigationRow
          icon={
            <KeyRound
              size={19}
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
        <SettingsDivider insetWithIcon />
        <SettingsNavigationRow
          icon={
            <Settings
              size={19}
              color={theme.accent}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
          }
          label={t.backup.backupSettings}
          onPress={() => router.push('/settings/backup/settings')}
        />
      </SettingsGroup>

      {/* Three-Dot Context Menu Sheet for Backup Items */}
      <SettingsBottomSheet
        visible={selectedRecord !== null}
        title={selectedRecord?.name}
        onClose={() => setSelectedRecord(null)}
      >
        {selectedRecord ? (
          <>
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
                <Trash2
                  size={18}
                  color={theme.danger}
                  strokeWidth={TeleDriveIcons.strokeWidth}
                />
              }
              label={t.backup.deleteBackup}
              destructive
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
        title={t.backup.deleteBackup}
        message={deleteTarget?.name ?? ''}
        onDismiss={() => setDeleteTarget(null)}
        actions={[
          {
            label: t.actions.delete,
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
    paddingVertical: TeleDriveSpacing.lg,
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
