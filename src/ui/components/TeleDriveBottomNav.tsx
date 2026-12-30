import { router } from 'expo-router';
import { Clock, HardDrive, Home, User } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppI18n } from '@/core/i18n';
import {
  TeleDriveElevation,
  TeleDriveRadii,
  useTeleDriveTheme,
} from '../tokens';
import type { FloatingNavItem } from './FloatingNavBar';
import { LiquidGlassSurface } from './LiquidGlassSurface';

export interface TeleDriveBottomNavProps {
  activeKey: FloatingNavItem['key'];
  onSelectDestination?: (key: FloatingNavItem['key']) => void;
}

interface NavDestinationConfig {
  key: FloatingNavItem['key'];
  label: string;
  route: '/' | '/files' | '/recent' | '/profile';
  testID: string;
  renderIcon: (props: { color: string; size: number; focused: boolean }) => React.ReactNode;
}

const GESTURE_BAR_FLOOR = 12;
const NAV_BAR_BOTTOM_GAP = 10;

/**
 * TeleDrive Floating Material 3 + Cream Liquid Glass Bottom Navigation Bar.
 *
 * Always renders crisp vector icons + labels + an M3 active pill indicator
 * across all Android/iOS runtimes, avoiding the plain-text fallback that
 * occurred when the native Liquid Glass TabBar was unavailable.
 */
export function TeleDriveBottomNav({
  activeKey,
  onSelectDestination,
}: TeleDriveBottomNavProps) {
  const insets = useSafeAreaInsets();
  const { rtl, t } = useAppI18n();
  const theme = useTeleDriveTheme();

  const items: NavDestinationConfig[] = useMemo(() => {
    const base: NavDestinationConfig[] = [
      {
        key: 'home',
        label: t.nav.home,
        route: '/',
        testID: 'nav-tab-home',
        renderIcon: ({ color, size, focused }) => (
          <Home size={size} color={color} strokeWidth={focused ? 2.2 : 1.75} />
        ),
      },
      {
        key: 'files',
        label: t.nav.files,
        route: '/files',
        testID: 'nav-tab-files',
        renderIcon: ({ color, size, focused }) => (
          <HardDrive size={size} color={color} strokeWidth={focused ? 2.2 : 1.75} />
        ),
      },
      {
        key: 'recent',
        label: t.nav.recent,
        route: '/recent',
        testID: 'nav-tab-recent',
        renderIcon: ({ color, size, focused }) => (
          <Clock size={size} color={color} strokeWidth={focused ? 2.2 : 1.75} />
        ),
      },
      {
        key: 'profile',
        label: t.nav.profile,
        route: '/profile',
        testID: 'nav-tab-profile',
        renderIcon: ({ color, size, focused }) => (
          <User size={size} color={color} strokeWidth={focused ? 2.2 : 1.75} />
        ),
      },
    ];
    return rtl ? [...base].reverse() : base;
  }, [rtl, t.nav.files, t.nav.home, t.nav.profile, t.nav.recent]);

  const handleSelect = (item: NavDestinationConfig) => {
    if (onSelectDestination) {
      onSelectDestination(item.key);
    }
    if (item.key !== activeKey) {
      router.navigate(item.route);
    }
  };

  const bottomOffset = Math.max(insets.bottom, GESTURE_BAR_FLOOR) + NAV_BAR_BOTTOM_GAP;

  return (
    <View
      pointerEvents="box-none"
      style={[styles.container, { paddingBottom: bottomOffset }]}
    >
      <LiquidGlassSurface
        variant="elevated"
        radius={TeleDriveRadii.pill}
        style={[
          styles.bar,
          TeleDriveElevation.floating,
          {
            backgroundColor: theme.isDark
              ? 'rgba(28, 28, 26, 0.94)'
              : 'rgba(247, 241, 229, 0.96)',
            borderColor: theme.borderStrong,
          },
        ]}
      >
        <View style={styles.row} accessibilityRole="tablist">
          {items.map((item) => {
            const focused = item.key === activeKey;
            const iconColor = focused ? theme.accent : theme.textMuted;
            const labelColor = focused ? theme.textPrimary : theme.textMuted;

            return (
              <Pressable
                key={item.key}
                testID={item.testID}
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
                accessibilityLabel={item.label}
                onPress={() => handleSelect(item)}
                style={({ pressed }) => [
                  styles.tab,
                  pressed && styles.tabPressed,
                ]}
              >
                <View
                  style={[
                    styles.indicator,
                    focused && {
                      backgroundColor: theme.accentTint,
                      borderColor: theme.isDark
                        ? 'rgba(242, 232, 213, 0.14)'
                        : 'rgba(28, 28, 26, 0.08)',
                      borderWidth: StyleSheet.hairlineWidth,
                    },
                  ]}
                >
                  {item.renderIcon({ color: iconColor, size: 21, focused })}
                </View>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.label,
                    {
                      color: labelColor,
                      fontWeight: focused ? '700' : '500',
                    },
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </LiquidGlassSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 14,
    zIndex: 40,
    alignItems: 'center',
  },
  bar: {
    width: '100%',
    maxWidth: 460,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 6,
    paddingVertical: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 2,
  },
  tab: {
    flex: 1,
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    borderRadius: TeleDriveRadii.pill,
  },
  tabPressed: {
    opacity: 0.72,
    transform: [{ scale: 0.96 }],
  },
  indicator: {
    width: 56,
    height: 30,
    borderRadius: TeleDriveRadii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 11.5,
    lineHeight: 14,
    letterSpacing: 0.1,
    includeFontPadding: Platform.OS === 'android' ? false : undefined,
  },
});
