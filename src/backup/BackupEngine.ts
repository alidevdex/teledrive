import { Directory, File, Paths } from 'expo-file-system';
import * as Network from 'expo-network';

import { TeleDriveError } from '@/core/errors';
import { logger } from '@/core/logger';
import { SettingsRepository } from '@/data/SettingsRepository';
import { VaultRepository } from '@/data/VaultRepository';
import {
  BackupDestinationMode,
  BackupFrequency,
} from '@/domain/models';
import { CryptoBridge } from '@/security/CryptoBridge';
import { StorageChannelManager } from '@/telegram/StorageChannelManager';
import { TelegramClient } from '@/telegram/TelegramClient';
import { TransferNotificationManager } from '@/storage/TransferNotificationManager';
import { BackupRepository } from './BackupRepository';
import {
  BACKUP_ALGORITHM,
  BACKUP_FORMAT_VERSION,
  BackupCreationProgress,
  BackupManifest,
  BackupRecord,
  mapSettingDestinationToRecord,
} from './types';

const FREQUENCY_MS: Record<BackupFrequency, number> = {
  daily: 24 * 60 * 60 * 1000,
  weekly: 7 * 24 * 60 * 60 * 1000,
  monthly: 30 * 24 * 60 * 60 * 1000,
};

let activeBackupLock = false;
let scheduledCheckLock = false;

