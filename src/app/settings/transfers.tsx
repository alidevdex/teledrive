import { Directory, File, Paths } from 'expo-file-system';
import {
  Bell,
  FolderPlus,
  FolderSync,
  HardDrive,
  RefreshCw,
  Smartphone,
  Trash2,
  UploadCloud,
  Wifi,
} from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet } from 'react-native';

import { useTeleDriveState } from '@/core/AppStateProvider';
import { formatFileSize } from '@/core/format';
import { useAppI18n } from '@/core/i18n';
import { TeleDriveSettings } from '@/domain/models';
import {
  SettingsActionButton,
  SettingsBanner,
  SettingsDivider,
  SettingsGroup,
  SettingsRow,
  SettingsSubmenuLayout,
  SettingsSwitchRow,
} from '@/features/profile/components/SettingsPrimitives';
import { AutoUploadFolder, AutoUploadManager } from '@/storage/AutoUploadManager';
import { TransferNotificationManager } from '@/storage/TransferNotificationManager';
import { TeleDriveIcons, useTeleDriveTheme } from '@/ui/tokens';

function computeCacheBytes(): number {
  try {
    const dir = new Directory(Paths.cache, 'teledrive_downloads');
    if (!dir.exists) return 0;
    let total = 0;
    for (const entry of dir.list()) {
      if (entry instanceof File) {
        total += entry.size ?? 0;
      }
    }
    return total;
  } catch {
    return 0;
  }
}

/**
 * Upload & Transfer Settings Screen.
 * Contains Automatic Upload (master switch, multi-folder SAF selection, sync status),
 * Upload policies, Android external notification permission controls, and local cache management.
 */
