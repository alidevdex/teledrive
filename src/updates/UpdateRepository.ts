import { Platform } from 'react-native';

import { logger } from '@/core/logger';
import { getTeleDriveDatabase } from '@/database/TeleDriveDatabase';
import {
  APP_GITHUB_REPO,
  isValidGitHubRepoSlug,
} from './GitHubReleaseService';
import {
  GitHubRelease,
  UpdateLogEntry,
  UpdateSourceMode,
  UpdateStatus,
} from './types';

const KEY_APP_REPO = 'teledrive_gh_app_repo_v1';
const KEY_SOURCE_MODE = 'teledrive_gh_source_mode_v1';
const KEY_LAST_CHECK = 'teledrive_gh_last_check_v1';
const KEY_DISMISSED_TAG = 'teledrive_gh_dismissed_tag_v1';
const KEY_PENDING_INSTALL = 'teledrive_gh_pending_install_v1';
const KEY_CACHED_RELEASES = 'teledrive_gh_cached_releases_v1';
const WEB_DOWNLOADS_KEY = 'teledrive_gh_downloads_web_v1';
const WEB_LOGS_KEY = 'teledrive_gh_logs_web_v1';

export interface StoredDownloadRecord {
  key: string;
  version: string;
  localUri: string;
  sha256: string | null;
  fileSizeBytes: number;
  verified: boolean;
  resumeData: string | null;
  updatedAt: number;
}

async function readSetting(key: string): Promise<string | null> {
  const db = await getTeleDriveDatabase();
  if (db) {
    const row = await db.getFirstAsync<{ value: string }>(
      'SELECT value FROM settings WHERE key = ?',
      [key],
    );
    return row?.value ?? null;
  }
  if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
    return localStorage.getItem(key);
  }
  return null;
}

async function writeSetting(key: string, value: string | null): Promise<void> {
  const db = await getTeleDriveDatabase();
  if (db) {
    if (value === null) {
      await db.runAsync('DELETE FROM settings WHERE key = ?', [key]);
    } else {
      await db.runAsync(
        'INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, ?)',
        [key, value, Date.now()],
      );
    }
    return;
  }
  if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  }
}

