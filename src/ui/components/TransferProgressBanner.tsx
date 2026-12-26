import { ArrowDownToLine, Upload, WifiOff, X } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppI18n } from '@/core/i18n';
import { TransferCoordinator } from '@/storage/TransferCoordinator';
import {
  TransferNotificationManager,
  TransferNotificationRecord,
} from '@/storage/TransferNotificationManager';
import {
  TeleDriveElevation,
  TeleDriveIcons,
  TeleDriveRadii,
  TeleDriveSpacing,
  TeleDriveTypography,
  useTeleDriveTheme,
} from '../tokens';
import { LiquidGlassSurface } from './LiquidGlassSurface';

/**
 * Floating live transfer progress card rendered at the top of the app whenever
 * encrypted uploads or downloads are active. Mirrors system notifications and
 * lets the user cancel an in-flight transfer directly from the UI.
 */
export function TransferProgressBanner() {
  const insets = useSafeAreaInsets();
  const theme = useTeleDriveTheme();
  const { isArabic, rtl } = useAppI18n();
  const [operations, setOperations] = useState<TransferNotificationRecord[]>([]);

  useEffect(() => {
    return TransferNotificationManager.subscribe(setOperations);
  }, []);

  if (operations.length === 0) return null;

  const active = operations[operations.length - 1];
  const isUpload = active.direction === 'upload';
  const isWaitingWifi = active.status === 'waiting_for_wifi';
  const pct =
    active.progressPct >= 0
      ? Math.max(0, Math.min(100, Math.round(active.progressPct)))
      : null;

  const statusLine = isWaitingWifi
    ? isArabic
      ? 'بانتظار اتصال Wi-Fi...'
      : 'Waiting for Wi-Fi...'
    : pct !== null
      ? `${isUpload ? (isArabic ? 'جاري الرفع' : 'Uploading') : isArabic ? 'جاري التنزيل' : 'Downloading'} · ${pct}%`
      : isUpload
        ? isArabic
          ? 'جاري التشفير والرفع...'
          : 'Encrypting & uploading...'
        : isArabic
          ? 'جاري التنزيل وفك التشفير...'
          : 'Downloading & decrypting...';

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.wrapper,
        { top: Math.max(insets.top, TeleDriveSpacing.sm) + 8 },
      ]}
    >
      <LiquidGlassSurface
        variant="elevated"
        radius={TeleDriveRadii.lg}
        style={[
          styles.card,
          TeleDriveElevation.floating,
          {
            backgroundColor: theme.surfaceElevated,
            borderColor: theme.borderStrong,
          },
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
              styles.iconBadge,
              { backgroundColor: theme.accentTint, borderColor: theme.borderAccent },
            ]}
          >
            {isWaitingWifi ? (
              <WifiOff
                size={16}
                color={theme.accent}
                strokeWidth={TeleDriveIcons.strokeWidth}
              />
            ) : isUpload ? (
              <Upload
                size={16}
                color={theme.accent}
                strokeWidth={TeleDriveIcons.strokeWidth}
              />
            ) : (
              <ArrowDownToLine
                size={16}
                color={theme.accent}
                strokeWidth={TeleDriveIcons.strokeWidth}
              />
            )}
          </View>

          <View style={styles.textWrap}>
            <Text
              numberOfLines={1}
              style={[
                styles.title,
                { color: theme.textPrimary, textAlign: rtl ? 'right' : 'left' },
              ]}
            >
              {active.fileName}
            </Text>
            <Text
              numberOfLines={1}
              style={[
                styles.subtitle,
                { color: theme.textMuted, textAlign: rtl ? 'right' : 'left' },
              ]}
            >
              {operations.length > 1
                ? `${statusLine} (${operations.length})`
                : statusLine}
            </Text>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isArabic ? 'إلغاء النقل' : 'Cancel transfer'}
            onPress={() => {
              void TransferCoordinator.cancel(active.operationId);
            }}
            style={({ pressed }) => [
              styles.cancelBtn,
              { backgroundColor: theme.surface },
              pressed && styles.pressed,
            ]}
          >
            <X
              size={15}
              color={theme.textSecondary}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
          </Pressable>
        </View>

        <View
          style={[
            styles.progressTrack,
            { backgroundColor: theme.borderSubtle },
          ]}
        >
          <View
            style={[
              styles.progressFill,
              {
                backgroundColor: theme.accent,
                width: `${pct !== null ? Math.max(8, pct) : 35}%`,
              },
            ]}
          />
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
    zIndex: 90,
  },
  card: {
    borderWidth: 1,
    paddingHorizontal: TeleDriveSpacing.md,
    paddingVertical: 11,
    gap: 8,
  },
  row: {
    alignItems: 'center',
    gap: TeleDriveSpacing.sm,
  },
  iconBadge: {
    width: 34,
    height: 34,
    borderRadius: TeleDriveRadii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textWrap: {
    flex: 1,
    gap: 2,
  },
  title: {
    ...TeleDriveTypography.callout,
    fontWeight: '600',
  },
  subtitle: {
    ...TeleDriveTypography.caption,
  },
  cancelBtn: {
    width: 30,
    height: 30,
    borderRadius: TeleDriveRadii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.72,
  },
  progressTrack: {
    height: 3,
    borderRadius: 99,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 99,
  },
});
