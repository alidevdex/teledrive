import { Platform } from 'react-native';

import {
  DEFAULT_TELEDRIVE_SETTINGS,
  StorageAccount,
  StorageFolder,
  StoredFile,
  TeleDriveSettings,
} from '@/domain/models';

/**
 * Strictly development-only, web-only UI preview guard.
 *
 * Returns true ONLY when running inside a web browser AND explicitly launched
 * with EXPO_PUBLIC_WEB_PREVIEW=true (e.g. `npm run preview:web`).
 * Always returns false on Android and iOS native builds so Telegram
 * authentication and real storage remain strictly mandatory on devices.
 */
export function isWebPreviewMode(): boolean {
  return (
    Platform.OS === 'web' &&
    typeof process !== 'undefined' &&
    process.env?.EXPO_PUBLIC_WEB_PREVIEW === 'true'
  );
}

const NOW = Date.now();
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export const PREVIEW_ACCOUNT: StorageAccount = {
  connected: true,
  connectionStatus: 'connected',
  displayName: 'TeleDrive Preview',
  firstName: 'TeleDrive',
  lastName: 'Preview',
  username: 'preview_mode',
  phoneNumber: null,
  profilePhotoUri: null,
  userId: 'preview-user',
  storageChannelId: null,
  storageChannelTitle: 'Preview Vault (Mock)',
  lastConnectedAt: NOW - 2 * HOUR,
  sessionAvailable: false,
};

export const PREVIEW_FOLDERS: StorageFolder[] = [
  {
    id: 'preview-folder-work',
    parentId: null,
    name: 'Work Docs',
    createdAt: NOW - 28 * DAY,
    modifiedAt: NOW - 3 * HOUR,
  },
  {
    id: 'preview-folder-photos',
    parentId: null,
    name: 'Photos',
    createdAt: NOW - 45 * DAY,
    modifiedAt: NOW - 1 * DAY,
  },
  {
    id: 'preview-folder-media',
    parentId: null,
    name: 'Videos & Audio',
    createdAt: NOW - 19 * DAY,
    modifiedAt: NOW - 4 * DAY,
  },
  {
    id: 'preview-folder-backups',
    parentId: null,
    name: 'Archives',
    createdAt: NOW - 60 * DAY,
    modifiedAt: NOW - 9 * DAY,
  },
];

