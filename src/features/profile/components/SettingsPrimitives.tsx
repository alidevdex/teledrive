import { router } from 'expo-router';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react-native';
import React, { useEffect, useRef } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppI18n } from '@/core/i18n';
import {
  GlassModalSheet,
  PillSegmentedControl,
  PillSegmentedControlProps,
  SafeSlider,
} from '@/ui/components';
import { useReducedMotion } from '@/ui/hooks/useReducedMotion';
import {
  TeleDriveElevation,
  TeleDriveIcons,
  TeleDriveRadii,
  TeleDriveSpacing,
  TeleDriveTypography,
  useTeleDriveTheme,
} from '@/ui/tokens';

/**
 * Material 3 settings kit for TeleDrive, in the cream identity.
 *
 * M3 mapping onto the existing palette (no new hues):
 * - surfaceContainer = theme.surface group cards, radius 16, hairline
 *   dividers inset past the 40dp leading-icon container
 * - primary = cream accent (dark) / graphite (light); onPrimary = onAccent
 * - headline-medium page title, label-large section headers (no
 *   letter-spacing/uppercase transforms, which break Arabic joining)
 * - M3 switch (52x32 track, icon thumb), radio selection rows, filled /
 *   tonal pill buttons, basic dialog (radius 28, end-aligned actions)
 * Every control honours the OS reduce-motion setting.
 */

const SETTINGS_MAX_WIDTH = 680;

export function SettingsPageTitle({ title }: { title: string }) {
  const { rtl } = useAppI18n();
  const theme = useTeleDriveTheme();

  return (
    <Text
      style={[
        styles.pageTitle,
        {
          color: theme.textPrimary,
          textAlign: rtl ? 'right' : 'left',
        },
      ]}
    >
      {title}
    </Text>
  );
}

export function SettingsSectionHeader({ title }: { title: string }) {
  const { rtl } = useAppI18n();
  const theme = useTeleDriveTheme();

  return (
    <Text
      style={[
        styles.groupTitle,
        { color: theme.accentSecondary, textAlign: rtl ? 'right' : 'left' },
      ]}
    >
      {title}
    </Text>
  );
}

