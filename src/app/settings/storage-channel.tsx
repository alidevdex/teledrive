import * as DocumentPicker from 'expo-document-picker';
import {
  Camera,
  Copy,
  FolderLock,
  Pencil,
  ShieldCheck,
} from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, TextInput, View } from 'react-native';

import { useTeleDriveState } from '@/core/AppStateProvider';
import { useAppI18n } from '@/core/i18n';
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
import { StorageChannelManager } from '@/telegram/StorageChannelManager';
import {
  TelegramClient,
  TelegramStorageChannelInfo,
} from '@/telegram/TelegramClient';
import {
  TeleDriveIcons,
  TeleDriveRadii,
  TeleDriveSpacing,
  TeleDriveTypography,
  useTeleDriveTheme,
} from '@/ui/tokens';

/**
 * Dedicated Storage Channel Settings Screen.
 * Manages the linked private Telegram storage channel (name, ID, rename, photo, delete)
 * without duplicating controls inside the main Account screen.
 */
export default function StorageChannelSettingsScreen() {
  const theme = useTeleDriveTheme();
  const { rtl, t } = useAppI18n();
  const { account, refreshAll } = useTeleDriveState();

  const [channelInfo, setChannelInfo] = useState<TelegramStorageChannelInfo | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [feedback, setFeedback] = useState<{
    message: string;
    tone: 'info' | 'error' | 'success';
  } | null>(null);

  useEffect(() => {
    if (!account.connected) return;
    let cancelled = false;
    StorageChannelManager.getLinkedChannelInfo()
      .then((info) => {
        if (!cancelled) setChannelInfo(info);
      })
      .catch(() => {
        if (!cancelled) setChannelInfo(null);
      });
    return () => {
      cancelled = true;
    };
  }, [account.connected]);

  const effectiveChannelId = channelInfo?.channelId ?? account.storageChannelId;
  const effectiveChannelName =
    channelInfo?.title ?? account.storageChannelTitle ?? t.settings.channelNotLinked;

  const handleCopyChannelId = async () => {
    if (!effectiveChannelId) return;
    const copied = await TelegramClient.copyToClipboard(effectiveChannelId);
    if (copied) {
      setFeedback({ message: t.settings.channelIdCopied, tone: 'success' });
    }
  };

  const handleInitializeOrVerify = async () => {
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const verified = await StorageChannelManager.ensureReadyChannel();
      setChannelInfo(verified);
      await refreshAll();
      setFeedback({ message: t.settings.channelVerified, tone: 'success' });
    } catch (error) {
      setFeedback({
        message:
          error instanceof Error ? error.message : t.settings.channelNotLinked,
        tone: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleOpenRename = () => {
    setDraftName(channelInfo?.title ?? account.storageChannelTitle ?? 'TeleDrive Storage');
    setRenameOpen(true);
  };

  const handleSaveRename = async () => {
    const clean = draftName.trim();
    if (!clean || !effectiveChannelId || busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const updated = await TelegramClient.updateChannelTitle(
        effectiveChannelId,
        clean,
      );
      setChannelInfo(updated);
      setRenameOpen(false);
      await refreshAll();
      setFeedback({ message: t.settings.channelUpdated, tone: 'success' });
    } catch (error) {
      setFeedback({
        message:
          error instanceof Error ? error.message : 'Unable to update channel name.',
        tone: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleChangePhoto = async () => {
    if (!effectiveChannelId || busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: 'image/*',
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (picked.canceled || !picked.assets || picked.assets.length === 0) {
        return;
      }
      const updated = await TelegramClient.updateChannelPhoto(
        effectiveChannelId,
        picked.assets[0].uri,
      );
      setChannelInfo(updated);
      await refreshAll();
      setFeedback({ message: t.settings.channelPhotoUpdated, tone: 'success' });
    } catch (error) {
      setFeedback({
        message:
          error instanceof Error ? error.message : 'Unable to update channel photo.',
        tone: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteChannel = async () => {
    if (!effectiveChannelId || busy) return;
    setConfirmDelete(false);
    setBusy(true);
    setFeedback(null);
    try {
      await TelegramClient.deleteStorageChannel(effectiveChannelId);
      await StorageChannelManager.clearChannelBinding();
      setChannelInfo(null);
      await refreshAll();
      setFeedback({ message: t.settings.channelDeleted, tone: 'info' });
    } catch (error) {
      setFeedback({
        message:
          error instanceof Error ? error.message : 'Unable to delete channel.',
        tone: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsSubmenuLayout title={t.settings.storageChannelTitle}>
      {feedback ? (
        <SettingsBanner message={feedback.message} tone={feedback.tone} />
      ) : null}

      <SettingsGroup>
        <View
          style={[
            styles.channelHeader,
            { flexDirection: rtl ? 'row-reverse' : 'row' },
          ]}
        >
          {channelInfo?.photoUri ? (
            <Image
              source={{ uri: channelInfo.photoUri }}
              style={[styles.photoImg, { borderColor: theme.borderAccent }]}
            />
          ) : (
            <View
              style={[
                styles.photoFallback,
                {
                  backgroundColor: theme.accentTint,
                  borderColor: theme.borderAccent,
                },
              ]}
            >
              <FolderLock
                size={24}
                color={theme.accent}
                strokeWidth={TeleDriveIcons.strokeWidth}
              />
            </View>
          )}
          <View style={styles.headerText}>
            <Text
              numberOfLines={1}
              style={[
                styles.headerName,
                { color: theme.textPrimary, textAlign: rtl ? 'right' : 'left' },
              ]}
            >
              {effectiveChannelId ? effectiveChannelName : t.settings.channelNotLinked}
            </Text>
            <Text
              numberOfLines={1}
              style={[
                styles.headerSub,
                { color: theme.textMuted, textAlign: rtl ? 'right' : 'left' },
              ]}
            >
              {t.settings.privateChannel}
            </Text>
          </View>
        </View>
        <SettingsDivider />
        <SettingsRow label={t.settings.channelName} value={effectiveChannelName} />
        <SettingsDivider />
        <SettingsRow
          label={t.settings.channelId}
          value={effectiveChannelId ?? '—'}
          subtitle={effectiveChannelId ? t.settings.tapToCopy : undefined}
          trailing={
            effectiveChannelId ? (
              <Copy
                size={16}
                color={theme.accentSecondary}
                strokeWidth={TeleDriveIcons.strokeWidth}
              />
            ) : undefined
          }
          onPress={effectiveChannelId ? handleCopyChannelId : undefined}
        />
      </SettingsGroup>

      {account.connected ? (
        <SettingsGroup>
          {effectiveChannelId ? (
            <>
              <SettingsNavigationRow
                icon={
                  <Pencil
                    size={20}
                    color={theme.accent}
                    strokeWidth={TeleDriveIcons.strokeWidth}
                  />
                }
                label={t.settings.changeChannelName}
                disabled={busy}
                onPress={handleOpenRename}
              />
              <SettingsDivider insetWithIcon />
              <SettingsNavigationRow
                icon={
                  <Camera
                    size={20}
                    color={theme.accent}
                    strokeWidth={TeleDriveIcons.strokeWidth}
                  />
                }
                label={t.settings.changeChannelPhoto}
                disabled={busy}
                onPress={handleChangePhoto}
              />
              <SettingsDivider insetWithIcon />
              <SettingsRow
                icon={
                  <ShieldCheck
                    size={20}
                    color={theme.accent}
                    strokeWidth={TeleDriveIcons.strokeWidth}
                  />
                }
                label={t.settings.verifyChannel}
                disabled={busy}
                onPress={handleInitializeOrVerify}
              />
            </>
          ) : (
            <SettingsNavigationRow
              icon={
                <ShieldCheck
                  size={20}
                  color={theme.accent}
                  strokeWidth={TeleDriveIcons.strokeWidth}
                />
              }
              label={t.settings.initializeChannel}
              disabled={busy}
              onPress={handleInitializeOrVerify}
            />
          )}
        </SettingsGroup>
      ) : null}

      {account.connected && effectiveChannelId ? (
        <SettingsGroup>
          <SettingsActionButton
            label={t.settings.deleteChannel}
            variant="destructive"
            disabled={busy}
            onPress={() => setConfirmDelete(true)}
          />
        </SettingsGroup>
      ) : null}

      <SettingsBottomSheet
        visible={renameOpen}
        title={t.settings.changeChannelName}
        onClose={() => setRenameOpen(false)}
      >
        <View style={styles.sheetStack}>
          <TextInput
            value={draftName}
            onChangeText={setDraftName}
            placeholder={t.settings.channelName}
            placeholderTextColor={theme.textMuted}
            autoFocus
            returnKeyType="done"
            onSubmitEditing={handleSaveRename}
            style={[
              styles.input,
              {
                backgroundColor: theme.surfaceElevated,
                borderColor: theme.borderSubtle,
                color: theme.textPrimary,
                textAlign: rtl ? 'right' : 'left',
              },
            ]}
          />
          <SettingsActionButton
            label={t.actions.save}
            variant="primary"
            disabled={busy || !draftName.trim()}
            onPress={handleSaveRename}
          />
        </View>
      </SettingsBottomSheet>

      <SettingsDialog
        visible={confirmDelete}
        title={t.settings.deleteChannelConfirmTitle}
        message={t.settings.deleteChannelConfirmMessage}
        onDismiss={() => setConfirmDelete(false)}
        actions={[
          {
            label: t.settings.deleteChannel,
            role: 'destructive',
            onPress: handleDeleteChannel,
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
  channelHeader: {
    alignItems: 'center',
    gap: TeleDriveSpacing.md,
    paddingHorizontal: TeleDriveSpacing.md,
    paddingVertical: 14,
  },
  photoImg: {
    width: 52,
    height: 52,
    borderRadius: TeleDriveRadii.pill,
    borderWidth: 1,
  },
  photoFallback: {
    width: 52,
    height: 52,
    borderRadius: TeleDriveRadii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    flex: 1,
    gap: 3,
  },
  headerName: {
    ...TeleDriveTypography.titleMedium,
    writingDirection: 'auto',
  },
  headerSub: {
    ...TeleDriveTypography.caption,
    writingDirection: 'auto',
  },
  sheetStack: {
    gap: TeleDriveSpacing.md,
    paddingBottom: TeleDriveSpacing.sm,
  },
  input: {
    height: 46,
    borderRadius: TeleDriveRadii.sm,
    borderWidth: 1,
    paddingHorizontal: TeleDriveSpacing.md,
    ...TeleDriveTypography.callout,
  },
});
