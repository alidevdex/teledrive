import fs from 'fs';
import os from 'os';
import path from 'path';

import type {
  DesktopSettings,
  DesktopStoredFile,
  DesktopWatchedFolder,
} from '../platform/ipcTypes';

interface PersistedVaultData {
  files: DesktopStoredFile[];
  watchedFolders: DesktopWatchedFolder[];
  settings: DesktopSettings;
}

function defaultDownloadDir(): string {
  return path.join(os.homedir(), 'Downloads', 'TeleDrive');
}

export class DesktopVaultStore {
  private readonly storePath: string;
  private data: PersistedVaultData;

  constructor(userDataDir: string) {
    this.storePath = path.join(userDataDir, 'teledrive-desktop-vault.json');
    this.data = this.loadFromDisk();
  }

  private loadFromDisk(): PersistedVaultData {
    const fallback: PersistedVaultData = {
      files: [],
      watchedFolders: [],
      settings: {
        autoUploadEnabled: false,
        downloadDirectory: defaultDownloadDir(),
        proxyEnabled: false,
        proxyType: 'SOCKS5',
        proxyHost: '',
        proxyPort: null,
        language: 'en',
        themeMode: 'dark',
      },
    };
    try {
      if (!fs.existsSync(this.storePath)) return fallback;
      const parsed = JSON.parse(fs.readFileSync(this.storePath, 'utf8'));
      return {
        files: Array.isArray(parsed.files) ? parsed.files : [],
        watchedFolders: Array.isArray(parsed.watchedFolders) ? parsed.watchedFolders : [],
        settings: { ...fallback.settings, ...(parsed.settings ?? {}) },
      };
    } catch {
      return fallback;
    }
  }

  private persist(): void {
    fs.mkdirSync(path.dirname(this.storePath), { recursive: true });
    const tmp = `${this.storePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf8');
    fs.renameSync(tmp, this.storePath);
  }

  getFiles(): DesktopStoredFile[] {
    return [...this.data.files].sort((a, b) => b.modifiedAt - a.modifiedAt);
  }

  getFileById(id: string): DesktopStoredFile | null {
    return this.data.files.find((f) => f.id === id) ?? null;
  }

  findDuplicateBySha256(sha256: string): DesktopStoredFile | null {
    return this.data.files.find((f) => f.sha256 === sha256 && f.isEncrypted) ?? null;
  }

  addFile(file: DesktopStoredFile): void {
    this.data.files.push(file);
    this.persist();
  }

  renameFile(fileId: string, nextName: string): void {
    const clean = nextName.trim();
    if (!clean) return;
    const item = this.data.files.find((f) => f.id === fileId);
    if (item) {
      item.name = clean;
      item.modifiedAt = Date.now();
      this.persist();
    }
  }

  deleteFiles(fileIds: string[]): DesktopStoredFile[] {
    const idSet = new Set(fileIds);
    const removed = this.data.files.filter((f) => idSet.has(f.id));
    this.data.files = this.data.files.filter((f) => !idSet.has(f.id));
    this.persist();
    return removed;
  }

  getWatchedFolders(): DesktopWatchedFolder[] {
    return [...this.data.watchedFolders];
  }

  addWatchedFolder(folderPath: string): DesktopWatchedFolder {
    const existing = this.data.watchedFolders.find((f) => f.path === folderPath);
    if (existing) return existing;
    const entry: DesktopWatchedFolder = {
      path: folderPath,
      name: path.basename(folderPath) || folderPath,
      enabled: true,
      status: 'idle',
      syncedCount: 0,
      lastSyncAt: null,
      lastError: null,
    };
    this.data.watchedFolders.push(entry);
    this.persist();
    return entry;
  }

  updateWatchedFolder(
    folderPath: string,
    patch: Partial<DesktopWatchedFolder>,
  ): void {
    const item = this.data.watchedFolders.find((f) => f.path === folderPath);
    if (item) {
      Object.assign(item, patch);
      this.persist();
    }
  }

  removeWatchedFolder(folderPath: string): void {
    this.data.watchedFolders = this.data.watchedFolders.filter(
      (f) => f.path !== folderPath,
    );
    this.persist();
  }

  getSettings(): DesktopSettings {
    return { ...this.data.settings };
  }

  updateSettings(patch: Partial<DesktopSettings>): DesktopSettings {
    this.data.settings = { ...this.data.settings, ...patch };
    this.persist();
    return this.getSettings();
  }
}
