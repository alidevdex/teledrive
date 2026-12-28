import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

import { TeleDriveError } from '@/core/errors';
import { StorageAccount } from '@/domain/models';

export interface TelegramStorageChannelInfo {
  channelId: string;
  title: string;
  isPrivate: boolean;
  hasPublicUsername: boolean;
  accessible: boolean;
  photoUri?: string | null;
}

export interface TelegramBackupMessageInfo {
  messageId: number;
  fileId: string;
  fileName: string;
  sizeBytes: number;
  createdAt: number;
  caption: string;
}

export interface TransferProgressEvent {
  fileId: string;
  operationKey?: string | null;
  direction: 'upload' | 'download';
  transferredBytes: number;
  totalBytes: number;
}

export interface TransferNotificationActionEvent {
  action: 'pause' | 'resume' | 'cancel' | 'retry';
  operationId: string;
  direction: 'upload' | 'download';
}

interface NativeTeleDriveTdlib {
  addListener?: (
    eventName: string,
    listener: (payload: any) => void,
  ) => { remove: () => void };
  isAvailable(): Promise<boolean>;
  getConnectionState(): Promise<StorageAccount>;
  initializeSession(apiId: number, apiHash: string): Promise<{ initialized: boolean; dbPath: string }>;
  sendPhoneNumber(phoneNumber: string): Promise<void>;
  submitAuthCode(code: string): Promise<void>;
  submitPassword(password: string): Promise<void>;
  logout(): Promise<void>;
  findExistingStorageChannel(title: string): Promise<TelegramStorageChannelInfo | null>;
  createPrivateStorageChannel(
    title: string,
    description: string,
  ): Promise<TelegramStorageChannelInfo>;
  verifyPrivateChannel(channelId: string): Promise<TelegramStorageChannelInfo | null>;
  sendEncryptedFile(
    chatId: string,
    encryptedFilePath: string,
    caption: string,
  ): Promise<{ messageId: number; fileId: string }>;
  downloadFile(fileId: string, destinationPath: string): Promise<string>;
  cancelTransfer(transferId: string): Promise<boolean>;
  configureProxy(
    enabled: boolean,
    proxyType: 'SOCKS5' | 'HTTP' | 'MTProto',
    host: string,
    port: number,
    secret: string,
  ): Promise<{ applied: boolean; enabled: boolean; proxyId?: number }>;
  pingProxy(
    proxyType: 'SOCKS5' | 'HTTP' | 'MTProto',
    host: string,
    port: number,
    secret: string,
  ): Promise<number>;
  reconnect(): Promise<StorageAccount>;
  copyToClipboard(text: string): Promise<boolean>;
  updateChannelTitle(channelId: string, title: string): Promise<TelegramStorageChannelInfo>;
  updateChannelPhoto(channelId: string, imagePath: string): Promise<TelegramStorageChannelInfo>;
  deleteStorageChannel(channelId: string): Promise<boolean>;
  listBackupMessages(channelId: string): Promise<TelegramBackupMessageInfo[]>;
  verifyMessageFiles(channelId: string, messageIds: number[]): Promise<number[]>;
  deleteChannelMessage(channelId: string, messageId: number): Promise<boolean>;
  checkTransferNotificationPermission(): Promise<boolean>;
  showTransferNotification(payload: {
    operationId: string;
    direction: 'upload' | 'download';
    fileName: string;
    status: string;
    progressPct: number;
    titleText: string;
    statusText: string;
    canRetry: boolean;
    canCancel: boolean;
    canPause?: boolean;
    canResume?: boolean;
  }): Promise<boolean>;
  cancelTransferNotification(operationId: string): Promise<boolean>;
  setBackgroundTransferService(
    activeCount: number,
    title: string,
    body: string,
  ): Promise<boolean>;
  saveFileToDownloads(
    sourcePath: string,
    fileName: string,
    mimeType: string,
  ): Promise<string>;
  openLocalFile(filePath: string, mimeType: string): Promise<boolean>;
  shareLocalFile(filePath: string, mimeType: string): Promise<boolean>;
  pickAutoUploadFolder(): Promise<{
    uri: string;
    name: string;
    grantedAt: number;
  } | null>;
  listPersistedFolderPermissions(): Promise<string[]>;
  releasePersistedFolderPermission(treeUri: string): Promise<boolean>;
  scanDocumentTreeFiles(treeUri: string): Promise<{
    permissionRevoked: boolean;
    files: {
      uri: string;
      name: string;
      sizeBytes: number;
      lastModified: number;
      mimeType: string;
      relativePath: string;
    }[];
  }>;
  stageContentUriToCache(contentUri: string, destPath: string): Promise<string>;
  scheduleAutoUploadWork(enabled: boolean, wifiOnly: boolean): Promise<boolean>;
}

