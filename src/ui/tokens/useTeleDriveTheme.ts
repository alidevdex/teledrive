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

export const DARK_PALETTE: TeleDrivePalette = {
  isDark: true,
  bg: '#111110',
  surface: '#1C1C1A',
  surfaceElevated: '#252522',
  surfaceMuted: '#2E2E2A',
  accent: '#F2E8D5',
  accentSecondary: '#D8C7A9',
  accentTint: 'rgba(242, 232, 213, 0.12)',
  onAccent: '#111110',
  textPrimary: '#F2E8D5',
  textSecondary: '#D8C7A9',
  textMuted: '#858078',
  borderSubtle: 'rgba(242, 232, 213, 0.08)',
  borderStrong: 'rgba(242, 232, 213, 0.16)',
  borderAccent: 'rgba(242, 232, 213, 0.34)',
  glassBg: 'rgba(37, 37, 34, 0.64)',
  glassElevated: 'rgba(37, 37, 34, 0.84)',
  glassScrim: 'rgba(17, 17, 16, 0.74)',
  danger: '#C4685E',
  dangerSurface: 'rgba(196, 104, 94, 0.16)',
  success: '#D8C7A9',
  successSurface: 'rgba(216, 199, 169, 0.14)',
  infoSurface: 'rgba(133, 128, 120, 0.16)',
};

export const LIGHT_PALETTE: TeleDrivePalette = {
  isDark: false,
  bg: '#F6F1E7',
  surface: '#FCF9F3',
  surfaceElevated: '#EDE5D6',
  surfaceMuted: '#E2D8C5',
  accent: '#252522',
  accentSecondary: '#5A554D',
  accentTint: 'rgba(37, 37, 34, 0.09)',
  onAccent: '#F6F1E7',
  textPrimary: '#181816',
  textSecondary: '#4E4A43',
  textMuted: '#787268',
  borderSubtle: 'rgba(24, 24, 22, 0.08)',
  borderStrong: 'rgba(24, 24, 22, 0.15)',
  borderAccent: 'rgba(37, 37, 34, 0.28)',
  glassBg: 'rgba(252, 249, 243, 0.78)',
  glassElevated: 'rgba(252, 249, 243, 0.92)',
  glassScrim: 'rgba(24, 24, 22, 0.42)',
  danger: '#B44B41',
  dangerSurface: 'rgba(180, 75, 65, 0.12)',
  success: '#4B5B43',
  successSurface: 'rgba(75, 91, 67, 0.12)',
  infoSurface: 'rgba(120, 114, 104, 0.12)',
};

export function useTeleDriveTheme(): TeleDrivePalette {
  const state = useOptionalTeleDriveState();
  const systemScheme = useColorScheme();
  const mode = state?.settings.themeMode ?? 'dark';

  const resolvedDark =
    mode === 'dark' ? true : mode === 'light' ? false : systemScheme !== 'light';

  return resolvedDark ? DARK_PALETTE : LIGHT_PALETTE;
}
