import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppI18n } from '@/core/i18n';
import {
  TeleDriveElevation,
  TeleDriveRadii,
  TeleDriveSpacing,
  TeleDriveTypography,
  useTeleDriveTheme,
} from '../tokens';
import { LiquidGlassSurface } from './LiquidGlassSurface';

export interface SelectionAction {
  key: string;
  label: string;
  icon: React.ReactNode;
  destructive?: boolean;
  onPress: () => void;
}

export interface FloatingSelectionBarProps {
  selectedCount: number;
  selectedLabel: string;
  actions: SelectionAction[];
  onSelectAll?: () => void;
  onClear: () => void;
}

/**
 * Floating Liquid Glass selection control bar for batch file operations.
 */
export function FloatingSelectionBar({
  selectedCount,
  selectedLabel,
  actions,
  onSelectAll,
  onClear,
}: FloatingSelectionBarProps) {
  const insets = useSafeAreaInsets();
  const { rtl, t } = useAppI18n();
  const theme = useTeleDriveTheme();

  if (selectedCount <= 0) return null;

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.wrapper,
        { bottom: Math.max(insets.bottom, TeleDriveSpacing.sm) + TeleDriveSpacing.xs },
      ]}
    >
      <LiquidGlassSurface
        variant="elevated"
        radius={TeleDriveRadii.pill}
        style={[
          styles.bar,
          TeleDriveElevation.floating,
          { borderColor: theme.borderAccent },
        ]}
      >
        <View
          style={[
            styles.row,
            { flexDirection: rtl ? 'row-reverse' : 'row' },
          ]}
        >
          <View
            style={[
              styles.leftGroup,
              { flexDirection: rtl ? 'row-reverse' : 'row' },
            ]}
          >
            <Pressable
              onPress={onClear}
              style={[
                styles.countPill,
                {
                  backgroundColor: theme.accentTint,
                  borderColor: theme.borderAccent,
                },
              ]}
            >
              <Text style={[styles.countText, { color: theme.accent }]}>
                {selectedCount} {selectedLabel}
              </Text>
            </Pressable>
            {onSelectAll ? (
              <Pressable onPress={onSelectAll} style={styles.selectAllBtn}>
                <Text style={[styles.selectAllText, { color: theme.textSecondary }]}>
                  {t.files.selectAll}
                </Text>
              </Pressable>
            ) : null}
          </View>
          <View
            style={[
              styles.actions,
              { flexDirection: rtl ? 'row-reverse' : 'row' },
            ]}
          >
            {actions.map((action) => (
              <Pressable
                key={action.key}
                accessibilityRole="button"
                accessibilityLabel={action.label}
                onPress={action.onPress}
                style={({ pressed }) => [
                  styles.actionButton,
                  pressed && { backgroundColor: theme.accentTint },
                ]}
              >
                {action.icon}
              </Pressable>
            ))}
          </View>
        </View>
      </LiquidGlassSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: TeleDriveSpacing.md,
    right: TeleDriveSpacing.md,
    alignItems: 'center',
  },
  bar: {
    width: '100%',
    maxWidth: 460,
    paddingHorizontal: TeleDriveSpacing.sm,
    paddingVertical: TeleDriveSpacing.xs,
  },
  row: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: TeleDriveSpacing.sm,
  },
  countPill: {
    paddingHorizontal: TeleDriveSpacing.sm,
    paddingVertical: 6,
    borderRadius: TeleDriveRadii.pill,
    borderWidth: 1,
  },
  countText: {
    ...TeleDriveTypography.caption,
    fontVariant: ['tabular-nums'],
  },
  leftGroup: {
    alignItems: 'center',
    gap: 6,
  },
  selectAllBtn: {
    paddingHorizontal: TeleDriveSpacing.xs,
    paddingVertical: 6,
  },
  selectAllText: {
    ...TeleDriveTypography.caption,
    fontWeight: '600',
  },
  actions: {
    alignItems: 'center',
    gap: 4,
  },
  actionButton: {
    width: 40,
    height: 40,
    borderRadius: TeleDriveRadii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
