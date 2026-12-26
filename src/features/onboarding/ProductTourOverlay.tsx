import { router, usePathname } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import {
  Dimensions,
  I18nManager,
  Pressable,
  ScaledSize,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TourMeasurableNode, TourRect, useTeleDriveState } from '@/core/AppStateProvider';
import { logger } from '@/core/logger';
import {
  getOnboardingStrings,
  resolveOnboardingLocale,
} from '@/features/onboarding/strings';
import { LiquidGlassSurface } from '@/ui/components';
import {
  TeleDriveElevation,
  TeleDriveRadii,
  TeleDriveSpacing,
  TeleDriveTypography,
  useTeleDriveTheme,
} from '@/ui/tokens';

type TourStepKey =
  | 'home'
  | 'fab'
  | 'uploadMenu'
  | 'uploadFiles'
  | 'uploadFolder'
  | 'newFolder'
  | 'files'
  | 'recent'
  | 'profile';

export const TOUR_STEPS: {
  key: TourStepKey;
  targetId: string;
  route: '/' | '/files' | '/recent' | '/profile';
  requiresTap?: boolean;
  borderRadius?: number;
}[] = [
  { key: 'home', targetId: 'nav-home', route: '/', borderRadius: 999 },
  { key: 'fab', targetId: 'upload-fab', route: '/', requiresTap: true, borderRadius: 999 },
  { key: 'uploadMenu', targetId: 'upload-menu', route: '/', borderRadius: 24 },
  { key: 'uploadFiles', targetId: 'action-upload-files', route: '/', borderRadius: 999 },
  { key: 'uploadFolder', targetId: 'action-upload-folder', route: '/', borderRadius: 999 },
  { key: 'newFolder', targetId: 'action-new-folder', route: '/', borderRadius: 999 },
  { key: 'files', targetId: 'nav-files', route: '/files', borderRadius: 999 },
  { key: 'recent', targetId: 'nav-recent', route: '/recent', borderRadius: 999 },
  { key: 'profile', targetId: 'nav-profile', route: '/profile', borderRadius: 999 },
];

const SPOTLIGHT_PADDING = 6;
const TOOLTIP_ESTIMATED_HEIGHT = 148;
const TOOLTIP_MARGIN = 16;

/**
 * Interactive contextual spotlight overlay for the 9-step TeleDrive product tour.
 * Measures real rendered element window coordinates and waits until each target
 * is mounted and measured before rendering the spotlight ring.
 */
