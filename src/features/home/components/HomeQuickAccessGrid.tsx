import {
  Clock,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Music,
  Video,
} from 'lucide-react-native';
import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppI18n } from '@/core/i18n';
import {
  TeleDriveIcons,
  TeleDriveRadii,
  TeleDriveSpacing,
  useTeleDriveTheme,
} from '@/ui/tokens';

export type QuickAccessDestination =
  | 'all'
  | 'recent'
  | 'images'
  | 'videos'
  | 'documents'
  | 'audio';

export interface HomeQuickAccessGridProps {
  onSelect: (destination: QuickAccessDestination) => void;
}

/**
 * Compact Google Drive-inspired Quick Access shortcuts grid.
 * Uses consistent vector icons and TeleDrive cream tonal styling.
 */
export function HomeQuickAccessGrid({ onSelect }: HomeQuickAccessGridProps) {
  const theme = useTeleDriveTheme();
  const { isArabic, rtl, t } = useAppI18n();

  const items = useMemo(
    () => [
      {
        key: 'all' as const,
        label: isArabic ? 'كل الملفات' : 'All Files',
        icon: <FolderOpen size={18} color={theme.accent} strokeWidth={TeleDriveIcons.strokeWidth} />,
      },
      {
        key: 'recent' as const,
        label: t.nav.recent,
        icon: <Clock size={18} color={theme.accent} strokeWidth={TeleDriveIcons.strokeWidth} />,
      },
      {
        key: 'images' as const,
        label: t.categories.images,
        icon: <ImageIcon size={18} color={theme.accent} strokeWidth={TeleDriveIcons.strokeWidth} />,
      },
      {
        key: 'videos' as const,
        label: t.categories.videos,
        icon: <Video size={18} color={theme.accent} strokeWidth={TeleDriveIcons.strokeWidth} />,
      },
      {
        key: 'documents' as const,
        label: t.categories.documents,
        icon: <FileText size={18} color={theme.accent} strokeWidth={TeleDriveIcons.strokeWidth} />,
      },
      {
        key: 'audio' as const,
        label: t.categories.audio,
        icon: <Music size={18} color={theme.accent} strokeWidth={TeleDriveIcons.strokeWidth} />,
      },
    ],
    [
      isArabic,
      t.categories.audio,
      t.categories.documents,
      t.categories.images,
      t.categories.videos,
      t.nav.recent,
      theme.accent,
    ],
  );

  return (
    <View style={[styles.grid, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
      {items.map((item) => (
        <Pressable
          key={item.key}
          accessibilityRole="button"
          accessibilityLabel={item.label}
          onPress={() => onSelect(item.key)}
          style={({ pressed }) => [
            styles.tile,
            {
              backgroundColor: theme.surface,
              borderColor: theme.borderSubtle,
              flexDirection: rtl ? 'row-reverse' : 'row',
            },
            pressed && { backgroundColor: theme.surfaceElevated, opacity: 0.85 },
          ]}
        >
          <View style={[styles.iconBadge, { backgroundColor: theme.accentTint }]}>
            {item.icon}
          </View>
          <Text
            numberOfLines={1}
            style={[
              styles.label,
              { color: theme.textPrimary, textAlign: rtl ? 'right' : 'left' },
            ]}
          >
            {item.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexWrap: 'wrap',
    gap: 8,
  },
  tile: {
    width: '48.5%',
    minHeight: 50,
    borderRadius: TeleDriveRadii.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: TeleDriveSpacing.sm,
    paddingVertical: 8,
    alignItems: 'center',
    gap: 10,
  },
  iconBadge: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '600',
  },
});
