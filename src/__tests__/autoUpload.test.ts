import { DEFAULT_TELEDRIVE_SETTINGS, TeleDriveSettings } from '@/domain/models';

const mockSettings: TeleDriveSettings = {
  ...DEFAULT_TELEDRIVE_SETTINGS,
  autoUploadEnabled: true,
};

const mockFolderRows = new Map<string, any>();
const mockFileRows = new Map<string, any>();
const mockUploadedInputs: any[] = [];
const mockScanMap = new Map<string, { permissionRevoked: boolean; files: any[] }>();
let mockConnected = true;
let mockDedupHashes = new Set<string>();

jest.mock('expo-file-system', () => ({
  Paths: { cache: 'file:///cache' },
  File: class MockFile {
    uri: string;
    exists = false;
    constructor(_dir: string, name: string) {
      this.uri = `file:///cache/${name}`;
    }
    delete() {
      this.exists = false;
    }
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
    isConnected: true,
    type: 'WIFI',
  })),
  addNetworkStateListener: jest.fn(() => ({ remove: jest.fn() })),
}));

jest.mock('react-native', () => ({
  Platform: { OS: 'android', Version: 34 },
  AppState: {
    addEventListener: jest.fn(() => ({ remove: jest.fn() })),
  },
}));

jest.mock('@/data/SettingsRepository', () => ({
  SettingsRepository: {
    load: jest.fn(async () => ({ ...mockSettings })),
  },
}));

jest.mock('@/data/VaultRepository', () => ({
  VaultRepository: {
    listFolders: jest.fn(async () => []),
    createFolder: jest.fn(async (name: string) => ({
      id: `vault_${name}`,
      parentId: null,
      name,
      createdAt: Date.now(),
      modifiedAt: Date.now(),
    })),
  },
}));

jest.mock('@/database/TeleDriveDatabase', () => ({
  getTeleDriveDatabase: jest.fn(async () => ({
    getAllAsync: jest.fn(async (sql: string, params?: any[]) => {
      if (sql.includes('FROM auto_upload_folders')) {
        return Array.from(mockFolderRows.values());
      }
      if (sql.includes('FROM auto_upload_files')) {
        const folderUri = params?.[0];
        const all = Array.from(mockFileRows.values()).filter((r) =>
          folderUri ? r.folder_uri === folderUri : true,
        );
        if (sql.includes("status IN ('completed', 'deduplicated')")) {
          return all.filter(
            (r) => r.status === 'completed' || r.status === 'deduplicated',
          );
        }
        return all;
      }
      return [];
    }),
    runAsync: jest.fn(async (sql: string, params: any[]) => {
      if (sql.includes('INSERT OR REPLACE INTO auto_upload_folders')) {
        mockFolderRows.set(params[0], {
          uri: params[0],
          name: params[1],
          enabled: params[2],
          status: params[3],
          synced_count: params[4],
          last_sync_at: params[5],
          last_error: params[6],
          added_at: params[7],
        });
      } else if (sql.includes('UPDATE auto_upload_folders SET status = ?, synced_count')) {
        const row = mockFolderRows.get(params[4]);
        if (row) {
          row.status = params[0];
          row.synced_count = params[1];
          row.last_sync_at = params[2];
          row.last_error = params[3];
        }
      } else if (sql.includes('UPDATE auto_upload_folders SET status = ?, last_error = ?')) {
        const row = mockFolderRows.get(params[2]);
        if (row) {
          row.status = params[0];
          row.last_error = params[1];
        }
      } else if (sql.includes('UPDATE auto_upload_folders SET status = ?, last_error = NULL')) {
        const row = mockFolderRows.get(params[1]);
        if (row) {
          row.status = params[0];
          row.last_error = null;
        }
      } else if (sql.includes('DELETE FROM auto_upload_folders')) {
        mockFolderRows.delete(params[0]);
      } else if (sql.includes('DELETE FROM auto_upload_files WHERE folder_uri')) {
        for (const [k, v] of mockFileRows.entries()) {
          if (v.folder_uri === params[0]) mockFileRows.delete(k);
        }
      } else if (sql.includes('INSERT OR REPLACE INTO auto_upload_files')) {
        mockFileRows.set(params[0], {
          file_uri: params[0],
          folder_uri: params[1],
          file_name: params[2],
          size_bytes: params[3],
          last_modified: params[4],
          sha256: params[5],
          status: params[6],
          uploaded_file_id: params[7],
          updated_at: params[8],
        });
      } else if (sql.includes('UPDATE auto_upload_files')) {
        const key = params[params.length - 1];
        const row = mockFileRows.get(key);
        if (row) {
          row.status = params[0];
          if (params.length === 4) {
            row.uploaded_file_id = params[1];
            row.updated_at = params[2];
          } else {
            row.updated_at = params[1];
          }
        }
      }
    }),
  })),
}));

