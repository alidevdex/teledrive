import * as Network from 'expo-network';
import { AppState, AppStateStatus } from 'react-native';

import { TeleDriveError } from '@/core/errors';
import { SettingsRepository } from '@/data/SettingsRepository';
import { TelegramClient } from '@/telegram/TelegramClient';
import {
  TransferDirection,
  TransferNotificationManager,
} from './TransferNotificationManager';

const RETRY_DELAYS_MS = [2000, 5000, 12000];

export interface TransferExecutionContext {
  operationId: string;
  direction: TransferDirection;
  fileName: string;
  isCancelled: () => boolean;
  bindNativeKey: (nativeKey: string) => void;
}

interface ActiveTransferHandle {
  operationId: string;
  direction: TransferDirection;
  fileName: string;
  nativeCancelKey?: string;
  cancelled: boolean;
  paused: boolean;
  abortFns: Set<() => void>;
  resumeFns: Set<() => void>;
  retryFn?: () => Promise<unknown>;
}

const activeHandles = new Map<string, ActiveTransferHandle>();
const failedRetryRunners = new Map<string, () => Promise<unknown>>();
let actionsRegistered = false;

export function isRetryableTransferError(error: unknown): boolean {
  if (error instanceof TeleDriveError) {
    if (
      error.code === 'TDLIB_UNAVAILABLE' ||
      error.code === 'TDLIB_NOT_CONNECTED' ||
      error.code === 'CRYPTO_UNAVAILABLE' ||
      error.code === 'ENCRYPTION_FAILED' ||
      error.code === 'DECRYPTION_AUTH_FAILED' ||
      error.code === 'STORAGE_ERROR' ||
      error.code === 'INVALID_SETTING' ||
      error.code === 'CANCELLED'
    ) {
      return false;
    }
    if (error.code === 'NETWORK_ERROR') return true;
  }

  const msg =
    error instanceof Error ? error.message.toUpperCase() : String(error ?? '').toUpperCase();
  if (!msg) return false;
  if (
    msg.includes('CANCELLED') ||
    msg.includes('NOT AUTHENTICATED') ||
    msg.includes('DOES NOT EXIST') ||
    msg.includes('MISSING') ||
    msg.includes('INVALID') ||
    msg.includes('UNAUTHORIZED')
  ) {
    return false;
  }
  return (
    msg.includes('TIMEOUT') ||
    msg.includes('CONNECTION') ||
    msg.includes('NETWORK') ||
    msg.includes('FLOOD_WAIT') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('RESET') ||
    msg.includes('500') ||
    msg.includes('502') ||
    msg.includes('503')
  );
}

async function isWifiOrEthernetConnected(): Promise<boolean> {
  const state = await Network.getNetworkStateAsync();
  const isWifiOrWired =
    state.type === Network.NetworkStateType.WIFI ||
    state.type === Network.NetworkStateType.ETHERNET;
  return Boolean(state.isConnected && isWifiOrWired);
}

async function syncBackgroundServiceState(): Promise<void> {
  const settings = await SettingsRepository.load();
  let backgroundEligibleCount = 0;
  for (const handle of activeHandles.values()) {
    const allowed =
      handle.direction === 'upload'
        ? settings.backgroundUploads
        : settings.backgroundDownloads;
    if (allowed && !handle.cancelled) {
      backgroundEligibleCount += 1;
    }
  }
  await TelegramClient.setBackgroundTransferService(
    backgroundEligibleCount,
    'TeleDrive',
    backgroundEligibleCount === 1
      ? '1 transfer running in background'
      : `${backgroundEligibleCount} transfers running in background`,
  ).catch(() => false);
}

