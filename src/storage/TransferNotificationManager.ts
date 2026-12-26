import { PermissionsAndroid, Platform } from 'react-native';

import { SettingsRepository } from '@/data/SettingsRepository';
import { getAppStrings } from '@/core/i18n';
import { TelegramClient, TransferProgressEvent } from '@/telegram/TelegramClient';

export type TransferDirection = 'upload' | 'download';

export type TransferNotificationState =
  | 'started'
  | 'progress'
  | 'waiting_for_wifi'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface TransferNotificationRecord {
  operationId: string;
  direction: TransferDirection;
  fileName: string;
  status: TransferNotificationState;
  progressPct: number;
  errorMessage?: string;
  nativeOperationKey?: string;
}

const activeOperations = new Map<string, TransferNotificationRecord>();
const operationByNativeKey = new Map<string, string>();
const operationListeners = new Set<(operations: TransferNotificationRecord[]) => void>();
let nativeListenersBound = false;
let permissionPromptedInSession = false;
let actionHandler:
  | ((action: 'cancel' | 'retry', operationId: string, direction: TransferDirection) => void)
  | null = null;

function emitOperationsChange() {
  const snapshot = Array.from(activeOperations.values());
  for (const listener of operationListeners) {
    try {
      listener(snapshot);
    } catch {}
  }
}