jest.mock('@/telegram/TelegramClient', () => ({
  TelegramClient: {
    isNativeAvailable: jest.fn(() => true),
    getAccountState: jest.fn(async () => ({
      connected: mockConnected,
      displayName: 'Test User',
      userId: '12345',
      storageChannelId: '-100123',
    })),
    scanDocumentTreeFiles: jest.fn(async (treeUri: string) => {
      return mockScanMap.get(treeUri) ?? { permissionRevoked: false, files: [] };
    }),
    stageContentUriToCache: jest.fn(async (_contentUri: string, destPath: string) => destPath),
    listPersistedFolderPermissions: jest.fn(async () => Array.from(mockScanMap.keys())),
    releasePersistedFolderPermission: jest.fn(async () => true),
    scheduleAutoUploadWork: jest.fn(async () => true),
    addAutoUploadTriggerListener: jest.fn(() => () => {}),
  },
}));

jest.mock('@/storage/EncryptedTransferPipeline', () => ({
  EncryptedTransferPipeline: {
    uploadFile: jest.fn(async (input: any) => {
      mockUploadedInputs.push(input);
      const isDup = mockDedupHashes.has(input.name);
      return {
        deduplicated: isDup,
        fileId: `file_${input.name}`,
        channelId: '-100123',
        ivBase64: 'YWJjZGVmZ2hpamts',
      };
    }),
  },
}));

import { AutoUploadManager } from '@/storage/AutoUploadManager';

describe('AutoUploadManager', () => {
  beforeEach(() => {
    mockFolderRows.clear();
    mockFileRows.clear();
    mockUploadedInputs.length = 0;
    mockScanMap.clear();
    mockDedupHashes.clear();
    mockConnected = true;
    mockSettings.autoUploadEnabled = true;
    mockSettings.wifiOnlyUploads = false;
  });

  test('uploads newly added files only from explicitly selected folders and skips duplicates', async () => {
    await AutoUploadManager.addFolderRecord({
      uri: 'content://tree/camera',
      name: 'Camera',
    });

    mockScanMap.set('content://tree/camera', {
      permissionRevoked: false,
      files: [
        {
          uri: 'content://doc/photo1',
          name: 'IMG_001.jpg',
          sizeBytes: 4096,
          lastModified: 1700000000000,
          mimeType: 'image/jpeg',
          relativePath: 'IMG_001.jpg',
        },
        {
          uri: 'content://doc/dup',
          name: 'DUPLICATE.jpg',
          sizeBytes: 2048,
          lastModified: 1700000001000,
          mimeType: 'image/jpeg',
          relativePath: 'DUPLICATE.jpg',
        },
      ],
    });
    // Unselected folder must never be scanned or uploaded
    mockScanMap.set('content://tree/unselected', {
      permissionRevoked: false,
      files: [
        {
          uri: 'content://doc/secret',
          name: 'private.pdf',
          sizeBytes: 1024,
          lastModified: 1700000002000,
          mimeType: 'application/pdf',
          relativePath: 'private.pdf',
        },
      ],
    });
    mockDedupHashes.add('DUPLICATE');

    const summary = await AutoUploadManager.syncNow();
    expect(summary.scannedFolders).toBe(1);
    expect(summary.uploadedCount).toBe(1);
    expect(summary.deduplicatedCount).toBe(1);
    expect(mockUploadedInputs.map((i) => i.name)).toEqual(['IMG_001', 'DUPLICATE']);

    // Second scan with no new files should not re-upload already synced items
    mockUploadedInputs.length = 0;
    const secondSummary = await AutoUploadManager.syncNow();
    expect(secondSummary.uploadedCount).toBe(0);
    expect(mockUploadedInputs).toHaveLength(0);
  });

  test('handles revoked folder permissions gracefully without crashing', async () => {
    await AutoUploadManager.addFolderRecord({
      uri: 'content://tree/revoked',
      name: 'Screenshots',
    });
    mockScanMap.set('content://tree/revoked', {
      permissionRevoked: true,
      files: [],
    });

    const summary = await AutoUploadManager.syncNow();
    expect(summary.revokedFolders).toEqual(['content://tree/revoked']);

    const folders = await AutoUploadManager.listFolders();
    expect(folders[0].status).toBe('permission_revoked');
  });
});