async function waitForWifiIfRequired(
  handle: ActiveTransferHandle,
): Promise<void> {
  while (!handle.cancelled) {
    const settings = await SettingsRepository.load();
    const wifiRequired =
      handle.direction === 'upload'
        ? settings.wifiOnlyUploads
        : settings.wifiOnlyDownloads;
    if (!wifiRequired) return;

    if (await isWifiOrEthernetConnected()) return;

    await TransferNotificationManager.notify({
      operationId: handle.operationId,
      direction: handle.direction,
      fileName: handle.fileName,
      status: 'waiting_for_wifi',
      progressPct: -1,
    });

    await new Promise<void>((resolve) => {
      let resolved = false;
      const done = () => {
        if (resolved) return;
        resolved = true;
        handle.abortFns.delete(done);
        netSub.remove();
        appSub.remove();
        clearInterval(pollTimer);
        resolve();
      };
      handle.abortFns.add(done);

      const netSub = Network.addNetworkStateListener((nextState) => {
        const isWifi =
          nextState.type === Network.NetworkStateType.WIFI ||
          nextState.type === Network.NetworkStateType.ETHERNET;
        if (nextState.isConnected && isWifi) {
          done();
        }
      });

      const appSub = AppState.addEventListener('change', (nextAppState: AppStateStatus) => {
        if (nextAppState === 'active') {
          done();
        }
      });

      // Periodic re-check handles setting toggle changes cleanly
      const pollTimer = setInterval(done, 2500);
    });
  }
}

async function waitForForegroundIfRequired(
  handle: ActiveTransferHandle,
): Promise<void> {
  while (!handle.cancelled) {
    const settings = await SettingsRepository.load();
    const allowBg =
      handle.direction === 'upload'
        ? settings.backgroundUploads
        : settings.backgroundDownloads;
    if (allowBg || AppState.currentState === 'active') return;

    await new Promise<void>((resolve) => {
      let resolved = false;
      const done = () => {
        if (resolved) return;
        resolved = true;
        handle.abortFns.delete(done);
        sub.remove();
        resolve();
      };
      handle.abortFns.add(done);
      const sub = AppState.addEventListener('change', (state) => {
        if (state === 'active') done();
      });
    });
  }
}

