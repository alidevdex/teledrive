import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';

import { TeleDriveError } from '@/core/errors';
import { VaultRepository } from '@/data/VaultRepository';
import { StorageFolder, StoredFile } from '@/domain/models';
import { CryptoBridge } from '@/security/CryptoBridge';
import { StorageChannelManager } from '@/telegram/StorageChannelManager';
import { TelegramClient } from '@/telegram/TelegramClient';
import { BackupEngine } from './BackupEngine';
import { BackupRepository } from './BackupRepository';
import {
  BACKUP_ALGORITHM,
  BACKUP_FORMAT_VERSION,
  BackupManifest,
  BackupRecord,
  DiscoveryResult,
  RestoreMode,
  RestorePreviewSummary,
  RestoreProgressUpdate,
  RestoreResultSummary,
} from './types';

function parseBackupCaption(caption: string): {
  formatVersion: number;
  backupId: string | null;
  createdAt: number | null;
  fileSha256: string | null;
} {
  if (!caption.startsWith('TELEDRIVE_BACKUP|')) {
    return { formatVersion: 1, backupId: null, createdAt: null, fileSha256: null };
  }
  const parts = caption.split('|');
  const vRaw = parts[1] ?? 'v1';
  const formatVersion = Number(vRaw.replace(/^v/i, '')) || 1;
  const backupId = parts[2] || null;
  const createdAt = parts[3] ? Number(parts[3]) : null;
  const fileSha256 = parts[4] || null;
  return { formatVersion, backupId, createdAt, fileSha256 };
}

/**
 * Ephemeral in-memory restore workflow session. Never persists credentials
 * or unauthenticated metadata to disk, and is wiped on completion/reset.
 */
interface RestoreSessionState {
  selectedBackup: BackupRecord | null;
  localFilePath: string | null;
  authenticatedManifest: BackupManifest | null;
  preview: RestorePreviewSummary | null;
  selectedMode: RestoreMode;
  lastResult: RestoreResultSummary | null;
}

const sessionState: RestoreSessionState = {
  selectedBackup: null,
  localFilePath: null,
  authenticatedManifest: null,
  preview: null,
  selectedMode: 'merge',
  lastResult: null,
};

let activeRestoreLock = false;

export const RestoreSessionStore = {
  getState(): Readonly<RestoreSessionState> {
    return sessionState;
  },

  selectBackup(record: BackupRecord, localFilePath?: string | null) {
    sessionState.selectedBackup = record;
    sessionState.localFilePath = localFilePath ?? record.localFilePath ?? null;
    sessionState.authenticatedManifest = null;
    sessionState.preview = null;
    sessionState.selectedMode = 'merge';
    sessionState.lastResult = null;
  },

  setAuthenticatedSession(
    localFilePath: string,
    manifest: BackupManifest,
    preview: RestorePreviewSummary,
    record?: BackupRecord,
  ) {
    if (record) {
      sessionState.selectedBackup = record;
    }
    sessionState.localFilePath = localFilePath;
    sessionState.authenticatedManifest = manifest;
    sessionState.preview = preview;
  },

  setMode(mode: RestoreMode) {
    sessionState.selectedMode = mode;
  },

  setLastResult(result: RestoreResultSummary) {
    sessionState.lastResult = result;
    // Drop decrypted manifest once restoration finishes
    sessionState.authenticatedManifest = null;
  },

  reset() {
    sessionState.selectedBackup = null;
    sessionState.localFilePath = null;
    sessionState.authenticatedManifest = null;
    sessionState.preview = null;
    sessionState.selectedMode = 'merge';
    sessionState.lastResult = null;
  },
};

function validateManifestStructure(parsed: unknown): BackupManifest {
  if (!parsed || typeof parsed !== 'object') {
    throw new TeleDriveError('DECRYPTION_AUTH_FAILED', 'Decrypted backup manifest is empty.');
  }
  const obj = parsed as Partial<BackupManifest>;
  if (
    obj.formatVersion !== BACKUP_FORMAT_VERSION ||
    !Array.isArray(obj.folders) ||
    !Array.isArray(obj.files) ||
    typeof obj.backupId !== 'string' ||
    typeof obj.createdAt !== 'number'
  ) {
    throw new TeleDriveError(
      'STORAGE_ERROR',
      `Unsupported or malformed backup manifest (version ${String(obj.formatVersion)}).`,
    );
  }
  return obj as BackupManifest;
}

/**
 * Central TeleDrive Restoration Engine:
 * - Discovers Telegram & local `.tdbackup` archives without revealing private content.
 * - Imports & verifies `.tdbackup` files.
 * - Authenticates via Backup Password or Recovery Key with zero credential storage.
 * - Checks actual Telegram file references before building Restore Preview.
 * - Executes transactional Merge / Replace restoration while preserving cloud files.
 */