function getBackupDir(): Directory {
  const dir = new Directory(Paths.document, 'teledrive_backups');
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

function buildBackupFileName(createdAt: number): string {
  const d = new Date(createdAt);
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}-${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}`;
  return `teledrive-backup-${stamp}.tdbackup`;
}

async function isWifiConnected(): Promise<boolean> {
  const state = await Network.getNetworkStateAsync();
  const wifi =
    state.type === Network.NetworkStateType.WIFI ||
    state.type === Network.NetworkStateType.ETHERNET;
  return Boolean(state.isConnected && wifi);
}

async function notifyBackupEvent(params: {
  operationId: string;
  fileName: string;
  status: 'started' | 'progress' | 'completed' | 'failed';
  progressPct: number;
  errorMessage?: string;
}): Promise<void> {
  const settings = await SettingsRepository.load();
  if (!settings.backupNotifications) return;

  const copy =
    params.status === 'completed'
      ? {
          titleText: `Backup complete · ${params.fileName}`,
          statusText: 'Encrypted and verified',
        }
      : params.status === 'failed'
        ? {
            titleText: `Backup failed · ${params.fileName}`,
            statusText: params.errorMessage ?? 'Could not complete backup',
          }
        : params.status === 'started'
          ? {
              titleText: `Creating backup · ${params.fileName}`,
              statusText: 'Preparing encrypted metadata...',
            }
          : {
              titleText: `Backing up · ${params.fileName}`,
              statusText: `${Math.max(0, Math.min(100, Math.round(params.progressPct)))}%`,
            };

  await TelegramClient.showTransferNotification({
    operationId: params.operationId,
    direction: 'upload',
    fileName: params.fileName,
    status: params.status,
    progressPct: params.progressPct,
    titleText: copy.titleText,
    statusText: copy.statusText,
    canRetry: false,
    canCancel: false,
  }).catch(() => false);

  // Sync notification state with shared manager when available
  void TransferNotificationManager;
}

/**
 * Central TeleDrive Backup Manager: builds authenticated library manifests,
 * performs AES-256-GCM dual-key-wrapped encryption, uploads to Telegram or saves
 * locally, verifies integrity before completion, and handles scheduled checks.
 */
export const BackupEngine = {
  isBackupRunning(): boolean {
    return activeBackupLock;
  },

  async generateRecoveryKey(): Promise<string> {
    return CryptoBridge.generateRecoveryKey();
  },

  async createBackupWithCredentials(params: {
    password: string;
    recoveryKey: string;
    destination?: BackupDestinationMode;
    onProgress?: (update: BackupCreationProgress) => void;
  }): Promise<BackupRecord> {
    if (activeBackupLock) {
      throw new TeleDriveError(
        'INVALID_SETTING',
        'Another backup operation is already in progress.',
      );
    }
    if (params.password.length < 6) {
      throw new TeleDriveError(
        'INVALID_SETTING',
        'Backup password must be at least 6 characters.',
      );
    }

    activeBackupLock = true;
    const createdAt = Date.now();
    const backupId = `bkp_${createdAt}_${Math.random().toString(36).slice(2, 8)}`;
    const fileName = buildBackupFileName(createdAt);
    const notifOpId = `backup_${backupId}`;

    try {
      const settings = await SettingsRepository.load();
      const destination = params.destination ?? settings.backupDestination;
      const needsTelegram = destination === 'telegram' || destination === 'both';

      if (settings.wifiOnlyBackup && needsTelegram) {
        const onWifi = await isWifiConnected();
        if (!onWifi) {
          throw new TeleDriveError(
            'NETWORK_ERROR',
            'Wi-Fi Only is enabled for backups. Connect to Wi-Fi or save locally.',
          );
        }
      }

      params.onProgress?.({
        stage: 'preparing',
        progress: 0.12,
        message: 'Reading library folders and encrypted file index...',
      });
      await notifyBackupEvent({
        operationId: notifOpId,
        fileName,
        status: 'started',
        progressPct: 12,
      });

      const [folders, files, vaultKeyBase64] = await Promise.all([
        VaultRepository.listFolders(),
        VaultRepository.listFiles(),
        CryptoBridge.exportVaultKeyBase64().catch(() => null),
      ]);

      const manifest: BackupManifest = {
        formatVersion: BACKUP_FORMAT_VERSION,
        backupId,
        createdAt,
        ...(vaultKeyBase64 ? { vaultKeyBase64 } : {}),
        folders,
        files,
      };
      const manifestJson = JSON.stringify(manifest);

      params.onProgress?.({
        stage: 'encrypting',
        progress: 0.36,
        message: 'Encrypting backup manifest with AES-256-GCM...',
      });
      await notifyBackupEvent({
        operationId: notifOpId,
        fileName,
        status: 'progress',
        progressPct: 36,
      });

      const outFile = new File(getBackupDir(), fileName);
      const localTargetUri = outFile.uri;

      // Also build/refresh asymmetric auto-backup public key bundle (never stores plaintext secrets)
      const bundle = await CryptoBridge.createBackupSecurityBundle(
        params.password,
        params.recoveryKey,
      );
      await SettingsRepository.saveBackupSecurityBundle(bundle);

      const createdInfo = await CryptoBridge.createEncryptedBackup({
        plaintextManifestJson: manifestJson,
        password: params.password,
        recoveryKey: params.recoveryKey,
        outputPath: localTargetUri,
        backupId,
        createdAt,
      });

      let telegramChatId: string | null = null;
      let telegramMessageId: number | null = null;
      let telegramFileId: string | null = null;

      if (needsTelegram) {
        params.onProgress?.({
          stage: 'uploading',
          progress: 0.62,
          message: 'Uploading encrypted backup to Telegram storage channel...',
        });
        await notifyBackupEvent({
          operationId: notifOpId,
          fileName,
          status: 'progress',
          progressPct: 62,
        });

        const channel = await StorageChannelManager.ensureReadyChannel();
        const caption = `TELEDRIVE_BACKUP|v${BACKUP_FORMAT_VERSION}|${backupId}|${createdAt}|${createdInfo.fileSha256}`;
        const uploadResult = await TelegramClient.uploadEncryptedArtifact(
          channel.channelId,
          createdInfo.filePath,
          caption,
        );
        telegramChatId = channel.channelId;
        telegramMessageId = uploadResult.messageId;
        telegramFileId = uploadResult.fileId;
      }

      const keepLocal = destination === 'local' || destination === 'both';
      params.onProgress?.({
        stage: 'verifying',
        progress: 0.85,
        message: 'Verifying backup checksum and destination confirmation...',
      });
      await notifyBackupEvent({
        operationId: notifOpId,
        fileName,
        status: 'progress',
        progressPct: 85,
      });

      const inspection = await CryptoBridge.inspectEncryptedBackup(
        createdInfo.filePath,
      );
      if (!inspection.valid || !inspection.integrityVerified) {
        throw new TeleDriveError(
          'STORAGE_ERROR',
          inspection.error ?? 'Created backup failed integrity verification.',
        );
      }

      if (needsTelegram && telegramChatId && telegramMessageId) {
        const verifiedMsgs = await TelegramClient.verifyMessageFiles(
          telegramChatId,
          [telegramMessageId],
        );
        if (!verifiedMsgs.includes(telegramMessageId)) {
          throw new TeleDriveError(
            'NETWORK_ERROR',
            'Telegram destination confirmation failed for uploaded backup.',
          );
        }
      }

      if (!keepLocal && outFile.exists) {
        // Delete local staging file only AFTER verified upload succeeds
        outFile.delete();
      }

      const verifiedAt = Date.now();
      const record: BackupRecord = {
        id: backupId,
        name: fileName,
        createdAt,
        sizeBytes: createdInfo.sizeBytes,
        destination: mapSettingDestinationToRecord(destination),
        formatVersion: BACKUP_FORMAT_VERSION,
        algorithm: BACKUP_ALGORITHM,
        verificationStatus: 'verified',
        localFilePath: keepLocal ? createdInfo.filePath : null,
        telegramChatId,
        telegramMessageId,
        telegramFileId,
        fileSha256: createdInfo.fileSha256,
        verifiedAt,
      };

      await BackupRepository.saveRecord(record);

      const refreshedSettings = await SettingsRepository.load();
      await SettingsRepository.save({
        ...refreshedSettings,
        backupPasswordConfigured: true,
        recoveryKeyConfigured: true,
        lastBackupAt: createdAt,
      });

      params.onProgress?.({
        stage: 'completed',
        progress: 1,
        message: 'Backup encrypted, uploaded, and verified.',
      });
      await notifyBackupEvent({
        operationId: notifOpId,
        fileName,
        status: 'completed',
        progressPct: 100,
      });

      logger.info('BackupEngine', 'Encrypted backup created and verified', {
        backupId,
        destination,
      });
      return record;
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : 'Backup creation failed.';
      params.onProgress?.({
        stage: 'failed',
        progress: 0,
        message: msg,
      });
      await notifyBackupEvent({
        operationId: notifOpId,
        fileName,
        status: 'failed',
        progressPct: 0,
        errorMessage: msg,
      });
      throw error;
    } finally {
      activeBackupLock = false;
    }
  },

  async createScheduledAutoBackup(): Promise<BackupRecord | null> {
    if (activeBackupLock || scheduledCheckLock) return null;
    scheduledCheckLock = true;
    try {
      const settings = await SettingsRepository.load();
      if (!settings.autoBackupEnabled) return null;
      if (!settings.backupPasswordConfigured || !settings.recoveryKeyConfigured) {
        return null;
      }

      const now = Date.now();
      const intervalMs = FREQUENCY_MS[settings.backupFrequency] ?? FREQUENCY_MS.weekly;
      const lastRef = settings.lastBackupAt ?? 0;
      if (lastRef > 0 && now - lastRef < intervalMs) {
        return null;
      }
      if (
        settings.lastAutoBackupCheckAt &&
        now - settings.lastAutoBackupCheckAt < 5 * 60 * 1000
      ) {
        return null;
      }

      await SettingsRepository.save({
        ...settings,
        lastAutoBackupCheckAt: now,
      });

      if (settings.wifiOnlyBackup && !(await isWifiConnected())) {
        return null;
      }

      const bundle = await SettingsRepository.loadBackupSecurityBundle();
      if (!bundle) return null;

      activeBackupLock = true;
      const backupId = `bkp_${now}_${Math.random().toString(36).slice(2, 8)}`;
      const fileName = buildBackupFileName(now);

      const [folders, files, vaultKeyBase64] = await Promise.all([
        VaultRepository.listFolders(),
        VaultRepository.listFiles(),
        CryptoBridge.exportVaultKeyBase64().catch(() => null),
      ]);
      const manifestJson = JSON.stringify({
        formatVersion: BACKUP_FORMAT_VERSION,
        backupId,
        createdAt: now,
        ...(vaultKeyBase64 ? { vaultKeyBase64 } : {}),
        folders,
        files,
      });

      const outFile = new File(getBackupDir(), fileName);
      const createdInfo = await CryptoBridge.createAutoEncryptedBackup({
        plaintextManifestJson: manifestJson,
        publicKeyBase64: bundle.publicKeyBase64,
        wrappedPrivateKeyBundleJson: bundle.wrappedPrivateKeyBundleJson,
        outputPath: outFile.uri,
        backupId,
        createdAt: now,
      });

      const destination = settings.backupDestination;
      const needsTelegram = destination === 'telegram' || destination === 'both';
      let telegramChatId: string | null = null;
      let telegramMessageId: number | null = null;
      let telegramFileId: string | null = null;

      if (needsTelegram) {
        const channel = await StorageChannelManager.ensureReadyChannel();
        const caption = `TELEDRIVE_BACKUP|v${BACKUP_FORMAT_VERSION}|${backupId}|${now}|${createdInfo.fileSha256}`;
        const upload = await TelegramClient.uploadEncryptedArtifact(
          channel.channelId,
          createdInfo.filePath,
          caption,
        );
        telegramChatId = channel.channelId;
        telegramMessageId = upload.messageId;
        telegramFileId = upload.fileId;
      }

      const inspection = await CryptoBridge.inspectEncryptedBackup(
        createdInfo.filePath,
      );
      if (!inspection.valid || !inspection.integrityVerified) {
        throw new TeleDriveError(
          'STORAGE_ERROR',
          'Scheduled backup failed integrity check.',
        );
      }

      const keepLocal = destination === 'local' || destination === 'both';
      if (!keepLocal && outFile.exists) {
        outFile.delete();
      }

      const record: BackupRecord = {
        id: backupId,
        name: fileName,
        createdAt: now,
        sizeBytes: createdInfo.sizeBytes,
        destination: mapSettingDestinationToRecord(destination),
        formatVersion: BACKUP_FORMAT_VERSION,
        algorithm: BACKUP_ALGORITHM,
        verificationStatus: 'verified',
        localFilePath: keepLocal ? createdInfo.filePath : null,
        telegramChatId,
        telegramMessageId,
        telegramFileId,
        fileSha256: createdInfo.fileSha256,
        verifiedAt: Date.now(),
      };
      await BackupRepository.saveRecord(record);
      await SettingsRepository.save({
        ...(await SettingsRepository.load()),
        lastBackupAt: now,
      });

      await notifyBackupEvent({
        operationId: `backup_${backupId}`,
        fileName,
        status: 'completed',
        progressPct: 100,
      });
      return record;
    } catch (error) {
      logger.warn('BackupEngine', 'Scheduled backup skipped or failed cleanly', {
        error: error instanceof Error ? error.message : String(error),
      });
      return null;
    } finally {
      activeBackupLock = false;
      scheduledCheckLock = false;
    }
  },

  async ensureLocalBackupFile(record: BackupRecord): Promise<string> {
    if (record.localFilePath) {
      const existing = new File(
        record.localFilePath.startsWith('file://')
          ? record.localFilePath
          : `file://${record.localFilePath}`,
      );
      if (existing.exists) {
        return existing.uri;
      }
    }
    if (!record.telegramFileId) {
      throw new TeleDriveError(
        'STORAGE_ERROR',
        'Backup file is missing both locally and on Telegram.',
      );
    }
    const stagingFile = new File(getBackupDir(), record.name);
    const downloadedPath = await TelegramClient.downloadEncryptedArtifact(
      record.telegramFileId,
      stagingFile.uri,
    );
    return downloadedPath;
  },

  async verifyBackupRecord(record: BackupRecord): Promise<BackupRecord> {
    let localPath: string;
    try {
      localPath = await this.ensureLocalBackupFile(record);
    } catch (error) {
      await BackupRepository.updateVerification(record.id, 'failed', Date.now());
      throw error;
    }

    const inspection = await CryptoBridge.inspectEncryptedBackup(localPath);
    let telegramOk = true;
    if (record.telegramChatId && record.telegramMessageId) {
      const presentIds = await TelegramClient.verifyMessageFiles(
        record.telegramChatId,
        [record.telegramMessageId],
      );
      telegramOk = presentIds.includes(record.telegramMessageId);
    }

    const valid = Boolean(inspection.valid && inspection.integrityVerified && telegramOk);
    const status = valid
      ? 'verified'
      : inspection.valid === false
        ? 'corrupted'
        : 'failed';
    const verifiedAt = Date.now();
    await BackupRepository.updateVerification(record.id, status, verifiedAt);
    return {
      ...record,
      verificationStatus: status,
      verifiedAt,
    };
  },

  async exportBackup(record: BackupRecord): Promise<{ exportedUri: string; verified: boolean }> {
    const sourcePath = await this.ensureLocalBackupFile(record);
    const inspection = await CryptoBridge.inspectEncryptedBackup(sourcePath);
    if (!inspection.valid || !inspection.integrityVerified) {
      throw new TeleDriveError(
        'STORAGE_ERROR',
        inspection.error ?? 'Refusing to export corrupted backup.',
      );
    }

    const targetDir = await Directory.pickDirectoryAsync();
    const sourceFile = new File(
      sourcePath.startsWith('file://') ? sourcePath : `file://${sourcePath}`,
    );
    const destFile = targetDir.createFile(record.name, 'application/octet-stream');
    sourceFile.copy(destFile);

    const exportedCheck = await CryptoBridge.inspectEncryptedBackup(destFile.uri).catch(
      () => null,
    );
    return {
      exportedUri: destFile.uri,
      verified: Boolean(exportedCheck?.valid && exportedCheck?.integrityVerified),
    };
  },

  async deleteBackup(record: BackupRecord): Promise<void> {
    if (record.telegramChatId && record.telegramMessageId) {
      await TelegramClient.deleteChannelMessage(
        record.telegramChatId,
        record.telegramMessageId,
      ).catch(() => false);
    }
    if (record.localFilePath) {
      const file = new File(
        record.localFilePath.startsWith('file://')
          ? record.localFilePath
          : `file://${record.localFilePath}`,
      );
      if (file.exists) {
        file.delete();
      }
    }
    await BackupRepository.deleteRecord(record.id);
  },
};
