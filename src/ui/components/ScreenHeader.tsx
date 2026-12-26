import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppI18n } from '@/core/i18n';
import {
  TeleDriveSpacing,
  TeleDriveTypography,
  useTeleDriveTheme,
} from '../tokens';

export interface ScreenHeaderProps {
  title: string;
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
}

/**
 * Minimal screen header supporting Dark/Light themes and RTL/LTR.
 */
export function ScreenHeader({ title, leading, trailing }: ScreenHeaderProps) {
  const insets = useSafeAreaInsets();
  const { rtl } = useAppI18n();
  const theme = useTeleDriveTheme();

  return (
    <View
      style={[
        styles.container,
        {
          paddingTop: insets.top + TeleDriveSpacing.xs,
          flexDirection: rtl ? 'row-reverse' : 'row',
        },
      ]}
    >
      <View
        style={[
          styles.left,
          { flexDirection: rtl ? 'row-reverse' : 'row' },
        ]}
      >
        {leading ? leading : null}
        <Text numberOfLines={1} style={[styles.title, { color: theme.textPrimary }]}>
          {title}
        </Text>
      </View>
      {trailing ? (
        <View
          style={[
            styles.right,
            { flexDirection: rtl ? 'row-reverse' : 'row' },
          ]}
        >
          {trailing}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: TeleDriveSpacing.md,
    paddingBottom: TeleDriveSpacing.xs,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: TeleDriveSpacing.sm,
  },
  left: {
    flex: 1,
    alignItems: 'center',
    gap: TeleDriveSpacing.xs,
  },
  right: {
    alignItems: 'center',
    gap: TeleDriveSpacing.xs,
  },
  title: {
    ...TeleDriveTypography.titleLarge,
    letterSpacing: -0.3,
    writingDirection: 'auto',
  },
});
