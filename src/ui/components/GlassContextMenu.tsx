import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppI18n } from '@/core/i18n';
import {
  TeleDriveElevation,
  TeleDriveRadii,
  TeleDriveSpacing,
  TeleDriveTypography,
  useTeleDriveTheme,
} from '../tokens';
import { LiquidGlassSurface } from './LiquidGlassSurface';

export interface ContextMenuItem {
  key: string;
  label: string;
  /** Optional second line (Material 3 supporting text), e.g. why disabled. */
  supportingText?: string;
  icon?: React.ReactNode;
  destructive?: boolean;
  disabled?: boolean;
  /** Render a divider above this item to separate action groups. */
  dividerBefore?: boolean;
  onPress: () => void;
}

export interface GlassContextMenuProps {
  items: ContextMenuItem[];
  /** Optional header shown above the items (name + meta of the target). */
  headerTitle?: string;
  headerSupportingText?: string;
}

/**
 * Material 3 menu in the cream Liquid Glass identity: 48dp items with
 * leading icons, grouped by dividers, destructive actions in the error
 * colour, and disabled actions dimmed with their reason as supporting text.
 */
export function GlassContextMenu({
  items,
  headerTitle,
  headerSupportingText,
}: GlassContextMenuProps) {
  const { rtl } = useAppI18n();
  const theme = useTeleDriveTheme();
  const rowDirection = rtl ? 'row-reverse' : 'row';
  const textAlign = rtl ? 'right' : 'left';

  return (
    <LiquidGlassSurface
      variant="elevated"
      radius={TeleDriveRadii.lg}
      style={[styles.menu, TeleDriveElevation.menu]}
    >
      {headerTitle ? (
        <View style={styles.header}>
          <Text
            numberOfLines={1}
            style={[styles.headerTitle, { color: theme.textPrimary, textAlign }]}
          >
            {headerTitle}
          </Text>
          {headerSupportingText ? (
            <Text
              numberOfLines={1}
              style={[styles.headerSupporting, { color: theme.textMuted, textAlign }]}
            >
              {headerSupportingText}
            </Text>
          ) : null}
        </View>
      ) : null}

      {items.map((item) => (
        <React.Fragment key={item.key}>
          {item.dividerBefore ? (
            <View style={[styles.divider, { backgroundColor: theme.borderSubtle }]} />
          ) : null}
          <Pressable
            accessibilityRole="menuitem"
            accessibilityLabel={
              item.supportingText ? `${item.label}. ${item.supportingText}` : item.label
            }
            accessibilityState={{ disabled: item.disabled === true }}
            disabled={item.disabled}
            onPress={item.onPress}
            style={({ pressed }) => [
              styles.item,
              { flexDirection: rowDirection },
              item.disabled && styles.itemDisabled,
              pressed &&
                !item.disabled && {
                  backgroundColor: item.destructive
                    ? theme.dangerSurface
                    : theme.accentTint,
                },
            ]}
          >
            {item.icon ? <View style={styles.iconSlot}>{item.icon}</View> : null}
            <View style={styles.labelColumn}>
              <Text
                numberOfLines={1}
                style={[
                  styles.label,
                  {
                    color: item.destructive ? theme.danger : theme.textPrimary,
                    textAlign,
                  },
                ]}
              >
                {item.label}
              </Text>
              {item.supportingText ? (
                <Text
                  numberOfLines={1}
                  style={[
                    styles.supporting,
                    { color: theme.textMuted, textAlign },
                  ]}
                >
                  {item.supportingText}
                </Text>
              ) : null}
            </View>
          </Pressable>
        </React.Fragment>
      ))}
    </LiquidGlassSurface>
  );
}

const styles = StyleSheet.create({
  menu: {
    minWidth: 240,
    paddingVertical: TeleDriveSpacing.xs,
    overflow: 'hidden',
  },
  header: {
    paddingHorizontal: TeleDriveSpacing.md,
    paddingTop: TeleDriveSpacing.xs,
    paddingBottom: TeleDriveSpacing.sm,
    gap: 2,
  },
  headerTitle: {
    ...TeleDriveTypography.headline,
    writingDirection: 'auto',
  },
  headerSupporting: {
    ...TeleDriveTypography.caption,
    fontVariant: ['tabular-nums'],
    writingDirection: 'auto',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: TeleDriveSpacing.xxs,
    marginHorizontal: TeleDriveSpacing.md,
  },
  item: {
    minHeight: 48,
    paddingHorizontal: TeleDriveSpacing.md,
    paddingVertical: TeleDriveSpacing.xs,
    alignItems: 'center',
    gap: TeleDriveSpacing.sm,
  },
  itemDisabled: {
    opacity: 0.38,
  },
  iconSlot: {
    width: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  labelColumn: {
    flex: 1,
    gap: 1,
  },
  label: {
    ...TeleDriveTypography.body,
    fontWeight: '500',
    writingDirection: 'auto',
  },
  supporting: {
    ...TeleDriveTypography.caption,
    writingDirection: 'auto',
  },
});
