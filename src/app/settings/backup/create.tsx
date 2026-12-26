import { router } from 'expo-router';
import { CheckCircle2, Copy, KeyRound, Lock, ShieldCheck } from 'lucide-react-native';
import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from 'react-native';

import { BackupEngine } from '@/backup/BackupEngine';
import { BackupCreationProgress, BackupRecord } from '@/backup/types';
import { useTeleDriveState } from '@/core/AppStateProvider';
import { formatFileSize, formatShortDate } from '@/core/format';
import { useAppI18n } from '@/core/i18n';
import {
  formatBackupDestination,
  formatVerificationStatus,
} from '@/features/backup/backupFormatters';
import {
  SettingsActionButton,
  SettingsBanner,
  SettingsDivider,
  SettingsGroup,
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

type CreateWizardStep =
  | 'preparation'
  | 'password_setup'
  | 'password_confirm'
  | 'recovery_generate'
  | 'recovery_display'
  | 'recovery_confirm'
  | 'progress'
  | 'verification'
  | 'complete';

/**
 * 9-step Encrypted Backup Creation Workflow:
 * Preparation -> Password Setup -> Password Confirmation -> Recovery Key Generation ->
 * Recovery Key Display -> Recovery Key Confirmation -> Creation Progress -> Verification -> Complete.
 */
export default function CreateBackupScreen() {
  const theme = useTeleDriveTheme();
  const { rtl, t } = useAppI18n();
  const { files, folders, settings, refreshAll } = useTeleDriveState();

  const [step, setStep] = useState<CreateWizardStep>('preparation');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [recoveryKey, setRecoveryKey] = useState('');
  const [keyCopied, setKeyCopied] = useState(false);
  const [keySavedConfirmed, setKeySavedConfirmed] = useState(false);
  const [progress, setProgress] = useState<BackupCreationProgress | null>(null);
  const [createdRecord, setCreatedRecord] = useState<BackupRecord | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handlePasswordSetupNext = () => {
    setErrorMessage(null);
    if (password.length < 6) {
      setErrorMessage(t.backup.passwordRequirementHint);
      return;
    }
    setStep('password_confirm');
  };

  const handlePasswordConfirmNext = () => {
    setErrorMessage(null);
    if (password !== confirmPassword) {
      setErrorMessage(t.backup.passwordMismatch);
      return;
    }
    setStep('recovery_generate');
  };

  const handleGenerateKey = async () => {
    setErrorMessage(null);
    setBusy(true);
    try {
      const key = await BackupEngine.generateRecoveryKey();
      setRecoveryKey(key);
      setKeyCopied(false);
      setKeySavedConfirmed(false);
      setStep('recovery_display');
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

  const handleCopyRecoveryKey = async () => {
    if (!recoveryKey) return;
    const copied = await TelegramClient.copyToClipboard(recoveryKey);
    if (copied) {
      setKeyCopied(true);
    }
  };

  const handleRunBackupCreation = async () => {
    if (!keySavedConfirmed || busy) return;
    setErrorMessage(null);
    setBusy(true);
    setStep('progress');
    setProgress({
      stage: 'preparing',
      progress: 0.08,
      message: t.backup.creatingBackup,
    });

    try {
      const record = await BackupEngine.createBackupWithCredentials({
        password,
        recoveryKey,
        destination: settings.backupDestination,
        onProgress: (update) => {
          setProgress(update);
          if (update.stage === 'verifying') {
            setStep('verification');
          }
        },
      });
      setCreatedRecord(record);
      // Wipe plaintext credentials from component state immediately
      setPassword('');
      setConfirmPassword('');
      setRecoveryKey('');
      await refreshAll();
      setStep('complete');
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Backup creation failed.',
      );
      setStep('recovery_confirm');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsSubmenuLayout title={t.backup.createTitle}>
      {errorMessage ? <SettingsBanner message={errorMessage} tone="error" /> : null}
      {keyCopied && step === 'recovery_display' ? (
        <SettingsBanner message={t.backup.keyCopied} tone="success" />
      ) : null}

      {step === 'preparation' ? (
        <>
          <SettingsGroup title={t.backup.prepTitle} footer={t.backup.prepBody}>
            <SettingsRow label={t.backup.foldersCount} value={String(folders.length)} />
            <SettingsDivider />
            <SettingsRow label={t.backup.filesCount} value={String(files.length)} />
            <SettingsDivider />
            <SettingsRow
              label={t.backup.destination}
              value={formatBackupDestination(settings.backupDestination, t)}
            />
          </SettingsGroup>
          <SettingsActionButton
            label={t.backup.startSetup}
            onPress={() => setStep('password_setup')}
          />
        </>
      ) : null}

      {step === 'password_setup' ? (
        <>
          <SettingsGroup
            title={t.backup.passwordLabel}
            footer={t.backup.passwordRequirementHint}
          >
            <View style={styles.inputWrap}>
              <Lock
                size={18}
                color={theme.accent}
                strokeWidth={TeleDriveIcons.strokeWidth}
              />
              <TextInput
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                placeholder={t.backup.passwordPlaceholder}
                placeholderTextColor={theme.textMuted}
                style={[
                  styles.textInput,
                  { color: theme.textPrimary, textAlign: rtl ? 'right' : 'left' },
                ]}
              />
            </View>
          </SettingsGroup>
          <SettingsActionButton
            label={t.backup.nextStep}
            onPress={handlePasswordSetupNext}
          />
        </>
      ) : null}

      {step === 'password_confirm' ? (
        <>
          <SettingsGroup title={t.backup.confirmPasswordLabel}>
            <View style={styles.inputWrap}>
              <ShieldCheck
                size={18}
                color={theme.accent}
                strokeWidth={TeleDriveIcons.strokeWidth}
              />
              <TextInput
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                secureTextEntry
                placeholder={t.backup.confirmPasswordPlaceholder}
                placeholderTextColor={theme.textMuted}
                style={[
                  styles.textInput,
                  { color: theme.textPrimary, textAlign: rtl ? 'right' : 'left' },
                ]}
              />
            </View>
          </SettingsGroup>
          <SettingsActionButton
            label={t.backup.nextStep}
            onPress={handlePasswordConfirmNext}
          />
          <SettingsActionButton
            label={t.settings.back}
            variant="secondary"
            onPress={() => setStep('password_setup')}
          />
        </>
      ) : null}

      {step === 'recovery_generate' ? (
        <>
          <SettingsBanner message={t.backup.generateKeyPrompt} tone="info" />
          <SettingsActionButton
            label={t.backup.setupRecoveryKey}
            disabled={busy}
            icon={
              <KeyRound
                size={18}
                color={theme.onAccent}
                strokeWidth={TeleDriveIcons.strokeWidth}
              />
            }
            onPress={() => {
              void handleGenerateKey();
            }}
          />
        </>
      ) : null}

      {step === 'recovery_display' ? (
        <>
          <SettingsBanner message={t.backup.recoveryWarning} tone="info" />
          <SettingsGroup title={t.backup.recoveryKeyTitle}>
            <View style={styles.keyBox}>
              <Text selectable style={[styles.keyText, { color: theme.accent }]}>
                {recoveryKey}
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
                void handleCopyRecoveryKey();
              }}
            />
          </SettingsGroup>
          <SettingsActionButton
            label={t.backup.nextStep}
            onPress={() => setStep('recovery_confirm')}
          />
        </>
      ) : null}

      {step === 'recovery_confirm' ? (
        <>
          <SettingsBanner message={t.backup.recoveryWarning} tone="info" />
          <SettingsGroup>
            <SettingsRow
              label={t.backup.confirmSavedKey}
              value={keySavedConfirmed ? '✓' : '○'}
              onPress={() => setKeySavedConfirmed((v) => !v)}
            />
          </SettingsGroup>
          <SettingsActionButton
            label={t.backup.verifyAndFinish}
            disabled={!keySavedConfirmed || busy}
            onPress={() => {
              void handleRunBackupCreation();
            }}
          />
        </>
      ) : null}

      {step === 'progress' || step === 'verification' ? (
        <SettingsGroup
          title={
            step === 'verification'
              ? t.backup.verifyingBackup
              : t.backup.creatingBackup
          }
        >
          <View style={styles.progressBox}>
            <ActivityIndicator size="large" color={theme.accent} />
            <Text style={[styles.progressPct, { color: theme.textPrimary }]}>
              {`${Math.round((progress?.progress ?? 0) * 100)}%`}
            </Text>
            <Text style={[styles.progressMsg, { color: theme.textSecondary }]}>
              {progress?.message ?? t.backup.creatingBackup}
            </Text>
          </View>
        </SettingsGroup>
      ) : null}

      {step === 'complete' && createdRecord ? (
        <>
          <SettingsBanner message={t.backup.backupSuccessBody} tone="success" />
          <SettingsGroup title={t.backup.backupSuccessTitle}>
            <SettingsRow
              icon={
                <CheckCircle2
                  size={20}
                  color={theme.accent}
                  strokeWidth={TeleDriveIcons.strokeWidth}
                />
              }
              label={t.backup.identifier}
              value={createdRecord.name}
            />
            <SettingsDivider insetWithIcon />
            <SettingsRow
              label={t.backup.creationDate}
              value={formatShortDate(createdRecord.createdAt)}
            />
            <SettingsDivider />
            <SettingsRow
              label={t.backup.backupSize}
              value={formatFileSize(createdRecord.sizeBytes)}
            />
            <SettingsDivider />
            <SettingsRow
              label={t.backup.verificationStatus}
              value={formatVerificationStatus(
                createdRecord.verificationStatus,
                t,
              )}
            />
          </SettingsGroup>
          <SettingsActionButton
            label={t.backup.done}
            onPress={() => router.back()}
          />
        </>
      ) : null}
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
  keyBox: {
    padding: TeleDriveSpacing.md,
  },
  keyText: {
    ...TeleDriveTypography.headline,
    letterSpacing: 1.1,
    textAlign: 'center',
  },
  progressBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: TeleDriveSpacing.xl,
    paddingHorizontal: TeleDriveSpacing.md,
    gap: TeleDriveSpacing.sm,
  },
  progressPct: {
    ...TeleDriveTypography.titleMedium,
  },
  progressMsg: {
    ...TeleDriveTypography.caption,
    textAlign: 'center',
  },
});
