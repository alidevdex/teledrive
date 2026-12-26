import { Archive, FileText, Film, Image as ImageIcon, Layers, Music } from 'lucide-react-native';
import React from 'react';
import { I18nManager, Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import { useAppI18n } from '@/core/i18n';
import {
  TeleDriveIcons,
  TeleDriveRadii,
  TeleDriveSpacing,
  TeleDriveTypography,
  useTeleDriveTheme,
} from '@/ui/tokens';
import { HomeCategory } from '../types';

export interface CategoryFilterStripProps {
  selected: HomeCategory;
  onSelect: (category: HomeCategory) => void;
}

const CATEGORY_KEYS: HomeCategory[] = [
  'all',
  'documents',
  'images',
  'videos',
  'audio',
  'archives',
];

function renderCategoryIcon(key: HomeCategory, color: string) {
  const props = { size: 15, color, strokeWidth: TeleDriveIcons.strokeWidth };
  switch (key) {
    case 'documents':
      return <FileText {...props} />;
    case 'images':
      return <ImageIcon {...props} />;
    case 'videos':
      return <Film {...props} />;
    case 'audio':
      return <Music {...props} />;
    case 'archives':
      return <Archive {...props} />;
    default:
      return <Layers {...props} />;
  }
}

export function CategoryFilterStrip({ selected, onSelect }: CategoryFilterStripProps) {
  const theme = useTeleDriveTheme();
  const { rtl, t } = useAppI18n();

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={[
        styles.row,
        { flexDirection: rtl ? 'row-reverse' : 'row' },
      ]}
    >
      {CATEGORY_KEYS.map((key) => {
        const active = key === selected;
        const color = active ? theme.onAccent : theme.accentSecondary;
        const label = t.categories[key];
        return (
          <Pressable
            key={key}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onSelect(key)}
            style={({ pressed }) => [
              styles.chip,
              {
                flexDirection: rtl ? 'row-reverse' : 'row',
                backgroundColor: active
                  ? theme.accent
                  : pressed
                    ? theme.surfaceElevated
                    : theme.surface,
                borderColor: active ? theme.accentSecondary : theme.borderSubtle,
              },
            ]}
          >
            {renderCategoryIcon(key, color)}
            <Text
              style={[
                styles.label,
                { color: active ? theme.onAccent : theme.accentSecondary },
                active && styles.labelActive,
              ]}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: {
    gap: TeleDriveSpacing.xs,
    paddingVertical: 2,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: TeleDriveSpacing.sm,
    borderRadius: TeleDriveRadii.pill,
    borderWidth: 1,
  },
  label: {
    ...TeleDriveTypography.caption,
  },
  labelActive: {
    fontWeight: '600',
  },
});
