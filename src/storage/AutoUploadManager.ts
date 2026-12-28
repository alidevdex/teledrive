import { File, Paths } from 'expo-file-system';
import * as Network from 'expo-network';
import { AppState, Platform } from 'react-native';

import { logger } from '@/core/logger';
import { SettingsRepository } from '@/data/SettingsRepository';
import { VaultRepository } from '@/data/VaultRepository';
import { getTeleDriveDatabase } from '@/database/TeleDriveDatabase';
import { FileCategory, TeleDriveSettings } from '@/domain/models';
import { EncryptedTransferPipeline } from '@/storage/EncryptedTransferPipeline';
import { TelegramClient } from '@/telegram/TelegramClient';

export type AutoUploadFolderStatus =
  | 'idle'
  | 'syncing'
  | 'synced'
  | 'permission_revoked'
  | 'error';

export interface AutoUploadFolder {
  uri: string;
  name: string;
  enabled: boolean;
  status: AutoUploadFolderStatus;
  syncedCount: number;
  lastSyncAt: number | null;
  lastError: string | null;
  addedAt: number;
}

interface FolderRow {
  uri: string;
  name: string;
  enabled: number;
  status: AutoUploadFolderStatus;
  synced_count: number;
  last_sync_at: number | null;
  last_error: string | null;
  added_at: number;
}

interface AutoUploadFileRow {
  file_uri: string;
  folder_uri: string;
  file_name: string;
  size_bytes: number;
  last_modified: number;
  sha256: string | null;
  status: string;
  uploaded_file_id: string | null;
  updated_at: number;
}

export interface AutoUploadSyncSummary {
  scannedFolders: number;
  uploadedCount: number;
  deduplicatedCount: number;
  failedCount: number;
  revokedFolders: string[];
}

let syncInFlight: Promise<AutoUploadSyncSummary> | null = null;
const folderListeners = new Set<(folders: AutoUploadFolder[]) => void>();

function mapFolderRow(row: FolderRow): AutoUploadFolder {
  return {
    uri: row.uri,
    name: row.name,
    enabled: row.enabled === 1,
    status: row.status,
    syncedCount: row.synced_count,
    lastSyncAt: row.last_sync_at,
    lastError: row.last_error,
    addedAt: row.added_at,
  };
}

function classifyExtension(ext: string): FileCategory {
  const e = ext.toLowerCase();
  if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'heic'].includes(e)) return 'images';
  if (['mp4', 'mov', 'mkv', 'webm', 'avi'].includes(e)) return 'videos';
  if (['mp3', 'wav', 'aac', 'ogg', 'flac', 'm4a'].includes(e)) return 'audio';
  if (['zip', 'rar', '7z', 'tar', 'gz'].includes(e)) return 'archives';
  return 'documents';
}

function splitFileName(fullName: string): { baseName: string; extension: string } {
  const clean = fullName.trim() || `file_${Date.now()}`;
  const dotIdx = clean.lastIndexOf('.');
  if (dotIdx > 0 && dotIdx < clean.length - 1) {
    return {
      baseName: clean.slice(0, dotIdx),
      extension: clean.slice(dotIdx + 1),
    };
  }
  return { baseName: clean, extension: 'bin' };
}

async function isNetworkEligible(wifiOnly: boolean): Promise<boolean> {
  try {
    const state = await Network.getNetworkStateAsync();
    if (!state.isConnected) return false;
    if (!wifiOnly) return true;
    return (
      state.type === Network.NetworkStateType.WIFI ||
      state.type === Network.NetworkStateType.ETHERNET
    );
  } catch {
    return false;
  }
}

async function emitFoldersChanged(): Promise<void> {
  const folders = await AutoUploadManager.listFolders();
  for (const listener of folderListeners) {
    try {
      listener(folders);
    } catch {}
  }
}

async function ensureVaultFolderFor(name: string): Promise<string | null> {
  const cleanName = name.trim() || 'Auto Upload';
  const existing = (await VaultRepository.listFolders()).find(
    (f) => f.parentId === null && f.name.toLowerCase() === cleanName.toLowerCase(),
  );
  if (existing) return existing.id;
  const created = await VaultRepository.createFolder(cleanName, null);
  return created?.id ?? null;
}

/**
 * Automatic Upload coordinator for explicitly selected Android SAF folders.
 * Reuses existing Telegram authentication, private storage channel, AES-256-GCM
 * encryption, SHA-256 deduplication, and TransferCoordinator upload queue.
 */
