import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * Tracks the OS "reduce motion" accessibility setting.
 * Navigation transitions, the splash reveal, and settings control
 * animations must collapse to instant state changes when this is true.
 */
export function useReducedMotion(): boolean {
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo?.isReduceMotionEnabled?.()
      ?.then((enabled) => {
        if (mounted) setReducedMotion(Boolean(enabled));
      })
      ?.catch(() => {});
    const subscription = AccessibilityInfo?.addEventListener?.(
      'reduceMotionChanged',
      (enabled) => setReducedMotion(Boolean(enabled)),
    );
    return () => {
      mounted = false;
      subscription?.remove?.();
    };
  }, []);

  return reducedMotion;
}
