import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutChangeEvent,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTeleDriveState } from '@/core/AppStateProvider';
import { useAppI18n } from '@/core/i18n';
import {
  TeleDriveElevation,
  TeleDriveRadii,
  TeleDriveTypography,
  useTeleDriveTheme,
} from '../tokens';
import { LiquidGlassSurface } from './LiquidGlassSurface';

export interface FloatingNavItem {
  key: 'home' | 'files' | 'recent' | 'profile';
  label: string;
  icon: (props: { color: string; size: number; focused: boolean }) => React.ReactNode;
}

export interface FloatingNavBarProps {
  items: FloatingNavItem[];
  activeKey: FloatingNavItem['key'];
  onSelect: (key: FloatingNavItem['key']) => void;
}

// BitChord FloatingBottomBar exact geometry & motion constants
const PILL_INSET = 4;
const NAV_BAR_GUTTER = 19;
const NAV_BAR_LIFT = 6;
const GESTURE_BAR_FLOOR = 15;
const TAB_GAP = 6;
const TAB_VERTICAL_PADDING = 6.5;
const TAB_ICON_BOX = 28;
const TAB_GLYPH_SIZE = 21;
const TAB_ICON_LABEL_GAP = 1;
const STRETCH = 0.16;
const SQUASH = 0.5;

const GLASS_SPRING = {
  damping: 20,
  stiffness: 320,
  mass: 1,
} as const;

// Preserves the last active key across screen transitions so the sliding pill
// glides smoothly from the previous tab to the new active tab.
let lastRenderedActiveKey: FloatingNavItem['key'] | null = null;

/**
 * Floating Liquid / Frosted Glass Bottom Navigation Bar modeled on BitChord's FloatingBottomBar.
 * Adapts to TeleDrive's Dark & Light themes, RTL/LTR directions, and Android/iOS safe areas.
 */
export function FloatingNavBar({ items, activeKey, onSelect }: FloatingNavBarProps) {
  const insets = useSafeAreaInsets();
  const { rtl } = useAppI18n();
  const theme = useTeleDriveTheme();

  const bottomOffset = Math.max(insets.bottom, GESTURE_BAR_FLOOR) + NAV_BAR_LIFT;
  const visualItems = useMemo(
    () => (rtl ? [...items].reverse() : items),
    [items, rtl],
  );

  const count = visualItems.length;
  const activeVisualIndex = Math.max(
    0,
    visualItems.findIndex((item) => item.key === activeKey),
  );

  const previousVisualIndex = useMemo(() => {
    if (!lastRenderedActiveKey) return activeVisualIndex;
    const prevIdx = visualItems.findIndex((item) => item.key === lastRenderedActiveKey);
    return prevIdx >= 0 ? prevIdx : activeVisualIndex;
  }, [visualItems, activeVisualIndex]);

  const [rowLayout, setRowLayout] = useState({ width: 0, height: 0 });

  const tabWidth =
    rowLayout.width > 0 && count > 0
      ? (rowLayout.width - TAB_GAP * (count - 1)) / count
      : 0;
  const tabStep =
    rowLayout.width > 0 && count > 0
      ? (rowLayout.width + TAB_GAP) / count
      : 0;

  const pillX = useSharedValue(0);
  const pillTarget = useSharedValue(0);
  const pillStep = useSharedValue(0);
  const initializedWidthRef = useRef(0);

  useEffect(() => {
    if (tabStep <= 0) return;
    pillStep.set(tabStep);
    const nextX = activeVisualIndex * tabStep;
    pillTarget.set(nextX);

    if (initializedWidthRef.current !== rowLayout.width) {
      initializedWidthRef.current = rowLayout.width;
      pillX.set(previousVisualIndex * tabStep);
    }
    pillX.set(withSpring(nextX, GLASS_SPRING));
    lastRenderedActiveKey = activeKey;
  }, [
    activeKey,
    activeVisualIndex,
    previousVisualIndex,
    rowLayout.width,
    tabStep,
    pillX,
    pillTarget,
    pillStep,
  ]);

  const handleRowLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (
      width > 0 &&
      height > 0 &&
      (Math.abs(width - rowLayout.width) > 0.5 ||
        Math.abs(height - rowLayout.height) > 0.5)
    ) {
      setRowLayout({ width, height });
    }
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gesture) =>
          Math.abs(gesture.dx) > 10 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
        onPanResponderMove: (_, gesture) => {
          const total = visualItems.length;
          if (tabStep <= 0 || total <= 1) return;
          const rawIndex = activeVisualIndex + gesture.dx / tabStep;
          const clamped = Math.max(0, Math.min(total - 1, rawIndex));
          const x = clamped * tabStep;
          pillTarget.set(x);
          pillX.set(x);
        },
        onPanResponderRelease: (_, gesture) => {
          if (tabStep <= 0 || visualItems.length === 0) return;
          const rawIndex = activeVisualIndex + gesture.dx / tabStep;
          const nextIdx = Math.max(
            0,
            Math.min(visualItems.length - 1, Math.round(rawIndex)),
          );
          const nextItem = visualItems[nextIdx];
          if (nextItem && nextIdx !== activeVisualIndex) {
            onSelect(nextItem.key);
          } else {
            const resetX = activeVisualIndex * tabStep;
            pillTarget.set(resetX);
            pillX.set(withSpring(resetX, GLASS_SPRING));
          }
        },
        onPanResponderTerminate: () => {
          if (tabStep <= 0) return;
          const resetX = activeVisualIndex * tabStep;
          pillTarget.set(resetX);
          pillX.set(withSpring(resetX, GLASS_SPRING));
        },
      }),
    [activeVisualIndex, onSelect, pillTarget, pillX, tabStep, visualItems],
  );

  // Liquid elongation & counter-squash along travel (BitChord STRETCH=0.16, SQUASH=0.5)
  const animatedPillStyle = useAnimatedStyle(() => {
    const step = pillStep.value;
    const lag =
      step > 0 ? Math.min(1, Math.abs(pillTarget.value - pillX.value) / step) : 0;
    return {
      transform: [
        { translateX: pillX.value },
        { scaleX: 1 + lag * STRETCH },
        { scaleY: 1 - lag * STRETCH * SQUASH },
      ],
    };
  });

  const indicatorBg = theme.isDark
    ? 'rgba(242, 232, 213, 0.14)'
    : 'rgba(110, 90, 62, 0.14)';

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.wrapper,
        {
          bottom: bottomOffset,
        },
      ]}
    >
      <LiquidGlassSurface
        variant="elevated"
        radius={TeleDriveRadii.pill}
        style={[
          styles.capsule,
          TeleDriveElevation.floating,
          {
            borderColor: theme.isDark
              ? 'rgba(242, 232, 213, 0.14)'
              : 'rgba(28, 25, 22, 0.12)',
          },
        ]}
      >
        <View
          onLayout={handleRowLayout}
          {...panResponder.panHandlers}
          style={styles.row}
        >
          {tabWidth > 0 && rowLayout.height > 0 ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.selectionPill,
                {
                  width: tabWidth,
                  height: rowLayout.height,
                  backgroundColor: indicatorBg,
                },
                animatedPillStyle,
              ]}
            />
          ) : null}

          {visualItems.map((item) => (
            <NavTabButton
              key={item.key}
              item={item}
              focused={item.key === activeKey}
              onPress={() => onSelect(item.key)}
            />
          ))}
        </View>
      </LiquidGlassSurface>
    </View>
  );
}

