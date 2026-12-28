import React from 'react';
import { Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import {
  Backdrop,
  Glass,
  GlassGroup,
  isLiquidGlassAvailable,
} from '@onlymoein/liquidglass-native';

import {
  GlassMaterialVariant,
  TeleDriveGlassMaterials,
  TeleDriveRadii,
  useTeleDriveTheme,
} from '../tokens';

export interface LiquidGlassSurfaceProps {
  children: React.ReactNode;
  variant?: GlassMaterialVariant;
  radius?: number;
  style?: StyleProp<ViewStyle>;
  interactive?: boolean;
}

/**
 * Base TeleDrive Liquid Glass surface powered directly by @onlymoein/liquidglass-native.
 * On Android and iOS, renders the library's native `<Glass>` directly without
 * custom opacity/BlurView stand-ins, preserving TeleDrive's warm cream identity via `tint` and `colorScheme`.
 */
export function LiquidGlassSurface({
  children,
  variant = 'regular',
  radius = TeleDriveRadii.lg,
  style,
  interactive = false,
}: LiquidGlassSurfaceProps) {
  const material = TeleDriveGlassMaterials[variant];
  const theme = useTeleDriveTheme();

  if (Platform.OS === 'web') {
    const webBg =
      variant === 'cream'
        ? theme.accent
        : variant === 'elevated'
          ? theme.glassElevated
          : theme.glassBg;
    return (
      <View
        style={[
          styles.base,
          {
            backgroundColor: webBg,
            borderColor: variant === 'cream' ? theme.borderAccent : theme.borderStrong,
            borderWidth: material.borderWidth,
            borderRadius: radius,
          },
          { backdropFilter: `blur(${material.blurRadius}px)` } as ViewStyle,
          style,
        ]}
      >
        {children}
      </View>
    );
  }

  return (
    <Glass
      variant={material.glassVariant}
      tint={variant === 'cream' ? theme.accent : undefined}
      interactive={interactive}
      colorScheme={theme.isDark ? 'dark' : 'light'}
      style={[
        styles.base,
        {
          borderRadius: radius,
        },
        style,
      ]}
    >
      {children}
    </Glass>
  );
}

/**
 * Wraps scrollable/background content so sibling `<LiquidGlassSurface>`, `<TabBar>`,
 * and `<Glass>` views on Android sample and refract real content behind them via `<Backdrop>`.
 */
export function LiquidGlassBackdrop({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTeleDriveTheme();
  if (Platform.OS === 'web') {
    return <View style={[{ backgroundColor: theme.bg }, style]}>{children}</View>;
  }
  return <Backdrop style={[{ backgroundColor: theme.bg }, style]}>{children}</Backdrop>;
}

export { GlassGroup as LiquidGlassGroup, isLiquidGlassAvailable };

const styles = StyleSheet.create({
  base: {
    overflow: 'hidden',
  },
});
