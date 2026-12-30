import { Backdrop } from '@onlymoein/liquidglass-native';
import React from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  TeleDriveElevation,
  TeleDriveRadii,
  TeleDriveSpacing,
  TeleDriveTypography,
  useTeleDriveTheme,
} from '../tokens';
import { LiquidGlassSurface } from './LiquidGlassSurface';

export interface GlassModalSheetProps {
  visible: boolean;
  title?: string;
  onClose: () => void;
  children: React.ReactNode;
}

/**
 * Translucent Liquid Glass bottom modal sheet with an Android Backdrop sibling.
 */
export function GlassModalSheet({ visible, title, onClose, children }: GlassModalSheetProps) {
  const insets = useSafeAreaInsets();
  const theme = useTeleDriveTheme();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        {Platform.OS === 'web' ? (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.glassScrim }]} />
        ) : (
          <Backdrop
            style={[StyleSheet.absoluteFill, { backgroundColor: theme.glassScrim }]}
          />
        )}
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <LiquidGlassSurface
          variant="elevated"
          radius={TeleDriveRadii.xl}
          style={[
            styles.sheet,
            TeleDriveElevation.sheet,
            { paddingBottom: Math.max(insets.bottom, TeleDriveSpacing.md) },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: theme.borderStrong }]} />
          {title ? (
            <Text style={[styles.title, { color: theme.textPrimary }]}>{title}</Text>
          ) : null}
          <View style={styles.body}>{children}</View>
        </LiquidGlassSurface>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    paddingTop: TeleDriveSpacing.sm,
    paddingHorizontal: TeleDriveSpacing.lg,
  },
  handle: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: TeleDriveRadii.pill,
    marginBottom: TeleDriveSpacing.md,
  },
  title: {
    ...TeleDriveTypography.titleMedium,
    marginBottom: TeleDriveSpacing.md,
    writingDirection: 'auto',
  },
  body: {
    gap: TeleDriveSpacing.sm,
  },
});
