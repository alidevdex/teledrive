import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { useTeleDriveState } from '@/core/AppStateProvider';
import { useAppI18n } from '@/core/i18n';
import { SettingsRepository } from '@/data/SettingsRepository';
import { TeleDriveSettings } from '@/domain/models';
import {
  SettingsActionButton,
  SettingsBanner,
  SettingsDivider,
  SettingsGroup,
  SettingsSegmentedControl,
  SettingsSubmenuLayout,
  SettingsSwitchRow,
} from '@/features/profile/components/SettingsPrimitives';
import { TelegramClient } from '@/telegram/TelegramClient';
import {
  TeleDriveSpacing,
  TeleDriveTypography,
  useTeleDriveTheme,
} from '@/ui/tokens';

const PROXY_TYPES: Array<TeleDriveSettings['proxyType']> = [
  'SOCKS5',
  'HTTP',
  'MTProto',
];

export default function ProxySettingsScreen() {
  const theme = useTeleDriveTheme();
  const { rtl, t } = useAppI18n();
  const { settings, updateSettings } = useTeleDriveState();
  const [enabled, setEnabled] = useState(settings.proxyEnabled);
  const [proxyType, setProxyType] = useState<TeleDriveSettings['proxyType']>(
    settings.proxyType,
  );
  const [host, setHost] = useState(settings.proxyHost);
  const [portText, setPortText] = useState(
    settings.proxyPort ? String(settings.proxyPort) : '',
  );
  const [secret, setSecret] = useState('');
  const [hasStoredSecret, setHasStoredSecret] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [feedback, setFeedback] = useState<{
    message: string;
    tone: 'info' | 'error' | 'success';
  } | null>(null);

  const settingsSyncKey = `${settings.proxyEnabled}|${settings.proxyType}|${settings.proxyHost}|${settings.proxyPort ?? ''}`;
  const [prevSyncKey, setPrevSyncKey] = useState(settingsSyncKey);
  if (prevSyncKey !== settingsSyncKey) {
    setPrevSyncKey(settingsSyncKey);
    setEnabled(settings.proxyEnabled);
    setProxyType(settings.proxyType);
    setHost(settings.proxyHost);
    setPortText(settings.proxyPort ? String(settings.proxyPort) : '');
  }

  useEffect(() => {
    SettingsRepository.hasProxySecret()
      .then(setHasStoredSecret)
      .catch(() => setHasStoredSecret(false));
  }, []);

  const handleToggle = async (next: boolean) => {
    setEnabled(next);
    setFeedback(null);
    if (!next) {
      try {
        await updateSettings({ proxyEnabled: false });
        if (TelegramClient.isNativeAvailable()) {
          await TelegramClient.configureProxy({
            enabled: false,
            proxyType,
            host: host.trim(),
            port: null,
          });
        }
        setFeedback({ message: t.settings.proxyDisabled, tone: 'info' });
      } catch (error) {
        setFeedback({
          message:
            error instanceof Error ? error.message : 'Unable to update proxy setting.',
          tone: 'error',
        });
      }
    }
  };

  const resolveEffectiveSecret = async (): Promise<string> => {
    if (secret.trim()) return secret.trim();
    return SettingsRepository.loadProxySecret();
  };

  const handleSave = async () => {
    if (saving || testing) return;
    setSaving(true);
    setFeedback(null);
    const parsedPort = portText.trim() ? Number(portText.trim()) : null;
    try {
      await updateSettings({
        proxyEnabled: enabled,
        proxyType,
        proxyHost: host.trim(),
        proxyPort: Number.isFinite(parsedPort) ? parsedPort : null,
      });

      let effectiveSecret = '';
      if (secret.trim()) {
        effectiveSecret = secret.trim();
        await SettingsRepository.saveProxySecret(effectiveSecret);
        setSecret('');
        setHasStoredSecret(true);
      } else {
        effectiveSecret = await SettingsRepository.loadProxySecret();
      }

      if (TelegramClient.isNativeAvailable()) {
        await TelegramClient.configureProxy({
          enabled,
          proxyType,
          host: host.trim(),
          port: Number.isFinite(parsedPort) ? parsedPort : null,
          secret: effectiveSecret,
        });
      }

      setFeedback({
        message: t.settings.proxySaved,
        tone: 'success',
      });
    } catch (error) {
      setFeedback({
        message:
          error instanceof Error ? error.message : 'Invalid proxy configuration.',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTestProxy = async () => {
    if (testing || saving) return;
    const trimmedHost = host.trim();
    const parsedPort = Number(portText.trim());
    if (!trimmedHost || !Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
      setFeedback({
        message: 'Enter a valid proxy host and port (1-65535).',
        tone: 'error',
      });
      return;
    }
    if (!TelegramClient.isNativeAvailable()) {
      setFeedback({
        message: t.settings.proxyTestUnavailable,
        tone: 'info',
      });
      return;
    }
    setTesting(true);
    setFeedback(null);
    try {
      const effectiveSecret = await resolveEffectiveSecret();
      const latencyMs = await TelegramClient.pingProxy({
        proxyType,
        host: trimmedHost,
        port: parsedPort,
        secret: effectiveSecret,
      });
      if (latencyMs >= 0) {
        setFeedback({
          message: t.settings.proxyReachable(latencyMs),
          tone: 'success',
        });
      } else {
        setFeedback({
          message: 'Proxy server did not respond.',
          tone: 'error',
        });
      }
    } catch (error) {
      setFeedback({
        message:
          error instanceof Error ? error.message : 'Proxy test failed.',
        tone: 'error',
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <SettingsSubmenuLayout title={t.settings.proxyTitle}>
      {feedback ? (
        <SettingsBanner message={feedback.message} tone={feedback.tone} />
      ) : null}

      <SettingsGroup footer={enabled ? t.settings.proxyFooter : undefined}>
        <SettingsSwitchRow
          label={t.settings.useProxy}
          value={enabled}
          onValueChange={handleToggle}
        />
      </SettingsGroup>

      {enabled ? (
        <>
          <SettingsGroup title={t.settings.proxyTypeTitle}>
            <SettingsSegmentedControl<TeleDriveSettings['proxyType']>
              options={PROXY_TYPES.map((type) => ({ key: type, label: type }))}
              selectedKey={proxyType}
              onSelect={setProxyType}
            />
          </SettingsGroup>

          <SettingsGroup title={t.settings.serverTitle}>
            <View style={styles.fieldWrap}>
              <Text
                style={[
                  styles.fieldLabel,
                  { color: theme.accentSecondary, textAlign: rtl ? 'right' : 'left' },
                ]}
              >
                {t.settings.host}
              </Text>
              <TextInput
                value={host}
                onChangeText={setHost}
                placeholder="proxy.example.com"
                placeholderTextColor={theme.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                style={[styles.input, { color: theme.textPrimary }]}
              />
            </View>
            <SettingsDivider />
            <View style={styles.fieldWrap}>
              <Text
                style={[
                  styles.fieldLabel,
                  { color: theme.accentSecondary, textAlign: rtl ? 'right' : 'left' },
                ]}
              >
                {t.settings.port}
              </Text>
              <TextInput
                value={portText}
                onChangeText={setPortText}
                placeholder="1080"
                placeholderTextColor={theme.textMuted}
                keyboardType="number-pad"
                style={[styles.input, { color: theme.textPrimary }]}
              />
            </View>
            <SettingsDivider />
            <View style={styles.fieldWrap}>
              <Text
                style={[
                  styles.fieldLabel,
                  { color: theme.accentSecondary, textAlign: rtl ? 'right' : 'left' },
                ]}
              >
                {hasStoredSecret ? t.settings.secretStored : t.settings.secretLabel}
              </Text>
              <TextInput
                value={secret}
                onChangeText={setSecret}
                placeholder={hasStoredSecret ? t.settings.keepExisting : t.settings.optional}
                placeholderTextColor={theme.textMuted}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                style={[styles.input, { color: theme.textPrimary }]}
              />
            </View>
          </SettingsGroup>

          <View style={styles.buttonStack}>
            <SettingsActionButton
              label={saving ? t.settings.saving : t.settings.saveProxy}
              variant="primary"
              disabled={saving || testing}
              onPress={handleSave}
            />
            <SettingsActionButton
              label={testing ? t.settings.testingProxy : t.settings.testProxy}
              variant="secondary"
              disabled={saving || testing}
              onPress={handleTestProxy}
            />
          </View>
        </>
      ) : null}
    </SettingsSubmenuLayout>
  );
}

const styles = StyleSheet.create({
  fieldWrap: {
    paddingHorizontal: TeleDriveSpacing.md,
    paddingVertical: TeleDriveSpacing.sm,
    gap: 4,
  },
  fieldLabel: {
    ...TeleDriveTypography.caption,
  },
  input: {
    ...TeleDriveTypography.callout,
    paddingVertical: 4,
  },
  buttonStack: {
    gap: TeleDriveSpacing.xs,
  },
});
