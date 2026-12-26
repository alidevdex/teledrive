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
  icon?: React.ReactNode;
  destructive?: boolean;
  onPress: () => void;
}

export interface GlassContextMenuProps {
  items: ContextMenuItem[];
}

/**
 * Translucent Liquid Glass context menu for file & folder actions.
 */
export function GlassContextMenu({ items }: GlassContextMenuProps) {
  const { rtl } = useAppI18n();
  const theme = useTeleDriveTheme();

  return (
    <LiquidGlassSurface
      variant="elevated"
      radius={TeleDriveRadii.md}
      style={[styles.menu, TeleDriveElevation.menu]}
    >
      {items.map((item, idx) => (
        <React.Fragment key={item.key}>
          {idx > 0 ? (
            <View style={[styles.divider, { backgroundColor: theme.borderSubtle }]} />
          ) : null}
          <Pressable
            accessibilityRole="menuitem"
            onPress={item.onPress}
            style={({ pressed }) => [
              styles.item,
              { flexDirection: rtl ? 'row-reverse' : 'row' },
              pressed && { backgroundColor: theme.surfaceMuted },
            ]}
          >
            {item.icon ? <View style={styles.iconSlot}>{item.icon}</View> : null}
            <Text
              numberOfLines={1}
              style={[
                styles.label,
                { color: item.destructive ? theme.danger : theme.textPrimary },
              ]}
            >
              {item.label}
            </Text>
          </Pressable>
        </React.Fragment>
      ))}
    </LiquidGlassSurface>
  );
}

const styles = StyleSheet.create({
  menu: {
    minWidth: 210,
    paddingVertical: 4,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: TeleDriveSpacing.sm,
  },
  item: {
    minHeight: 44,
    paddingHorizontal: TeleDriveSpacing.md,
    alignItems: 'center',
    gap: TeleDriveSpacing.sm,
  },
  iconSlot: {
    width: 20,
    alignItems: 'center',
  },
  label: {
    ...TeleDriveTypography.callout,
    flex: 1,
    writingDirection: 'auto',
  },
});
