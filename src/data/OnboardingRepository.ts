import { Platform } from 'react-native';

import { getTeleDriveDatabase } from '@/database/TeleDriveDatabase';

export interface OnboardingState {
  onboardingCompleted: boolean;
  tourCompleted: boolean;
  tourSkipped: boolean;
}

export const DEFAULT_ONBOARDING_STATE: OnboardingState = {
  onboardingCompleted: false,
  tourCompleted: false,
  tourSkipped: false,
};

const ONBOARDING_KEY = 'teledrive_onboarding_state_v3';

/**
 * Persists first-launch onboarding and interactive tour completion state
 * using the existing SQLite settings table (with Web localStorage fallback).
 */
export const OnboardingRepository = {
  async load(): Promise<OnboardingState> {
    try {
      const db = await getTeleDriveDatabase();
      if (db) {
        const row = await db.getFirstAsync<{ value: string }>(
          'SELECT value FROM settings WHERE key = ?',
          [ONBOARDING_KEY],
        );
        if (row?.value) {
          return { ...DEFAULT_ONBOARDING_STATE, ...JSON.parse(row.value) };
        }
      } else if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(ONBOARDING_KEY);
        if (raw) {
          return { ...DEFAULT_ONBOARDING_STATE, ...JSON.parse(raw) };
        }
      }
    } catch {
      // Fall back to default first-launch state on parse error
    }
    return { ...DEFAULT_ONBOARDING_STATE };
  },

  async save(next: OnboardingState): Promise<OnboardingState> {
    const serialized = JSON.stringify(next);
    const db = await getTeleDriveDatabase();
    if (db) {
      await db.runAsync(
        'INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, ?)',
        [ONBOARDING_KEY, serialized, Date.now()],
      );
    } else if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
      localStorage.setItem(ONBOARDING_KEY, serialized);
    }
    return next;
  },
};
