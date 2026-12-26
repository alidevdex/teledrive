/**
 * TeleDrive Color Tokens — Cream Liquid Glass Identity
 *
 * Deep Black (#111110), Graphite (#252522), Warm Cream (#F2E8D5),
 * Sand (#D8C7A9), and Warm Gray (#858078).
 * Zero olive, blue, purple, or random accent colors.
 */

export const TeleDriveColors = {
  // Core background & surface hierarchy
  deepBlack: '#111110',
  voidBlack: '#111110',
  obsidian: '#181816',
  graphiteDark: '#1C1C1A',
  graphite: '#252522',
  graphiteSoft: '#2E2E2A',

  // Signature Cream & Sand brand accents
  cream: '#F2E8D5',
  sand: '#D8C7A9',
  warmGray: '#858078',
  creamGlow: 'rgba(242, 232, 213, 0.16)',
  creamTint: 'rgba(242, 232, 213, 0.12)',

  // Translucent Liquid Glass materials
  glassUltraThin: 'rgba(37, 37, 34, 0.44)',
  glassRegular: 'rgba(37, 37, 34, 0.64)',
  glassElevated: 'rgba(37, 37, 34, 0.80)',
  glassCream: 'rgba(242, 232, 213, 0.14)',
  glassScrim: 'rgba(17, 17, 16, 0.74)',

  // Restrained glass highlights & hairline borders
  rimHighlight: 'rgba(242, 232, 213, 0.16)',
  rimSubtle: 'rgba(242, 232, 213, 0.08)',
  rimCream: 'rgba(242, 232, 213, 0.34)',

  // Text hierarchy
  textPrimary: '#F2E8D5',
  textSecondary: '#D8C7A9',
  textTertiary: '#858078',
  textOnCream: '#111110',

  // Semantic status (harmonized with warm cream/sand/graphite)
  success: '#D8C7A9',
  successSurface: 'rgba(216, 199, 169, 0.14)',
  warning: '#C9A86A',
  warningSurface: 'rgba(201, 168, 106, 0.16)',
  danger: '#C4685E',
  dangerSurface: 'rgba(196, 104, 94, 0.16)',
  info: '#858078',
  infoSurface: 'rgba(133, 128, 120, 0.16)',
} as const;

export type TeleDriveColorToken = keyof typeof TeleDriveColors;