function normalizeNativeKey(key: string): string {
  const trimmed = key.replace(/^file:\/\//, '').trim();
  try {
    return decodeURIComponent(trimmed);
  } catch {
    return trimmed;
  }
}

function formatNotificationCopy(
  record: TransferNotificationRecord,
  isArabic: boolean,
): { titleText: string; statusText: string } {
  const isUpload = record.direction === 'upload';
  switch (record.status) {
    case 'started':
      return {
        titleText: isArabic
          ? `${isUpload ? 'بدء الرفع' : 'بدء التنزيل'} · ${record.fileName}`
          : `${isUpload ? 'Uploading' : 'Downloading'} · ${record.fileName}`,
        statusText: isArabic
          ? isUpload
            ? 'جاري التحضير والتشفير...'
            : 'جاري التحضير...'
          : isUpload
            ? 'Preparing encrypted upload...'
            : 'Preparing download...',
      };
    case 'progress': {
      const pct = Math.max(0, Math.min(100, Math.round(record.progressPct)));
      return {
        titleText: isArabic
          ? `${isUpload ? 'جاري الرفع' : 'جاري التنزيل'} · ${record.fileName}`
          : `${isUpload ? 'Uploading' : 'Downloading'} · ${record.fileName}`,
        statusText: `${pct}%`,
      };
    }
    case 'waiting_for_wifi':
      return {
        titleText: isArabic
          ? `بانتظار Wi-Fi · ${record.fileName}`
          : `Waiting for Wi-Fi · ${record.fileName}`,
        statusText: isArabic
          ? 'متوقف مؤقتاً حتى يتوفر اتصال Wi-Fi'
          : 'Paused until Wi-Fi is connected',
      };
    case 'completed':
      return {
        titleText: isArabic
          ? `${isUpload ? 'اكتمل الرفع' : 'اكتمل التنزيل'} · ${record.fileName}`
          : `${isUpload ? 'Upload complete' : 'Download complete'} · ${record.fileName}`,
        statusText: isArabic ? 'تمت العملية بنجاح' : 'Completed',
      };
    case 'failed':
      return {
        titleText: isArabic
          ? `${isUpload ? 'فشل الرفع' : 'فشل التنزيل'} · ${record.fileName}`
          : `${isUpload ? 'Upload failed' : 'Download failed'} · ${record.fileName}`,
        statusText:
          record.errorMessage ||
          (isArabic ? 'حدث خطأ أثناء النقل' : 'Transfer failed'),
      };
    case 'cancelled':
      return {
        titleText: record.fileName,
        statusText: isArabic ? 'تم الإلغاء' : 'Cancelled',
      };
  }
}

async function isNotificationEnabledFor(direction: TransferDirection): Promise<boolean> {
  const settings = await SettingsRepository.load();
  return direction === 'upload'
    ? settings.uploadNotifications
    : settings.downloadNotifications;
}

function ensureNativeListeners() {
  if (nativeListenersBound) return;
  nativeListenersBound = true;

  TelegramClient.addTransferProgressListener((evt: TransferProgressEvent) => {
    const key = evt.operationKey;
    if (!key) return;
    const operationId =
      operationByNativeKey.get(key) ??
      operationByNativeKey.get(normalizeNativeKey(key));
    if (!operationId) return;
    const total = evt.totalBytes > 0 ? evt.totalBytes : 0;
    const pct = total > 0 ? Math.min(99, Math.round((evt.transferredBytes / total) * 100)) : -1;
    void TransferNotificationManager.notifyProgress(operationId, pct);
  });

  TelegramClient.addTransferNotificationActionListener((evt) => {
    actionHandler?.(evt.action, evt.operationId, evt.direction);
  });
}

/**
 * Unified Android System Notification Manager shared by Upload and Download services.
 */
export const TransferNotificationManager = {
  setActionHandler(
    handler:
      | ((action: 'cancel' | 'retry', operationId: string, direction: TransferDirection) => void)
      | null,
  ) {
    actionHandler = handler;
    ensureNativeListeners();
  },

  async hasPermission(): Promise<boolean> {
    if (Platform.OS !== 'android') return true;
    const apiLevel = typeof Platform.Version === 'number' ? Platform.Version : 33;
    if (apiLevel >= 33) {
      const granted = await PermissionsAndroid.check(
        PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
      );
      if (!granted) return false;
    }
    if (TelegramClient.isNativeAvailable()) {
      return TelegramClient.checkTransferNotificationPermission();
    }
    return true;
  },

  async requestPermission(): Promise<boolean> {
    if (Platform.OS !== 'android') return true;
    const apiLevel = typeof Platform.Version === 'number' ? Platform.Version : 33;
    if (apiLevel >= 33) {
      const res = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
      );
      if (res !== PermissionsAndroid.RESULTS.GRANTED) {
        return false;
      }
    }
    return this.hasPermission();
  },

  async ensurePermissionIfEnabled(direction: TransferDirection): Promise<boolean> {
    const enabled = await isNotificationEnabledFor(direction);
    if (!enabled) return false;
    if (await this.hasPermission()) return true;
    if (permissionPromptedInSession) return false;
    permissionPromptedInSession = true;
    try {
      return await this.requestPermission();
    } catch {
      return false;
    }
  },

  bindNativeKey(operationId: string, nativeKey: string) {
    ensureNativeListeners();
    const normalized = normalizeNativeKey(nativeKey);
    const record = activeOperations.get(operationId);
    if (record) {
      record.nativeOperationKey = normalized;
    }
    operationByNativeKey.set(nativeKey, operationId);
    operationByNativeKey.set(normalized, operationId);
  },

  unbindNativeKey(nativeKey?: string | null) {
    if (!nativeKey) return;
    operationByNativeKey.delete(nativeKey);
    operationByNativeKey.delete(normalizeNativeKey(nativeKey));
  },

  async notify(record: TransferNotificationRecord): Promise<boolean> {
    ensureNativeListeners();
    activeOperations.set(record.operationId, record);
    emitOperationsChange();

    const enabled = await isNotificationEnabledFor(record.direction);
    if (!enabled) {
      if (record.status === 'cancelled' || record.status === 'completed' || record.status === 'failed') {
        activeOperations.delete(record.operationId);
        emitOperationsChange();
      }
      return false;
    }

    if (record.status === 'started') {
      await this.ensurePermissionIfEnabled(record.direction);
    }

    const settings = await SettingsRepository.load();
    const strings = getAppStrings(settings.language);
    const isArabic = strings.nav.home === 'الرئيسية';
    const { titleText, statusText } = formatNotificationCopy(record, isArabic);

    const canCancel =
      record.status === 'started' ||
      record.status === 'progress' ||
      record.status === 'waiting_for_wifi';
    const canRetry = record.status === 'failed';

    const posted = await TelegramClient.showTransferNotification({
      operationId: record.operationId,
      direction: record.direction,
      fileName: record.fileName,
      status: record.status,
      progressPct: record.progressPct,
      titleText,
      statusText,
      canRetry,
      canCancel,
    });

    if (record.status === 'completed' || record.status === 'failed' || record.status === 'cancelled') {
      this.unbindNativeKey(record.nativeOperationKey);
      activeOperations.delete(record.operationId);
    }
    emitOperationsChange();

    return posted;
  },

  async notifyProgress(operationId: string, progressPct: number): Promise<boolean> {
    const existing = activeOperations.get(operationId);
    if (!existing) return false;
    const updated: TransferNotificationRecord = {
      ...existing,
      status: 'progress',
      progressPct,
    };
    return this.notify(updated);
  },

  async cancelNotification(operationId: string): Promise<void> {
    const existing = activeOperations.get(operationId);
    this.unbindNativeKey(existing?.nativeOperationKey);
    activeOperations.delete(operationId);
    emitOperationsChange();
    await TelegramClient.cancelTransferNotification(operationId);
  },

  getTrackedOperations(): TransferNotificationRecord[] {
    return Array.from(activeOperations.values());
  },

  subscribe(
    listener: (operations: TransferNotificationRecord[]) => void,
  ): () => void {
    operationListeners.add(listener);
    listener(Array.from(activeOperations.values()));
    return () => {
      operationListeners.delete(listener);
    };
  },
};
