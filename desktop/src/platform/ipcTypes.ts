export type DesktopFileCategory = 'documents' | 'images' | 'videos' | 'audio' | 'archives';

export interface DesktopStoredFile {
  id: string;
  folderId: string | null;
  name: string;
  extension: string;
  category: DesktopFileCategory;
  sizeBytes: number;
  sha256: string;
  ivBase64: string;
  encryptedLocalPath: string;
  telegramChatId: string | null;
  telegramMessageId: number | null;
  isEncrypted: boolean;
  createdAt: number;
  modifiedAt: number;
  lastOpenedAt: number | null;
}

export interface DesktopWatchedFolder {
  path: string;
  name: string;
  enabled: boolean;
  status: 'idle' | 'syncing' | 'synced' | 'error';
  syncedCount: number;
  lastSyncAt: number | null;
  lastError: string | null;
}

export interface DesktopSettings {
  autoUploadEnabled: boolean;
  downloadDirectory: string;
  proxyEnabled: boolean;
  proxyType: 'SOCKS5' | 'HTTP' | 'MTProto';
  proxyHost: string;
  proxyPort: number | null;
  language: 'en' | 'ar';
  themeMode: 'dark' | 'light';
}

export interface DesktopStateSnapshot {
  files: DesktopStoredFile[];
  watchedFolders: DesktopWatchedFolder[];
  settings: DesktopSettings;
  platform: string;
  tdlibAvailable: boolean;
}

export interface TeleDriveDesktopAPI {
  getState: () => Promise<DesktopStateSnapshot>;
  pickFilesToUpload: () => Promise<{ uploaded: number; deduplicated: number }>;
  uploadPaths: (paths: string[]) => Promise<{ uploaded: number; deduplicated: number }>;
  downloadFile: (fileId: string) => Promise<{ savedPath: string }>;
  deleteFiles: (fileIds: string[]) => Promise<void>;
  renameFile: (fileId: string, nextName: string) => Promise<void>;
  pickDownloadDirectory: () => Promise<string | null>;
  addWatchedFolder: () => Promise<DesktopWatchedFolder | null>;
  removeWatchedFolder: (folderPath: string) => Promise<void>;
  updateSettings: (patch: Partial<DesktopSettings>) => Promise<DesktopSettings>;
  getPathForFile: (file: File) => string;
  onStateChanged: (cb: (snapshot: DesktopStateSnapshot) => void) => () => void;
}
