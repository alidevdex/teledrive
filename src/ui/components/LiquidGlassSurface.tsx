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
 * Base TeleDrive Liquid Glass surface powered by @onlymoein/liquidglass-native.
 * Adapts seamlessly between Dark Cream and Light Cream modes.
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

  const resolvedBg =
    variant === 'cream'
      ? theme.accent
      : variant === 'elevated'
        ? theme.glassElevated
        : theme.glassBg;
  const resolvedBorder =
    variant === 'cream' ? theme.borderAccent : theme.borderStrong;

  if (Platform.OS === 'web' || !isLiquidGlassAvailable()) {
    return (
      <View
        style={[
          styles.base,
          {
            backgroundColor: resolvedBg,
            borderColor: resolvedBorder,
            borderWidth: material.borderWidth,
            borderRadius: radius,
          },
          Platform.OS === 'web'
            ? ({ backdropFilter: `blur(${material.blurRadius}px)` } as ViewStyle)
            : undefined,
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
      tint={variant === 'cream' ? theme.accent : resolvedBg}
      interactive={interactive}
      colorScheme={theme.isDark ? 'dark' : 'light'}
      style={[
        styles.base,
        {
          borderColor: resolvedBorder,
          borderWidth: material.borderWidth,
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
 * Wraps scrollable/background content so sibling `<LiquidGlassSurface>` views
 * on Android can refract and blur what lies behind them via `<Backdrop>`.
 */
export function LiquidGlassBackdrop({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  if (Platform.OS === 'web' || !isLiquidGlassAvailable()) {
    return <View style={style}>{children}</View>;
  }
  return <Backdrop style={style}>{children}</Backdrop>;
}

export { GlassGroup as LiquidGlassGroup, isLiquidGlassAvailable };

const styles = StyleSheet.create({
  base: {
    overflow: 'hidden',
  },
});
