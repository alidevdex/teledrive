import { router } from 'expo-router';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  LayoutChangeEvent,
  Modal,
  PanResponder,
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
  LiquidGlassBackdrop,
  LiquidGlassSurface,
  PillSegmentedControl,
  PillSegmentedControlProps,
} from '@/ui/components';
import {
  TeleDriveElevation,
  TeleDriveIcons,
  TeleDriveRadii,
  TeleDriveSpacing,
  TeleDriveTypography,
  useTeleDriveTheme,
} from '@/ui/tokens';

/**
 * BitChord-inspired Settings Design Kit for TeleDrive.
 *
 * Metrics aligned with BitChord's SettingsSheet / IosSwitch / AlertDialog:
 * - Inset rounded cards (`borderRadius: 14`, horizontal margin `16`, hairline inset dividers at `52`)
 * - Large scrollable `SettingsPageTitle`, uppercase muted `SettingsSectionHeader`, plain-language footer
 * - Animated iOS 26 capsule `SettingsSwitch` with press stretch and spring thumb
 * - Consistent `SettingsDialog`, `SettingsBottomSheet`, `SettingsSlider`, `SettingsSegmentedControl`, and `SettingsActionButton`
 */

const SETTINGS_MAX_WIDTH = 680;
const SWITCH_TRACK_WIDTH = 54;
const SWITCH_TRACK_HEIGHT = 28;
const SWITCH_THUMB_WIDTH = 32;
const SWITCH_THUMB_HEIGHT = 24;
const SWITCH_PADDING = 2;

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
        { color: theme.textMuted, textAlign: rtl ? 'right' : 'left' },
      ]}
    >
      {title.toUpperCase()}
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
      <LiquidGlassBackdrop style={styles.backdrop}>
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
                backgroundColor: pressed ? theme.surfaceElevated : theme.surface,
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
      </LiquidGlassBackdrop>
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
      style={({ pressed }) => [
        styles.row,
        {
          flexDirection: rtl ? 'row-reverse' : 'row',
          opacity: disabled ? 0.45 : 1,
        },
        pressed && interactive && { backgroundColor: theme.surfaceElevated },
      ]}
    >
      {icon ? <View style={styles.iconSlot}>{icon}</View> : null}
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
  const inset = insetWithIcon ? 52 : 16;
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
 * BitChord `IosSwitch`-inspired wide capsule switch with spring motion and
 * subtle press elongation along the travel axis.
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
  const { rtl } = useAppI18n();
  const theme = useTeleDriveTheme();
  const [pressed, setPressed] = useState(false);

  const travel = SWITCH_TRACK_WIDTH - SWITCH_THUMB_WIDTH - SWITCH_PADDING * 2;
  const [animPos] = useState(() => new Animated.Value(value ? 1 : 0));
  const [animStretch] = useState(() => new Animated.Value(1));

  useEffect(() => {
    Animated.spring(animPos, {
      toValue: value ? 1 : 0,
      damping: 18,
      stiffness: 420,
      mass: 0.85,
      useNativeDriver: true,
    }).start();
  }, [value, animPos]);

  useEffect(() => {
    Animated.spring(animStretch, {
      toValue: pressed ? 1.14 : 1,
      damping: 16,
      stiffness: 500,
      mass: 0.7,
      useNativeDriver: true,
    }).start();
  }, [pressed, animStretch]);

  const translateX = animPos.interpolate({
    inputRange: [0, 1],
    outputRange: rtl ? [travel, 0] : [0, travel],
  });

  const trackColor = value
    ? theme.accent
    : theme.isDark
      ? 'rgba(242, 232, 213, 0.14)'
      : 'rgba(24, 24, 22, 0.14)';

  const thumbColor = value
    ? theme.onAccent
    : theme.isDark
      ? '#E5DDCF'
      : '#FFFFFF';

  return (
    <Pressable
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled }}
      hitSlop={8}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      onPress={() => onValueChange(!value)}
      style={[
        styles.switchTrack,
        {
          backgroundColor: trackColor,
          opacity: disabled ? 0.45 : 1,
        },
      ]}
    >
      <Animated.View
        style={[
          styles.switchThumb,
          {
            backgroundColor: thumbColor,
            transform: [{ translateX }, { scaleX: animStretch }],
          },
        ]}
      />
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
    <Pressable
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled }}
      onPress={() => onValueChange(!value)}
      style={({ pressed }) => [
        styles.row,
        {
          flexDirection: rtl ? 'row-reverse' : 'row',
          opacity: disabled ? 0.45 : 1,
        },
        pressed && !disabled && { backgroundColor: theme.surfaceElevated },
      ]}
    >
      {icon ? <View style={styles.iconSlot}>{icon}</View> : null}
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
    </Pressable>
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
      accessibilityRole="button"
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
      {selected ? (
        <Check
          size={18}
          color={theme.accent}
          strokeWidth={TeleDriveIcons.strokeWidth}
        />
      ) : null}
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
  const [trackWidth, setTrackWidth] = useState(0);

  const clampedRatio =
    maximumValue > minimumValue
      ? Math.min(1, Math.max(0, (value - minimumValue) / (maximumValue - minimumValue)))
      : 0;

  const commitFromRatio = (ratio: number) => {
    const raw = minimumValue + Math.min(1, Math.max(0, ratio)) * (maximumValue - minimumValue);
    const snapped = Math.round(raw / step) * step;
    const bounded = Math.min(maximumValue, Math.max(minimumValue, snapped));
    onValueChange(bounded);
  };

  const panResponder = React.useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => trackWidth > 0,
        onMoveShouldSetPanResponder: () => trackWidth > 0,
        onPanResponderGrant: (evt) => {
          if (trackWidth <= 0) return;
          const x = evt.nativeEvent.locationX;
          const ratio = rtl ? 1 - x / trackWidth : x / trackWidth;
          commitFromRatio(ratio);
        },
        onPanResponderMove: (evt) => {
          if (trackWidth <= 0) return;
          const x = evt.nativeEvent.locationX;
          const ratio = rtl ? 1 - x / trackWidth : x / trackWidth;
          commitFromRatio(ratio);
        },
      }),
    [trackWidth, rtl, minimumValue, maximumValue, step],
  );

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && w !== trackWidth) {
      setTrackWidth(w);
    }
  };

  const fillWidth = trackWidth * clampedRatio;

  return (
    <View style={styles.sliderWrap}>
      <View style={[styles.sliderHeader, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        {icon ? <View style={styles.iconSlot}>{icon}</View> : null}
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

      <View
        onLayout={handleLayout}
        style={[styles.sliderHitArea, icon ? { marginStart: 36 } : undefined]}
        {...panResponder.panHandlers}
      >
        <View style={[styles.sliderTrack, { backgroundColor: theme.surfaceMuted }]}>
          <View
            style={[
              styles.sliderFill,
              {
                width: fillWidth,
                backgroundColor: theme.accent,
                alignSelf: rtl ? 'flex-end' : 'flex-start',
              },
            ]}
          />
        </View>
        {trackWidth > 0 ? (
          <View
            pointerEvents="none"
            style={[
              styles.sliderThumb,
              {
                backgroundColor: theme.accent,
                borderColor: theme.onAccent,
                left: rtl ? Math.max(0, trackWidth - fillWidth - 9) : Math.max(0, fillWidth - 9),
              },
            ]}
          />
        ) : null}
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
      style={({ pressed }) => [
        styles.actionBtn,
        {
          backgroundColor: isPrimary ? theme.accent : theme.surface,
          borderColor: isPrimary ? theme.accent : theme.borderSubtle,
          borderWidth: isPrimary ? 0 : 1,
          flexDirection: rtl ? 'row-reverse' : 'row',
          opacity: disabled ? 0.45 : pressed ? 0.82 : 1,
        },
      ]}
    >
      {icon ? icon : null}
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
 * BitChord iOS-inspired frosted centered alert dialog with stacked hairline actions.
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
  const theme = useTeleDriveTheme();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onDismiss}
    >
      <View style={[styles.dialogBackdrop, { backgroundColor: theme.glassScrim }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onDismiss} />
        <LiquidGlassSurface
          variant="elevated"
          radius={14}
          style={[
            styles.dialogCard,
            TeleDriveElevation.sheet,
            { backgroundColor: theme.glassElevated },
          ]}
        >
          <View style={styles.dialogHeader}>
            <Text style={[styles.dialogTitle, { color: theme.textPrimary }]}>
              {title}
            </Text>
            {message ? (
              <Text style={[styles.dialogMessage, { color: theme.textSecondary }]}>
                {message}
              </Text>
            ) : null}
          </View>

          {actions.map((act, idx) => {
            const isDestructive = act.role === 'destructive';
            const isCancel = act.role === 'cancel';
            return (
              <React.Fragment key={`${idx}-${act.label}`}>
                <View style={[styles.dialogRule, { backgroundColor: theme.borderSubtle }]} />
                <Pressable
                  accessibilityRole="button"
                  onPress={act.onPress}
                  style={({ pressed }) => [
                    styles.dialogActionRow,
                    pressed && { backgroundColor: theme.accentTint },
                  ]}
                >
                  <Text
                    style={[
                      styles.dialogActionLabel,
                      {
                        color: isDestructive
                          ? theme.danger
                          : isCancel
                            ? theme.textSecondary
                            : theme.accent,
                        fontWeight: isCancel ? '500' : '600',
                      },
                    ]}
                  >
                    {act.label}
                  </Text>
                </Pressable>
              </React.Fragment>
            );
          })}
        </LiquidGlassSurface>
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
  backdrop: {
    flex: 1,
  },
  topBar: {
    paddingHorizontal: TeleDriveSpacing.md,
    paddingBottom: 4,
    alignItems: 'center',
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: TeleDriveRadii.pill,
    borderWidth: 1,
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
    gap: TeleDriveSpacing.md,
  },
  pageTitle: {
    fontSize: 31,
    lineHeight: 37,
    fontWeight: '700',
    letterSpacing: -0.6,
    paddingHorizontal: 4,
    paddingTop: 4,
    paddingBottom: 14,
    writingDirection: 'auto',
  },
  groupWrap: {
    gap: 8,
  },
  groupTitle: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '600',
    letterSpacing: 0.6,
    paddingHorizontal: 4,
    marginTop: 4,
    writingDirection: 'auto',
  },
  groupFooter: {
    ...TeleDriveTypography.caption,
    paddingHorizontal: 4,
    writingDirection: 'auto',
  },
  groupCard: {
    borderRadius: 14,
    overflow: 'hidden',
  },
  row: {
    minHeight: 52,
    paddingHorizontal: TeleDriveSpacing.md,
    paddingVertical: 12,
    alignItems: 'center',
    gap: 14,
  },
  iconSlot: {
    width: 22,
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
  rowLabel: {
    ...TeleDriveTypography.callout,
    writingDirection: 'auto',
  },
  rowSubtitle: {
    ...TeleDriveTypography.caption,
    writingDirection: 'auto',
  },
  rowValueInline: {
    ...TeleDriveTypography.callout,
    maxWidth: '45%',
    writingDirection: 'auto',
  },
  badge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  badgeText: {
    fontSize: 10,
    lineHeight: 13,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  switchTrack: {
    width: SWITCH_TRACK_WIDTH,
    height: SWITCH_TRACK_HEIGHT,
    borderRadius: TeleDriveRadii.pill,
    padding: SWITCH_PADDING,
    justifyContent: 'center',
  },
  switchThumb: {
    width: SWITCH_THUMB_WIDTH,
    height: SWITCH_THUMB_HEIGHT,
    borderRadius: TeleDriveRadii.pill,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.22,
    shadowRadius: 2.5,
    elevation: 2,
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
    gap: 14,
  },
  sliderHitArea: {
    height: 28,
    justifyContent: 'center',
    position: 'relative',
  },
  sliderTrack: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  sliderFill: {
    height: '100%',
    borderRadius: 2,
  },
  sliderThumb: {
    position: 'absolute',
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    top: 5,
  },
  actionBtn: {
    height: 46,
    borderRadius: TeleDriveRadii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: TeleDriveSpacing.md,
  },
  actionBtnText: {
    ...TeleDriveTypography.callout,
    fontWeight: '600',
  },
  destructiveRow: {
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
  },
  destructiveLabel: {
    ...TeleDriveTypography.callout,
    fontWeight: '600',
  },
  dialogBackdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: TeleDriveSpacing.lg,
  },
  dialogCard: {
    width: '100%',
    maxWidth: 300,
    overflow: 'hidden',
  },
  dialogHeader: {
    paddingHorizontal: 18,
    paddingVertical: 18,
    alignItems: 'center',
    gap: 6,
  },
  dialogTitle: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '600',
    textAlign: 'center',
    writingDirection: 'auto',
  },
  dialogMessage: {
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
    writingDirection: 'auto',
  },
  dialogRule: {
    height: StyleSheet.hairlineWidth,
  },
  dialogActionRow: {
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  dialogActionLabel: {
    fontSize: 16,
    lineHeight: 20,
  },
  sheetScroll: {
    maxHeight: 360,
  },
  banner: {
    borderRadius: 12,
    paddingHorizontal: TeleDriveSpacing.md,
    paddingVertical: TeleDriveSpacing.sm,
    borderWidth: 1,
  },
  bannerText: {
    ...TeleDriveTypography.caption,
    writingDirection: 'auto',
  },
});