function NavTabButton({
  item,
  focused,
  onPress,
}: {
  item: FloatingNavItem;
  focused: boolean;
  onPress: () => void;
}) {
  const { getTourTargetRefCallback } = useTeleDriveState();
  const theme = useTeleDriveTheme();
  const scale = useSharedValue(focused ? 1.08 : 1);

  useEffect(() => {
    scale.value = withSpring(focused ? 1.08 : 1, GLASS_SPRING);
  }, [focused, scale]);

  const animatedGlyphStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const tintColor = focused ? theme.accent : theme.textSecondary;

  return (
    <Pressable
      ref={getTourTargetRefCallback(`nav-${item.key}`)}
      collapsable={false}
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={item.label}
      onPressIn={() => {
        scale.set(withSpring(0.94, GLASS_SPRING));
      }}
      onPressOut={() => {
        scale.set(withSpring(focused ? 1.08 : 1, GLASS_SPRING));
      }}
      onPress={onPress}
      style={styles.tabPressable}
    >
      <Animated.View style={[styles.glyphBox, animatedGlyphStyle]}>
        {item.icon({ color: tintColor, size: TAB_GLYPH_SIZE, focused })}
      </Animated.View>
      <Text
        numberOfLines={1}
        style={[
          styles.label,
          {
            color: tintColor,
            opacity: focused ? 1 : 0.72,
            fontWeight: focused ? '600' : '500',
          },
        ]}
      >
        {item.label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: NAV_BAR_GUTTER,
    right: NAV_BAR_GUTTER,
    alignItems: 'center',
  },
  capsule: {
    width: '100%',
    maxWidth: 460,
    padding: PILL_INSET,
    borderWidth: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: TAB_GAP,
    position: 'relative',
  },
  selectionPill: {
    position: 'absolute',
    left: 0,
    top: 0,
    borderRadius: TeleDriveRadii.pill,
  },
  tabPressable: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: TAB_VERTICAL_PADDING,
    borderRadius: TeleDriveRadii.pill,
  },
  glyphBox: {
    width: TAB_ICON_BOX,
    height: TAB_ICON_BOX,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    ...TeleDriveTypography.micro,
    fontSize: 10,
    letterSpacing: 0.4,
    marginTop: TAB_ICON_LABEL_GAP,
    writingDirection: 'auto',
  },
});
