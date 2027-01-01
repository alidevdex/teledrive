import { Image } from 'expo-image';
import React, { useEffect, useRef } from 'react';
import { StyleSheet, Text } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { useAppI18n } from '@/core/i18n';
import { useReducedMotion } from '../hooks/useReducedMotion';
import {
  TeleDriveSpacing,
  TeleDriveTypography,
  useTeleDriveTheme,
} from '../tokens';

export interface TeleDriveCinematicSplashProps {
  visible: boolean;
  appReady: boolean;
  onFinish: () => void;
}

/**
 * Minimal splash screen rendering the uploaded TeleDrive symbol directly
 * on Deep Black (#111110) with clean reveal animation.
 */
export function TeleDriveCinematicSplash({
  visible,
  appReady,
  onFinish,
}: TeleDriveCinematicSplashProps) {
  const theme = useTeleDriveTheme();
  const { isArabic } = useAppI18n();
  const reducedMotion = useReducedMotion();
  const containerOpacity = useSharedValue(1);
  const symbolOpacity = useSharedValue(0);
  const symbolScale = useSharedValue(0.95);
  const finishedRef = useRef(false);
  const onFinishRef = useRef(onFinish);

  useEffect(() => {
    onFinishRef.current = onFinish;
  }, [onFinish]);

  useEffect(() => {
    if (!visible) return;
    finishedRef.current = false;
    if (reducedMotion) {
      symbolOpacity.value = 1;
      symbolScale.value = 1;
      return;
    }
    symbolOpacity.value = withTiming(1, {
      duration: 380,
      easing: Easing.out(Easing.cubic),
    });
    symbolScale.value = withTiming(1, {
      duration: 420,
      easing: Easing.out(Easing.cubic),
    });
  }, [visible, reducedMotion, symbolOpacity, symbolScale]);

  useEffect(() => {
    if (!visible || !appReady) return;
    const finishOnce = () => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      onFinishRef.current();
    };
    if (reducedMotion) {
      finishOnce();
      return;
    }
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
    const timer = setTimeout(() => {
      containerOpacity.value = withTiming(
        0,
        { duration: 380, easing: Easing.out(Easing.quad) },
        (finished) => {
          if (finished) {
            runOnJS(finishOnce)();
          }
        },
      );
      fallbackTimer = setTimeout(finishOnce, 480);
    }, 900);
    return () => {
      clearTimeout(timer);
      if (fallbackTimer) clearTimeout(fallbackTimer);
    };
  }, [visible, appReady, reducedMotion, containerOpacity]);

  const containerStyle = useAnimatedStyle(() => ({
    opacity: containerOpacity.value,
  }));

  const heroStyle = useAnimatedStyle(() => ({
    opacity: symbolOpacity.value,
    transform: [{ scale: symbolScale.value }],
  }));

  if (!visible) return null;

  return (
    <Animated.View
      pointerEvents="auto"
      style={[styles.root, { backgroundColor: theme.bg }, containerStyle]}
    >
      <Animated.View style={[styles.centerStage, heroStyle]}>
        <Image
          source={require('@/assets/images/splash-icon.png')}
          style={[styles.brandSymbol, !theme.isDark && styles.brandSymbolLight]}
          contentFit="contain"
        />
        <Text style={[styles.wordmark, { color: theme.textPrimary }]}>
          {isArabic ? 'TeleDrive' : 'TeleDrive'}
        </Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2000,
  },
  centerStage: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: TeleDriveSpacing.lg,
    gap: TeleDriveSpacing.md,
  },
  brandSymbol: {
    width: 96,
    height: 96,
  },
  brandSymbolLight: {
    tintColor: '#252522',
  },
  wordmark: {
    ...TeleDriveTypography.display,
    letterSpacing: -0.4,
  },
});
