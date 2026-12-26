import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import {
  TeleDriveElevation,
  TeleDriveMotion,
  TeleDriveRadii,
  TeleDriveSpacing,
  TeleDriveTypography,
  useTeleDriveTheme,
} from '../tokens';
import { LiquidGlassSurface } from './LiquidGlassSurface';

export interface GlassFABProps {
  icon: React.ReactNode;
  label?: string;
  accessibilityLabel: string;
  onPress: () => void;
}

/**
 * Primary Floating Action Button adapting seamlessly to Dark & Light themes.
 */
export function GlassFAB({ icon, label, accessibilityLabel, onPress }: GlassFABProps) {
  const theme = useTeleDriveTheme();
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPressIn={() => {
        scale.set(withSpring(0.94, TeleDriveMotion.spring));
      }}
      onPressOut={() => {
        scale.set(withSpring(1, TeleDriveMotion.spring));
      }}
      onPress={onPress}
    >
      <Animated.View style={animatedStyle}>
        <LiquidGlassSurface
          variant="cream"
          radius={TeleDriveRadii.pill}
          interactive
          style={[
            styles.fab,
            label ? styles.fabExtended : styles.fabCompact,
            TeleDriveElevation.floating,
            {
              backgroundColor: theme.accent,
              borderColor: theme.borderAccent,
            },
          ]}
        >
          {icon}
          {label ? (
            <Text style={[styles.label, { color: theme.onAccent }]}>{label}</Text>
          ) : null}
        </LiquidGlassSurface>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fab: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: TeleDriveSpacing.xs,
    minHeight: 54,
    borderWidth: 1,
  },
  fabCompact: {
    width: 54,
  },
  fabExtended: {
    paddingHorizontal: TeleDriveSpacing.lg,
  },
  label: {
    ...TeleDriveTypography.callout,
    fontWeight: '600',
    writingDirection: 'auto',
  },
});