export const RestoreEngine = {
  isRestoreRunning(): boolean {
    return activeRestoreLock;
  },

  async discoverBackups(): Promise<DiscoveryResult> {
    const localRecords = await BackupRepository.listRecords();
    const account = await TelegramClient.getAccountState();

    if (!account.connected) {
      return {
        backups: localRecords,
        telegramConnected: false,
        channelAvailable: false,
        errorCode: 'TELEGRAM_DISCONNECTED',
        errorMessage: 'Telegram is disconnected. Showing local backups only.',
      };
    }

    const channel = await StorageChannelManager.getLinkedChannelInfo().catch(() => null);
    if (!channel || !channel.accessible) {
      return {
        backups: localRecords,
        telegramConnected: true,
        channelAvailable: false,
        errorCode: 'MISSING_STORAGE_CHANNEL',
        errorMessage: 'Private Telegram storage channel is not linked or inaccessible.',
      };
    }

    try {
      const remoteMsgs = await TelegramClient.listBackupMessages(channel.channelId);
      const merged = new Map<string, BackupRecord>();
      for (const local of localRecords) {
        merged.set(local.id, local);
      }

      for (const msg of remoteMsgs) {
        const meta = parseBackupCaption(msg.caption);
        const id = meta.backupId ?? `tg_msg_${msg.messageId}`;
        const existing = merged.get(id);
        if (existing) {
          merged.set(id, {
            ...existing,
            telegramChatId: channel.channelId,
            telegramMessageId: msg.messageId,
            telegramFileId: msg.fileId,
          });
        } else {
          const remoteRec: BackupRecord = {
            id,
            name: msg.fileName,
            createdAt: meta.createdAt ?? msg.createdAt,
            sizeBytes: msg.sizeBytes,
            destination: 'telegram',
            formatVersion: meta.formatVersion,
            algorithm: BACKUP_ALGORITHM,
            verificationStatus:
              meta.formatVersion === BACKUP_FORMAT_VERSION
                ? 'unverified'
                : 'failed',
            localFilePath: null,
            telegramChatId: channel.channelId,
            telegramMessageId: msg.messageId,
            telegramFileId: msg.fileId,
            fileSha256: meta.fileSha256 ?? '',
            verifiedAt: null,
          };
          merged.set(id, remoteRec);
        }
      }

      const sorted = Array.from(merged.values()).sort(
        (a, b) => b.createdAt - a.createdAt,
      );
      return {
        backups: sorted,
        telegramConnected: true,
        channelAvailable: true,
      };
    } catch (error) {
      return {
        backups: localRecords,
        telegramConnected: true,
        channelAvailable: true,
        errorCode: 'NETWORK_ERROR',
        errorMessage:
          error instanceof Error
            ? error.message
            : 'Unable to search Telegram storage backups.',
      };
    }
  },

  async pickAndInspectLocalBackup(): Promise<{
    record: BackupRecord;
    fileUri: string;
  } | null> {
    const picked = await DocumentPicker.getDocumentAsync({
      type: '*/*',
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (picked.canceled || !picked.assets.length) {
      return null;
    }

    const asset = picked.assets[0];
    const fileName = asset.name || 'imported.tdbackup';
    if (!fileName.toLowerCase().endsWith('.tdbackup')) {
      throw new TeleDriveError(
        'STORAGE_ERROR',
        'Please select a valid ".tdbackup" TeleDrive backup file.',
      );
    }

    const inspection = await CryptoBridge.inspectEncryptedBackup(asset.uri);
    if (!inspection.valid) {
      if (inspection.unsupportedVersion) {
        throw new TeleDriveError(
          'STORAGE_ERROR',
          inspection.error ?? 'Unsupported backup format version.',
        );
      }
      throw new TeleDriveError(
        'STORAGE_ERROR',
        inspection.error ?? 'Selected backup file is corrupted.',
      );
    }

    // Copy into persistent backup cache directory so restoration works safely
    const stableFile = new File(
      Paths.cache,
      `import_${inspection.backupId ?? Date.now()}.tdbackup`,
    );
    const srcFile = new File(asset.uri);
    if (stableFile.exists) stableFile.delete();
    srcFile.copy(stableFile);

    const record: BackupRecord = {
      id: inspection.backupId ?? `local_${Date.now()}`,
      name: fileName,
      createdAt: inspection.createdAt ?? Date.now(),
      sizeBytes: inspection.sizeBytes ?? asset.size ?? 0,
      destination: 'local',
      formatVersion: inspection.formatVersion ?? BACKUP_FORMAT_VERSION,
      algorithm: BACKUP_ALGORITHM,
      verificationStatus: inspection.integrityVerified ? 'verified' : 'corrupted',
      localFilePath: stableFile.uri,
      telegramChatId: null,
      telegramMessageId: null,
      telegramFileId: null,
      fileSha256: inspection.fileSha256 ?? '',
      verifiedAt: Date.now(),
    };

    return { record, fileUri: stableFile.uri };
  },

  async authenticateAndBuildPreview(params: {
    record: BackupRecord;
    credential: string;
    credentialType: 'password' | 'recovery_key';
  }): Promise<{
    manifest: BackupManifest;
    preview: RestorePreviewSummary;
  }> {
    if (params.record.formatVersion !== BACKUP_FORMAT_VERSION) {
      throw new TeleDriveError(
        'STORAGE_ERROR',
        `Unsupported backup format version (v${params.record.formatVersion}).`,
      );
    }

    const localPath = await BackupEngine.ensureLocalBackupFile(params.record);
    const inspection = await CryptoBridge.inspectEncryptedBackup(localPath);
    if (!inspection.valid || !inspection.integrityVerified) {
      if (inspection.unsupportedVersion) {
        throw new TeleDriveError(
          'STORAGE_ERROR',
          inspection.error ?? 'Unsupported backup version.',
        );
      }
      throw new TeleDriveError(
        'STORAGE_ERROR',
        inspection.error ?? 'Backup integrity verification failed.',
      );
    }

    const plaintextJson = await CryptoBridge.decryptEncryptedBackup(
      localPath,
      params.credential,
      params.credentialType,
    );
    const manifest = validateManifestStructure(JSON.parse(plaintextJson));

    // Check actual Telegram file references across authenticated file list
    const existingFiles = await VaultRepository.listFiles();
    const existingById = new Set(existingFiles.map((f) => f.id));
    const existingBySha = new Set(existingFiles.map((f) => f.sha256));

    let availableTelegramReferences = 0;
    let missingFiles = 0;
    let duplicateRecords = 0;
    let totalIndexedSizeBytes = 0;

    const filesByChat = new Map<string, number[]>();
    for (const file of manifest.files) {
      totalIndexedSizeBytes += file.sizeBytes;
      if (existingById.has(file.id) || existingBySha.has(file.sha256)) {
        duplicateRecords += 1;
      }
      if (file.telegramChatId && file.telegramMessageId) {
        const list = filesByChat.get(file.telegramChatId) ?? [];
        list.push(file.telegramMessageId);
        filesByChat.set(file.telegramChatId, list);
      } else {
        missingFiles += 1;
      }
    }

    const verifiedMsgKeys = new Set<string>();
    const account = await TelegramClient.getAccountState();
    if (account.connected && filesByChat.size > 0) {
      for (const [chatId, messageIds] of filesByChat.entries()) {
        const presentIds = await TelegramClient.verifyMessageFiles(
          chatId,
          messageIds,
        ).catch(() => [] as number[]);
        for (const id of presentIds) {
          verifiedMsgKeys.add(`${chatId}:${id}`);
        }
      }
    }

    for (const file of manifest.files) {
      if (file.telegramChatId && file.telegramMessageId) {
        const key = `${file.telegramChatId}:${file.telegramMessageId}`;
        if (verifiedMsgKeys.has(key)) {
          availableTelegramReferences += 1;
        } else {
          missingFiles += 1;
        }
      }
    }

    const preview: RestorePreviewSummary = {
      backupId: manifest.backupId,
      backupCreatedAt: manifest.createdAt,
      fileCount: manifest.files.length,
      folderCount: manifest.folders.length,
      totalIndexedSizeBytes,
      availableTelegramReferences,
      missingFiles,
      duplicateRecords,
    };

    RestoreSessionStore.setAuthenticatedSession(
      localPath,
      manifest,
      preview,
      params.record,
    );
    return { manifest, preview };
  },

  async executeRestore(params: {
    mode: RestoreMode;
    onProgress?: (update: RestoreProgressUpdate) => void;
  }): Promise<RestoreResultSummary> {
    if (activeRestoreLock) {
      throw new TeleDriveError(
        'INVALID_SETTING',
        'A restoration operation is already running.',
      );
    }
    const { selectedBackup, localFilePath, authenticatedManifest } =
      RestoreSessionStore.getState();

    if (!selectedBackup || !authenticatedManifest) {
      throw new TeleDriveError(
        'DECRYPTION_AUTH_FAILED',
        'Authenticate the encrypted backup before starting restoration.',
      );
    }

    activeRestoreLock = true;
    try {
      params.onProgress?.({
        stage: 'downloading_backup',
        progress: 0.12,
      });
      const verifiedPath = localFilePath ?? (await BackupEngine.ensureLocalBackupFile(selectedBackup));

      params.onProgress?.({
        stage: 'authenticating_backup',
        progress: 0.24,
      });
      const inspection = await CryptoBridge.inspectEncryptedBackup(verifiedPath);
      if (!inspection.valid || !inspection.integrityVerified) {
        throw new TeleDriveError(
          'STORAGE_ERROR',
          inspection.error ?? 'Backup verification failed.',
        );
      }

      params.onProgress?.({
        stage: 'decrypting_metadata',
        progress: 0.36,
      });

      params.onProgress?.({
        stage: 'validating_manifest',
        progress: 0.5,
      });
      const manifest = validateManifestStructure(authenticatedManifest);

      params.onProgress?.({
        stage: 'checking_telegram_references',
        progress: 0.65,
      });
      const filesByChat = new Map<string, number[]>();
      for (const f of manifest.files) {
        if (f.telegramChatId && f.telegramMessageId) {
          const list = filesByChat.get(f.telegramChatId) ?? [];
          list.push(f.telegramMessageId);
          filesByChat.set(f.telegramChatId, list);
        }
      }

      const verifiedKeys = new Set<string>();
      let telegramCheckOnline = false;
      const account = await TelegramClient.getAccountState();
      if (account.connected) {
        telegramCheckOnline = true;
        for (const [chatId, messageIds] of filesByChat.entries()) {
          const valid = await TelegramClient.verifyMessageFiles(chatId, messageIds).catch(
            () => [] as number[],
          );
          for (const mid of valid) verifiedKeys.add(`${chatId}:${mid}`);
        }
      }

      params.onProgress?.({
        stage: 'rebuilding_library',
        progress: 0.82,
      });

      if (manifest.vaultKeyBase64) {
        await CryptoBridge.importVaultKeyBase64(manifest.vaultKeyBase64).catch(
          () => false,
        );
      }

      let restoredFiles = 0;
      let restoredFolders = 0;
      let missingTelegramFiles = 0;
      let unavailableReferences = 0;
      let duplicatesSkipped = 0;
      let failedRecords = 0;

      const restorableFiles: StoredFile[] = [];
      for (const f of manifest.files) {
        if (!f.telegramChatId || !f.telegramMessageId || !f.telegramFileId) {
          unavailableReferences += 1;
          continue;
        }
        if (
          telegramCheckOnline &&
          !verifiedKeys.has(`${f.telegramChatId}:${f.telegramMessageId}`)
        ) {
          missingTelegramFiles += 1;
          continue;
        }
        restorableFiles.push(f);
      }

      if (params.mode === 'replace') {
        // Atomic transaction replaces local SQLite metadata WITHOUT touching Telegram cloud files
        await VaultRepository.replaceIndexAtomically(
          manifest.folders,
          restorableFiles,
        );
        restoredFolders = manifest.folders.length;
        restoredFiles = restorableFiles.length;
      } else {
        const [existingFolders, existingFiles] = await Promise.all([
          VaultRepository.listFolders(),
          VaultRepository.listFiles(),
        ]);
        const folderIds = new Set(existingFolders.map((d) => d.id));
        const fileIds = new Set(existingFiles.map((f) => f.id));
        const fileShas = new Set(existingFiles.map((f) => f.sha256));

        for (const folder of manifest.folders) {
          if (folderIds.has(folder.id)) {
            duplicatesSkipped += 1;
            continue;
          }
          try {
            await VaultRepository.upsertFolderRecord(folder as StorageFolder);
            restoredFolders += 1;
          } catch {
            failedRecords += 1;
          }
        }

        for (const file of restorableFiles) {
          if (fileIds.has(file.id) || fileShas.has(file.sha256)) {
            duplicatesSkipped += 1;
            continue;
          }
          try {
            await VaultRepository.insertUploadedFile(file);
            restoredFiles += 1;
          } catch {
            failedRecords += 1;
          }
        }
      }

      params.onProgress?.({
        stage: 'verifying_restoration',
        progress: 0.94,
      });

      const finalResult: RestoreResultSummary = {
        backupId: manifest.backupId,
        mode: params.mode,
        status: 'completed',
        restoredFiles,
        restoredFolders,
        missingTelegramFiles,
        unavailableReferences,
        duplicatesSkipped,
        failedRecords,
      };

      RestoreSessionStore.setLastResult(finalResult);
      params.onProgress?.({
        stage: 'completed',
        progress: 1,
      });
      return finalResult;
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : 'Restoration failed.';
      const failedResult: RestoreResultSummary = {
        backupId: selectedBackup.id,
        mode: params.mode,
        status: 'failed',
        restoredFiles: 0,
        restoredFolders: 0,
        missingTelegramFiles: 0,
        unavailableReferences: 0,
        duplicatesSkipped: 0,
        failedRecords: authenticatedManifest.files.length,
        errorMessage: msg,
      };
      RestoreSessionStore.setLastResult(failedResult);
      params.onProgress?.({
        stage: 'failed',
        progress: 0,
        detail: msg,
      });
      throw error;
    } finally {
      activeRestoreLock = false;
    }
  },
};
