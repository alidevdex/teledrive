import { router } from 'expo-router';
import {
  Copy,
  FolderLock,
  LogIn,
  RefreshCw,
  User,
} from 'lucide-react-native';
import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { useTeleDriveState } from '@/core/AppStateProvider';
import { useAppI18n } from '@/core/i18n';
import {
  SettingsActionButton,
  SettingsBanner,
  SettingsDialog,
  SettingsDivider,
  SettingsGroup,
  SettingsNavigationRow,
  SettingsRow,
  SettingsSubmenuLayout,
} from '@/features/profile/components/SettingsPrimitives';
import { TelegramClient } from '@/telegram/TelegramClient';
import {
  TeleDriveIcons,
  TeleDriveRadii,
  TeleDriveSpacing,
  TeleDriveTypography,
  useTeleDriveTheme,
} from '@/ui/tokens';

/**
 * Masks sensitive middle digits of an authenticated phone number while preserving
 * the country prefix and trailing 4 digits for recognition.
 */
export function maskPhoneNumber(phone: string | null | undefined): string {
  if (!phone) return '—';
  const trimmed = phone.trim();
  if (trimmed.length <= 6) return '••••••';
  const prefixLen = trimmed.startsWith('+') ? 3 : 2;
  const prefix = trimmed.slice(0, prefixLen);
  const suffix = trimmed.slice(-4);
  const maskedCount = Math.max(4, trimmed.length - prefixLen - 4);
  return `${prefix} ${'•'.repeat(Math.min(6, maskedCount))} ${suffix}`;
}

/**
 * Telegram Account Settings Screen (BitChord-inspired).
 *
 * Focused exclusively on Account identity, Storage Channel navigation, and Account Actions.
 */
