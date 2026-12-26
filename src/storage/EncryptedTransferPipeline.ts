import { TeleDriveError } from '@/core/errors';
import { VaultRepository } from '@/data/VaultRepository';
import { FileCategory, StoredFile } from '@/domain/models';
import { CryptoBridge } from '@/security/CryptoBridge';
import { StorageChannelManager } from '@/telegram/StorageChannelManager';
import { TelegramClient } from '@/telegram/TelegramClient';
import { TransferCoordinator } from './TransferCoordinator';

export interface UploadPipelineInput {
  localUri: string;
  encryptedTempUri: string;
  folderId: string | null;
  name: string;
  extension: string;
  category: FileCategory;
  sizeBytes: number;
}

/**
 * Connects network/retry/background policies, unified Android notifications,
 * private Telegram storage channel, SHA-256 deduplication, AES-256-GCM encryption,
 * and local SQLite index.
 */
export const EncryptedTransferPipeline = {
  async uploadFile(input: UploadPipelineInput): Promise<{
    deduplicated: boolean;
    fileId: string;
    channelId: string;
    ivBase64?: string;
    telegramMessageId?: number;
  }> {
    const fullName = input.extension ? `${input.name}.${input.extension}` : input.name;
    const operationId = `upload_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    return TransferCoordinator.run({
      operationId,
      direction: 'upload',
      fileName: fullName,
      task: async (ctx) => {
        const channel = await StorageChannelManager.ensureReadyChannel();
        const sha256 = await CryptoBridge.computeSha256(input.localUri);

        const existing = await VaultRepository.findDuplicateBySha256(sha256);
        if (existing) {
          return {
            deduplicated: true,
            fileId: existing.id,
            channelId: channel.channelId,
          };
        }

        const encrypted = await CryptoBridge.encryptBeforeUpload(
          input.localUri,
          input.encryptedTempUri,
        );
        if (ctx.isCancelled()) {
          throw new TeleDriveError('CANCELLED', 'Upload cancelled.');
        }

        const rawTempPath = input.encryptedTempUri.replace(/^file:\/\//, '').trim();
        let decodedTempPath = rawTempPath;
        try {
          decodedTempPath = decodeURIComponent(rawTempPath);
        } catch {}
        ctx.bindNativeKey(decodedTempPath);
        const uploaded = await TelegramClient.uploadEncryptedArtifact(
          channel.channelId,
          input.encryptedTempUri,
          `tdenc:${sha256.slice(0, 12)}`,
        );

        const now = Date.now();
        const fileId = `file_${now}_${Math.random().toString(36).slice(2, 8)}`;
        await VaultRepository.insertUploadedFile({
          id: fileId,
          folderId: input.folderId,
          name: input.name,
          extension: input.extension,
          category: input.category,
          sizeBytes: input.sizeBytes,
          sha256,
          telegramChatId: channel.channelId,
          telegramMessageId: uploaded.messageId,
          telegramFileId: uploaded.fileId,
          ivBase64: encrypted.ivBase64,
          isEncrypted: true,
          createdAt: now,
          modifiedAt: now,
          lastOpenedAt: null,
        });

        return {
          deduplicated: false,
          fileId,
          channelId: channel.channelId,
          ivBase64: encrypted.ivBase64,
          telegramMessageId: uploaded.messageId,
        };
      },
    });
  },

  async downloadFile(
    file: StoredFile,
    encryptedTempUri: string,
    plaintextDestUri: string,
    ivBase64: string,
  ): Promise<string> {
    if (!file.telegramFileId) {
      throw new TeleDriveError('STORAGE_ERROR', 'Missing Telegram file reference.');
    }
    const remoteFileId = file.telegramFileId;
    const fullName = file.extension ? `${file.name}.${file.extension}` : file.name;
    const operationId = `download_${file.id}_${Date.now()}`;

    return TransferCoordinator.run({
      operationId,
      direction: 'download',
      fileName: fullName,
      task: async (ctx) => {
        await StorageChannelManager.ensureReadyChannel();
        ctx.bindNativeKey(remoteFileId);
        await TelegramClient.downloadEncryptedArtifact(
          remoteFileId,
          encryptedTempUri,
        );
        if (ctx.isCancelled()) {
          throw new TeleDriveError('CANCELLED', 'Download cancelled.');
        }
        const decryptedPath = await CryptoBridge.decryptAfterDownload(
          encryptedTempUri,
          plaintextDestUri,
          ivBase64,
        );
        await VaultRepository.markFileOpened(file.id);
        return decryptedPath;
      },
    });
  },
};
