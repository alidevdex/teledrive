/**
 * TeleDrive Color Tokens — Warm Cream, Deep Graphite, Muted Sage Green, Warm Gold
 *
 * High-contrast, restrained palette:
 * - Warm Cream (#F5EFE4) primary canvas
 * - Deep Graphite (#1B1D1B / #262A26) strong contrast surfaces and text
 * - Muted Sage Green (#3F614D / #84A98C) primary accent and selected states
 * - Warm Gold (#A87C32 / #D4AF6A) secondary accent used sparingly
 */

export const TeleDriveColors = {
  // Core background & surface hierarchy
  deepBlack: '#131513',
  voidBlack: '#131513',
  obsidian: '#1B1D1B',
  graphiteDark: '#1D201D',
  graphite: '#262A26',
  graphiteSoft: '#313631',

  // Signature Warm Cream, Sage Green & Warm Gold accents
  cream: '#F5EFE4',
  sand: '#D2CAB9',
  sage: '#3F614D',
  sageLight: '#84A98C',
  gold: '#A87C32',
  goldLight: '#D4AF6A',
  warmGray: '#6D716A',
  creamGlow: 'rgba(132, 169, 140, 0.18)',
  creamTint: 'rgba(63, 97, 77, 0.13)',

  // Translucent Liquid Glass materials
  glassUltraThin: 'rgba(29, 32, 29, 0.50)',
  glassRegular: 'rgba(29, 32, 29, 0.72)',
  glassElevated: 'rgba(38, 42, 38, 0.88)',
  glassCream: 'rgba(245, 239, 228, 0.16)',
  glassScrim: 'rgba(12, 14, 12, 0.74)',

  // Restrained highlights & hairline borders
  rimHighlight: 'rgba(244, 239, 228, 0.16)',
  rimSubtle: 'rgba(244, 239, 228, 0.09)',
  rimCream: 'rgba(132, 169, 140, 0.36)',

  // Text hierarchy
  textPrimary: '#F4EFE4',
  textSecondary: '#D2CAB9',
  textTertiary: '#92968E',
  textOnCream: '#1B1D1B',

  // Semantic status
  success: '#84A98C',
  successSurface: 'rgba(132, 169, 140, 0.16)',
  warning: '#D4AF6A',
  warningSurface: 'rgba(212, 175, 106, 0.16)',
  danger: '#C4685E',
  dangerSurface: 'rgba(196, 104, 94, 0.16)',
  info: '#92968E',
  infoSurface: 'rgba(146, 150, 142, 0.16)',
} as const;

export type TeleDriveColorToken = keyof typeof TeleDriveColors;