export default function TelegramConnectionSettingsScreen() {
  const theme = useTeleDriveTheme();
  const { rtl, t } = useAppI18n();
  const { account, refreshAll, resetAuthPrompt } = useTeleDriveState();
  const [busy, setBusy] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [feedback, setFeedback] = useState<{
    message: string;
    tone: 'info' | 'error' | 'success';
  } | null>(null);

  const fullName =
    [account.firstName, account.lastName].filter(Boolean).join(' ') ||
    account.displayName ||
    t.profile.telegramAccount;
  const usernameDisplay = account.username ? `@${account.username}` : '—';
  const phoneDisplay = maskPhoneNumber(account.phoneNumber);

  const handleCopyUserId = async () => {
    if (!account.userId) return;
    const copied = await TelegramClient.copyToClipboard(account.userId);
    if (copied) {
      setFeedback({ message: t.settings.userIdCopied, tone: 'success' });
    }
  };

  const handleRefresh = async () => {
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      await refreshAll();
      setFeedback({
        message: t.settings.statusUpdated,
        tone: 'success',
      });
    } catch (error) {
      setFeedback({
        message:
          error instanceof Error ? error.message : t.settings.statusConnectionError,
        tone: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const performSignOut = async () => {
    if (busy) return;
    setConfirmSignOut(false);
    setBusy(true);
    setFeedback(null);
    try {
      await TelegramClient.logout();
      resetAuthPrompt();
      await refreshAll();
      router.replace('/auth');
    } catch (error) {
      setFeedback({
        message:
          error instanceof Error ? error.message : t.settings.statusConnectionError,
        tone: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsSubmenuLayout title={t.settings.telegramTitle}>
      {feedback ? (
        <SettingsBanner message={feedback.message} tone={feedback.tone} />
      ) : null}

      {/* Section 1: Telegram Account (Profile Header + Account Details + Connection Info) */}
      <SettingsGroup title={t.settings.groupAccount}>
        <View
          style={[
            styles.profileHeader,
            { flexDirection: rtl ? 'row-reverse' : 'row' },
          ]}
        >
          {account.profilePhotoUri ? (
            <Image
              source={{ uri: account.profilePhotoUri }}
              style={[styles.avatarImg, { borderColor: theme.borderAccent }]}
            />
          ) : (
            <View
              style={[
                styles.avatarFallback,
                {
                  backgroundColor: theme.accentTint,
                  borderColor: theme.borderAccent,
                },
              ]}
            >
              <User
                size={24}
                color={theme.accent}
                strokeWidth={TeleDriveIcons.strokeWidth}
              />
            </View>
          )}
          <View style={styles.profileMeta}>
            <Text
              numberOfLines={1}
              style={[
                styles.profileName,
                { color: theme.textPrimary, textAlign: rtl ? 'right' : 'left' },
              ]}
            >
              {account.connected ? fullName : t.profile.notSignedIn}
            </Text>
            {account.username ? (
              <Text
                numberOfLines={1}
                style={[
                  styles.profileSub,
                  { color: theme.textMuted, textAlign: rtl ? 'right' : 'left' },
                ]}
              >
                @{account.username}
              </Text>
            ) : null}
          </View>
        </View>
      </SettingsGroup>

      <SettingsGroup title={t.settings.groupAccountDetails}>
        <SettingsRow
          label={t.settings.firstName}
          value={account.firstName ?? '—'}
        />
        <SettingsDivider />
        <SettingsRow
          label={t.settings.lastName}
          value={account.lastName ?? '—'}
        />
        <SettingsDivider />
        <SettingsRow label={t.settings.username} value={usernameDisplay} />
        <SettingsDivider />
        <SettingsRow label={t.settings.phoneNumber} value={phoneDisplay} />
        <SettingsDivider />
        <SettingsRow
          label={t.settings.accountId}
          value={account.userId ?? '—'}
          subtitle={account.userId ? t.settings.tapToCopy : undefined}
          trailing={
            account.userId ? (
              <Copy
                size={16}
                color={theme.accentSecondary}
                strokeWidth={TeleDriveIcons.strokeWidth}
              />
            ) : undefined
          }
          onPress={account.userId ? handleCopyUserId : undefined}
        />
      </SettingsGroup>

      {/* Section 2: Storage (Dedicated navigation entry to Storage Channel Settings) */}
      <SettingsGroup title={t.settings.groupStorageSection}>
        <SettingsNavigationRow
          icon={
            <FolderLock
              size={20}
              color={theme.accent}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
          }
          label={t.settings.storageChannelSettings}
          subtitle={t.settings.storageChannelSubtitle}
          value={
            account.storageChannelTitle ??
            (account.storageChannelId ? t.settings.channelLinked : undefined)
          }
          onPress={() => router.push('/settings/storage-channel')}
        />
      </SettingsGroup>

      {/* Section 3: Account Actions */}
      <SettingsGroup title={t.settings.groupAccountActions}>
        {!account.connected &&
        (!account.sessionAvailable ||
          account.connectionStatus === 'session_expired') ? (
          <>
            <SettingsNavigationRow
              icon={
                <LogIn
                  size={20}
                  color={theme.accent}
                  strokeWidth={TeleDriveIcons.strokeWidth}
                />
              }
              label={t.settings.signInWithTelegram}
              onPress={() => router.push('/auth')}
            />
            <SettingsDivider insetWithIcon />
          </>
        ) : null}
        <SettingsRow
          icon={
            <RefreshCw
              size={20}
              color={theme.accent}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
          }
          label={t.settings.refreshAccountInfo}
          disabled={busy}
          onPress={handleRefresh}
        />
        {account.connected || account.sessionAvailable ? (
          <>
            <SettingsDivider />
            <SettingsActionButton
              label={t.settings.signOut}
              variant="destructive"
              disabled={busy}
              onPress={() => setConfirmSignOut(true)}
            />
          </>
        ) : null}
      </SettingsGroup>

      <SettingsDialog
        visible={confirmSignOut}
        title={t.settings.confirmSignOutTitle}
        message={t.settings.confirmSignOutMessage}
        onDismiss={() => setConfirmSignOut(false)}
        actions={[
          {
            label: t.settings.signOut,
            role: 'destructive',
            onPress: performSignOut,
          },
          {
            label: t.actions.cancel,
            role: 'cancel',
            onPress: () => setConfirmSignOut(false),
          },
        ]}
      />
    </SettingsSubmenuLayout>
  );
}

const styles = StyleSheet.create({
  profileHeader: {
    alignItems: 'center',
    gap: TeleDriveSpacing.md,
    paddingHorizontal: TeleDriveSpacing.md,
    paddingVertical: 14,
  },
  avatarImg: {
    width: 54,
    height: 54,
    borderRadius: TeleDriveRadii.pill,
    borderWidth: 1,
  },
  avatarFallback: {
    width: 54,
    height: 54,
    borderRadius: TeleDriveRadii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileMeta: {
    flex: 1,
    gap: 3,
  },
  profileName: {
    ...TeleDriveTypography.titleMedium,
    writingDirection: 'auto',
  },
  profileSub: {
    ...TeleDriveTypography.caption,
    writingDirection: 'auto',
  },
});
