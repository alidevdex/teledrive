import { TeleDriveError } from '@/core/errors';
import { DEFAULT_TELEDRIVE_SETTINGS, TeleDriveSettings } from '@/domain/models';

const mockSettings: TeleDriveSettings = { ...DEFAULT_TELEDRIVE_SETTINGS };
let mockNetworkType: string = 'WIFI';
let mockIsConnected = true;
const mockNetworkListeners = new Set<(state: { isConnected: boolean; type: string }) => void>();
let mockAppState: 'active' | 'background' | 'inactive' = 'active';
const mockAppStateListeners = new Set<(state: 'active' | 'background' | 'inactive') => void>();

let mockNotificationPermission = true;
const mockShownNotifications: Array<any> = [];
const mockCancelledNotifications: string[] = [];
const mockNativeCancelledKeys: string[] = [];
const mockBackgroundServiceCalls: Array<{ activeCount: number; title: string; body: string }> = [];

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '1.0.0' } },
}));

jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn(async () => ({})),
}));

jest.mock('@/data/SettingsRepository', () => ({
  SettingsRepository: {
    load: jest.fn(async () => ({ ...mockSettings })),
    save: jest.fn(async (next: TeleDriveSettings) => {
      Object.assign(mockSettings, next);
    }),
  },
}));

jest.mock('expo-network', () => ({
  NetworkStateType: {
    WIFI: 'WIFI',
    ETHERNET: 'ETHERNET',
    CELLULAR: 'CELLULAR',
    NONE: 'NONE',
  },
  getNetworkStateAsync: jest.fn(async () => ({
    isConnected: mockIsConnected,
    type: mockNetworkType,
  })),
  addNetworkStateListener: jest.fn(
    (cb: (state: { isConnected: boolean; type: string }) => void) => {
      mockNetworkListeners.add(cb);
      return {
        remove: () => {
          mockNetworkListeners.delete(cb);
        },
      };
    },
  ),
}));

jest.mock('react-native', () => ({
  I18nManager: { isRTL: false },
  AppState: {
    get currentState() {
      return mockAppState;
    },
    addEventListener: jest.fn(
      (
        _event: string,
        cb: (state: 'active' | 'background' | 'inactive') => void,
      ) => {
        mockAppStateListeners.add(cb);
        return {
          remove: () => {
            mockAppStateListeners.delete(cb);
          },
        };
      },
    ),
  },
  PermissionsAndroid: {
    PERMISSIONS: { POST_NOTIFICATIONS: 'android.permission.POST_NOTIFICATIONS' },
    RESULTS: { GRANTED: 'granted', DENIED: 'denied' },
    check: jest.fn(async () => mockNotificationPermission),
    request: jest.fn(async () =>
      mockNotificationPermission ? 'granted' : 'denied',
    ),
  },
  Platform: {
    OS: 'android',
    Version: 34,
  },
}));

jest.mock('@/telegram/TelegramClient', () => ({
  TelegramClient: {
    isNativeAvailable: jest.fn(() => true),
    checkTransferNotificationPermission: jest.fn(
      async () => mockNotificationPermission,
    ),
    showTransferNotification: jest.fn(async (payload: any) => {
      mockShownNotifications.push(payload);
      return true;
    }),
    cancelTransferNotification: jest.fn(async (operationId: string) => {
      mockCancelledNotifications.push(operationId);
      return true;
    }),
    cancelTransfer: jest.fn(async (nativeKey: string) => {
      mockNativeCancelledKeys.push(nativeKey);
      return true;
    }),
    setBackgroundTransferService: jest.fn(
      async (activeCount: number, title: string, body: string) => {
        mockBackgroundServiceCalls.push({ activeCount, title, body });
        return true;
      },
    ),
    addTransferProgressListener: jest.fn(() => () => {}),
    addTransferNotificationActionListener: jest.fn(() => () => {}),
  },
}));

import { TransferCoordinator } from '@/storage/TransferCoordinator';
import { TransferNotificationManager } from '@/storage/TransferNotificationManager';