async function cancellableDelay(
  handle: ActiveTransferHandle,
  ms: number,
): Promise<void> {
  if (handle.cancelled) return;
  await new Promise<void>((resolve) => {
    let resolved = false;
    const done = () => {
      if (resolved) return;
      resolved = true;
      clearTimeout(timer);
      handle.abortFns.delete(done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    handle.abortFns.add(done);
  });
}

async function waitWhilePaused(handle: ActiveTransferHandle): Promise<void> {
  while (handle.paused && !handle.cancelled) {
    await new Promise<void>((resolve) => {
      let resolved = false;
      const done = () => {
        if (resolved) return;
        resolved = true;
        handle.resumeFns.delete(done);
        handle.abortFns.delete(done);
        resolve();
      };
      handle.resumeFns.add(done);
      handle.abortFns.add(done);
    });
  }
}

function ensureNotificationActionHandler() {
  if (actionsRegistered) return;
  actionsRegistered = true;

  TransferNotificationManager.setActionHandler((action, operationId) => {
    if (action === 'cancel') {
      void TransferCoordinator.cancel(operationId);
    } else if (action === 'pause') {
      void TransferCoordinator.pause(operationId);
    } else if (action === 'resume') {
      void TransferCoordinator.resume(operationId);
    } else if (action === 'retry') {
      const retryFn = failedRetryRunners.get(operationId);
      if (retryFn) {
        failedRetryRunners.delete(operationId);
        void retryFn().catch(() => {});
      }
    }
  });
}

/**
 * Shared parameterized coordinator for both Encrypted Uploads and Encrypted Downloads.
 * Enforces Wi-Fi Only policies, bounded Automatic Retry, Background service lifecycle,
 * pause/resume/cancellation, and external Android system notifications.
 */
export const TransferCoordinator = {
  async pause(operationId: string): Promise<void> {
    const handle = activeHandles.get(operationId);
    if (!handle || handle.cancelled || handle.paused) return;
    handle.paused = true;
    if (handle.nativeCancelKey) {
      await TelegramClient.cancelTransfer(handle.nativeCancelKey).catch(() => false);
    }
    const tracked = TransferNotificationManager.getTrackedOperations().find(
      (op) => op.operationId === operationId,
    );
    await TransferNotificationManager.notify({
      operationId: handle.operationId,
      direction: handle.direction,
      fileName: handle.fileName,
      status: 'paused',
      progressPct: tracked?.progressPct ?? -1,
      nativeOperationKey: handle.nativeCancelKey,
    });
    await syncBackgroundServiceState();
  },

  async resume(operationId: string): Promise<void> {
    const handle = activeHandles.get(operationId);
    if (!handle || handle.cancelled || !handle.paused) return;
    handle.paused = false;
    await TransferNotificationManager.notify({
      operationId: handle.operationId,
      direction: handle.direction,
      fileName: handle.fileName,
      status: 'started',
      progressPct: -1,
      nativeOperationKey: handle.nativeCancelKey,
    });
    for (const wake of Array.from(handle.resumeFns)) {
      wake();
    }
    await syncBackgroundServiceState();
  },

  async cancel(operationId: string): Promise<void> {
    const handle = activeHandles.get(operationId);
    if (!handle) {
      await TransferNotificationManager.cancelNotification(operationId);
      return;
    }
    handle.cancelled = true;
    handle.paused = false;
    for (const abort of Array.from(handle.abortFns)) {
      abort();
    }
    for (const wake of Array.from(handle.resumeFns)) {
      wake();
    }
    if (handle.nativeCancelKey) {
      await TelegramClient.cancelTransfer(handle.nativeCancelKey).catch(() => false);
    }
    await TransferNotificationManager.notify({
      operationId: handle.operationId,
      direction: handle.direction,
      fileName: handle.fileName,
      status: 'cancelled',
      progressPct: 0,
    });
    activeHandles.delete(operationId);
    await syncBackgroundServiceState();
  },

  async run<T>(params: {
    operationId?: string;
    direction: TransferDirection;
    fileName: string;
    task: (ctx: TransferExecutionContext) => Promise<T>;
  }): Promise<T> {
    ensureNotificationActionHandler();
    const operationId =
      params.operationId ??
      `${params.direction}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    const runner = async (): Promise<T> => {
      const handle: ActiveTransferHandle = {
        operationId,
        direction: params.direction,
        fileName: params.fileName,
        cancelled: false,
        paused: false,
        abortFns: new Set(),
        resumeFns: new Set(),
        retryFn: runner,
      };
      activeHandles.set(operationId, handle);
      failedRetryRunners.delete(operationId);
      await syncBackgroundServiceState();

      try {
        await TransferNotificationManager.notify({
          operationId,
          direction: params.direction,
          fileName: params.fileName,
          status: 'started',
          progressPct: -1,
        });

        let attempt = 0;
        while (true) {
          await waitWhilePaused(handle);
          await waitForWifiIfRequired(handle);
          await waitForForegroundIfRequired(handle);
          await waitWhilePaused(handle);
          if (handle.cancelled) {
            throw new TeleDriveError('CANCELLED', 'Transfer was cancelled.');
          }

          try {
            const result = await params.task({
              operationId,
              direction: params.direction,
              fileName: params.fileName,
              isCancelled: () => handle.cancelled,
              bindNativeKey: (nativeKey: string) => {
                handle.nativeCancelKey = nativeKey;
                TransferNotificationManager.bindNativeKey(operationId, nativeKey);
              },
            });

            if (handle.paused && !handle.cancelled) {
              continue;
            }

            await TransferNotificationManager.notify({
              operationId,
              direction: params.direction,
              fileName: params.fileName,
              status: 'completed',
              progressPct: 100,
            });
            return result;
          } catch (error) {
            if (handle.cancelled) {
              throw new TeleDriveError('CANCELLED', 'Transfer was cancelled.');
            }
            if (handle.paused) {
              await waitWhilePaused(handle);
              if (handle.cancelled) {
                throw new TeleDriveError('CANCELLED', 'Transfer was cancelled.');
              }
              continue;
            }
            const settings = await SettingsRepository.load();
            const retryEnabled =
              params.direction === 'upload'
                ? settings.autoRetryUploads
                : settings.autoRetryDownloads;

            if (
              retryEnabled &&
              attempt < RETRY_DELAYS_MS.length &&
              isRetryableTransferError(error)
            ) {
              const delayMs = RETRY_DELAYS_MS[attempt];
              attempt += 1;
              await cancellableDelay(handle, delayMs);
              continue;
            }

            const message =
              error instanceof Error ? error.message : 'Transfer failed.';
            failedRetryRunners.set(operationId, runner);
            await TransferNotificationManager.notify({
              operationId,
              direction: params.direction,
              fileName: params.fileName,
              status: 'failed',
              progressPct: 0,
              errorMessage: message,
            });
            throw error;
          }
        }
      } finally {
        activeHandles.delete(operationId);
        await syncBackgroundServiceState();
      }
    };

    return runner();
  },
};
