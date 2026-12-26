import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { TeleDriveError } from '@/core/errors';
import { getTeleDriveDatabase } from '@/database/TeleDriveDatabase';
import { DEFAULT_TELEDRIVE_SETTINGS, TeleDriveSettings } from '@/domain/models';

const SETTINGS_KEY = 'teledrive_app_settings_v1';
const PROXY_SECRET_KEY = 'teledrive_proxy_secret_v1';
const TELEGRAM_API_ID_KEY = 'teledrive_telegram_api_id_v1';
const TELEGRAM_API_HASH_KEY = 'teledrive_telegram_api_hash_v1';
const BACKUP_SECURITY_BUNDLE_KEY = 'teledrive_backup_security_bundle_v1';

function normalizeLoadedSettings(rawJson: string): TeleDriveSettings {
  const parsed = JSON.parse(rawJson) as Record<string, unknown>;
  const legacyWifi =
    typeof parsed.wifiOnlyTransfers === 'boolean'
      ? parsed.wifiOnlyTransfers
      : undefined;
  const legacyBg =
    typeof parsed.backgroundTransfers === 'boolean'
      ? parsed.backgroundTransfers
      : undefined;
  return {
    ...DEFAULT_TELEDRIVE_SETTINGS,
    ...parsed,
    wifiOnlyUploads:
      typeof parsed.wifiOnlyUploads === 'boolean'
        ? parsed.wifiOnlyUploads
        : legacyWifi ?? DEFAULT_TELEDRIVE_SETTINGS.wifiOnlyUploads,
    wifiOnlyDownloads:
      typeof parsed.wifiOnlyDownloads === 'boolean'
        ? parsed.wifiOnlyDownloads
        : legacyWifi ?? DEFAULT_TELEDRIVE_SETTINGS.wifiOnlyDownloads,
    backgroundUploads:
      typeof parsed.backgroundUploads === 'boolean'
        ? parsed.backgroundUploads
        : legacyBg ?? DEFAULT_TELEDRIVE_SETTINGS.backgroundUploads,
    backgroundDownloads:
      typeof parsed.backgroundDownloads === 'boolean'
        ? parsed.backgroundDownloads
        : legacyBg ?? DEFAULT_TELEDRIVE_SETTINGS.backgroundDownloads,
  };
}

/**
 * Persistent settings repository backed by SQLite (non-sensitive preferences)
 * and Android Keystore / SecureStore (sensitive proxy secret).
 */
