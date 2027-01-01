import { Trash2 } from 'lucide-react-native';
import React from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useAppI18n } from '@/core/i18n';
import { LiquidGlassSurface } from '@/ui/components';
import {
  TeleDriveElevation,
  TeleDriveIcons,
  TeleDriveRadii,
  TeleDriveSpacing,
  TeleDriveTypography,
  useTeleDriveTheme,
} from '@/ui/tokens';

export interface DeleteConfirmationDialogProps {
  visible: boolean;
  title: string;
  body: string;
  busy?: boolean;
  /** Shown inside the dialog; the dialog stays open so the user can retry. */
  errorMessage?: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * Material 3 basic dialog for destructive confirmation, in the cream
 * identity: error-tinted icon, plain-language consequence, cancel as a
 * text button and delete as a filled error button. Nothing is deleted
 * until the filled button is pressed.
 */
export function DeleteConfirmationDialog({
  visible,
  title,
  body,
  busy = false,
  errorMessage,
  onCancel,
  onConfirm,
}: DeleteConfirmationDialogProps) {
  const theme = useTeleDriveTheme();
  const { rtl, t } = useAppI18n();
  const textAlign = rtl ? 'right' : 'left';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={busy ? undefined : onCancel}
    >
      <View style={[styles.backdrop, { backgroundColor: theme.glassScrim }]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={busy ? undefined : onCancel}
          accessibilityLabel={t.actions.cancel}
        />
        <LiquidGlassSurface
          variant="elevated"
          radius={TeleDriveRadii.xl}
          style={[styles.card, TeleDriveElevation.sheet]}
        >
          <View style={[styles.iconCircle, { backgroundColor: theme.dangerSurface }]}>
            <Trash2
              size={TeleDriveIcons.size.lg}
              color={theme.danger}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
          </View>
          <Text style={[styles.title, { color: theme.textPrimary, textAlign }]}>
            {title}
          </Text>
          <Text style={[styles.body, { color: theme.textSecondary, textAlign }]}>
            {body}
          </Text>
          {errorMessage ? (
            <Text
              accessibilityLiveRegion="polite"
              style={[styles.error, { color: theme.danger, textAlign }]}
            >
              {errorMessage}
            </Text>
          ) : null}
          <View
            style={[
              styles.actions,
              { flexDirection: rtl ? 'row-reverse' : 'row' },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: busy }}
              disabled={busy}
              onPress={onCancel}
              style={({ pressed }) => [
                styles.cancelBtn,
                pressed && { backgroundColor: theme.accentTint },
                busy && styles.disabled,
              ]}
            >
              <Text style={[styles.cancelText, { color: theme.accentSecondary }]}>
                {t.actions.cancel}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.actions.delete}
              accessibilityState={{ disabled: busy, busy }}
              disabled={busy}
              onPress={onConfirm}
              style={({ pressed }) => [
                styles.deleteBtn,
                { backgroundColor: theme.danger },
                pressed && styles.pressed,
                busy && styles.disabled,
              ]}
            >
              {busy ? (
                <ActivityIndicator size="small" color={theme.onAccent} />
              ) : (
                <Text style={[styles.deleteText, { color: theme.onAccent }]}>
                  {t.actions.delete}
                </Text>
              )}
            </Pressable>
          </View>
        </LiquidGlassSurface>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: TeleDriveSpacing.lg,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    padding: TeleDriveSpacing.lg,
    gap: TeleDriveSpacing.sm,
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: TeleDriveRadii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  title: {
    ...TeleDriveTypography.titleMedium,
    writingDirection: 'auto',
  },
  body: {
    ...TeleDriveTypography.body,
    writingDirection: 'auto',
  },
  error: {
    ...TeleDriveTypography.caption,
    writingDirection: 'auto',
  },
  actions: {
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: TeleDriveSpacing.xs,
    marginTop: TeleDriveSpacing.xs,
  },
  cancelBtn: {
    minHeight: 48,
    paddingHorizontal: TeleDriveSpacing.md,
    borderRadius: TeleDriveRadii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    ...TeleDriveTypography.callout,
    fontWeight: '600',
  },
  deleteBtn: {
    minHeight: 48,
    minWidth: 104,
    paddingHorizontal: TeleDriveSpacing.lg,
    borderRadius: TeleDriveRadii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteText: {
    ...TeleDriveTypography.callout,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.82,
  },
  disabled: {
    opacity: 0.5,
  },
});