export function SettingsSubmenuLayout({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const { rtl, t } = useAppI18n();
  const theme = useTeleDriveTheme();
  const BackIcon = rtl ? ChevronRight : ChevronLeft;

  return (
    <View style={[styles.root, { backgroundColor: theme.bg }]}>
        <View
          style={[
            styles.topBar,
            {
              paddingTop: insets.top + TeleDriveSpacing.xs,
              flexDirection: rtl ? 'row-reverse' : 'row',
            },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.settings.back}
            onPress={() => router.back()}
            hitSlop={10}
            style={({ pressed }) => [
              styles.backBtn,
              {
                backgroundColor: pressed ? theme.surfaceMuted : theme.surfaceElevated,
                borderColor: theme.borderSubtle,
              },
            ]}
          >
            <BackIcon
              size={20}
              color={theme.textPrimary}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
          </Pressable>
        </View>

        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <ScrollView
            contentContainerStyle={[
              styles.scrollContent,
              {
                paddingBottom: Math.max(insets.bottom, TeleDriveSpacing.xl) + TeleDriveSpacing.md,
              },
            ]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.responsiveColumn}>
              <SettingsPageTitle title={title} />
              <View style={styles.submenuBody}>{children}</View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
    </View>
  );
}

export function SettingsGroup({
  title,
  footer,
  children,
}: {
  title?: string;
  footer?: string;
  children: React.ReactNode;
}) {
  const { rtl } = useAppI18n();
  const theme = useTeleDriveTheme();

  return (
    <View style={styles.groupWrap}>
      {title ? <SettingsSectionHeader title={title} /> : null}
      <View
        style={[
          styles.groupCard,
          {
            backgroundColor: theme.surface,
            borderColor: theme.isDark ? 'transparent' : theme.borderSubtle,
            borderWidth: theme.isDark ? 0 : StyleSheet.hairlineWidth,
          },
        ]}
      >
        {children}
      </View>
      {footer ? (
        <Text
          style={[
            styles.groupFooter,
            { color: theme.textMuted, textAlign: rtl ? 'right' : 'left' },
          ]}
        >
          {footer}
        </Text>
      ) : null}
    </View>
  );
}

export interface SettingsRowProps {
  icon?: React.ReactNode;
  label: string;
  subtitle?: string;
  badge?: string;
  value?: string;
  destructive?: boolean;
  disabled?: boolean;
  showChevron?: boolean;
  trailing?: React.ReactNode;
  onPress?: () => void;
}

export function SettingsRow({
  icon,
  label,
  subtitle,
  badge,
  value,
  destructive = false,
  disabled = false,
  showChevron = false,
  trailing,
  onPress,
}: SettingsRowProps) {
  const { rtl } = useAppI18n();
  const theme = useTeleDriveTheme();
  const Chevron = rtl ? ChevronLeft : ChevronRight;
  const interactive = Boolean(onPress) && !disabled;

  return (
    <Pressable
      disabled={!interactive}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityState={onPress ? { disabled } : undefined}
      onPress={onPress}
      android_ripple={interactive ? { color: theme.accentTint } : undefined}
      style={({ pressed }) => [
        styles.row,
        {
          flexDirection: rtl ? 'row-reverse' : 'row',
          opacity: disabled ? 0.45 : 1,
        },
        pressed && interactive && { backgroundColor: theme.surfaceElevated },
      ]}
    >
      {icon ? (
        <View
          style={[
            styles.iconSlot,
            {
              backgroundColor: destructive ? theme.dangerSurface : theme.accentTint,
              borderColor: destructive ? 'transparent' : theme.borderAccent,
              borderWidth: StyleSheet.hairlineWidth,
            },
          ]}
        >
          {icon}
        </View>
      ) : null}
      <View style={styles.rowText}>
        <View style={[styles.labelLine, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          <Text
            numberOfLines={1}
            style={[
              styles.rowLabel,
              {
                color: destructive ? theme.danger : theme.textPrimary,
                textAlign: rtl ? 'right' : 'left',
              },
            ]}
          >
            {label}
          </Text>
          {badge ? (
            <View style={[styles.badge, { backgroundColor: theme.accentTint }]}>
              <Text style={[styles.badgeText, { color: theme.accent }]}>
                {badge.toUpperCase()}
              </Text>
            </View>
          ) : null}
        </View>
        {subtitle ? (
          <Text
            numberOfLines={3}
            style={[
              styles.rowSubtitle,
              { color: theme.textMuted, textAlign: rtl ? 'right' : 'left' },
            ]}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text
          numberOfLines={1}
          style={[
            styles.rowValueInline,
            { color: theme.textMuted, textAlign: rtl ? 'left' : 'right' },
          ]}
        >
          {value}
        </Text>
      ) : null}
      {trailing ? trailing : null}
      {showChevron ? (
        <Chevron
          size={17}
          color={theme.textMuted}
          strokeWidth={TeleDriveIcons.strokeWidth}
        />
      ) : null}
    </Pressable>
  );
}

export function SettingsNavigationRow(
  props: Omit<SettingsRowProps, 'showChevron'>,
) {
  return <SettingsRow {...props} showChevron />;
}

export function SettingsDivider({ insetWithIcon = false }: { insetWithIcon?: boolean }) {
  const { rtl } = useAppI18n();
  const theme = useTeleDriveTheme();
  const inset = insetWithIcon ? 72 : 16;
  return (
    <View
      style={[
        styles.divider,
        {
          backgroundColor: theme.borderSubtle,
          marginLeft: rtl ? 0 : inset,
          marginRight: rtl ? inset : 0,
        },
      ]}
    />
  );
}

/**
 * Material 3 switch: 52x32 track, 24dp thumb (16dp when off) with a
 * check icon when on. Cream primary when on, surfaceContainerHighest
 * with an outline when off. Thumb travel collapses under reduce motion.
 */
export function SettingsSwitch({
  value,
  onValueChange,
  disabled = false,
  accessibilityLabel,
}: {
  value: boolean;
  onValueChange: (next: boolean) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  const theme = useTeleDriveTheme();
  const { rtl } = useAppI18n();
  const reducedMotion = useReducedMotion();
  const progress = useRef(new Animated.Value(value ? 1 : 0)).current;

  useEffect(() => {
    if (reducedMotion) {
      progress.setValue(value ? 1 : 0);
      return;
    }
    const animation = Animated.timing(progress, {
      toValue: value ? 1 : 0,
      duration: 160,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [value, reducedMotion, progress]);

  const thumbTranslate = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, rtl ? -20 : 20],
  });
  const thumbScale = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.67, 1],
  });

  return (
    <Pressable
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled }}
      onPress={() => onValueChange(!value)}
      hitSlop={8}
      style={[
        styles.switchTrack,
        {
          flexDirection: rtl ? 'row-reverse' : 'row',
          backgroundColor: value ? theme.accent : theme.surfaceMuted,
          borderColor: value ? theme.accent : theme.borderStrong,
          opacity: disabled ? 0.45 : 1,
        },
      ]}
    >
      <Animated.View
        style={[
          styles.switchThumb,
          {
            backgroundColor: value ? theme.onAccent : theme.textMuted,
            transform: [{ translateX: thumbTranslate }, { scale: thumbScale }],
          },
        ]}
      >
        {value ? (
          <Check size={14} color={theme.accent} strokeWidth={3} />
        ) : null}
      </Animated.View>
    </Pressable>
  );
}

