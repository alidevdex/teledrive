import { useColorScheme } from 'react-native';

import { useOptionalTeleDriveState } from '@/core/AppStateProvider';

export interface TeleDrivePalette {
  isDark: boolean;
  bg: string;
  surface: string;
  surfaceElevated: string;
  surfaceMuted: string;
  accent: string;
  accentSecondary: string;
  accentTint: string;
  goldTint: string;
  onAccent: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  borderSubtle: string;
  borderStrong: string;
  borderAccent: string;
  glassBg: string;
  glassElevated: string;
  glassScrim: string;
  danger: string;
  dangerSurface: string;
  success: string;
  successSurface: string;
  infoSurface: string;
}

/**
 * TeleDrive Dark Palette — Deep Graphite + Warm Cream + Muted Sage Green + Warm Gold.
 */
export const DARK_PALETTE: TeleDrivePalette = {
  isDark: true,
  bg: '#131513',
  surface: '#1D201D',
  surfaceElevated: '#262A26',
  surfaceMuted: '#313631',
  accent: '#84A98C',
  accentSecondary: '#D4AF6A',
  accentTint: 'rgba(132, 169, 140, 0.16)',
  goldTint: 'rgba(212, 175, 106, 0.15)',
  onAccent: '#121613',
  textPrimary: '#F4EFE4',
  textSecondary: '#D2CAB9',
  textMuted: '#92968E',
  borderSubtle: 'rgba(244, 239, 228, 0.09)',
  borderStrong: 'rgba(244, 239, 228, 0.18)',
  borderAccent: 'rgba(132, 169, 140, 0.38)',
  glassBg: 'rgba(29, 32, 29, 0.78)',
  glassElevated: 'rgba(38, 42, 38, 0.92)',
  glassScrim: 'rgba(12, 14, 12, 0.74)',
  danger: '#D4726A',
  dangerSurface: 'rgba(212, 114, 106, 0.16)',
  success: '#84A98C',
  successSurface: 'rgba(132, 169, 140, 0.16)',
  infoSurface: 'rgba(146, 150, 142, 0.16)',
};

/**
 * TeleDrive Light Palette — Warm Cream primary canvas + Deep Graphite contrast +
 * Muted Sage Green primary accent + Warm Gold secondary accent (used sparingly).
 */
export const LIGHT_PALETTE: TeleDrivePalette = {
  isDark: false,
  bg: '#F5EFE4',
  surface: '#FDFBF6',
  surfaceElevated: '#EAE2D2',
  surfaceMuted: '#DFD5C2',
  accent: '#3F614D',
  accentSecondary: '#A87C32',
  accentTint: 'rgba(63, 97, 77, 0.13)',
  goldTint: 'rgba(168, 124, 50, 0.13)',
  onAccent: '#FAF7F0',
  textPrimary: '#1B1D1B',
  textSecondary: '#474B46',
  textMuted: '#6D716A',
  borderSubtle: 'rgba(27, 29, 27, 0.10)',
  borderStrong: 'rgba(27, 29, 27, 0.18)',
  borderAccent: 'rgba(63, 97, 77, 0.34)',
  glassBg: 'rgba(253, 251, 246, 0.86)',
  glassElevated: 'rgba(253, 251, 246, 0.96)',
  glassScrim: 'rgba(27, 29, 27, 0.44)',
  danger: '#B44B41',
  dangerSurface: 'rgba(180, 75, 65, 0.13)',
  success: '#3F614D',
  successSurface: 'rgba(63, 97, 77, 0.13)',
  infoSurface: 'rgba(109, 113, 106, 0.12)',
};

export function useTeleDriveTheme(): TeleDrivePalette {
  const state = useOptionalTeleDriveState();
  const systemScheme = useColorScheme();
  const mode = state?.settings.themeMode ?? 'light';

  const resolvedDark =
    mode === 'dark' ? true : mode === 'light' ? false : systemScheme === 'dark';

  return resolvedDark ? DARK_PALETTE : LIGHT_PALETTE;
}