export const UpdateRepository = {
  async getAppRepo(): Promise<string> {
    const saved = await readSetting(KEY_APP_REPO);
    if (saved && isValidGitHubRepoSlug(saved)) return saved;
    return APP_GITHUB_REPO;
  },

  async setAppRepo(repo: string): Promise<string> {
    const clean = repo.trim();
    if (!clean) {
      await writeSetting(KEY_APP_REPO, null);
      return APP_GITHUB_REPO;
    }
    if (!isValidGitHubRepoSlug(clean)) {
      throw new Error('GitHub repository must be in "owner/repo" format.');
    }
    await writeSetting(KEY_APP_REPO, clean);
    return clean;
  },

  async getSourceMode(): Promise<UpdateSourceMode> {
    const saved = await readSetting(KEY_SOURCE_MODE);
    return saved === 'reference' ? 'reference' : 'app';
  },

  async setSourceMode(mode: UpdateSourceMode): Promise<void> {
    await writeSetting(KEY_SOURCE_MODE, mode);
  },

  async getLastCheckedAt(): Promise<number | null> {
    const raw = await readSetting(KEY_LAST_CHECK);
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  },

  async setLastCheckedAt(ts: number): Promise<void> {
    await writeSetting(KEY_LAST_CHECK, String(ts));
  },

  async getDismissedTag(): Promise<string | null> {
    return readSetting(KEY_DISMISSED_TAG);
  },

  async setDismissedTag(tag: string | null): Promise<void> {
    await writeSetting(KEY_DISMISSED_TAG, tag);
  },

  async getPendingInstallVersion(): Promise<string | null> {
    return readSetting(KEY_PENDING_INSTALL);
  },

  async setPendingInstallVersion(version: string | null): Promise<void> {
    await writeSetting(KEY_PENDING_INSTALL, version);
  },

  async getCachedReleases(repo: string): Promise<GitHubRelease[]> {
    const raw = await readSetting(`${KEY_CACHED_RELEASES}_${repo}`);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as GitHubRelease[]) : [];
    } catch {
      return [];
    }
  },

  async saveCachedReleases(repo: string, releases: GitHubRelease[]): Promise<void> {
    await writeSetting(
      `${KEY_CACHED_RELEASES}_${repo}`,
      JSON.stringify(releases.slice(0, 15)),
    );
  },

  async getDownloadRecord(key: string): Promise<StoredDownloadRecord | null> {
    const db = await getTeleDriveDatabase();
    if (db) {
      const row = await db.getFirstAsync<any>(
        'SELECT * FROM update_downloads WHERE release_id = ?',
        [key],
      );
      if (!row) return null;
      return {
        key: row.release_id,
        version: row.version,
        localUri: row.local_uri,
        sha256: row.sha256 || null,
        fileSizeBytes: Number(row.file_size_bytes),
        verified: row.verified === 1,
        resumeData: row.resume_data ?? null,
        updatedAt: Number(row.updated_at),
      };
    }
    if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
      try {
        const raw = localStorage.getItem(WEB_DOWNLOADS_KEY);
        const list: StoredDownloadRecord[] = raw ? JSON.parse(raw) : [];
        return list.find((item) => item.key === key) ?? null;
      } catch {
        return null;
      }
    }
    return null;
  },

  async saveDownloadRecord(record: StoredDownloadRecord): Promise<void> {
    const db = await getTeleDriveDatabase();
    if (db) {
      await db.runAsync(
        `INSERT OR REPLACE INTO update_downloads
         (release_id, version, local_uri, sha256, file_size_bytes, verified, resume_data, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          record.key,
          record.version,
          record.localUri,
          record.sha256 ?? '',
          record.fileSizeBytes,
          record.verified ? 1 : 0,
          record.resumeData,
          record.updatedAt,
        ],
      );
      return;
    }
    if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(WEB_DOWNLOADS_KEY);
      const list: StoredDownloadRecord[] = raw ? JSON.parse(raw) : [];
      const filtered = list.filter((i) => i.key !== record.key);
      filtered.push(record);
      localStorage.setItem(WEB_DOWNLOADS_KEY, JSON.stringify(filtered));
    }
  },

  async deleteDownloadRecord(key: string): Promise<void> {
    const db = await getTeleDriveDatabase();
    if (db) {
      await db.runAsync('DELETE FROM update_downloads WHERE release_id = ?', [key]);
      return;
    }
    if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(WEB_DOWNLOADS_KEY);
      const list: StoredDownloadRecord[] = raw ? JSON.parse(raw) : [];
      localStorage.setItem(
        WEB_DOWNLOADS_KEY,
        JSON.stringify(list.filter((i) => i.key !== key)),
      );
    }
  },

  async appendLog(
    level: UpdateLogEntry['level'],
    status: UpdateStatus,
    message: string,
  ): Promise<void> {
    const entry: UpdateLogEntry = {
      id: `ulog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      level,
      status,
      message,
      createdAt: Date.now(),
    };
    logger[level]('UpdateManager', `[${status}] ${message}`);

    const db = await getTeleDriveDatabase();
    if (db) {
      await db.runAsync(
        `INSERT INTO update_logs (id, level, status, message, meta, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [entry.id, entry.level, entry.status, entry.message, null, entry.createdAt],
      );
      await db.runAsync(
        `DELETE FROM update_logs WHERE id NOT IN (
           SELECT id FROM update_logs ORDER BY created_at DESC LIMIT 80
         )`,
      );
      return;
    }
    if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
      try {
        const raw = localStorage.getItem(WEB_LOGS_KEY);
        const list: UpdateLogEntry[] = raw ? JSON.parse(raw) : [];
        list.unshift(entry);
        localStorage.setItem(WEB_LOGS_KEY, JSON.stringify(list.slice(0, 80)));
      } catch {
        // Ignore storage quota error
      }
    }
  },

  async listLogs(limit = 25): Promise<UpdateLogEntry[]> {
    const db = await getTeleDriveDatabase();
    if (db) {
      const rows = await db.getAllAsync<any>(
        'SELECT * FROM update_logs ORDER BY created_at DESC LIMIT ?',
        [limit],
      );
      return rows.map((r) => ({
        id: r.id,
        level: r.level,
        status: r.status,
        message: r.message,
        createdAt: Number(r.created_at),
      }));
    }
    if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
      try {
        const raw = localStorage.getItem(WEB_LOGS_KEY);
        const list: UpdateLogEntry[] = raw ? JSON.parse(raw) : [];
        return list.slice(0, limit);
      } catch {
        return [];
      }
    }
    return [];
  },
};