export function ProductTourOverlay() {
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const theme = useTeleDriveTheme();
  const {
    settings,
    tourActive,
    tourStep,
    setTourStep,
    completeTour,
    skipTour,
    measureTourTarget,
    setTourUploadMenuDismissSignal,
    setTourUploadMenuOpenSignal,
  } = useTeleDriveState();

  const rootRef = useRef<TourMeasurableNode | null>(null);
  const [measuredState, setMeasuredState] = useState<{
    key: string;
    rect: TourRect | null;
  } | null>(null);
  const [viewport, setViewport] = useState(() => Dimensions.get('window'));

  const locale = resolveOnboardingLocale(settings.language);
  const strings = getOnboardingStrings(settings.language);
  const rtl = locale === 'ar' || I18nManager.isRTL;

  const current = TOUR_STEPS[tourStep];

  useEffect(() => {
    const sub = Dimensions.addEventListener('change', ({ window }: { window: ScaledSize }) => {
      setViewport(window);
    });
    return () => sub.remove();
  }, []);

  const isBlockingFlow = pathname === '/onboarding' || pathname === '/auth';
  const measureKey =
    tourActive && current && !isBlockingFlow
      ? `${tourStep}:${current.targetId}:${viewport.width}:${viewport.height}`
      : '';
  const rect = measuredState?.key === measureKey ? measuredState.rect : null;

  useEffect(() => {
    if (!tourActive || !current || isBlockingFlow) {
      return;
    }
    let cancelled = false;

    const runMeasure = async () => {
      const needsSettle =
        current.key === 'uploadMenu' ||
        current.key === 'uploadFiles' ||
        current.key === 'uploadFolder' ||
        current.key === 'newFolder' ||
        current.key === 'files' ||
        current.key === 'recent' ||
        current.key === 'profile';

      const measured = await measureTourTarget(current.targetId, {
        minDelayMs: needsSettle ? 220 : 80,
        viewport,
      });
      if (cancelled) return;
      if (measured) {
        const rootOrigin = await new Promise<{ x: number; y: number }>((resolve) => {
          if (rootRef.current && typeof rootRef.current.measureInWindow === 'function') {
            rootRef.current.measureInWindow((rx: number, ry: number) => {
              resolve({
                x: Number.isFinite(rx) ? rx : 0,
                y: Number.isFinite(ry) ? ry : 0,
              });
            });
          } else {
            resolve({ x: 0, y: 0 });
          }
        });
        if (cancelled) return;
        const localized: TourRect = {
          x: measured.x - rootOrigin.x,
          y: measured.y - rootOrigin.y,
          width: measured.width,
          height: measured.height,
        };
        setMeasuredState({ key: measureKey, rect: localized });
        if (__DEV__) {
          logger.info('ProductTour', 'Measured spotlight target', {
            stepId: current.key,
            targetId: current.targetId,
            coordinateSystem: 'overlay-local',
            visible: true,
            ...localized,
          });
        }
      } else {
        setMeasuredState({ key: measureKey, rect: null });
      }
    };

    runMeasure();
    return () => {
      cancelled = true;
    };
  }, [tourActive, tourStep, viewport.width, viewport.height, current, measureTourTarget, viewport, isBlockingFlow, measureKey]);

  if (!tourActive || !current || isBlockingFlow) return null;

  const stepStrings = strings.tour[current.key];
  const isFirst = tourStep === 0;
  const isLast = tourStep === TOUR_STEPS.length - 1;

  const handleNext = async () => {
    if (isLast) {
      await completeTour();
      return;
    }
    const nextIndex = tourStep + 1;
    const nextStep = TOUR_STEPS[nextIndex];
    if (current.key === 'fab') {
      setTourUploadMenuOpenSignal((c) => c + 1);
    } else if (current.key === 'newFolder') {
      setTourUploadMenuDismissSignal((c) => c + 1);
    }
    if (nextStep.route !== current.route) {
      router.replace(nextStep.route);
    }
    setTourStep(nextIndex);
  };

  const handleBack = () => {
    if (isFirst) return;
    const prevIndex = tourStep - 1;
    const prevStep = TOUR_STEPS[prevIndex];
    if (
      current.key === 'uploadMenu' ||
      current.key === 'uploadFiles' ||
      current.key === 'uploadFolder' ||
      current.key === 'newFolder'
    ) {
      if (prevStep.key === 'fab') {
        setTourUploadMenuDismissSignal((c) => c + 1);
      }
    }
    if (prevStep.route !== current.route) {
      router.replace(prevStep.route);
    }
    setTourStep(prevIndex);
  };

  const handleSkip = async () => {
    setTourUploadMenuDismissSignal((c) => c + 1);
    await skipTour();
  };

  // Keep an always-mounted invisible root node when tourActive is true so rootRef can measure coordinates
  if (!rect) {
    return (
      <View
        ref={rootRef as React.Ref<any>}
        collapsable={false}
        pointerEvents="none"
        style={styles.root}
      />
    );
  }

  // Compute non-overlapping tooltip Y position relative to measured spotlight bounds
  const spotlightTop = rect.y - SPOTLIGHT_PADDING;
  const spotlightBottom = rect.y + rect.height + SPOTLIGHT_PADDING;
  const spaceAbove = spotlightTop - (insets.top + TOOLTIP_MARGIN);
  const spaceBelow =
    viewport.height - Math.max(insets.bottom, 12) - TOOLTIP_MARGIN - spotlightBottom;

  const placeAbove = spaceAbove >= TOOLTIP_ESTIMATED_HEIGHT || spaceAbove > spaceBelow;
  const tooltipTop = placeAbove
    ? Math.max(insets.top + TOOLTIP_MARGIN, spotlightTop - TOOLTIP_ESTIMATED_HEIGHT - 12)
    : Math.min(
        viewport.height - Math.max(insets.bottom, 12) - TOOLTIP_ESTIMATED_HEIGHT,
        spotlightBottom + 12,
      );

  return (
    <View
      ref={rootRef as React.Ref<any>}
      collapsable={false}
      pointerEvents={current.requiresTap ? 'box-none' : 'auto'}
      style={styles.root}
    >
      <View
        pointerEvents={current.requiresTap ? 'none' : 'auto'}
        style={styles.scrim}
      />

      {/* Spotlight ring matched to exact measured bounds */}
      <View
        pointerEvents="none"
        style={[
          styles.spotlightRing,
          {
            borderColor: theme.accent,
            left: rect.x - SPOTLIGHT_PADDING,
            top: spotlightTop,
            width: rect.width + SPOTLIGHT_PADDING * 2,
            height: rect.height + SPOTLIGHT_PADDING * 2,
            borderRadius: current.borderRadius ?? TeleDriveRadii.pill,
          },
        ]}
      />

      {/* Non-overlapping Contextual Tooltip */}
      <View
        pointerEvents="box-none"
        style={[styles.tooltipWrap, { top: tooltipTop }]}
      >
        <LiquidGlassSurface
          variant="elevated"
          radius={TeleDriveRadii.lg}
          style={[
            styles.tooltipCard,
            TeleDriveElevation.floating,
            { borderColor: theme.borderAccent },
          ]}
        >
          <View
            style={[
              styles.headerRow,
              { flexDirection: rtl ? 'row-reverse' : 'row' },
            ]}
          >
            <Text style={[styles.stepTitle, { color: theme.textPrimary }]}>
              {stepStrings.title}
            </Text>
            <Text style={[styles.stepCounter, { color: theme.textSecondary }]}>
              {tourStep + 1} / {TOUR_STEPS.length}
            </Text>
          </View>

          <Text style={[styles.stepBody, { color: theme.textSecondary }]}>
            {stepStrings.body}
          </Text>

          <View
            style={[
              styles.actionsRow,
              { flexDirection: rtl ? 'row-reverse' : 'row' },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              onPress={handleSkip}
              style={styles.textBtn}
            >
              <Text style={[styles.skipText, { color: theme.textMuted }]}>
                {strings.skip}
              </Text>
            </Pressable>

            <View
              style={[
                styles.navBtns,
                { flexDirection: rtl ? 'row-reverse' : 'row' },
              ]}
            >
              {!isFirst ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={handleBack}
                  style={[styles.backBtn, { backgroundColor: theme.surfaceElevated }]}
                >
                  <Text style={[styles.backText, { color: theme.textSecondary }]}>
                    {strings.back}
                  </Text>
                </Pressable>
              ) : null}

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={isLast ? strings.done : strings.next}
                onPress={handleNext}
                style={[styles.nextBtn, { backgroundColor: theme.accent }]}
              >
                <Text style={[styles.nextText, { color: theme.onAccent }]}>
                  {isLast ? strings.done : strings.next}
                </Text>
              </Pressable>
            </View>
          </View>
        </LiquidGlassSurface>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
    zIndex: 1000,
  },
  scrim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(17, 17, 16, 0.56)',
  },
  spotlightRing: {
    position: 'absolute',
    borderWidth: 2,
    backgroundColor: 'transparent',
  },
  tooltipWrap: {
    position: 'absolute',
    left: TeleDriveSpacing.md,
    right: TeleDriveSpacing.md,
    alignItems: 'center',
  },
  tooltipCard: {
    width: '100%',
    maxWidth: 360,
    padding: TeleDriveSpacing.md,
    gap: TeleDriveSpacing.xs,
  },
  headerRow: {
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stepTitle: {
    ...TeleDriveTypography.headline,
    writingDirection: 'auto',
  },
  stepCounter: {
    ...TeleDriveTypography.micro,
    fontVariant: ['tabular-nums'],
  },
  stepBody: {
    ...TeleDriveTypography.caption,
    writingDirection: 'auto',
  },
  actionsRow: {
    marginTop: TeleDriveSpacing.xs,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  textBtn: {
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  skipText: {
    ...TeleDriveTypography.caption,
  },
  navBtns: {
    alignItems: 'center',
    gap: TeleDriveSpacing.xs,
  },
  backBtn: {
    height: 34,
    paddingHorizontal: TeleDriveSpacing.sm,
    borderRadius: TeleDriveRadii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backText: {
    ...TeleDriveTypography.caption,
    fontWeight: '600',
  },
  nextBtn: {
    height: 34,
    paddingHorizontal: TeleDriveSpacing.md,
    borderRadius: TeleDriveRadii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextText: {
    ...TeleDriveTypography.caption,
    fontWeight: '600',
  },
});
