import React from 'react';
import { Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

import {
  GlassMaterialVariant,
  TeleDriveGlassMaterials,
  TeleDriveRadii,
  useTeleDriveTheme,
} from '../tokens';

import {
  getLiquidGlassModule,
  isLiquidGlassAvailable,
  SafeBackdrop,
} from './liquidGlassCompat';

export { isLiquidGlassAvailable };

export interface LiquidGlassSurfaceProps {
  children: React.ReactNode;
  variant?: GlassMaterialVariant;
  radius?: number;
  style?: StyleProp<ViewStyle>;
  interactive?: boolean;
}

/**
 * Base TeleDrive Liquid Glass surface powered by @onlymoein/liquidglass-native
 * when the native module is present, with a plain-surface fallback so a
 * missing native module can never crash startup.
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

  const liquidGlass = getLiquidGlassModule();
  if (Platform.OS === 'web' || !liquidGlass?.Glass || !isLiquidGlassAvailable()) {
    const fallbackBg =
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
            backgroundColor: fallbackBg,
            borderColor: variant === 'cream' ? theme.borderAccent : theme.borderStrong,
            borderWidth: material.borderWidth,
            borderRadius: radius,
          },
          Platform.OS === 'web'
            ? ({ backdropFilter: `blur(${material.blurRadius}px)` } as ViewStyle)
            : null,
          style,
        ]}
      >
        {children}
      </View>
    );
  }

  const Glass = liquidGlass.Glass;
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
 * Wraps scrollable/background content so sibling glass views on Android can
 * sample real content behind them via <Backdrop>. Falls back to a plain
 * View when the native module is unavailable.
 */
export function LiquidGlassBackdrop({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTeleDriveTheme();
  return <SafeBackdrop style={[{ backgroundColor: theme.bg }, style]}>{children}</SafeBackdrop>;
}

export function LiquidGlassGroup({ children }: { children?: React.ReactNode }) {
  const liquidGlass = getLiquidGlassModule();
  if (!liquidGlass?.GlassGroup) {
    return <>{children}</>;
  }
  const GlassGroup = liquidGlass.GlassGroup;
  return <GlassGroup>{children}</GlassGroup>;
}

const styles = StyleSheet.create({
  base: {
    overflow: 'hidden',
  },
});