export const SettingsRepository = {
  async load(): Promise<TeleDriveSettings> {
    try {
      const db = await getTeleDriveDatabase();
      if (db) {
        const row = await db.getFirstAsync<{ value: string }>(
          'SELECT value FROM settings WHERE key = ?',
          [SETTINGS_KEY],
        );
        if (row?.value) {
          return normalizeLoadedSettings(row.value);
        }
      } else if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(SETTINGS_KEY);
        if (raw) {
          return normalizeLoadedSettings(raw);
        }
      }
    } catch {
      // Fall back to defaults on corrupted JSON
    }
    return { ...DEFAULT_TELEDRIVE_SETTINGS };
  },

  async save(next: TeleDriveSettings): Promise<TeleDriveSettings> {
    if (next.proxyEnabled) {
      if (!next.proxyHost.trim()) {
        throw new TeleDriveError('INVALID_SETTING', 'Proxy server address is required.');
      }
      if (!next.proxyPort || next.proxyPort < 1 || next.proxyPort > 65535) {
        throw new TeleDriveError('INVALID_SETTING', 'Proxy port must be between 1 and 65535.');
      }
    }

    const serialized = JSON.stringify(next);
    const db = await getTeleDriveDatabase();
    if (db) {
      await db.runAsync(
        'INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, ?)',
        [SETTINGS_KEY, serialized, Date.now()],
      );
    } else if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
      localStorage.setItem(SETTINGS_KEY, serialized);
    }
    return next;
  },

  async saveProxySecret(secret: string): Promise<void> {
    if (Platform.OS === 'web') return;
    if (!secret) {
      await SecureStore.deleteItemAsync(PROXY_SECRET_KEY);
      return;
    }
    await SecureStore.setItemAsync(PROXY_SECRET_KEY, secret);
  },

  async hasProxySecret(): Promise<boolean> {
    if (Platform.OS === 'web') return false;
    const value = await SecureStore.getItemAsync(PROXY_SECRET_KEY);
    return Boolean(value && value.length > 0);
  },

  async loadProxySecret(): Promise<string> {
    if (Platform.OS === 'web') return '';
    return (await SecureStore.getItemAsync(PROXY_SECRET_KEY)) ?? '';
  },

  async saveTelegramApiCredentials(apiId: number, apiHash: string): Promise<void> {
    if (!Number.isInteger(apiId) || apiId <= 0) {
      throw new TeleDriveError('INVALID_SETTING', 'Telegram API ID must be a positive integer.');
    }
    const cleanHash = apiHash.trim();
    if (!cleanHash || cleanHash.length < 16) {
      throw new TeleDriveError('INVALID_SETTING', 'Telegram API Hash is invalid.');
    }
    if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
      localStorage.setItem(TELEGRAM_API_ID_KEY, String(apiId));
      localStorage.setItem(TELEGRAM_API_HASH_KEY, cleanHash);
      return;
    }
    await SecureStore.setItemAsync(TELEGRAM_API_ID_KEY, String(apiId));
    await SecureStore.setItemAsync(TELEGRAM_API_HASH_KEY, cleanHash);
  },

  async loadTelegramApiCredentials(): Promise<{ apiId: number; apiHash: string } | null> {
    const envId = Number(process.env.EXPO_PUBLIC_TELEGRAM_API_ID ?? '');
    const envHash = (process.env.EXPO_PUBLIC_TELEGRAM_API_HASH ?? '').trim();
    if (Number.isInteger(envId) && envId > 0 && envHash.length >= 16) {
      return { apiId: envId, apiHash: envHash };
    }
    if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
      const id = Number(localStorage.getItem(TELEGRAM_API_ID_KEY) ?? '');
      const hash = (localStorage.getItem(TELEGRAM_API_HASH_KEY) ?? '').trim();
      return Number.isInteger(id) && id > 0 && hash ? { apiId: id, apiHash: hash } : null;
    }
    const [rawId, rawHash] = await Promise.all([
      SecureStore.getItemAsync(TELEGRAM_API_ID_KEY),
      SecureStore.getItemAsync(TELEGRAM_API_HASH_KEY),
    ]);
    const id = Number(rawId ?? '');
    const hash = (rawHash ?? '').trim();
    return Number.isInteger(id) && id > 0 && hash ? { apiId: id, apiHash: hash } : null;
  },

  async saveBackupSecurityBundle(bundle: {
    publicKeyBase64: string;
    wrappedPrivateKeyBundleJson: string;
  }): Promise<void> {
    const payload = JSON.stringify(bundle);
    const db = await getTeleDriveDatabase();
    if (db) {
      await db.runAsync(
        'INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, ?)',
        [BACKUP_SECURITY_BUNDLE_KEY, payload, Date.now()],
      );
      return;
    }
    if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
      localStorage.setItem(BACKUP_SECURITY_BUNDLE_KEY, payload);
    }
  },

  async loadBackupSecurityBundle(): Promise<{
    publicKeyBase64: string;
    wrappedPrivateKeyBundleJson: string;
  } | null> {
    try {
      const db = await getTeleDriveDatabase();
      if (db) {
        const row = await db.getFirstAsync<{ value: string }>(
          'SELECT value FROM settings WHERE key = ?',
          [BACKUP_SECURITY_BUNDLE_KEY],
        );
        if (row?.value) {
          return JSON.parse(row.value) as {
            publicKeyBase64: string;
            wrappedPrivateKeyBundleJson: string;
          };
        }
      } else if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(BACKUP_SECURITY_BUNDLE_KEY);
        if (raw) {
          return JSON.parse(raw) as {
            publicKeyBase64: string;
            wrappedPrivateKeyBundleJson: string;
          };
        }
      }
    } catch {
      return null;
    }
    return null;
  },

  async clearBackupSecurityBundle(): Promise<void> {
    const db = await getTeleDriveDatabase();
    if (db) {
      await db.runAsync('DELETE FROM settings WHERE key = ?', [
        BACKUP_SECURITY_BUNDLE_KEY,
      ]);
    }
    if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
      localStorage.removeItem(BACKUP_SECURITY_BUNDLE_KEY);
    }
  },
};
