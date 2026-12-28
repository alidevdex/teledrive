export type FileCategory = 'documents' | 'images' | 'videos' | 'audio' | 'archives';

export interface StoredFile {
  id: string;
  folderId: string | null;
  name: string;
  extension: string;
  category: FileCategory;
  sizeBytes: number;
  sha256: string;
  telegramChatId: string | null;
  telegramMessageId: number | null;
  telegramFileId: string | null;
  ivBase64?: string | null;
  isEncrypted: boolean;
  createdAt: number;
  modifiedAt: number;
  lastOpenedAt: number | null;
}

export interface StorageFolder {
  id: string;
  parentId: string | null;
  name: string;
  createdAt: number;
  modifiedAt: number;
}

export interface EncryptionMetadata {
  fileId: string;
  algorithm: 'AES-256-GCM';
  ivBase64: string;
  keyAlias: string;
  plaintextSha256: string;
  ciphertextSha256: string;
  version: number;
}

export interface RecoveryMetadata {
  version: number;
  channelId: string;
  manifestMessageId: number | null;
  updatedAt: number;
}

export type TelegramConnectionStatus =
  | 'connected'
  | 'disconnected'
  | 'reconnecting'
  | 'session_expired'
  | 'connection_error';

export interface StorageAccount {
  connected: boolean;
  connectionStatus?: TelegramConnectionStatus;
  displayName: string | null;
  firstName?: string | null;
  lastName?: string | null;
  username?: string | null;
  phoneNumber?: string | null;
  profilePhotoUri?: string | null;
  userId: string | null;
  storageChannelId: string | null;
  storageChannelTitle?: string | null;
  lastConnectedAt?: number | null;
  sessionAvailable?: boolean;
}

export type TransferStatus = 'queued' | 'encrypting' | 'uploading' | 'downloading' | 'completed' | 'failed' | 'cancelled';

export interface UploadTask {
  id: string;
  localUri: string;
  fileName: string;
  sizeBytes: number;
  sha256: string | null;
  status: TransferStatus;
  progress: number;
  errorMessage: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface DownloadTask {
  id: string;
  fileId: string;
  destinationUri: string;
  status: TransferStatus;
  progress: number;
  errorMessage: string | null;
  createdAt: number;
  updatedAt: number;
}

export type BackupFrequency = 'daily' | 'weekly' | 'monthly';
export type BackupDestinationMode = 'telegram' | 'local' | 'both';

export interface TeleDriveSettings {
  wifiOnlyUploads: boolean;
  autoRetryUploads: boolean;
  backgroundUploads: boolean;
  uploadNotifications: boolean;
  autoUploadEnabled: boolean;
  wifiOnlyDownloads: boolean;
  autoRetryDownloads: boolean;
  backgroundDownloads: boolean;
  downloadNotifications: boolean;
  autoBackupEnabled: boolean;
  backupFrequency: BackupFrequency;
  wifiOnlyBackup: boolean;
  backupDestination: BackupDestinationMode;
  backupNotifications: boolean;
  backupPasswordConfigured: boolean;
  recoveryKeyConfigured: boolean;
  lastBackupAt: number | null;
  lastAutoBackupCheckAt: number | null;
  proxyEnabled: boolean;
  proxyType: 'SOCKS5' | 'HTTP' | 'MTProto';
  proxyHost: string;
  proxyPort: number | null;
  language: 'system' | 'en' | 'ar';
  themeMode: 'dark' | 'light' | 'system';
}

export const DEFAULT_TELEDRIVE_SETTINGS: TeleDriveSettings = {
  wifiOnlyUploads: false,
  autoRetryUploads: true,
  backgroundUploads: true,
  uploadNotifications: true,
  autoUploadEnabled: false,
  wifiOnlyDownloads: false,
  autoRetryDownloads: true,
  backgroundDownloads: true,
  downloadNotifications: true,
  autoBackupEnabled: false,
  backupFrequency: 'weekly',
  wifiOnlyBackup: true,
  backupDestination: 'telegram',
  backupNotifications: true,
  backupPasswordConfigured: false,
  recoveryKeyConfigured: false,
  lastBackupAt: null,
  lastAutoBackupCheckAt: null,
  proxyEnabled: false,
  proxyType: 'SOCKS5',
  proxyHost: '',
  proxyPort: null,
  language: 'system',
  themeMode: 'dark',
};
