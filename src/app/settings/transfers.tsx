import { Directory, File, Paths } from 'expo-file-system';
import { Bell, HardDrive, RefreshCw, Smartphone, Wifi } from 'lucide-react-native';
import React, { useState } from 'react';
import { Linking } from 'react-native';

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
 * Combined BitChord-aligned Upload & Download Settings screen.
 * Presents Upload Settings and Download Settings side-by-side in separate
 * grouped cards, wired cleanly to TransferCoordinator and the shared
 * TeleDriveTransferNotifier Android notification system.
 */
export default function UploadDownloadSettingsScreen() {
  const theme = useTeleDriveTheme();
  const { settings, updateSettings } = useTeleDriveState();
  const { isArabic, t } = useAppI18n();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [cacheBytes, setCacheBytes] = useState<number>(() => computeCacheBytes());
  const [cacheClearedNotice, setCacheClearedNotice] = useState(false);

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
          return;
        }
      }
      await updateSettings({ [key]: value } as Partial<TeleDriveSettings>);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Failed to save transfer setting.',
      );
    }
  };

  const sections: Array<{
    key: 'upload' | 'download';
    title: string;
    rows: Array<{
      settingKey: keyof TeleDriveSettings;
      label: string;
      subtitle: string;
      icon: React.ReactNode;
      isNotification?: boolean;
    }>;
  }> = [
    {
      key: 'upload',
      title: t.settings.groupUploadSettings,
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
      title: t.settings.groupDownloadSettings,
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
    <SettingsSubmenuLayout title={t.settings.transfersTitle}>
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
