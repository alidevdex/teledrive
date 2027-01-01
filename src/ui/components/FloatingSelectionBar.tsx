import { X } from 'lucide-react-native';
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppI18n } from '@/core/i18n';
import {
  TeleDriveElevation,
  TeleDriveIcons,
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
  disabled?: boolean;
  onPress: () => void;
}

export interface FloatingSelectionBarProps {
  selectedCount: number;
  selectedLabel: string;
  actions: SelectionAction[];
  /** Total selectable items; "Select all" hides once everything is selected. */
  totalCount?: number;
  /** A bulk action is running: every control is disabled, spinner shown. */
  busy?: boolean;
  onSelectAll?: () => void;
  onClear: () => void;
}

/**
 * Material 3 contextual selection toolbar in the cream Liquid Glass
 * identity: close (clear) button, selected count, select-all, then the
 * valid bulk actions as 48dp icon buttons. Destructive actions sit in a
 * tinted error container; unavailable actions are disabled, not hidden
 * behind a tap that fails.
 */
export function FloatingSelectionBar({
  selectedCount,
  selectedLabel,
  actions,
  totalCount,
  busy = false,
  onSelectAll,
  onClear,
}: FloatingSelectionBarProps) {
  const insets = useSafeAreaInsets();
  const { rtl, t } = useAppI18n();
  const theme = useTeleDriveTheme();
  const rowDirection = rtl ? 'row-reverse' : 'row';

  if (selectedCount <= 0) return null;

  const allSelected = totalCount !== undefined && selectedCount >= totalCount;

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
        <View style={[styles.row, { flexDirection: rowDirection }]}>
          <View style={[styles.leftGroup, { flexDirection: rowDirection }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.files.clearSelection}
              accessibilityState={{ disabled: busy }}
              disabled={busy}
              onPress={onClear}
              style={({ pressed }) => [
                styles.iconButton,
                pressed && { backgroundColor: theme.accentTint },
                busy && styles.disabled,
              ]}
            >
              <X
                size={TeleDriveIcons.size.md}
                color={theme.textPrimary}
                strokeWidth={TeleDriveIcons.strokeWidth}
              />
            </Pressable>
            <Text
              accessibilityLiveRegion="polite"
              style={[styles.countText, { color: theme.textPrimary }]}
            >
              {selectedCount} {selectedLabel}
            </Text>
            {onSelectAll && !allSelected ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.files.selectAll}
                accessibilityState={{ disabled: busy }}
                disabled={busy}
                onPress={onSelectAll}
                style={({ pressed }) => [
                  styles.selectAllBtn,
                  pressed && { backgroundColor: theme.accentTint },
                  busy && styles.disabled,
                ]}
              >
                <Text style={[styles.selectAllText, { color: theme.accentSecondary }]}>
                  {t.files.selectAll}
                </Text>
              </Pressable>
            ) : null}
          </View>

          <View style={[styles.actions, { flexDirection: rowDirection }]}>
            {busy ? (
              <ActivityIndicator size="small" color={theme.accent} />
            ) : null}
            {actions.map((action) => {
              const disabled = busy || action.disabled === true;
              return (
                <Pressable
                  key={action.key}
                  accessibilityRole="button"
                  accessibilityLabel={action.label}
                  accessibilityState={{ disabled }}
                  disabled={disabled}
                  onPress={action.onPress}
                  style={({ pressed }) => [
                    styles.iconButton,
                    action.destructive && {
                      backgroundColor: theme.dangerSurface,
                    },
                    pressed &&
                      !disabled && {
                        backgroundColor: action.destructive
                          ? theme.dangerSurface
                          : theme.accentTint,
                      },
                    disabled && styles.disabled,
                  ]}
                >
                  {action.icon}
                </Pressable>
              );
            })}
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
    maxWidth: 520,
    paddingHorizontal: TeleDriveSpacing.xs,
    paddingVertical: TeleDriveSpacing.xxs,
  },
  row: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: TeleDriveSpacing.xs,
  },
  leftGroup: {
    alignItems: 'center',
    gap: TeleDriveSpacing.xxs,
    flexShrink: 1,
  },
  countText: {
    ...TeleDriveTypography.callout,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    writingDirection: 'auto',
  },
  selectAllBtn: {
    minHeight: 48,
    paddingHorizontal: TeleDriveSpacing.sm,
    borderRadius: TeleDriveRadii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectAllText: {
    ...TeleDriveTypography.callout,
    fontWeight: '600',
  },
  actions: {
    alignItems: 'center',
    gap: TeleDriveSpacing.xxs,
  },
  iconButton: {
    width: 48,
    height: 48,
    borderRadius: TeleDriveRadii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: {
    opacity: 0.38,
  },
});
