import { I18nManager, Platform } from 'react-native';

/**
 * TeleDrive Typography & Iconography Tokens
 *
 * Supports Arabic (RTL) and English (LTR) with balanced line heights
 * and tabular numerals for file sizes, hashes, and transfer progress.
 */

/**
 * Thmanyah Sans (خط ثمانية) — intended typeface; each weight is its
 * own family name. The font binaries are not in this branch yet (see
 * TODO(fonts) in src/app/_layout.tsx), so these names currently fall
 * back to the system font.
 */
export const TeleDriveFontFamilies = {
  sans: 'ThmanyahSans-Regular',
  arabic: 'ThmanyahSans-Regular',
  light: 'ThmanyahSans-Light',
  medium: 'ThmanyahSans-Medium',
  bold: 'ThmanyahSans-Bold',
  black: 'ThmanyahSans-Black',
  mono: Platform.select({
    ios: 'ui-monospace',
    android: 'monospace',
    default: 'ui-monospace, monospace',
  }) as string,
};

export interface TypeStyle {
  fontFamily: string;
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
    fontFamily: 'ThmanyahSans-Black',
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  titleLarge: {
    fontFamily: 'ThmanyahSans-Bold',
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  titleMedium: {
    fontFamily: 'ThmanyahSans-Bold',
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
  headline: {
    fontFamily: 'ThmanyahSans-Bold',
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600',
    letterSpacing: 0,
  },
  body: {
    fontFamily: 'ThmanyahSans-Regular',
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '400',
    letterSpacing: 0,
  },
  callout: {
    fontFamily: 'ThmanyahSans-Medium',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
    letterSpacing: 0,
  },
  caption: {
    fontFamily: 'ThmanyahSans-Medium',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    letterSpacing: 0.1,
  },
  micro: {
    fontFamily: 'ThmanyahSans-Bold',
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  mono: {
    fontFamily: 'ThmanyahSans-Medium',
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
