import {
  BackupDestinationMode,
  StorageFolder,
  StoredFile,
} from '@teledrive/domain';

export const BACKUP_FORMAT_VERSION = 1;
export const BACKUP_ALGORITHM = 'AES-256-GCM' as const;

export type BackupVerificationStatus =
  | 'verified'
  | 'unverified'
  | 'failed'
  | 'corrupted';

export type BackupRecordDestination =
  | 'telegram'
  | 'local'
  | 'telegram_and_local';

/**
 * Non-secret backup record stored locally in `backup_records` or discovered
 * from the private Telegram Storage Channel. Never contains decrypted file
 * names, folder names, or item counts before successful authentication.
 */
export interface BackupRecord {
  id: string;
  name: string;
  createdAt: number;
  sizeBytes: number;
  destination: BackupRecordDestination;
  formatVersion: number;
  algorithm: 'AES-256-GCM';
  verificationStatus: BackupVerificationStatus;
  localFilePath: string | null;
  telegramChatId: string | null;
  telegramMessageId: number | null;
  telegramFileId: string | null;
  fileSha256: string;
  verifiedAt: number | null;
}

/**
 * Decrypted manifest payload held exclusively in ephemeral memory after
 * successful Backup Password or Recovery Key authentication.
 */
export interface BackupManifest {
  formatVersion: number;
  backupId: string;
  createdAt: number;
  vaultKeyBase64?: string | null;
  folders: StorageFolder[];
  files: StoredFile[];
}

export type BackupCreationStage =
  | 'preparing'
  | 'encrypting'
  | 'uploading'
  | 'saving_local'
  | 'verifying'
  | 'completed'
  | 'failed';

export interface BackupCreationProgress {
  stage: BackupCreationStage;
  progress: number;
  message: string;
}

export interface RestorePreviewSummary {
  backupId: string;
  backupCreatedAt: number;
  fileCount: number;
  folderCount: number;
  totalIndexedSizeBytes: number;
  availableTelegramReferences: number;
  missingFiles: number;
  duplicateRecords: number;
}

export type RestoreMode = 'merge' | 'replace';

export type RestoreStage =
  | 'downloading_backup'
  | 'authenticating_backup'
  | 'decrypting_metadata'
  | 'validating_manifest'
  | 'checking_telegram_references'
  | 'rebuilding_library'
  | 'verifying_restoration'
  | 'completed'
  | 'failed';

export interface RestoreProgressUpdate {
  stage: RestoreStage;
  progress: number;
  detail?: string;
}

export interface RestoreResultSummary {
  backupId: string;
  mode: RestoreMode;
  status: 'completed' | 'failed';
  restoredFiles: number;
  restoredFolders: number;
  missingTelegramFiles: number;
  unavailableReferences: number;
  duplicatesSkipped: number;
  failedRecords: number;
  errorMessage?: string;
}

export interface DiscoveryResult {
  backups: BackupRecord[];
  telegramConnected: boolean;
  channelAvailable: boolean;
  errorCode?:
    | 'TELEGRAM_DISCONNECTED'
    | 'MISSING_STORAGE_CHANNEL'
    | 'NETWORK_ERROR'
    | 'UNKNOWN_ERROR';
  errorMessage?: string;
}

export function mapSettingDestinationToRecord(
  mode: BackupDestinationMode,
): BackupRecordDestination {
  if (mode === 'both') return 'telegram_and_local';
  return mode;
}
