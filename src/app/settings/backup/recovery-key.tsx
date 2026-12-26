import { Copy, KeyRound, ShieldCheck } from 'lucide-react-native';
import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { BackupEngine } from '@/backup/BackupEngine';
import { useTeleDriveState } from '@/core/AppStateProvider';
import { useAppI18n } from '@/core/i18n';
import { SettingsRepository } from '@/data/SettingsRepository';
import {
  SettingsActionButton,
  SettingsBanner,
  SettingsDivider,
  SettingsGroup,
  SettingsRow,
  SettingsSubmenuLayout,
} from '@/features/profile/components/SettingsPrimitives';
import { CryptoBridge } from '@/security/CryptoBridge';
import { TelegramClient } from '@/telegram/TelegramClient';
import {
  TeleDriveIcons,
  TeleDriveRadii,
  TeleDriveSpacing,
  TeleDriveTypography,
  useTeleDriveTheme,
} from '@/ui/tokens';

/**
 * Recovery Key Setup & Status Screen.
 * Plaintext Recovery Key is generated and displayed ONLY during initial setup/confirm
 * and is never stored or re-displayed afterward.
 */
export default function RecoveryKeyScreen() {
  const theme = useTeleDriveTheme();
  const { rtl, t } = useAppI18n();
  const { settings, updateSettings } = useTeleDriveState();

  const [generatedKey, setGeneratedKey] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [copiedBanner, setCopiedBanner] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleGenerateKey = async () => {
    setErrorMessage(null);
    setCopiedBanner(null);
    setBusy(true);
    try {
      const nextKey = await BackupEngine.generateRecoveryKey();
      setGeneratedKey(nextKey);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Failed to generate Recovery Key.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async () => {
    if (!generatedKey) return;
    const ok = await TelegramClient.copyToClipboard(generatedKey);
    if (ok) {
      setCopiedBanner(t.backup.keyCopied);
    }
  };

  const handleConfirmSaved = async () => {
    setErrorMessage(null);
    if (!generatedKey) return;
    if (password.length < 6) {
      setErrorMessage(t.backup.passwordRequirementHint);
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage(t.backup.passwordMismatch);
      return;
    }

    setBusy(true);
    try {
      const bundle = await CryptoBridge.createBackupSecurityBundle(
        password,
        generatedKey,
      );
      await SettingsRepository.saveBackupSecurityBundle(bundle);
      await updateSettings({
        backupPasswordConfigured: true,
        recoveryKeyConfigured: true,
      });
      // Immediately clear credentials & plaintext key from component memory
      setPassword('');
      setConfirmPassword('');
      setGeneratedKey(null);
      setCopiedBanner(t.backup.configured);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Failed to initialize backup security.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsSubmenuLayout title={t.backup.recoveryKeyTitle}>
      {errorMessage ? <SettingsBanner message={errorMessage} tone="error" /> : null}
      {copiedBanner ? <SettingsBanner message={copiedBanner} tone="success" /> : null}

      <SettingsGroup title={t.backup.sectionSecurityOverview}>
        <SettingsRow
          icon={
            <KeyRound
              size={20}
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
          label={t.backup.passwordStatus}
          value={
            settings.backupPasswordConfigured
              ? t.backup.configured
              : t.backup.notConfigured
          }
        />
      </SettingsGroup>

      {settings.recoveryKeyConfigured && !generatedKey ? (
        <SettingsBanner message={t.backup.recoveryPostSetupNote} tone="info" />
      ) : null}

      {!generatedKey && !settings.recoveryKeyConfigured ? (
        <>
          <SettingsBanner message={t.backup.generateKeyPrompt} tone="info" />
          <SettingsActionButton
            label={t.backup.setupRecoveryKey}
            disabled={busy}
            onPress={() => {
              void handleGenerateKey();
            }}
          />
        </>
      ) : null}

      {generatedKey ? (
        <>
          <SettingsBanner message={t.backup.recoveryWarning} tone="info" />
          <SettingsGroup>
            <View style={styles.keyBox}>
              <Text
                selectable
                style={[styles.keyText, { color: theme.accent }]}
              >
                {generatedKey}
              </Text>
            </View>
            <SettingsDivider />
            <SettingsRow
              icon={
                <Copy
                  size={18}
                  color={theme.accent}
                  strokeWidth={TeleDriveIcons.strokeWidth}
                />
              }
              label={t.backup.copyKey}
              onPress={() => {
                void handleCopy();
              }}
            />
          </SettingsGroup>

          <SettingsGroup title={t.backup.passwordLabel}>
            <View style={styles.inputGroup}>
              <TextInput
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                placeholder={t.backup.passwordPlaceholder}
                placeholderTextColor={theme.textMuted}
                style={[
                  styles.input,
                  {
                    color: theme.textPrimary,
                    backgroundColor: theme.surfaceElevated,
                    borderColor: theme.borderSubtle,
                    textAlign: rtl ? 'right' : 'left',
                  },
                ]}
              />
              <TextInput
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                secureTextEntry
                placeholder={t.backup.confirmPasswordPlaceholder}
                placeholderTextColor={theme.textMuted}
                style={[
                  styles.input,
                  {
                    color: theme.textPrimary,
                    backgroundColor: theme.surfaceElevated,
                    borderColor: theme.borderSubtle,
                    textAlign: rtl ? 'right' : 'left',
                  },
                ]}
              />
            </View>
          </SettingsGroup>

          <SettingsActionButton
            label={t.backup.confirmSavedKey}
            disabled={busy}
            onPress={() => {
              void handleConfirmSaved();
            }}
          />
        </>
      ) : null}
    </SettingsSubmenuLayout>
  );
}

const styles = StyleSheet.create({
  keyBox: {
    paddingHorizontal: TeleDriveSpacing.md,
    paddingVertical: TeleDriveSpacing.md,
  },
  keyText: {
    ...TeleDriveTypography.headline,
    letterSpacing: 1.1,
    textAlign: 'center',
  },
  inputGroup: {
    padding: TeleDriveSpacing.md,
    gap: TeleDriveSpacing.sm,
  },
  input: {
    ...TeleDriveTypography.body,
    borderRadius: TeleDriveRadii.sm,
    borderWidth: 1,
    minHeight: 44,
    paddingHorizontal: TeleDriveSpacing.sm,
  },
});
