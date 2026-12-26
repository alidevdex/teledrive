import { Languages, Palette } from 'lucide-react-native';
import React, { useState } from 'react';

import { useTeleDriveState } from '@/core/AppStateProvider';
import { useAppI18n } from '@/core/i18n';
import { TeleDriveSettings } from '@/domain/models';
import {
  SettingsBanner,
  SettingsBottomSheet,
  SettingsDivider,
  SettingsGroup,
  SettingsNavigationRow,
  SettingsSelection,
  SettingsSubmenuLayout,
} from '@/features/profile/components/SettingsPrimitives';
import { TeleDriveIcons, useTeleDriveTheme } from '@/ui/tokens';

type AppearancePickerKind = 'language' | 'theme' | null;

/**
 * Appearance Settings Screen (BitChord-inspired).
 * Contains strictly Language and Theme preferences wired to real persistence
 * and instant application-wide theme/locale updates.
 */
export default function AppearanceSettingsScreen() {
  const theme = useTeleDriveTheme();
  const { settings, updateSettings } = useTeleDriveState();
  const { t } = useAppI18n();

  const [activePicker, setActivePicker] = useState<AppearancePickerKind>(null);
  const [feedback, setFeedback] = useState<{
    message: string;
    tone: 'error' | 'success';
  } | null>(null);

  const languageOptions: Array<{
    key: TeleDriveSettings['language'];
    label: string;
  }> = [
    { key: 'system', label: t.profile.langSystem },
    { key: 'en', label: t.profile.langEn },
    { key: 'ar', label: t.profile.langAr },
  ];

  const themeOptions: Array<{
    key: TeleDriveSettings['themeMode'];
    label: string;
  }> = [
    { key: 'system', label: t.settings.themeSystem },
    { key: 'light', label: t.settings.themeLight },
    { key: 'dark', label: t.settings.themeDark },
  ];

  const currentLanguageLabel =
    languageOptions.find((o) => o.key === settings.language)?.label ??
    t.profile.langSystem;
  const currentThemeLabel =
    themeOptions.find((o) => o.key === settings.themeMode)?.label ??
    t.settings.themeSystem;

  const handleSelectLanguage = async (language: TeleDriveSettings['language']) => {
    setActivePicker(null);
    setFeedback(null);
    try {
      await updateSettings({ language });
      setFeedback({
        message: t.settings.languageSaved,
        tone: 'success',
      });
    } catch (error) {
      setFeedback({
        message:
          error instanceof Error
            ? error.message
            : 'Unable to update language preference.',
        tone: 'error',
      });
    }
  };

  const handleSelectTheme = async (themeMode: TeleDriveSettings['themeMode']) => {
    setActivePicker(null);
    setFeedback(null);
    try {
      await updateSettings({ themeMode });
      setFeedback({
        message: t.settings.themeSaved,
        tone: 'success',
      });
    } catch (error) {
      setFeedback({
        message:
          error instanceof Error
            ? error.message
            : 'Unable to update theme preference.',
        tone: 'error',
      });
    }
  };

  return (
    <SettingsSubmenuLayout title={t.settings.appearanceTitle}>
      {feedback ? (
        <SettingsBanner message={feedback.message} tone={feedback.tone} />
      ) : null}

      <SettingsGroup>
        <SettingsNavigationRow
          icon={
            <Languages
              size={20}
              color={theme.accent}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
          }
          label={t.settings.languageGroup}
          value={currentLanguageLabel}
          onPress={() => setActivePicker('language')}
        />
        <SettingsDivider insetWithIcon />
        <SettingsNavigationRow
          icon={
            <Palette
              size={20}
              color={theme.accent}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
          }
          label={t.settings.themeGroup}
          value={currentThemeLabel}
          onPress={() => setActivePicker('theme')}
        />
      </SettingsGroup>

      <SettingsBottomSheet
        visible={activePicker === 'language'}
        title={t.settings.languageGroup}
        onClose={() => setActivePicker(null)}
      >
        <SettingsSelection<TeleDriveSettings['language']>
          options={languageOptions}
          selectedKey={settings.language}
          onSelect={handleSelectLanguage}
        />
      </SettingsBottomSheet>

      <SettingsBottomSheet
        visible={activePicker === 'theme'}
        title={t.settings.themeGroup}
        onClose={() => setActivePicker(null)}
      >
        <SettingsSelection<TeleDriveSettings['themeMode']>
          options={themeOptions}
          selectedKey={settings.themeMode}
          onSelect={handleSelectTheme}
        />
      </SettingsBottomSheet>
    </SettingsSubmenuLayout>
  );
}
