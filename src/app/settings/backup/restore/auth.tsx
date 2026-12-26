import { router } from 'expo-router';
import { KeyRound, Lock } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { RestoreEngine, RestoreSessionStore } from '@/backup/RestoreEngine';
import { useAppI18n } from '@/core/i18n';
import {
  SettingsActionButton,
  SettingsBanner,
  SettingsGroup,
  SettingsRow,
  SettingsSegmentedControl,
  SettingsSubmenuLayout,
} from '@/features/profile/components/SettingsPrimitives';
import {
  TeleDriveIcons,
  TeleDriveSpacing,
  TeleDriveTypography,
  useTeleDriveTheme,
} from '@/ui/tokens';

/**
 * Restore Authentication Screen.
 * Supports Backup Password (masked) or Recovery Key authentication.
 * Never logs or persists credentials and authenticates the encrypted
 * archive before exposing Restore Preview metadata.
 */
export default function RestoreAuthScreen() {
  const theme = useTeleDriveTheme();
  const { rtl, t } = useAppI18n();
  const selectedBackup = RestoreSessionStore.getState().selectedBackup;

  const [authMethod, setAuthMethod] = useState<'password' | 'recovery_key'>(
    'password',
  );
  const [credential, setCredential] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const methodOptions = useMemo(
    () => [
      { key: 'password', label: t.backup.authWithPassword },
      { key: 'recovery_key', label: t.backup.authWithRecoveryKey },
    ],
    [t],
  );

  const handleAuthenticate = async () => {
    if (!selectedBackup || busy) return;
    setErrorMessage(null);
    if (!credential.trim()) {
      setErrorMessage(t.backup.enterPasswordOrKey);
      return;
    }

    setBusy(true);
    try {
      await RestoreEngine.authenticateAndBuildPreview({
        record: selectedBackup,
        credential,
        credentialType: authMethod,
      });
      // Immediately wipe sensitive credential input from React state
      setCredential('');
      router.replace('/settings/backup/restore/preview');
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Authentication failed for selected backup.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsSubmenuLayout title={t.backup.authTitle}>
      {errorMessage ? <SettingsBanner message={errorMessage} tone="error" /> : null}

      {!selectedBackup ? (
        <>
          <SettingsBanner message={t.backup.noBackupsTitle} tone="error" />
          <SettingsActionButton
            label={t.backup.discoverTitle}
            onPress={() => router.replace('/settings/backup/restore/discover')}
          />
        </>
      ) : (
        <>
          <SettingsGroup>
            <SettingsRow label={t.backup.identifier} value={selectedBackup.name} />
          </SettingsGroup>

          <SettingsGroup footer={t.backup.enterPasswordOrKey}>
            <SettingsSegmentedControl
              options={methodOptions}
              selectedKey={authMethod}
              onSelect={(k) => {
                setAuthMethod(k as 'password' | 'recovery_key');
                setCredential('');
                setErrorMessage(null);
              }}
            />
            <View style={styles.inputWrap}>
              {authMethod === 'password' ? (
                <Lock
                  size={18}
                  color={theme.accent}
                  strokeWidth={TeleDriveIcons.strokeWidth}
                />
              ) : (
                <KeyRound
                  size={18}
                  color={theme.accent}
                  strokeWidth={TeleDriveIcons.strokeWidth}
                />
              )}
              <TextInput
                value={credential}
                onChangeText={setCredential}
                secureTextEntry={authMethod === 'password'}
                autoCapitalize={authMethod === 'recovery_key' ? 'characters' : 'none'}
                autoCorrect={false}
                placeholder={
                  authMethod === 'password'
                    ? t.backup.passwordPlaceholder
                    : 'TDRK-XXXX-XXXX-...'
                }
                placeholderTextColor={theme.textMuted}
                style={[
                  styles.textInput,
                  { color: theme.textPrimary, textAlign: rtl ? 'right' : 'left' },
                ]}
              />
            </View>
          </SettingsGroup>

          <SettingsActionButton
            label={busy ? '...' : t.backup.unlockBackup}
            disabled={busy}
            onPress={() => {
              void handleAuthenticate();
            }}
          />
        </>
      )}
    </SettingsSubmenuLayout>
  );
}

const styles = StyleSheet.create({
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: TeleDriveSpacing.sm,
    paddingHorizontal: TeleDriveSpacing.md,
    minHeight: 52,
  },
  textInput: {
    ...TeleDriveTypography.body,
    flex: 1,
    minHeight: 44,
  },
});