const nativeTdlib =
  requireOptionalNativeModule<NativeTeleDriveTdlib>('TeleDriveTdlib');

function requireTdlib(): NativeTeleDriveTdlib {
  if (!nativeTdlib) {
    throw new TeleDriveError(
      'TDLIB_UNAVAILABLE',
      'TDLib native Android module (libtdjson.so) is not linked in this build.',
    );
  }
  return nativeTdlib;
}

/**
 * Isolated TDLib Telegram integration boundary.
 * Requires native TDLib AAR/JNI (`libtdjson.so`) in an Android development/release build.
 */
export const TelegramClient = {
  isNativeAvailable(): boolean {
    return nativeTdlib !== null;
  },

  async initializeSession(
    apiId: number,
    apiHash: string,
  ): Promise<{ initialized: boolean; dbPath: string }> {
    return requireTdlib().initializeSession(apiId, apiHash);
  },

  async getAccountState(): Promise<StorageAccount> {
    if (!nativeTdlib) {
      return {
        connected: false,
        displayName: null,
        userId: null,
        storageChannelId: null,
      };
    }
    return nativeTdlib.getConnectionState();
  },

  async findExistingStorageChannel(
    title: string,
  ): Promise<TelegramStorageChannelInfo | null> {
    return requireTdlib().findExistingStorageChannel(title);
  },

  async createPrivateStorageChannel(
    title: string,
    description: string,
  ): Promise<TelegramStorageChannelInfo> {
    return requireTdlib().createPrivateStorageChannel(title, description);
  },

  async verifyPrivateChannel(
    channelId: string,
  ): Promise<TelegramStorageChannelInfo | null> {
    return requireTdlib().verifyPrivateChannel(channelId);
  },

  async uploadEncryptedArtifact(
    chatId: string,
    encryptedFilePath: string,
    caption: string,
  ) {
    return requireTdlib().sendEncryptedFile(chatId, encryptedFilePath, caption);
  },

  async downloadEncryptedArtifact(fileId: string, destinationPath: string) {
    return requireTdlib().downloadFile(fileId, destinationPath);
  },

  async sendPhoneNumber(phoneNumber: string): Promise<void> {
    return requireTdlib().sendPhoneNumber(phoneNumber);
  },

  async submitAuthCode(code: string): Promise<void> {
    return requireTdlib().submitAuthCode(code);
  },

  async submitPassword(password: string): Promise<void> {
    return requireTdlib().submitPassword(password);
  },

  async logout(): Promise<void> {
    return requireTdlib().logout();
  },

  async cancelTransfer(transferId: string): Promise<boolean> {
    if (!nativeTdlib) return false;
    return nativeTdlib.cancelTransfer(transferId);
  },

  async configureProxy(params: {
    enabled: boolean;
    proxyType: 'SOCKS5' | 'HTTP' | 'MTProto';
    host: string;
    port: number | null;
    secret?: string;
  }): Promise<{ applied: boolean; enabled: boolean }> {
    if (!nativeTdlib) {
      return { applied: false, enabled: params.enabled };
    }
    return nativeTdlib.configureProxy(
      params.enabled,
      params.proxyType,
      params.host.trim(),
      params.port ?? 0,
      params.secret ?? '',
    );
  },

  async pingProxy(params: {
    proxyType: 'SOCKS5' | 'HTTP' | 'MTProto';
    host: string;
    port: number;
    secret?: string;
  }): Promise<number> {
    return requireTdlib().pingProxy(
      params.proxyType,
      params.host.trim(),
      params.port,
      params.secret ?? '',
    );
  },

  async reconnect(): Promise<StorageAccount> {
    return requireTdlib().reconnect();
  },

  async copyToClipboard(text: string): Promise<boolean> {
    if (!text) return false;
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        return false;
      }
    }
    if (!nativeTdlib) return false;
    return nativeTdlib.copyToClipboard(text);
  },

  async updateChannelTitle(
    channelId: string,
    title: string,
  ): Promise<TelegramStorageChannelInfo> {
    return requireTdlib().updateChannelTitle(channelId, title);
  },

  async updateChannelPhoto(
    channelId: string,
    imagePath: string,
  ): Promise<TelegramStorageChannelInfo> {
    return requireTdlib().updateChannelPhoto(channelId, imagePath);
  },

  async deleteStorageChannel(channelId: string): Promise<boolean> {
    return requireTdlib().deleteStorageChannel(channelId);
  },

  async listBackupMessages(channelId: string): Promise<TelegramBackupMessageInfo[]> {
    return requireTdlib().listBackupMessages(channelId);
  },

  async verifyMessageFiles(channelId: string, messageIds: number[]): Promise<number[]> {
    if (messageIds.length === 0) return [];
    return requireTdlib().verifyMessageFiles(channelId, messageIds);
  },

  async deleteChannelMessage(channelId: string, messageId: number): Promise<boolean> {
    return requireTdlib().deleteChannelMessage(channelId, messageId);
  },

  async checkTransferNotificationPermission(): Promise<boolean> {
    if (!nativeTdlib?.checkTransferNotificationPermission) return false;
    return nativeTdlib.checkTransferNotificationPermission();
  },

  async showTransferNotification(payload: {
    operationId: string;
    direction: 'upload' | 'download';
    fileName: string;
    status: string;
    progressPct: number;
    titleText: string;
    statusText: string;
    canRetry: boolean;
    canCancel: boolean;
    canPause?: boolean;
    canResume?: boolean;
  }): Promise<boolean> {
    if (!nativeTdlib?.showTransferNotification) return false;
    return nativeTdlib.showTransferNotification(payload);
  },

  async cancelTransferNotification(operationId: string): Promise<boolean> {
    if (!nativeTdlib?.cancelTransferNotification) return false;
    return nativeTdlib.cancelTransferNotification(operationId);
  },

  async setBackgroundTransferService(
    activeCount: number,
    title: string,
    body: string,
  ): Promise<boolean> {
    if (!nativeTdlib?.setBackgroundTransferService) return false;
    return nativeTdlib.setBackgroundTransferService(activeCount, title, body);
  },

  async saveFileToDownloads(
    sourcePath: string,
    fileName: string,
    mimeType = '',
  ): Promise<string> {
    if (!nativeTdlib?.saveFileToDownloads) {
      return sourcePath;
    }
    return nativeTdlib.saveFileToDownloads(sourcePath, fileName, mimeType);
  },

  async openLocalFile(filePath: string, mimeType = ''): Promise<boolean> {
    if (!nativeTdlib?.openLocalFile) return false;
    return nativeTdlib.openLocalFile(filePath, mimeType);
  },

  async shareLocalFile(filePath: string, mimeType = ''): Promise<boolean> {
    if (!nativeTdlib?.shareLocalFile) return false;
    return nativeTdlib.shareLocalFile(filePath, mimeType);
  },

  async pickAutoUploadFolder(): Promise<{
    uri: string;
    name: string;
    grantedAt: number;
  } | null> {
    if (!nativeTdlib?.pickAutoUploadFolder) return null;
    return nativeTdlib.pickAutoUploadFolder();
  },

  async listPersistedFolderPermissions(): Promise<string[]> {
    if (!nativeTdlib?.listPersistedFolderPermissions) return [];
    return nativeTdlib.listPersistedFolderPermissions();
  },

  async releasePersistedFolderPermission(treeUri: string): Promise<boolean> {
    if (!nativeTdlib?.releasePersistedFolderPermission) return false;
    return nativeTdlib.releasePersistedFolderPermission(treeUri);
  },

  async scanDocumentTreeFiles(treeUri: string): Promise<{
    permissionRevoked: boolean;
    files: {
      uri: string;
      name: string;
      sizeBytes: number;
      lastModified: number;
      mimeType: string;
      relativePath: string;
    }[];
  }> {
    if (!nativeTdlib?.scanDocumentTreeFiles) {
      return { permissionRevoked: false, files: [] };
    }
    return nativeTdlib.scanDocumentTreeFiles(treeUri);
  },

  async stageContentUriToCache(
    contentUri: string,
    destPath: string,
  ): Promise<string> {
    if (!nativeTdlib?.stageContentUriToCache) {
      return contentUri;
    }
    return nativeTdlib.stageContentUriToCache(contentUri, destPath);
  },

  async scheduleAutoUploadWork(
    enabled: boolean,
    wifiOnly: boolean,
  ): Promise<boolean> {
    if (!nativeTdlib?.scheduleAutoUploadWork) return false;
    return nativeTdlib.scheduleAutoUploadWork(enabled, wifiOnly);
  },

  addAutoUploadTriggerListener(
    listener: (event: { source: string; timestamp: number }) => void,
  ): () => void {
    if (!nativeTdlib || typeof nativeTdlib.addListener !== 'function') {
      return () => {};
    }
    const sub = nativeTdlib.addListener('onAutoUploadTrigger', listener);
    return () => sub.remove();
  },

  addTransferProgressListener(
    listener: (event: TransferProgressEvent) => void,
  ): () => void {
    if (!nativeTdlib || typeof nativeTdlib.addListener !== 'function') {
      return () => {};
    }
    const sub = nativeTdlib.addListener('onTransferProgress', listener);
    return () => sub.remove();
  },

  addTransferNotificationActionListener(
    listener: (event: TransferNotificationActionEvent) => void,
  ): () => void {
    if (!nativeTdlib || typeof nativeTdlib.addListener !== 'function') {
      return () => {};
    }
    const sub = nativeTdlib.addListener('onTransferNotificationAction', listener);
    return () => sub.remove();
  },
};
