import React from 'react';
import { Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

import {
  GlassMaterialVariant,
  TeleDriveGlassMaterials,
  TeleDriveRadii,
  useTeleDriveTheme,
} from '../tokens';

/**
 * Load the native Liquid Glass module defensively.
 *
 * A static top-level import of @onlymoein/liquidglass-native throws during
 * bundle evaluation when the native module is missing or fails to register
 * (for example in a release build whose native side was not rebuilt after
 * the dependency was added). Because this file is imported by the root
 * layout, that throw crashes the app before the first screen renders.
 * Guarding the require lets the app fall back to plain surfaces instead.
 */
type LiquidGlassNativeModule = {
  Backdrop: React.ComponentType<{ style?: StyleProp<ViewStyle>; children?: React.ReactNode }>;
  Glass: React.ComponentType<Record<string, unknown> & { children?: React.ReactNode }>;
  GlassGroup: React.ComponentType<{ children?: React.ReactNode }>;
  isLiquidGlassAvailable: () => boolean;
};

let liquidGlass: LiquidGlassNativeModule | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  liquidGlass = require('@onlymoein/liquidglass-native') as LiquidGlassNativeModule;
} catch {
  liquidGlass = null;
}

export function isLiquidGlassAvailable(): boolean {
  try {
    return Boolean(liquidGlass?.isLiquidGlassAvailable?.());
  } catch {
    return false;
  }
}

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

  if (Platform.OS === 'web' || !liquidGlass || !isLiquidGlassAvailable()) {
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
  if (Platform.OS === 'web' || !liquidGlass || !isLiquidGlassAvailable()) {
    return <View style={[{ backgroundColor: theme.bg }, style]}>{children}</View>;
  }
  const Backdrop = liquidGlass.Backdrop;
  return <Backdrop style={[{ backgroundColor: theme.bg }, style]}>{children}</Backdrop>;
}

export function LiquidGlassGroup({ children }: { children?: React.ReactNode }) {
  if (!liquidGlass) {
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
