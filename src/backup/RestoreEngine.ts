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
  const parsedVersion = Number(vRaw.replace(/^v/i, ''));
  const formatVersion =
    Number.isInteger(parsedVersion) && parsedVersion > 0 ? parsedVersion : 1;
  const backupId = parts[2] || null;
  const parsedCreatedAt = parts[3] ? Number(parts[3]) : null;
  const createdAt =
    parsedCreatedAt !== null &&
    Number.isFinite(parsedCreatedAt) &&
    parsedCreatedAt > 0
      ? parsedCreatedAt
      : null;
  const fileSha256 =
    parts[4] && /^[0-9a-f]{64}$/i.test(parts[4]) ? parts[4] : null;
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function isNullableString(value: unknown): value is string | null {
  return value === null || value === undefined || typeof value === 'string';
}

function isFiniteNonNegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function malformed(detail: string): TeleDriveError {
  return new TeleDriveError(
    'STORAGE_ERROR',
    `Malformed backup manifest: ${detail}. Nothing was restored.`,
  );
}

/**
 * Deep structural validation of the decrypted manifest. Authentication
 * proves the manifest came from someone holding the credential; it does not
 * prove the entries are well-formed, so every folder/file record is checked
 * before anything is written to the library. Legacy fields that older
 * backups may lack (ivBase64, lastOpenedAt) stay optional.
 */
