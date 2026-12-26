import React, { useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { useAppI18n } from '@/core/i18n';
import {
  TeleDriveMotion,
  TeleDriveRadii,
  TeleDriveTypography,
  useTeleDriveTheme,
} from '../tokens';

export interface PillSegmentedControlProps<T extends string> {
  options: Array<{ key: T; label: string }>;
  selectedKey: T;
  onSelect: (key: T) => void;
  disabled?: boolean;
}

const TRACK_PADDING = 3;

/**
 * BitChord-inspired sliding squircle pill segmented control using TeleDrive Cream tokens.
 */
export function PillSegmentedControl<T extends string>({
  options,
  selectedKey,
  onSelect,
  disabled = false,
}: PillSegmentedControlProps<T>) {
  const theme = useTeleDriveTheme();
  const { rtl } = useAppI18n();
  const [trackWidth, setTrackWidth] = useState(0);

  const count = options.length;
  const visualOptions = rtl ? [...options].reverse() : options;
  const selectedIndex = Math.max(
    0,
    visualOptions.findIndex((o) => o.key === selectedKey),
  );

  const segmentWidth =
    trackWidth > 0 && count > 0
      ? (trackWidth - TRACK_PADDING * 2) / count
      : 0;

  const pillX = useSharedValue(0);

  React.useEffect(() => {
    if (segmentWidth > 0) {
      pillX.value = withSpring(selectedIndex * segmentWidth, TeleDriveMotion.spring);
    }
  }, [selectedIndex, segmentWidth, pillX]);

  const animatedPill = useAnimatedStyle(() => ({
    transform: [{ translateX: pillX.value }],
  }));

  const handleLayout = (e: LayoutChangeEvent) => {
    const width = e.nativeEvent.layout.width;
    if (width > 0 && width !== trackWidth) {
      setTrackWidth(width);
      const sw = (width - TRACK_PADDING * 2) / Math.max(1, count);
      pillX.set(selectedIndex * sw);
    }
  };

  return (
    <View
      onLayout={handleLayout}
      style={[
        styles.track,
        {
          backgroundColor: theme.surfaceMuted,
          borderColor: theme.borderSubtle,
          opacity: disabled ? 0.55 : 1,
        },
      ]}
    >
      {segmentWidth > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.pill,
            {
              width: segmentWidth,
              backgroundColor: theme.accent,
            },
            animatedPill,
          ]}
        />
      ) : null}

      {visualOptions.map((option) => {
        const active = option.key === selectedKey;
        return (
          <Pressable
            key={option.key}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onSelect(option.key)}
            style={styles.segment}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.label,
                {
                  color: active ? theme.onAccent : theme.textSecondary,
                  fontWeight: active ? '600' : '500',
                },
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    height: 38,
    padding: TRACK_PADDING,
    borderRadius: TeleDriveRadii.sm,
    borderWidth: 1,
    position: 'relative',
  },
  pill: {
    position: 'absolute',
    top: TRACK_PADDING,
    bottom: TRACK_PADDING,
    left: TRACK_PADDING,
    borderRadius: TeleDriveRadii.xs,
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  label: {
    ...TeleDriveTypography.caption,
  },
});
