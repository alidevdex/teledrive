import { ViewStyle } from 'react-native';
import { TeleDriveColors } from './colors';

/**
 * TeleDrive Spacing, Radii, Elevation, Glass Materials, and Motion Tokens
 */

export const TeleDriveSpacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  xxxl: 40,
  floatingNavInset: 96,
} as const;

export const TeleDriveRadii = {
  xs: 8,
  sm: 12,
  md: 16,
  lg: 22,
  xl: 28,
  pill: 999,
} as const;

export const TeleDriveBlur = {
  none: 0,
  subtle: 14,
  medium: 24,
  heavy: 34,
} as const;

export type GlassMaterialVariant = 'ultraThin' | 'regular' | 'elevated' | 'cream';

export interface GlassMaterialSpec {
  glassVariant: 'regular' | 'clear';
  tintColor: string;
  backgroundColor: string;
  borderColor: string;
  borderWidth: number;
  blurRadius: number;
}

export const TeleDriveGlassMaterials: Record<GlassMaterialVariant, GlassMaterialSpec> = {
  ultraThin: {
    glassVariant: 'clear',
    tintColor: 'rgba(37, 37, 34, 0.28)',
    backgroundColor: TeleDriveColors.glassUltraThin,
    borderColor: TeleDriveColors.rimSubtle,
    borderWidth: 1,
    blurRadius: TeleDriveBlur.subtle,
  },
  regular: {
    glassVariant: 'regular',
    tintColor: 'rgba(37, 37, 34, 0.46)',
    backgroundColor: TeleDriveColors.glassRegular,
    borderColor: TeleDriveColors.rimHighlight,
    borderWidth: 1,
    blurRadius: TeleDriveBlur.medium,
  },
  elevated: {
    glassVariant: 'regular',
    tintColor: 'rgba(37, 37, 34, 0.62)',
    backgroundColor: TeleDriveColors.glassElevated,
    borderColor: TeleDriveColors.rimHighlight,
    borderWidth: 1,
    blurRadius: TeleDriveBlur.heavy,
  },
  cream: {
    glassVariant: 'regular',
    tintColor: 'rgba(242, 232, 213, 0.16)',
    backgroundColor: TeleDriveColors.glassCream,
    borderColor: TeleDriveColors.rimCream,
    borderWidth: 1,
    blurRadius: TeleDriveBlur.medium,
  },
};

export const TeleDriveElevation: Record<'floating' | 'sheet' | 'menu', ViewStyle> = {
  floating: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.48,
    shadowRadius: 20,
    elevation: 10,
  },
  sheet: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -8 },
    shadowOpacity: 0.55,
    shadowRadius: 24,
    elevation: 16,
  },
  menu: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.5,
    shadowRadius: 22,
    elevation: 14,
  },
};

export const TeleDriveMotion = {
  spring: {
    damping: 22,
    stiffness: 260,
    mass: 0.9,
  },
  timing: {
    fast: 160,
    normal: 240,
    slow: 360,
  },
} as const;