function validateManifestStructure(parsed: unknown): BackupManifest {
  if (!isRecord(parsed)) {
    throw new TeleDriveError('DECRYPTION_AUTH_FAILED', 'Decrypted backup manifest is empty.');
  }
  const obj = parsed as Partial<BackupManifest>;
  if (
    obj.formatVersion !== BACKUP_FORMAT_VERSION ||
    !Array.isArray(obj.folders) ||
    !Array.isArray(obj.files) ||
    !isNonEmptyString(obj.backupId) ||
    !isFiniteNonNegative(obj.createdAt) ||
    obj.createdAt === 0
  ) {
    throw new TeleDriveError(
      'STORAGE_ERROR',
      `Unsupported or malformed backup manifest (version ${String(obj.formatVersion)}).`,
    );
  }
  if (
    obj.vaultKeyBase64 !== undefined &&
    obj.vaultKeyBase64 !== null &&
    typeof obj.vaultKeyBase64 !== 'string'
  ) {
    throw malformed('invalid vault key field');
  }

  const folderIds = new Set<string>();
  for (const folder of obj.folders) {
    if (
      !isRecord(folder) ||
      !isNonEmptyString(folder.id) ||
      !isNullableString(folder.parentId) ||
      typeof folder.name !== 'string' ||
      !isFiniteNonNegative(folder.createdAt) ||
      !isFiniteNonNegative(folder.modifiedAt)
    ) {
      throw malformed('invalid folder record');
    }
    if (folderIds.has(folder.id)) {
      throw malformed('duplicate folder id');
    }
    folderIds.add(folder.id);
  }
  for (const folder of obj.folders) {
    if (folder.parentId && !folderIds.has(folder.parentId)) {
      throw malformed('folder parent is missing from the backup');
    }
  }

  const fileIds = new Set<string>();
  for (const file of obj.files) {
    if (
      !isRecord(file) ||
      !isNonEmptyString(file.id) ||
      !isNullableString(file.folderId) ||
      typeof file.name !== 'string' ||
      typeof file.extension !== 'string' ||
      typeof file.category !== 'string' ||
      !isFiniteNonNegative(file.sizeBytes) ||
      !isNonEmptyString(file.sha256) ||
      !isNullableString(file.telegramChatId) ||
      !isNullableString(file.telegramFileId) ||
      !(
        file.telegramMessageId === null ||
        file.telegramMessageId === undefined ||
        isFiniteNonNegative(file.telegramMessageId)
      ) ||
      !isNullableString(file.ivBase64) ||
      typeof file.isEncrypted !== 'boolean' ||
      !isFiniteNonNegative(file.createdAt) ||
      !isFiniteNonNegative(file.modifiedAt)
    ) {
      throw malformed('invalid file record');
    }
    if (fileIds.has(file.id)) {
      throw malformed('duplicate file id');
    }
    if (file.folderId && !folderIds.has(file.folderId)) {
      throw malformed('file folder is missing from the backup');
    }
    fileIds.add(file.id);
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
    if (!inspection.valid || !inspection.integrityVerified) {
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

    // Copy into persistent backup cache directory so restoration works
    // safely. The backup id comes from the untrusted envelope, so it is
    // sanitised before it becomes part of a filesystem path.
    const safeId = (inspection.backupId ?? String(Date.now())).replace(
      /[^A-Za-z0-9_-]/g,
      '_',
    );
    const stableFile = new File(Paths.cache, `import_${safeId}.tdbackup`);
    const srcFile = new File(asset.uri);
    if (stableFile.exists) stableFile.delete();
    srcFile.copy(stableFile);

    // Re-verify the copy that restoration will actually read.
    const copyInspection = await CryptoBridge.inspectEncryptedBackup(
      stableFile.uri,
    );
    if (
      !copyInspection.valid ||
      !copyInspection.integrityVerified ||
      copyInspection.backupId !== inspection.backupId ||
      copyInspection.fileSha256 !== inspection.fileSha256
    ) {
      try {
        stableFile.delete();
      } catch {}
      throw new TeleDriveError(
        'STORAGE_ERROR',
        'Imported backup copy failed integrity verification.',
      );
    }

    const record: BackupRecord = {
      id: inspection.backupId ?? `local_${Date.now()}`,
      name: fileName,
      createdAt: inspection.createdAt ?? Date.now(),
      sizeBytes: inspection.sizeBytes ?? asset.size ?? 0,
      destination: 'local',
      formatVersion: inspection.formatVersion ?? BACKUP_FORMAT_VERSION,
      algorithm: BACKUP_ALGORITHM,
      verificationStatus: 'verified',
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
    // The file on disk must be the backup the user selected, not merely
    // some other valid backup.
    const recordIdIsSynthetic =
      params.record.id.startsWith('tg_msg_') ||
      params.record.id.startsWith('local_');
    if (
      (!recordIdIsSynthetic &&
        inspection.backupId &&
        inspection.backupId !== params.record.id) ||
      (params.record.fileSha256 &&
        inspection.fileSha256 &&
        inspection.fileSha256.toLowerCase() !==
          params.record.fileSha256.toLowerCase())
    ) {
      throw new TeleDriveError(
        'STORAGE_ERROR',
        'Backup file does not match the selected backup record.',
      );
    }

    const plaintextJson = await CryptoBridge.decryptEncryptedBackup(
      localPath,
      params.credential,
      params.credentialType,
    );
    let parsedManifest: unknown;
    try {
      parsedManifest = JSON.parse(plaintextJson);
    } catch {
      throw new TeleDriveError(
        'STORAGE_ERROR',
        'Decrypted backup manifest is not valid JSON.',
      );
    }
    const manifest = validateManifestStructure(parsedManifest);
    if (
      (inspection.backupId && manifest.backupId !== inspection.backupId) ||
      (inspection.createdAt && manifest.createdAt !== inspection.createdAt)
    ) {
      throw new TeleDriveError(
        'STORAGE_ERROR',
        'Backup manifest does not match its encrypted envelope.',
      );
    }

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
    const referencesVerified = account.connected;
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
        } else if (referencesVerified) {
          missingFiles += 1;
        }
        // Offline: leave the reference uncounted and flag it unverified
        // instead of reporting every file as missing.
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
      referencesVerified,
      hasVaultKey: Boolean(manifest.vaultKeyBase64),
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
    // Counters live outside the try so a failure part-way through reports
    // what actually happened instead of zeroes.
    let restoredFiles = 0;
    let restoredFolders = 0;
    let missingTelegramFiles = 0;
    let unavailableReferences = 0;
    let duplicatesSkipped = 0;
    let failedRecords = 0;
    let referencesVerified = false;
    let vaultKeyRestored = false;
    try {
      // Authentication and decryption already happened in the preview step;
      // the stages reported here are the work actually performed now.
      params.onProgress?.({ stage: 'validating_manifest', progress: 0.2 });
      const verifiedPath =
        localFilePath ??
        (await BackupEngine.ensureLocalBackupFile(selectedBackup));
      const inspection = await CryptoBridge.inspectEncryptedBackup(verifiedPath);
      if (
        !inspection.valid ||
        !inspection.integrityVerified ||
        (inspection.backupId &&
          inspection.backupId !== authenticatedManifest.backupId)
      ) {
        throw new TeleDriveError(
          'STORAGE_ERROR',
          inspection.error ?? 'Backup verification failed.',
        );
      }
      const manifest = validateManifestStructure(authenticatedManifest);

      params.onProgress?.({
        stage: 'checking_telegram_references',
        progress: 0.45,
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
      const account = await TelegramClient.getAccountState();
      referencesVerified = account.connected;
      if (account.connected) {
        for (const [chatId, messageIds] of filesByChat.entries()) {
          const valid = await TelegramClient.verifyMessageFiles(
            chatId,
            messageIds,
          ).catch(() => [] as number[]);
          for (const mid of valid) verifiedKeys.add(`${chatId}:${mid}`);
        }
      }

      const restorableFiles: StoredFile[] = [];
      for (const f of manifest.files) {
        if (
          !f.telegramChatId ||
          !f.telegramMessageId ||
          !f.telegramFileId ||
          !f.ivBase64
        ) {
          // Without a Telegram reference or the GCM IV the content can
          // never be downloaded/decrypted, so it is not restored.
          unavailableReferences += 1;
          continue;
        }
        if (
          referencesVerified &&
          !verifiedKeys.has(`${f.telegramChatId}:${f.telegramMessageId}`)
        ) {
          missingTelegramFiles += 1;
          continue;
        }
        restorableFiles.push(f);
      }

      // Vault key handling happens before any library write, and a failed
      // import aborts the restore instead of producing an index whose
      // files cannot be decrypted.
      const [existingFolders, existingFiles] = await Promise.all([
        VaultRepository.listFolders(),
        VaultRepository.listFiles(),
      ]);
      if (manifest.vaultKeyBase64) {
        if (params.mode === 'merge' && existingFiles.length > 0) {
          const hasCurrentKey = await CryptoBridge.hasVaultKey();
          if (hasCurrentKey !== false) {
            const currentKey = await CryptoBridge.exportVaultKeyBase64();
            if (!currentKey) {
              throw new TeleDriveError(
                'CRYPTO_UNAVAILABLE',
                'Current vault key could not be read; merge restore was not started.',
              );
            }
            if (currentKey !== manifest.vaultKeyBase64) {
              // One vault key serves the whole library: importing the
              // backup key would orphan the existing files, and keeping
              // the current key would orphan the restored ones.
              throw new TeleDriveError(
                'INVALID_SETTING',
                'This backup uses a different vault key than the current library. ' +
                  'Merge would make one set of files undecryptable; use Replace instead. Nothing was changed.',
              );
            }
          }
        }
        vaultKeyRestored = await CryptoBridge.importVaultKeyBase64(
          manifest.vaultKeyBase64,
        );
        if (!vaultKeyRestored) {
          throw new TeleDriveError(
            'CRYPTO_UNAVAILABLE',
            'Vault key from the backup could not be imported; restoration was not started.',
          );
        }
      }

      params.onProgress?.({ stage: 'rebuilding_library', progress: 0.75 });

      if (params.mode === 'replace') {
        // Atomic transaction replaces local SQLite metadata WITHOUT touching Telegram cloud files
        await VaultRepository.replaceIndexAtomically(
          manifest.folders,
          restorableFiles,
        );
        restoredFolders = manifest.folders.length;
        restoredFiles = restorableFiles.length;
      } else {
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

      // Verify the rebuilt library actually contains the restored records
      // before reporting any outcome.
      params.onProgress?.({ stage: 'verifying_restoration', progress: 0.92 });
      const [finalFolders, finalFiles] = await Promise.all([
        VaultRepository.listFolders(),
        VaultRepository.listFiles(),
      ]);
      const finalFolderIds = new Set(finalFolders.map((f) => f.id));
      const finalFileIds = new Set(finalFiles.map((f) => f.id));
      const finalFileShas = new Set(finalFiles.map((f) => f.sha256));
      const missingFromLibrary =
        manifest.folders.filter((f) => !finalFolderIds.has(f.id)).length +
        restorableFiles.filter(
          (f) => !finalFileIds.has(f.id) && !finalFileShas.has(f.sha256),
        ).length;
      if (missingFromLibrary > 0) {
        failedRecords = Math.max(failedRecords, missingFromLibrary);
      }

      const partial =
        missingTelegramFiles > 0 ||
        unavailableReferences > 0 ||
        failedRecords > 0 ||
        !referencesVerified ||
        (restorableFiles.length > 0 && !vaultKeyRestored);

      const finalResult: RestoreResultSummary = {
        backupId: manifest.backupId,
        mode: params.mode,
        status: partial ? 'partial' : 'completed',
        restoredFiles,
        restoredFolders,
        missingTelegramFiles,
        unavailableReferences,
        duplicatesSkipped,
        failedRecords,
        referencesVerified,
        vaultKeyRestored,
      };

      RestoreSessionStore.setLastResult(finalResult);
      params.onProgress?.({ stage: 'completed', progress: 1 });
      return finalResult;
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : 'Restoration failed.';
      const failedResult: RestoreResultSummary = {
        backupId: selectedBackup.id,
        mode: params.mode,
        status: 'failed',
        restoredFiles,
        restoredFolders,
        missingTelegramFiles,
        unavailableReferences,
        duplicatesSkipped,
        failedRecords,
        referencesVerified,
        vaultKeyRestored,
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