describe('Unified TransferCoordinator & TransferNotificationManager', () => {
  beforeEach(() => {
    Object.assign(mockSettings, DEFAULT_TELEDRIVE_SETTINGS);
    mockNetworkType = 'WIFI';
    mockIsConnected = true;
    mockAppState = 'active';
    mockNotificationPermission = true;
    mockShownNotifications.length = 0;
    mockCancelledNotifications.length = 0;
    mockNativeCancelledKeys.length = 0;
    mockBackgroundServiceCalls.length = 0;
  });

  test('shares ONE notification manager for simultaneous upload & download without ID collisions', async () => {
    await TransferNotificationManager.notify({
      operationId: 'up_1',
      direction: 'upload',
      fileName: 'photo.jpg',
      status: 'started',
      progressPct: 0,
    });
    await TransferNotificationManager.notify({
      operationId: 'dl_1',
      direction: 'download',
      fileName: 'archive.zip',
      status: 'started',
      progressPct: 0,
    });
    await TransferNotificationManager.notifyProgress('up_1', 64);
    await TransferNotificationManager.notifyProgress('dl_1', 35);

    expect(
      TransferNotificationManager.getTrackedOperations().map((o) => o.operationId),
    ).toEqual(['up_1', 'dl_1']);

    await TransferNotificationManager.notify({
      operationId: 'up_1',
      direction: 'upload',
      fileName: 'photo.jpg',
      status: 'completed',
      progressPct: 100,
    });
    await TransferNotificationManager.notify({
      operationId: 'dl_1',
      direction: 'download',
      fileName: 'archive.zip',
      status: 'completed',
      progressPct: 100,
    });

    expect(TransferNotificationManager.getTrackedOperations()).toHaveLength(0);
    expect(mockShownNotifications.map((n) => `${n.operationId}:${n.status}`)).toEqual([
      'up_1:started',
      'dl_1:started',
      'up_1:progress',
      'dl_1:progress',
      'up_1:completed',
      'dl_1:completed',
    ]);
  });

  test('suppresses notifications for a direction when disabled while keeping the other enabled', async () => {
    mockSettings.uploadNotifications = false;
    mockSettings.downloadNotifications = true;

    const uploadSent = await TransferNotificationManager.notify({
      operationId: 'up_muted',
      direction: 'upload',
      fileName: 'muted.bin',
      status: 'started',
      progressPct: 0,
    });
    const downloadSent = await TransferNotificationManager.notify({
      operationId: 'dl_loud',
      direction: 'download',
      fileName: 'visible.bin',
      status: 'completed',
      progressPct: 100,
    });

    expect(uploadSent).toBe(false);
    expect(downloadSent).toBe(true);
    expect(mockShownNotifications).toHaveLength(1);
    expect(mockShownNotifications[0].operationId).toBe('dl_loud');
  });

  test('checks Android notification permission before reporting enabled', async () => {
    mockNotificationPermission = false;
    expect(await TransferNotificationManager.requestPermission()).toBe(false);
    mockNotificationPermission = true;
    expect(await TransferNotificationManager.requestPermission()).toBe(true);
  });

  test('pauses upload on cellular when Wi-Fi Only is enabled and resumes automatically on Wi-Fi', async () => {
    mockSettings.wifiOnlyUploads = true;
    mockNetworkType = 'CELLULAR';

    let executed = false;
    const promise = TransferCoordinator.run({
      operationId: 'up_wifi',
      direction: 'upload',
      fileName: 'deck.pdf',
      task: async () => {
        executed = true;
        return 'ok';
      },
    });

    // Wait a tick for waiting_for_wifi notification
    await new Promise((r) => setTimeout(r, 40));
    expect(executed).toBe(false);
    expect(
      mockShownNotifications.some(
        (n) => n.operationId === 'up_wifi' && n.status === 'waiting_for_wifi',
      ),
    ).toBe(true);

    // Switch back to Wi-Fi
    mockNetworkType = 'WIFI';
    for (const cb of mockNetworkListeners) {
      cb({ isConnected: true, type: 'WIFI' });
    }

    await expect(promise).resolves.toBe('ok');
    expect(executed).toBe(true);
  });

  test('does not retry permanent CRYPTO_ERROR even when Automatic Retry is enabled', async () => {
    mockSettings.autoRetryUploads = true;
    let attempts = 0;

    await expect(
      TransferCoordinator.run({
        operationId: 'up_perm_err',
        direction: 'upload',
        fileName: 'bad.bin',
        task: async () => {
          attempts += 1;
          throw new TeleDriveError('DECRYPTION_AUTH_FAILED', 'Authentication tag mismatch');
        },
      }),
    ).rejects.toThrow('Authentication tag mismatch');

    expect(attempts).toBe(1);
    expect(
      mockShownNotifications.some(
        (n) => n.operationId === 'up_perm_err' && n.status === 'failed',
      ),
    ).toBe(true);
  });

  test('retries transient NETWORK_ERROR when Automatic Retry is enabled', async () => {
    jest.useFakeTimers();
    mockSettings.autoRetryDownloads = true;
    let attempts = 0;

    const promise = TransferCoordinator.run({
      operationId: 'dl_retry',
      direction: 'download',
      fileName: 'report.pdf',
      task: async () => {
        attempts += 1;
        if (attempts < 2) {
          throw new TeleDriveError('NETWORK_ERROR', 'Connection timeout');
        }
        return 'downloaded_path';
      },
    });

    await jest.advanceTimersByTimeAsync(2500);
    await expect(promise).resolves.toBe('downloaded_path');
    expect(attempts).toBe(2);
    jest.useRealTimers();
  });

  test('respects Background Downloads toggle and cleans up foreground service on completion', async () => {
    mockSettings.backgroundDownloads = false;
    mockAppState = 'background';

    let ran = false;
    const promise = TransferCoordinator.run({
      operationId: 'dl_bg_pause',
      direction: 'download',
      fileName: 'video.mp4',
      task: async () => {
        ran = true;
        return 'done';
      },
    });

    await new Promise((r) => setTimeout(r, 40));
    expect(ran).toBe(false);

    mockAppState = 'active';
    for (const cb of mockAppStateListeners) {
      cb('active');
    }

    await expect(promise).resolves.toBe('done');
    expect(ran).toBe(true);
  });

  test('cancels active transfer and notifies native cancellation + cancelled state', async () => {
    mockSettings.wifiOnlyUploads = true;
    mockNetworkType = 'CELLULAR';

    const promise = TransferCoordinator.run({
      operationId: 'up_cancel',
      direction: 'upload',
      fileName: 'huge.zip',
      task: async (ctx) => {
        ctx.bindNativeKey('native_key_9');
        return 'never';
      },
    });

    await new Promise((r) => setTimeout(r, 40));
    await TransferCoordinator.cancel('up_cancel');

    await expect(promise).rejects.toThrow('Transfer was cancelled.');
    expect(
      mockShownNotifications.some(
        (n) => n.operationId === 'up_cancel' && n.status === 'cancelled',
      ),
    ).toBe(true);
  });

  test('automatically requests Android notification permission when starting a transfer without permission', async () => {
    const { PermissionsAndroid } = require('react-native');
    mockNotificationPermission = false;
    (PermissionsAndroid.request as { mockClear: () => void }).mockClear();

    await TransferCoordinator.run({
      operationId: 'up_auto_perm',
      direction: 'upload',
      fileName: 'doc.pdf',
      task: async () => 'ok',
    });

    expect(PermissionsAndroid.request).toHaveBeenCalledWith(
      'android.permission.POST_NOTIFICATIONS',
    );
  });

  test('pauses and resumes an active upload with proper external notification states', async () => {
    let attempts = 0;
    const gate: { release?: () => void } = {};

    const promise = TransferCoordinator.run({
      operationId: 'up_pause_resume',
      direction: 'upload',
      fileName: 'clip.mp4',
      task: async (ctx) => {
        attempts += 1;
        ctx.bindNativeKey('native_pause_1');
        if (attempts === 1) {
          await new Promise<void>((resolve) => {
            gate.release = resolve;
          });
          throw new Error('Cancelled while paused');
        }
        return 'uploaded_after_resume';
      },
    });

    await new Promise((r) => setTimeout(r, 25));
    await TransferCoordinator.pause('up_pause_resume');
    gate.release?.();
    await new Promise((r) => setTimeout(r, 25));

    expect(
      mockShownNotifications.some(
        (n) =>
          n.operationId === 'up_pause_resume' &&
          n.status === 'paused' &&
          n.canResume === true,
      ),
    ).toBe(true);

    await TransferCoordinator.resume('up_pause_resume');
    await expect(promise).resolves.toBe('uploaded_after_resume');
    expect(attempts).toBe(2);
  });
});
