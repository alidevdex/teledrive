import { I18nManager, Platform } from 'react-native';

/**
 * TeleDrive Typography & Iconography Tokens
 *
 * Supports Arabic (RTL) and English (LTR) with balanced line heights
 * and tabular numerals for file sizes, hashes, and transfer progress.
 */

export const TeleDriveFontFamilies = Platform.select({
  ios: {
    sans: 'System',
    arabic: 'System',
    mono: 'ui-monospace',
  },
  android: {
    sans: 'sans-serif',
    arabic: 'sans-serif',
    mono: 'monospace',
  },
  default: {
    sans: 'system-ui, -apple-system, sans-serif',
    arabic: 'Noto Sans Arabic, IBM Plex Sans Arabic, system-ui, sans-serif',
    mono: 'ui-monospace, monospace',
  },
});

export interface TypeStyle {
  fontSize: number;
  lineHeight: number;
  fontWeight: '400' | '500' | '600' | '700';
  letterSpacing: number;
}

export const TeleDriveTypography: Record<
  'display' | 'titleLarge' | 'titleMedium' | 'headline' | 'body' | 'callout' | 'caption' | 'micro' | 'mono',
  TypeStyle
> = {
  display: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  titleLarge: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  titleMedium: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
  headline: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600',
    letterSpacing: 0,
  },
  body: {
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '400',
    letterSpacing: 0,
  },
  callout: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
    letterSpacing: 0,
  },
  caption: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    letterSpacing: 0.1,
  },
  micro: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  mono: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    letterSpacing: 0,
  },
} as const;

export const TeleDriveIcons = {
  strokeWidth: 1.75,
  size: {
    sm: 16,
    md: 20,
    lg: 24,
    xl: 28,
  },
} as const;

export const isRTL = () => I18nManager.isRTL;
