import { router } from 'expo-router';
import { Clock, Folder, Home, User } from 'lucide-react-native';
import React from 'react';

import { useAppI18n } from '@/core/i18n';
import { TeleDriveIcons } from '../tokens';
import { FloatingNavBar, FloatingNavItem } from './FloatingNavBar';

export interface TeleDriveBottomNavProps {
  activeKey: FloatingNavItem['key'];
  onSelectDestination?: (key: FloatingNavItem['key']) => void;
}

/**
 * Shared TeleDrive 4-destination floating Liquid Glass navigation bar.
 * Destinations: Home, Files, Recent, Profile.
 */
export function TeleDriveBottomNav({
  activeKey,
  onSelectDestination,
}: TeleDriveBottomNavProps) {
  const { t } = useAppI18n();

  const items: FloatingNavItem[] = [
    {
      key: 'home',
      label: t.nav.home,
      icon: ({ color, size, focused }) => (
        <Home
          size={size}
          color={color}
          strokeWidth={focused ? 2.15 : TeleDriveIcons.strokeWidth}
        />
      ),
    },
    {
      key: 'files',
      label: t.nav.files,
      icon: ({ color, size, focused }) => (
        <Folder
          size={size}
          color={color}
          strokeWidth={focused ? 2.15 : TeleDriveIcons.strokeWidth}
        />
      ),
    },
    {
      key: 'recent',
      label: t.nav.recent,
      icon: ({ color, size, focused }) => (
        <Clock
          size={size}
          color={color}
          strokeWidth={focused ? 2.15 : TeleDriveIcons.strokeWidth}
        />
      ),
    },
    {
      key: 'profile',
      label: t.nav.profile,
      icon: ({ color, size, focused }) => (
        <User
          size={size}
          color={color}
          strokeWidth={focused ? 2.15 : TeleDriveIcons.strokeWidth}
        />
      ),
    },
  ];

  const handleSelect = (key: FloatingNavItem['key']) => {
    if (onSelectDestination) {
      onSelectDestination(key);
    }
    if (key === 'home' && activeKey !== 'home') {
      router.replace('/');
    } else if (key === 'files' && activeKey !== 'files') {
      router.replace('/files');
    } else if (key === 'recent' && activeKey !== 'recent') {
      router.replace('/recent');
    } else if (key === 'profile' && activeKey !== 'profile') {
      router.replace('/profile');
    }
  };

  return (
    <FloatingNavBar
      items={items}
      activeKey={activeKey}
      onSelect={handleSelect}
    />
  );
}
