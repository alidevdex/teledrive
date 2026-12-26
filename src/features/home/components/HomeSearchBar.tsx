import { Search, X } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { useAppI18n } from '@/core/i18n';
import {
  TeleDriveIcons,
  TeleDriveRadii,
  TeleDriveSpacing,
  TeleDriveTypography,
  useTeleDriveTheme,
} from '@/ui/tokens';

export interface HomeSearchBarProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
}

/**
 * Prominent rounded search field for filtering by file name, type, or folder.
 */
export function HomeSearchBar({
  value,
  onChangeText,
  placeholder,
}: HomeSearchBarProps) {
  const theme = useTeleDriveTheme();
  const { rtl, t } = useAppI18n();
  const resolvedPlaceholder = placeholder ?? t.home.searchPlaceholder;

  return (
    <View
      style={[
        styles.container,
        {
          flexDirection: rtl ? 'row-reverse' : 'row',
          backgroundColor: theme.surfaceElevated,
          borderColor: theme.borderSubtle,
        },
      ]}
    >
      <Search
        size={TeleDriveIcons.size.md}
        color={theme.textMuted}
        strokeWidth={TeleDriveIcons.strokeWidth}
      />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={resolvedPlaceholder}
        placeholderTextColor={theme.textMuted}
        accessibilityLabel={resolvedPlaceholder}
        returnKeyType="search"
        style={[
          styles.input,
          { color: theme.textPrimary, textAlign: rtl ? 'right' : 'left' },
        ]}
      />
      {value.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.actions.cancel}
          onPress={() => onChangeText('')}
          style={[styles.clearButton, { backgroundColor: theme.surfaceMuted }]}
        >
          <X
            size={16}
            color={theme.textSecondary}
            strokeWidth={TeleDriveIcons.strokeWidth}
          />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 48,
    borderRadius: TeleDriveRadii.pill,
    borderWidth: 1,
    paddingHorizontal: TeleDriveSpacing.md,
    alignItems: 'center',
    gap: TeleDriveSpacing.sm,
  },
  input: {
    flex: 1,
    ...TeleDriveTypography.body,
    writingDirection: 'auto',
    paddingVertical: 0,
  },
  clearButton: {
    width: 28,
    height: 28,
    borderRadius: TeleDriveRadii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