export default function UploadDownloadSettingsScreen() {
  const theme = useTeleDriveTheme();
  const { settings, updateSettings, refreshAll } = useTeleDriveState();
  const { isArabic, t } = useAppI18n();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [autoFolders, setAutoFolders] = useState<AutoUploadFolder[]>([]);
  const [pickingFolder, setPickingFolder] = useState(false);
  const [cacheBytes, setCacheBytes] = useState<number>(() => computeCacheBytes());
  const [cacheClearedNotice, setCacheClearedNotice] = useState(false);

  useEffect(() => {
    const unsub = AutoUploadManager.subscribeFolders(setAutoFolders);
    void AutoUploadManager.refreshPermissionStates().catch(() => {});
    return unsub;
  }, []);

  const handleClearCache = () => {
    try {
      const dir = new Directory(Paths.cache, 'teledrive_downloads');
      if (dir.exists) {
        dir.delete();
      }
      setCacheBytes(0);
      setCacheClearedNotice(true);
    } catch {
      setErrorMessage(
        isArabic ? 'تعذر مسح ذاكرة التخزين المؤقت.' : 'Could not clear local cache.',
      );
    }
  };

  const toggleSetting = async (
    key: keyof TeleDriveSettings,
    value: boolean,
    isNotificationToggle: boolean,
  ) => {
    setErrorMessage(null);
    setPermissionDenied(false);

    try {
      if (isNotificationToggle && value) {
        const granted = await TransferNotificationManager.requestPermission();
        if (!granted) {
          setPermissionDenied(true);
          await updateSettings({ [key]: false } as Partial<TeleDriveSettings>);
          return;
        }
      }
      const nextSettings = { ...settings, [key]: value };
      await updateSettings({ [key]: value } as Partial<TeleDriveSettings>);
      if (key === 'autoUploadEnabled' || key === 'wifiOnlyUploads') {
        await AutoUploadManager.syncSchedule(nextSettings);
        if (key === 'autoUploadEnabled' && value) {
          void AutoUploadManager.syncNow({ onVaultUpdated: refreshAll }).catch(() => {});
        }
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to save transfer setting.',
      );
    }
  };

  const handleAddAutoUploadFolder = async () => {
    if (pickingFolder) return;
    setPickingFolder(true);
    setErrorMessage(null);
    try {
      const added = await AutoUploadManager.pickAndAddFolder();
      if (added && settings.autoUploadEnabled) {
        void AutoUploadManager.syncNow({ onVaultUpdated: refreshAll }).catch(() => {});
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : isArabic
            ? 'تعذر اختيار المجلد.'
            : 'Could not select folder.',
      );
    } finally {
      setPickingFolder(false);
    }
  };

  const handleRemoveAutoUploadFolder = async (uri: string) => {
    setErrorMessage(null);
    try {
      await AutoUploadManager.removeFolder(uri);
      await AutoUploadManager.syncSchedule(settings);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : isArabic
            ? 'تعذر إزالة المجلد.'
            : 'Could not remove folder.',
      );
    }
  };

  const formatFolderStatus = (folder: AutoUploadFolder): string => {
    if (folder.status === 'permission_revoked') {
      return isArabic ? 'تم إلغاء إذن الوصول — أعد تحديد المجلد' : 'Access revoked — re-select folder';
    }
    if (folder.status === 'syncing') {
      return isArabic ? 'جاري المزامنة...' : 'Syncing...';
    }
    if (folder.status === 'error') {
      return folder.lastError || (isArabic ? 'فشل آخر تزامن' : 'Last sync failed');
    }
    if (folder.syncedCount > 0) {
      return isArabic
        ? `تمت مزامنة ${folder.syncedCount} ملف`
        : `${folder.syncedCount} ${folder.syncedCount === 1 ? 'file' : 'files'} synced`;
    }
    return isArabic ? 'جاهز للمزامنة' : 'Ready to sync';
  };

  const sections: {
    key: 'upload' | 'download';
    title: string;
    rows: {
      settingKey: keyof TeleDriveSettings;
      label: string;
      subtitle: string;
      icon: React.ReactNode;
      isNotification?: boolean;
    }[];
  }[] = [
    {
      key: 'upload',
      title: t.settings.uploadSettingsTitle,
      rows: [
        {
          settingKey: 'wifiOnlyUploads',
          label: t.settings.wifiOnly,
          subtitle: t.settings.wifiOnlyUploadSubtitle,
          icon: <Wifi size={20} color={theme.accent} strokeWidth={TeleDriveIcons.strokeWidth} />,
        },
        {
          settingKey: 'autoRetryUploads',
          label: t.settings.autoRetry,
          subtitle: t.settings.autoRetryUploadSubtitle,
          icon: <RefreshCw size={20} color={theme.accent} strokeWidth={TeleDriveIcons.strokeWidth} />,
        },
        {
          settingKey: 'backgroundUploads',
          label: t.settings.backgroundUpload,
          subtitle: t.settings.backgroundTransferSubtitle,
          icon: <Smartphone size={20} color={theme.accent} strokeWidth={TeleDriveIcons.strokeWidth} />,
        },
        {
          settingKey: 'uploadNotifications',
          label: t.settings.uploadNotifications,
          subtitle: t.settings.uploadNotificationsSubtitle,
          icon: <Bell size={20} color={theme.accent} strokeWidth={TeleDriveIcons.strokeWidth} />,
          isNotification: true,
        },
      ],
    },
    {
      key: 'download',
      title: t.settings.downloadSettingsTitle,
      rows: [
        {
          settingKey: 'wifiOnlyDownloads',
          label: t.settings.wifiOnly,
          subtitle: t.settings.wifiOnlyDownloadSubtitle,
          icon: <Wifi size={20} color={theme.accent} strokeWidth={TeleDriveIcons.strokeWidth} />,
        },
        {
          settingKey: 'autoRetryDownloads',
          label: t.settings.autoRetry,
          subtitle: t.settings.autoRetryDownloadSubtitle,
          icon: <RefreshCw size={20} color={theme.accent} strokeWidth={TeleDriveIcons.strokeWidth} />,
        },
        {
          settingKey: 'backgroundDownloads',
          label: t.settings.backgroundDownload,
          subtitle: t.settings.backgroundTransferSubtitle,
          icon: <Smartphone size={20} color={theme.accent} strokeWidth={TeleDriveIcons.strokeWidth} />,
        },
        {
          settingKey: 'downloadNotifications',
          label: t.settings.downloadNotifications,
          subtitle: t.settings.downloadNotificationsSubtitle,
          icon: <Bell size={20} color={theme.accent} strokeWidth={TeleDriveIcons.strokeWidth} />,
          isNotification: true,
        },
      ],
    },
  ];

  return (
    <SettingsSubmenuLayout title={isArabic ? 'الرفع' : 'Upload'}>
      {errorMessage ? <SettingsBanner message={errorMessage} tone="error" /> : null}

      {permissionDenied ? (
        <>
          <SettingsBanner
            message={t.settings.notificationPermissionDenied}
            tone="error"
          />
          <SettingsActionButton
            label={t.settings.openSystemSettings}
            variant="secondary"
            onPress={() => {
              void Linking.openSettings?.();
            }}
          />
        </>
      ) : null}

      {/* Automatic Upload Section */}
      <SettingsGroup title={isArabic ? 'الرفع التلقائي' : 'Automatic Upload'}>
        <SettingsSwitchRow
          icon={
            <UploadCloud
              size={20}
              color={theme.accent}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
          }
          label={isArabic ? 'تفعيل الرفع التلقائي' : 'Automatic Upload'}
          subtitle={
            isArabic
              ? 'رفع الملفات الجديدة تلقائياً من المجلدات المحددة فقط'
              : 'Automatically upload new files from selected folders only'
          }
          value={Boolean(settings.autoUploadEnabled)}
          onValueChange={(next) => {
            void toggleSetting('autoUploadEnabled', next, false);
          }}
        />
        <SettingsDivider insetWithIcon />
        {autoFolders.length === 0 ? (
          <SettingsRow
            icon={
              <FolderSync
                size={20}
                color={theme.textMuted}
                strokeWidth={TeleDriveIcons.strokeWidth}
              />
            }
            label={isArabic ? 'لا توجد مجلدات محددة' : 'No folders selected'}
            subtitle={
              isArabic
                ? 'اختر مجلدات من الجهاز لمزامنة ملفاتها تلقائياً'
                : 'Select device folders to monitor and upload'
            }
          />
        ) : (
          autoFolders.map((folder, idx) => (
            <React.Fragment key={folder.uri}>
              {idx > 0 ? <SettingsDivider insetWithIcon /> : null}
              <SettingsRow
                icon={
                  <FolderSync
                    size={20}
                    color={
                      folder.status === 'permission_revoked' || folder.status === 'error'
                        ? theme.danger
                        : theme.accent
                    }
                    strokeWidth={TeleDriveIcons.strokeWidth}
                  />
                }
                label={folder.name}
                subtitle={formatFolderStatus(folder)}
                trailing={
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={isArabic ? 'إزالة المجلد' : 'Remove folder'}
                    onPress={() => {
                      void handleRemoveAutoUploadFolder(folder.uri);
                    }}
                    hitSlop={8}
                    style={({ pressed }) => [
                      styles.removeBtn,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Trash2
                      size={17}
                      color={theme.danger}
                      strokeWidth={TeleDriveIcons.strokeWidth}
                    />
                  </Pressable>
                }
              />
            </React.Fragment>
          ))
        )}
        <SettingsDivider insetWithIcon />
        <SettingsActionButton
          icon={
            <FolderPlus
              size={18}
              color={theme.textPrimary}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
          }
          label={isArabic ? 'إضافة مجلد' : 'Add folder'}
          variant="secondary"
          disabled={pickingFolder}
          onPress={() => {
            void handleAddAutoUploadFolder();
          }}
        />
      </SettingsGroup>

      {sections.map((section) => (
        <SettingsGroup key={section.key} title={section.title}>
          {section.rows.map((row, idx) => (
            <React.Fragment key={row.settingKey}>
              <SettingsSwitchRow
                icon={row.icon}
                label={row.label}
                subtitle={row.subtitle}
                value={Boolean(settings[row.settingKey])}
                onValueChange={(next) => {
                  void toggleSetting(
                    row.settingKey,
                    next,
                    Boolean(row.isNotification),
                  );
                }}
              />
              {idx < section.rows.length - 1 ? <SettingsDivider insetWithIcon /> : null}
            </React.Fragment>
          ))}
        </SettingsGroup>
      ))}

      {cacheClearedNotice ? (
        <SettingsBanner
          message={
            isArabic
              ? 'تم مسح ذاكرة التخزين المؤقت للملفات.'
              : 'Local decrypted file cache cleared.'
          }
          tone="success"
        />
      ) : null}

      <SettingsGroup title={isArabic ? 'التخزين المؤقت' : 'Local Cache'}>
        <SettingsRow
          icon={
            <HardDrive
              size={20}
              color={theme.accent}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
          }
          label={isArabic ? 'الملفات المؤقتة' : 'Cached files'}
          value={formatFileSize(cacheBytes)}
        />
        <SettingsDivider insetWithIcon />
        <SettingsActionButton
          label={isArabic ? 'مسح ذاكرة التخزين المؤقت' : 'Clear local cache'}
          variant="secondary"
          disabled={cacheBytes === 0}
          onPress={handleClearCache}
        />
      </SettingsGroup>
    </SettingsSubmenuLayout>
  );
}

const styles = StyleSheet.create({
  removeBtn: {
    padding: 6,
  },
  pressed: {
    opacity: 0.65,
  },
});
