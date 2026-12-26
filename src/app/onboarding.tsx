import { router } from 'expo-router';
import { ArrowLeft, ArrowRight } from 'lucide-react-native';
import React, { useState } from 'react';
import { I18nManager, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTeleDriveState } from '@/core/AppStateProvider';
import {
  OnboardingIllustration,
  OnboardingSlideKey,
} from '@/features/onboarding/OnboardingIllustration';
import {
  getOnboardingStrings,
  resolveOnboardingLocale,
} from '@/features/onboarding/strings';
import { LiquidGlassSurface } from '@/ui/components';
import {
  TeleDriveIcons,
  TeleDriveRadii,
  TeleDriveSpacing,
  TeleDriveTypography,
  useTeleDriveTheme,
} from '@/ui/tokens';

const SLIDES: OnboardingSlideKey[] = ['welcome', 'upload', 'organize'];

/**
 * Editorial Dribbble-inspired 3-screen Onboarding layout:
 * Top segmented step bars + Skip -> Full-bleed rounded dark-glass artwork card ->
 * Bold aligned headline & concise body -> Thumb-friendly Back / Next pill CTA bar.
 */
export default function OnboardingScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTeleDriveTheme();
  const { settings, account, completeOnboarding, skipOnboarding } =
    useTeleDriveState();
  const [index, setIndex] = useState(0);

  const locale = resolveOnboardingLocale(settings.language);
  const strings = getOnboardingStrings(settings.language);
  const rtl = locale === 'ar' || I18nManager.isRTL;

  const slideKey = SLIDES[index];
  const slideText = strings.slides[slideKey];
  const isFirst = index === 0;
  const isLast = index === SLIDES.length - 1;

  const NextArrow = rtl ? ArrowLeft : ArrowRight;
  const BackArrow = rtl ? ArrowRight : ArrowLeft;

  const handleComplete = async () => {
    await completeOnboarding();
    router.replace(account.connected ? '/' : '/auth');
  };

  const handleSkip = async () => {
    await skipOnboarding();
    router.replace(account.connected ? '/' : '/auth');
  };

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: theme.bg,
          paddingTop: insets.top + TeleDriveSpacing.sm,
          paddingBottom: Math.max(insets.bottom, TeleDriveSpacing.md) + TeleDriveSpacing.sm,
        },
      ]}
    >
      {/* Top Bar: Segmented Step Progress Bars + Skip Pill */}
      <View
        style={[
          styles.topBar,
          { flexDirection: rtl ? 'row-reverse' : 'row' },
        ]}
      >
        <View
          style={[
            styles.progressTrack,
            { flexDirection: rtl ? 'row-reverse' : 'row' },
          ]}
        >
          {SLIDES.map((key, i) => {
            const active = i === index;
            const passed = i < index;
            return (
              <Pressable
                key={key}
                accessibilityRole="button"
                accessibilityLabel={`Slide ${i + 1}`}
                onPress={() => setIndex(i)}
                hitSlop={8}
                style={[
                  styles.progressBar,
                  { backgroundColor: theme.surfaceElevated },
                  passed && { backgroundColor: theme.accentSecondary, opacity: 0.6 },
                  active && { maxWidth: 64, backgroundColor: theme.accent },
                ]}
              />
            );
          })}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={strings.skip}
          onPress={handleSkip}
          style={({ pressed }) => [
            styles.skipPill,
            { backgroundColor: theme.surface, borderColor: theme.borderSubtle },
            pressed && styles.pressed,
          ]}
        >
          <Text style={[styles.skipText, { color: theme.accentSecondary }]}>
            {strings.skip}
          </Text>
        </Pressable>
      </View>

      {/* Rounded Editorial Artwork Card */}
      <View style={styles.artworkWrap}>
        <OnboardingIllustration slide={slideKey} />
      </View>

      {/* Editorial Copy Block (Start/RTL aligned, bold hierarchy) */}
      <View style={styles.copyBlock}>
        <Text
          style={[
            styles.title,
            { color: theme.textPrimary, textAlign: rtl ? 'right' : 'left' },
          ]}
        >
          {slideText.title}
        </Text>
        <Text
          style={[
            styles.body,
            { color: theme.textMuted, textAlign: rtl ? 'right' : 'left' },
          ]}
        >
          {slideText.body}
        </Text>
      </View>

      {/* Thumb-Friendly Bottom Action Bar */}
      <View
        style={[
          styles.bottomRow,
          { flexDirection: rtl ? 'row-reverse' : 'row' },
        ]}
      >
        {!isFirst ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={strings.previous}
            onPress={() => setIndex((prev) => Math.max(0, prev - 1))}
            style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
          >
            <LiquidGlassSurface
              variant="regular"
              radius={TeleDriveRadii.pill}
              style={styles.backGlass}
            >
              <BackArrow
                size={20}
                color={theme.textPrimary}
                strokeWidth={TeleDriveIcons.strokeWidth}
              />
            </LiquidGlassSurface>
          </Pressable>
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isLast ? strings.getStarted : strings.next}
          onPress={() => {
            if (isLast) {
              handleComplete();
            } else {
              setIndex((prev) => Math.min(SLIDES.length - 1, prev + 1));
            }
          }}
          style={({ pressed }) => [
            styles.primaryBtn,
            {
              flexDirection: rtl ? 'row-reverse' : 'row',
              backgroundColor: theme.accent,
            },
            pressed && styles.pressed,
          ]}
        >
          <Text style={[styles.primaryText, { color: theme.onAccent }]}>
            {isLast ? strings.getStarted : strings.next}
          </Text>
          <NextArrow
            size={18}
            color={theme.onAccent}
            strokeWidth={TeleDriveIcons.strokeWidth}
          />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    paddingHorizontal: TeleDriveSpacing.lg,
    gap: TeleDriveSpacing.md,
  },
  topBar: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: TeleDriveSpacing.md,
  },
  progressTrack: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  progressBar: {
    flex: 1,
    height: 4,
    maxWidth: 44,
    borderRadius: TeleDriveRadii.pill,
  },
  skipPill: {
    paddingHorizontal: TeleDriveSpacing.sm,
    paddingVertical: 6,
    borderRadius: TeleDriveRadii.pill,
    borderWidth: 1,
  },
  skipText: {
    ...TeleDriveTypography.caption,
    fontWeight: '600',
  },
  artworkWrap: {
    flex: 1,
    width: '100%',
  },
  copyBlock: {
    gap: TeleDriveSpacing.xs,
    paddingVertical: TeleDriveSpacing.xs,
  },
  title: {
    ...TeleDriveTypography.display,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.5,
    writingDirection: 'auto',
  },
  body: {
    ...TeleDriveTypography.body,
    lineHeight: 22,
    writingDirection: 'auto',
  },
  bottomRow: {
    alignItems: 'center',
    gap: TeleDriveSpacing.sm,
  },
  backBtn: {
    width: 52,
    height: 52,
  },
  backGlass: {
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtn: {
    flex: 1,
    height: 52,
    borderRadius: TeleDriveRadii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: TeleDriveSpacing.lg,
  },
  primaryText: {
    ...TeleDriveTypography.callout,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.82,
  },
});