export const PREVIEW_FILES: StoredFile[] = [
  {
    id: 'preview-file-1',
    folderId: 'preview-folder-work',
    name: 'TeleDrive Architecture Notes',
    extension: 'pdf',
    category: 'documents',
    sizeBytes: 4_820_000,
    sha256: 'preview-sha-001',
    telegramChatId: null,
    telegramMessageId: 1001,
    telegramFileId: 'preview-tg-1',
    isEncrypted: true,
    createdAt: NOW - 2 * DAY,
    modifiedAt: NOW - 2 * HOUR,
    lastOpenedAt: NOW - 35 * 60 * 1000,
  },
  {
    id: 'preview-file-2',
    folderId: 'preview-folder-photos',
    name: 'Baghdad Sunset Panorama',
    extension: 'jpg',
    category: 'images',
    sizeBytes: 18_400_000,
    sha256: 'preview-sha-002',
    telegramChatId: null,
    telegramMessageId: 1002,
    telegramFileId: 'preview-tg-2',
    isEncrypted: true,
    createdAt: NOW - 3 * DAY,
    modifiedAt: NOW - 5 * HOUR,
    lastOpenedAt: NOW - 3 * HOUR,
  },
  {
    id: 'preview-file-3',
    folderId: 'preview-folder-media',
    name: 'Product Demo Walkthrough',
    extension: 'mp4',
    category: 'videos',
    sizeBytes: 142_600_000,
    sha256: 'preview-sha-003',
    telegramChatId: null,
    telegramMessageId: 1003,
    telegramFileId: 'preview-tg-3',
    isEncrypted: true,
    createdAt: NOW - 5 * DAY,
    modifiedAt: NOW - 1 * DAY,
    lastOpenedAt: NOW - 20 * HOUR,
  },
  {
    id: 'preview-file-4',
    folderId: 'preview-folder-media',
    name: 'Design Review Recording',
    extension: 'm4a',
    category: 'audio',
    sizeBytes: 24_300_000,
    sha256: 'preview-sha-004',
    telegramChatId: null,
    telegramMessageId: 1004,
    telegramFileId: 'preview-tg-4',
    isEncrypted: true,
    createdAt: NOW - 6 * DAY,
    modifiedAt: NOW - 2 * DAY,
    lastOpenedAt: NOW - 2 * DAY,
  },
  {
    id: 'preview-file-5',
    folderId: 'preview-folder-photos',
    name: 'UI Moodboard Cream',
    extension: 'png',
    category: 'images',
    sizeBytes: 12_900_000,
    sha256: 'preview-sha-005',
    telegramChatId: null,
    telegramMessageId: null,
    telegramFileId: null,
    isEncrypted: false,
    createdAt: NOW - 1 * DAY,
    modifiedAt: NOW - 4 * HOUR,
    lastOpenedAt: NOW - 4 * HOUR,
  },
  {
    id: 'preview-file-6',
    folderId: 'preview-folder-work',
    name: 'Release Checklist v0.0.6',
    extension: 'docx',
    category: 'documents',
    sizeBytes: 2_150_000,
    sha256: 'preview-sha-006',
    telegramChatId: null,
    telegramMessageId: 1006,
    telegramFileId: 'preview-tg-6',
    isEncrypted: true,
    createdAt: NOW - 8 * DAY,
    modifiedAt: NOW - 6 * DAY,
    lastOpenedAt: NOW - 5 * DAY,
  },
  {
    id: 'preview-file-7',
    folderId: 'preview-folder-backups',
    name: 'Assets Bundle Dec 2026',
    extension: 'zip',
    category: 'archives',
    sizeBytes: 68_500_000,
    sha256: 'preview-sha-007',
    telegramChatId: null,
    telegramMessageId: 1007,
    telegramFileId: 'preview-tg-7',
    isEncrypted: true,
    createdAt: NOW - 12 * DAY,
    modifiedAt: NOW - 9 * DAY,
    lastOpenedAt: null,
  },
  {
    id: 'preview-file-8',
    folderId: null,
    name: 'Quick Voice Note',
    extension: 'mp3',
    category: 'audio',
    sizeBytes: 5_400_000,
    sha256: 'preview-sha-008',
    telegramChatId: null,
    telegramMessageId: null,
    telegramFileId: null,
    isEncrypted: false,
    createdAt: NOW - 10 * HOUR,
    modifiedAt: NOW - 10 * HOUR,
    lastOpenedAt: NOW - 9 * HOUR,
  },
];

export const PREVIEW_SETTINGS: TeleDriveSettings = {
  ...DEFAULT_TELEDRIVE_SETTINGS,
  language: 'en',
  themeMode: 'light',
  autoUploadEnabled: true,
  backupFrequency: 'weekly',
  backupPasswordConfigured: true,
  recoveryKeyConfigured: true,
  lastBackupAt: NOW - 6 * HOUR,
};

export const PREVIEW_BACKUP_RECORDS = [
  {
    id: 'preview-bkp-1',
    name: 'teledrive-backup-2026-12-30-013000.tdbackup',
    createdAt: NOW - 6 * HOUR,
    sizeBytes: 1_840_000,
    destination: 'telegram' as const,
    formatVersion: 1,
    algorithm: 'AES-256-GCM' as const,
    verificationStatus: 'verified' as const,
    localFilePath: null,
    telegramChatId: null,
    telegramMessageId: 4012,
    telegramFileId: 'preview-bkp-tg-1',
    fileSha256: 'preview-backup-sha256-001',
    verifiedAt: NOW - 6 * HOUR,
  },
  {
    id: 'preview-bkp-2',
    name: 'teledrive-backup-2026-12-23-091500.tdbackup',
    createdAt: NOW - 7 * DAY,
    sizeBytes: 1_620_000,
    destination: 'telegram_and_local' as const,
    formatVersion: 1,
    algorithm: 'AES-256-GCM' as const,
    verificationStatus: 'verified' as const,
    localFilePath: null,
    telegramChatId: null,
    telegramMessageId: 3890,
    telegramFileId: 'preview-bkp-tg-2',
    fileSha256: 'preview-backup-sha256-002',
    verifiedAt: NOW - 7 * DAY,
  },
];
