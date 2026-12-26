import { Image } from 'expo-image';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { TeleDriveSpacing } from '@/ui/tokens';

export type OnboardingSlideKey = 'welcome' | 'upload' | 'organize';

const SLIDE_ARTWORK: Record<OnboardingSlideKey, number> = {
  welcome: require('@/assets/images/onboarding-files.png'),
  upload: require('@/assets/images/onboarding-upload.png'),
  organize: require('@/assets/images/onboarding-organize.png'),
};

/**
 * Renders the exact uploaded transparent TeleDrive illustrations directly on the screen background.
 */
export function OnboardingIllustration({ slide }: { slide: OnboardingSlideKey }) {
  return (
    <View style={styles.stage}>
      <Image
        source={SLIDE_ARTWORK[slide]}
        style={styles.artwork}
        contentFit="contain"
        transition={220}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    flex: 1,
    width: '100%',
    minHeight: 240,
    paddingHorizontal: TeleDriveSpacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  artwork: {
    width: '100%',
    height: '100%',
    maxWidth: 320,
  },
});