export const AutoUploadManager = {
  subscribeFolders(listener: (folders: AutoUploadFolder[]) => void): () => void {
    folderListeners.add(listener);
    void this.listFolders().then((folders) => listener(folders));
    return () => {
      folderListeners.delete(listener);
    };
  },

  async listFolders(): Promise<AutoUploadFolder[]> {
    const db = await getTeleDriveDatabase();
    if (!db) return [];
    const rows = await db.getAllAsync<FolderRow>(
      'SELECT * FROM auto_upload_folders ORDER BY added_at DESC',
    );
    return rows.map(mapFolderRow);
  },

  async addFolderRecord(params: {
    uri: string;
    name: string;
  }): Promise<AutoUploadFolder> {
    const db = await getTeleDriveDatabase();
    const now = Date.now();
    const folder: AutoUploadFolder = {
      uri: params.uri,
      name: params.name.trim() || 'Selected Folder',
      enabled: true,
      status: 'idle',
      syncedCount: 0,
      lastSyncAt: null,
      lastError: null,
      addedAt: now,
    };
    if (db) {
      await db.runAsync(
        `INSERT OR REPLACE INTO auto_upload_folders (
          uri, name, enabled, status, synced_count, last_sync_at, last_error, added_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          folder.uri,
          folder.name,
          1,
          folder.status,
          folder.syncedCount,
          folder.lastSyncAt,
          folder.lastError,
          folder.addedAt,
        ],
      );
    }
    await emitFoldersChanged();
    return folder;
  },

  async pickAndAddFolder(): Promise<AutoUploadFolder | null> {
    if (Platform.OS !== 'android') return null;
    const picked = await TelegramClient.pickAutoUploadFolder();
    if (!picked) return null;
    const record = await this.addFolderRecord({
      uri: picked.uri,
      name: picked.name,
    });
    const settings = await SettingsRepository.load();
    await this.syncSchedule(settings);
    if (settings.autoUploadEnabled) {
      void this.syncNow().catch(() => {});
    }
    return record;
  },

  async removeFolder(uri: string): Promise<void> {
    const db = await getTeleDriveDatabase();
    if (db) {
      await db.runAsync('DELETE FROM auto_upload_files WHERE folder_uri = ?', [uri]);
      await db.runAsync('DELETE FROM auto_upload_folders WHERE uri = ?', [uri]);
    }
    await TelegramClient.releasePersistedFolderPermission(uri).catch(() => false);
    await emitFoldersChanged();
  },

  async refreshPermissionStates(): Promise<AutoUploadFolder[]> {
    const folders = await this.listFolders();
    if (Platform.OS !== 'android' || !TelegramClient.isNativeAvailable()) {
      return folders;
    }
    const persisted = new Set(await TelegramClient.listPersistedFolderPermissions());
    const db = await getTeleDriveDatabase();
    if (!db) return folders;

    for (const folder of folders) {
      const hasAccess = persisted.has(folder.uri);
      if (!hasAccess && folder.status !== 'permission_revoked') {
        await db.runAsync(
          'UPDATE auto_upload_folders SET status = ?, last_error = ? WHERE uri = ?',
          ['permission_revoked', 'Folder access permission was revoked.', folder.uri],
        );
      } else if (hasAccess && folder.status === 'permission_revoked') {
        await db.runAsync(
          'UPDATE auto_upload_folders SET status = ?, last_error = NULL WHERE uri = ?',
          ['idle', folder.uri],
        );
      }
    }
    const updated = await this.listFolders();
    await emitFoldersChanged();
    return updated;
  },

  async syncSchedule(settings: TeleDriveSettings): Promise<boolean> {
    if (Platform.OS !== 'android' || !TelegramClient.isNativeAvailable()) {
      return false;
    }
    const folders = await this.listFolders();
    const shouldSchedule = settings.autoUploadEnabled && folders.some((f) => f.enabled);
    return TelegramClient.scheduleAutoUploadWork(
      shouldSchedule,
      settings.wifiOnlyUploads,
    ).catch(() => false);
  },

  async syncNow(options?: {
    onVaultUpdated?: () => Promise<void> | void;
  }): Promise<AutoUploadSyncSummary> {
    if (syncInFlight) return syncInFlight;

    syncInFlight = (async (): Promise<AutoUploadSyncSummary> => {
      const summary: AutoUploadSyncSummary = {
        scannedFolders: 0,
        uploadedCount: 0,
        deduplicatedCount: 0,
        failedCount: 0,
        revokedFolders: [],
      };

      const settings = await SettingsRepository.load();
      if (!settings.autoUploadEnabled) return summary;
      if (!TelegramClient.isNativeAvailable()) return summary;

      const account = await TelegramClient.getAccountState();
      if (!account.connected) return summary;

      if (!(await isNetworkEligible(settings.wifiOnlyUploads))) {
        return summary;
      }

      const db = await getTeleDriveDatabase();
      if (!db) return summary;

      const folders = (await this.listFolders()).filter((f) => f.enabled);
      if (folders.length === 0) return summary;

      for (const folder of folders) {
        summary.scannedFolders += 1;
        await db.runAsync(
          'UPDATE auto_upload_folders SET status = ?, last_error = NULL WHERE uri = ?',
          ['syncing', folder.uri],
        );
        await emitFoldersChanged();

        const scan = await TelegramClient.scanDocumentTreeFiles(folder.uri);
        if (scan.permissionRevoked) {
          summary.revokedFolders.push(folder.uri);
          await db.runAsync(
            'UPDATE auto_upload_folders SET status = ?, last_error = ? WHERE uri = ?',
            ['permission_revoked', 'Folder permission revoked', folder.uri],
          );
          await emitFoldersChanged();
          continue;
        }

        const existingRows = await db.getAllAsync<AutoUploadFileRow>(
          'SELECT * FROM auto_upload_files WHERE folder_uri = ?',
          [folder.uri],
        );
        const existingByUri = new Map(existingRows.map((r) => [r.file_uri, r]));

        const vaultFolderId = await ensureVaultFolderFor(folder.name);
        let folderHadError: string | null = null;

        for (const item of scan.files) {
          // Re-check master switch & network before each file to avoid wasting battery/data
          const liveSettings = await SettingsRepository.load();
          if (!liveSettings.autoUploadEnabled) break;
          if (!(await isNetworkEligible(liveSettings.wifiOnlyUploads))) break;

          const prev = existingByUri.get(item.uri);
          if (
            prev &&
            (prev.status === 'completed' || prev.status === 'deduplicated') &&
            prev.size_bytes === item.sizeBytes &&
            prev.last_modified === item.lastModified
          ) {
            continue;
          }

          const now = Date.now();
          await db.runAsync(
            `INSERT OR REPLACE INTO auto_upload_files (
              file_uri, folder_uri, file_name, size_bytes, last_modified,
              sha256, status, uploaded_file_id, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              item.uri,
              folder.uri,
              item.name,
              item.sizeBytes,
              item.lastModified,
              prev?.sha256 ?? null,
              'pending',
              prev?.uploaded_file_id ?? null,
              now,
            ],
          );

          const { baseName, extension } = splitFileName(item.name);
          const stagedPlain = new File(
            Paths.cache,
            `td_auto_src_${now}_${Math.random().toString(36).slice(2, 6)}.${extension}`,
          );
          const tempEnc = new File(
            Paths.cache,
            `td_auto_enc_${now}_${Math.random().toString(36).slice(2, 6)}.tdenc`,
          );

          try {
            const localPath = await TelegramClient.stageContentUriToCache(
              item.uri,
              stagedPlain.uri,
            );
            const result = await EncryptedTransferPipeline.uploadFile({
              localUri: localPath,
              encryptedTempUri: tempEnc.uri,
              folderId: vaultFolderId,
              name: baseName,
              extension,
              category: classifyExtension(extension),
              sizeBytes: item.sizeBytes,
            });

            const finalStatus = result.deduplicated ? 'deduplicated' : 'completed';
            if (result.deduplicated) {
              summary.deduplicatedCount += 1;
            } else {
              summary.uploadedCount += 1;
            }

            await db.runAsync(
              `UPDATE auto_upload_files
               SET status = ?, uploaded_file_id = ?, updated_at = ?
               WHERE file_uri = ?`,
              [finalStatus, result.fileId, Date.now(), item.uri],
            );
          } catch (error) {
            summary.failedCount += 1;
            const msg = error instanceof Error ? error.message : 'Auto-upload failed';
            folderHadError = msg;
            logger.warn('AutoUploadManager', 'Auto-upload file failed', {
              fileName: item.name,
              error: msg,
            });
            await db.runAsync(
              'UPDATE auto_upload_files SET status = ?, updated_at = ? WHERE file_uri = ?',
              ['failed', Date.now(), item.uri],
            );
          } finally {
            try {
              if (tempEnc.exists) tempEnc.delete();
            } catch {}
            try {
              if (stagedPlain.exists) stagedPlain.delete();
            } catch {}
          }
        }

        const syncedRows = await db.getAllAsync<{ file_uri: string }>(
          "SELECT file_uri FROM auto_upload_files WHERE folder_uri = ? AND status IN ('completed', 'deduplicated')",
          [folder.uri],
        );
        await db.runAsync(
          `UPDATE auto_upload_folders
           SET status = ?, synced_count = ?, last_sync_at = ?, last_error = ?
           WHERE uri = ?`,
          [
            folderHadError ? 'error' : 'synced',
            syncedRows.length,
            Date.now(),
            folderHadError,
            folder.uri,
          ],
        );
        await emitFoldersChanged();
      }

      if (summary.uploadedCount > 0) {
        await options?.onVaultUpdated?.();
      }
      return summary;
    })();

    try {
      return await syncInFlight;
    } finally {
      syncInFlight = null;
    }
  },

  startMonitors(onVaultUpdated?: () => Promise<void> | void): () => void {
    const trigger = () => {
      void this.syncNow({ onVaultUpdated }).catch(() => {});
    };

    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void this.refreshPermissionStates()
          .then(() => trigger())
          .catch(() => {});
      }
    });

    const netSub = Network.addNetworkStateListener((state) => {
      if (state.isConnected) {
        trigger();
      }
    });

    const workerUnsub = TelegramClient.addAutoUploadTriggerListener(() => {
      trigger();
    });

    // Initial recovery check after app restart
    trigger();

    return () => {
      appSub.remove();
      netSub.remove();
      workerUnsub();
    };
  },
};
