import { router } from 'expo-router';
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { SafeTabBar, type TabBarItem } from './liquidGlassCompat';

import { useAppI18n } from '@/core/i18n';
import { useTeleDriveTheme } from '../tokens';
import type { FloatingNavItem } from './FloatingNavBar';

export interface TeleDriveBottomNavProps {
  activeKey: FloatingNavItem['key'];
  onSelectDestination?: (key: FloatingNavItem['key']) => void;
}

/**
 * Official @onlymoein/liquidglass-native floating TabBar for TeleDrive.
 * Destinations: Home, Files, Recent, Profile.
 */
export function TeleDriveBottomNav({
  activeKey,
  onSelectDestination,
}: TeleDriveBottomNavProps) {
  const { rtl, t } = useAppI18n();
  const theme = useTeleDriveTheme();

  const items: TabBarItem[] = useMemo(() => {
    const base: TabBarItem[] = [
      {
        value: 'home',
        label: t.nav.home,
        icon: 'house',
        selectedIcon: 'house.fill',
        testID: 'nav-tab-home',
        accessibilityLabel: t.nav.home,
      },
      {
        value: 'files',
        label: t.nav.files,
        icon: 'internaldrive',
        selectedIcon: 'internaldrive.fill',
        testID: 'nav-tab-files',
        accessibilityLabel: t.nav.files,
      },
      {
        value: 'recent',
        label: t.nav.recent,
        icon: 'calendar',
        selectedIcon: 'calendar',
        testID: 'nav-tab-recent',
        accessibilityLabel: t.nav.recent,
      },
      {
        value: 'profile',
        label: t.nav.profile,
        icon: 'person',
        selectedIcon: 'person.fill',
        testID: 'nav-tab-profile',
        accessibilityLabel: t.nav.profile,
      },
    ];
    return rtl ? [...base].reverse() : base;
  }, [rtl, t.nav.files, t.nav.home, t.nav.profile, t.nav.recent]);

  const handleSelect = (value: string) => {
    const key = value as FloatingNavItem['key'];
    if (onSelectDestination) {
      onSelectDestination(key);
    }
    if (key === 'home' && activeKey !== 'home') {
      router.navigate('/');
    } else if (key === 'files' && activeKey !== 'files') {
      router.navigate('/files');
    } else if (key === 'recent' && activeKey !== 'recent') {
      router.navigate('/recent');
    } else if (key === 'profile' && activeKey !== 'profile') {
      router.navigate('/profile');
    }
  };

  return (
    <View pointerEvents="box-none" style={styles.container}>
      <SafeTabBar
        items={items}
        value={activeKey}
        onValueChange={handleSelect}
        tint={theme.accent}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 40,
  },
});