export function SettingsSwitchRow({
  icon,
  label,
  subtitle,
  value,
  onValueChange,
  disabled = false,
}: {
  icon?: React.ReactNode;
  label: string;
  subtitle?: string;
  value: boolean;
  onValueChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  const { rtl } = useAppI18n();
  const theme = useTeleDriveTheme();

  return (
    <View
      style={[
        styles.row,
        {
          flexDirection: rtl ? 'row-reverse' : 'row',
          opacity: disabled ? 0.45 : 1,
        },
      ]}
    >
      {icon ? (
        <View
          style={[
            styles.iconSlot,
            {
              backgroundColor: theme.accentTint,
              borderColor: theme.borderAccent,
              borderWidth: StyleSheet.hairlineWidth,
            },
          ]}
        >
          {icon}
        </View>
      ) : null}
      <View style={styles.rowText}>
        <Text
          numberOfLines={1}
          style={[
            styles.rowLabel,
            { color: theme.textPrimary, textAlign: rtl ? 'right' : 'left' },
          ]}
        >
          {label}
        </Text>
        {subtitle ? (
          <Text
            numberOfLines={3}
            style={[
              styles.rowSubtitle,
              { color: theme.textMuted, textAlign: rtl ? 'right' : 'left' },
            ]}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      <SettingsSwitch
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        accessibilityLabel={label}
      />
    </View>
  );
}

export function SettingsSelectableRow({
  label,
  subtitle,
  selected,
  disabled = false,
  onPress,
}: {
  label: string;
  subtitle?: string;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { rtl } = useAppI18n();
  const theme = useTeleDriveTheme();

  return (
    <Pressable
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        {
          flexDirection: rtl ? 'row-reverse' : 'row',
          opacity: disabled ? 0.45 : 1,
        },
        pressed && !disabled && { backgroundColor: theme.surfaceElevated },
      ]}
    >
      <View style={styles.rowText}>
        <Text
          numberOfLines={1}
          style={[
            styles.rowLabel,
            { color: theme.textPrimary, textAlign: rtl ? 'right' : 'left' },
          ]}
        >
          {label}
        </Text>
        {subtitle ? (
          <Text
            numberOfLines={2}
            style={[
              styles.rowSubtitle,
              { color: theme.textMuted, textAlign: rtl ? 'right' : 'left' },
            ]}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      <View
        style={[
          styles.radioOuter,
          { borderColor: selected ? theme.accent : theme.borderStrong },
        ]}
      >
        {selected ? (
          <View style={[styles.radioInner, { backgroundColor: theme.accent }]} />
        ) : null}
      </View>
    </Pressable>
  );
}

export function SettingsSelection<T extends string>({
  title,
  footer,
  options,
  selectedKey,
  onSelect,
}: {
  title?: string;
  footer?: string;
  options: Array<{
    key: T;
    label: string;
    subtitle?: string;
    disabled?: boolean;
  }>;
  selectedKey: T;
  onSelect: (key: T) => void;
}) {
  return (
    <SettingsGroup title={title} footer={footer}>
      {options.map((opt, idx) => (
        <React.Fragment key={opt.key}>
          {idx > 0 ? <SettingsDivider /> : null}
          <SettingsSelectableRow
            label={opt.label}
            subtitle={opt.subtitle}
            selected={opt.key === selectedKey}
            disabled={opt.disabled}
            onPress={() => onSelect(opt.key)}
          />
        </React.Fragment>
      ))}
    </SettingsGroup>
  );
}

export function SettingsSegmentedControl<T extends string>(
  props: PillSegmentedControlProps<T>,
) {
  return (
    <View style={styles.segmentWrap}>
      <PillSegmentedControl<T> {...props} />
    </View>
  );
}

export function SettingsSlider({
  icon,
  label,
  valueLabel,
  value,
  minimumValue,
  maximumValue,
  step = 1,
  subtitle,
  onValueChange,
}: {
  icon?: React.ReactNode;
  label: string;
  valueLabel: string;
  value: number;
  minimumValue: number;
  maximumValue: number;
  step?: number;
  subtitle?: string;
  onValueChange: (next: number) => void;
}) {
  const { rtl } = useAppI18n();
  const theme = useTeleDriveTheme();

  return (
    <View style={styles.sliderWrap}>
      <View style={[styles.sliderHeader, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        {icon ? (
        <View
          style={[
            styles.iconSlot,
            {
              backgroundColor: theme.accentTint,
              borderColor: theme.borderAccent,
              borderWidth: StyleSheet.hairlineWidth,
            },
          ]}
        >
          {icon}
        </View>
      ) : null}
        <View style={styles.rowText}>
          <Text
            style={[
              styles.rowLabel,
              { color: theme.textPrimary, textAlign: rtl ? 'right' : 'left' },
            ]}
          >
            {label}
          </Text>
          {subtitle ? (
            <Text
              style={[
                styles.rowSubtitle,
                { color: theme.textMuted, textAlign: rtl ? 'right' : 'left' },
              ]}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>
        <Text style={[styles.rowValueInline, { color: theme.textMuted }]}>
          {valueLabel}
        </Text>
      </View>

      <View style={[styles.sliderHitArea, icon ? { marginStart: 56 } : undefined]}>
        <SafeSlider
          value={value}
          onValueChange={onValueChange}
          min={minimumValue}
          max={maximumValue}
          step={step}
          tint={theme.accent}
          accessibilityLabel={label}
        />
      </View>
    </View>
  );
}

export type SettingsActionVariant = 'primary' | 'secondary' | 'card' | 'destructive';

export function SettingsActionButton({
  label,
  icon,
  variant = 'primary',
  disabled = false,
  onPress,
}: {
  label: string;
  icon?: React.ReactNode;
  variant?: SettingsActionVariant;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { rtl } = useAppI18n();
  const theme = useTeleDriveTheme();

  if (variant === 'card' || variant === 'destructive') {
    const textColor = variant === 'destructive' ? theme.danger : theme.accent;
    return (
      <Pressable
        disabled={disabled}
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        onPress={onPress}
        android_ripple={{ color: theme.accentTint }}
        style={({ pressed }) => [
          styles.destructiveRow,
          { opacity: disabled ? 0.45 : 1 },
          pressed && !disabled && { backgroundColor: theme.surfaceElevated },
        ]}
      >
        <Text style={[styles.destructiveLabel, { color: textColor }]}>{label}</Text>
      </Pressable>
    );
  }

  const isPrimary = variant === 'primary';
  return (
    <Pressable
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      onPress={onPress}
      android_ripple={{ color: theme.accentTint, borderless: false }}
      style={({ pressed }) => [
        styles.actionBtn,
        {
          flexDirection: rtl ? 'row-reverse' : 'row',
          backgroundColor: isPrimary ? theme.accent : theme.surfaceElevated,
          opacity: disabled ? 0.45 : pressed ? 0.88 : 1,
        },
      ]}
    >
      {icon}
      <Text
        style={[
          styles.actionBtnText,
          { color: isPrimary ? theme.onAccent : theme.textPrimary },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function SettingsDestructiveRow({
  label,
  disabled = false,
  onPress,
}: {
  label: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <SettingsActionButton
      label={label}
      variant="destructive"
      disabled={disabled}
      onPress={onPress}
    />
  );
}

export interface SettingsDialogAction {
  label: string;
  role?: 'default' | 'cancel' | 'destructive';
  onPress: () => void;
}

/**
 * Material 3 basic dialog: radius-28 surface, headline + supporting
 * text, end-aligned text-button actions over a scrim.
 */
export function SettingsDialog({
  visible,
  title,
  message,
  actions,
  onDismiss,
}: {
  visible: boolean;
  title: string;
  message?: string;
  actions: SettingsDialogAction[];
  onDismiss: () => void;
}) {
  const { rtl } = useAppI18n();
  const theme = useTeleDriveTheme();
  const reducedMotion = useReducedMotion();

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reducedMotion ? 'none' : 'fade'}
      statusBarTranslucent
      onRequestClose={onDismiss}
    >
      <View style={styles.dialogBackdrop}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: theme.glassScrim }]}
          onPress={onDismiss}
        />
        <View
          style={[
            styles.dialogCard,
            { backgroundColor: theme.surfaceElevated },
            TeleDriveElevation.sheet,
          ]}
        >
          <View style={styles.dialogHeader}>
            <Text
              style={[
                styles.dialogTitle,
                { color: theme.textPrimary, textAlign: rtl ? 'right' : 'left' },
              ]}
            >
              {title}
            </Text>
            {message ? (
              <Text
                style={[
                  styles.dialogMessage,
                  { color: theme.textSecondary, textAlign: rtl ? 'right' : 'left' },
                ]}
              >
                {message}
              </Text>
            ) : null}
          </View>
          <View
            style={[
              styles.dialogActions,
              { flexDirection: rtl ? 'row-reverse' : 'row' },
            ]}
          >
            {actions.map((act, idx) => (
              <Pressable
                key={`${idx}-${act.label}`}
                accessibilityRole="button"
                onPress={act.onPress}
                android_ripple={{ color: theme.accentTint, borderless: true }}
                style={({ pressed }) => [
                  styles.dialogActionBtn,
                  pressed && { backgroundColor: theme.accentTint },
                ]}
              >
                <Text
                  style={[
                    styles.dialogActionLabel,
                    {
                      color:
                        act.role === 'destructive'
                          ? theme.danger
                          : act.role === 'cancel'
                            ? theme.textSecondary
                            : theme.accent,
                    },
                  ]}
                >
                  {act.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
}

export function SettingsBottomSheet({
  visible,
  title,
  onClose,
  children,
}: {
  visible: boolean;
  title?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <GlassModalSheet visible={visible} title={title} onClose={onClose}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        style={styles.sheetScroll}
      >
        {children}
      </ScrollView>
    </GlassModalSheet>
  );
}

export function SettingsBanner({
  message,
  tone = 'info',
}: {
  message: string;
  tone?: 'info' | 'error' | 'success';
}) {
  const { rtl } = useAppI18n();
  const theme = useTeleDriveTheme();

  const bannerStyle =
    tone === 'error'
      ? { backgroundColor: theme.dangerSurface, borderColor: theme.danger }
      : tone === 'success'
        ? { backgroundColor: theme.successSurface, borderColor: theme.borderAccent }
        : { backgroundColor: theme.infoSurface, borderColor: theme.borderSubtle };
  const textColor = tone === 'error' ? theme.danger : theme.textPrimary;

  return (
    <View style={[styles.banner, bannerStyle]}>
      <Text
        style={[
          styles.bannerText,
          { color: textColor, textAlign: rtl ? 'right' : 'left' },
        ]}
      >
        {message}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  topBar: {
    paddingHorizontal: TeleDriveSpacing.md,
    paddingBottom: 4,
    alignItems: 'center',
  },
  // M3 icon button: 40dp tonal circle inside a 48dp touch target (hitSlop).
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: TeleDriveRadii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingHorizontal: TeleDriveSpacing.md,
    paddingTop: 2,
  },
  responsiveColumn: {
    width: '100%',
    maxWidth: SETTINGS_MAX_WIDTH,
    alignSelf: 'center',
  },
  submenuBody: {
    gap: TeleDriveSpacing.lg,
  },
  // M3 headline-medium.
  pageTitle: {
    fontSize: 28,
    lineHeight: 36,
    fontWeight: '600',
    paddingHorizontal: 4,
    paddingTop: 8,
    paddingBottom: 16,
    writingDirection: 'auto',
  },
  groupWrap: {
    gap: 8,
  },
  // M3 label-large section header. No letter-spacing/uppercase: both
  // break Arabic letter joining.
  groupTitle: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
    paddingHorizontal: 4,
    marginTop: 4,
    writingDirection: 'auto',
  },
  groupFooter: {
    ...TeleDriveTypography.caption,
    paddingHorizontal: 4,
    writingDirection: 'auto',
  },
  // M3 surfaceContainer card.
  groupCard: {
    borderRadius: 16,
    overflow: 'hidden',
  },
  // M3 one/two-line list item.
  row: {
    minHeight: 56,
    paddingHorizontal: TeleDriveSpacing.md,
    paddingVertical: 8,
    alignItems: 'center',
    gap: 16,
  },
  // M3 40dp leading-icon container.
  iconSlot: {
    width: 40,
    height: 40,
    borderRadius: TeleDriveRadii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  labelLine: {
    alignItems: 'center',
    gap: 8,
  },
  // M3 body-large.
  rowLabel: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '400',
    writingDirection: 'auto',
  },
  // M3 body-medium supporting text.
  rowSubtitle: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '400',
    writingDirection: 'auto',
  },
  rowValueInline: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '400',
    maxWidth: '45%',
    writingDirection: 'auto',
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: TeleDriveRadii.pill,
  },
  badgeText: {
    fontSize: 11,
    lineHeight: 16,
    fontWeight: '600',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  switchTrack: {
    width: 52,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    alignItems: 'center',
    paddingHorizontal: 2,
  },
  switchThumb: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentWrap: {
    padding: TeleDriveSpacing.sm,
  },
  sliderWrap: {
    paddingHorizontal: TeleDriveSpacing.md,
    paddingTop: 12,
    paddingBottom: 10,
    gap: 8,
  },
  sliderHeader: {
    alignItems: 'center',
    gap: 16,
  },
  sliderHitArea: {
    height: 28,
    justifyContent: 'center',
    position: 'relative',
  },
  // M3 filled/tonal button.
  actionBtn: {
    minHeight: 48,
    borderRadius: TeleDriveRadii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: TeleDriveSpacing.lg,
    overflow: 'hidden',
  },
  actionBtnText: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
  },
  destructiveRow: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
  },
  destructiveLabel: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '500',
  },
  dialogBackdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: TeleDriveSpacing.lg,
  },
  // M3 basic dialog.
  dialogCard: {
    width: '100%',
    maxWidth: 320,
    borderRadius: 28,
    padding: 24,
    gap: 16,
  },
  dialogHeader: {
    gap: 16,
  },
  dialogTitle: {
    fontSize: 24,
    lineHeight: 32,
    fontWeight: '400',
    writingDirection: 'auto',
  },
  dialogMessage: {
    fontSize: 14,
    lineHeight: 20,
    writingDirection: 'auto',
  },
  dialogActions: {
    justifyContent: 'flex-end',
    gap: 8,
    flexWrap: 'wrap',
  },
  dialogActionBtn: {
    minHeight: 40,
    borderRadius: TeleDriveRadii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  dialogActionLabel: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
  },
  sheetScroll: {
    maxHeight: 360,
  },
  banner: {
    borderRadius: 16,
    paddingHorizontal: TeleDriveSpacing.md,
    paddingVertical: TeleDriveSpacing.sm,
    borderWidth: 1,
  },
  bannerText: {
    fontSize: 14,
    lineHeight: 20,
    writingDirection: 'auto',
  },
});
