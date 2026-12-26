import { formatFileSize } from '@/core/format';
import { SettingsRepository } from '@/data/SettingsRepository';
import { VaultRepository } from '@/data/VaultRepository';
import { DEFAULT_TELEDRIVE_SETTINGS } from '@/domain/models';
import { groupRecentFilesByDate } from '@/features/recent/utils/groupRecentFiles';
import { CryptoBridge } from '@/security/CryptoBridge';
import { TelegramClient } from '@/telegram/TelegramClient';

// In-memory SQLite mock backed by real SQL semantics for Node Jest execution
const mockTables = {
  settings: new Map<string, string>(),
  folders: new Map<string, any>(),
  files: new Map<string, any>(),
};

jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn(async () => ({
    execAsync: jest.fn(async () => {}),
    getFirstAsync: jest.fn(async (sql: string, params: any[]) => {
      if (sql.includes('FROM settings')) {
        const value = mockTables.settings.get(params[0]);
        return value ? { value } : null;
      }
      if (sql.includes('FROM files WHERE sha256')) {
        for (const row of mockTables.files.values()) {
          if (row.sha256 === params[0] && row.is_encrypted === 1) return row;
        }
        return null;
      }
      if (sql.includes('FROM files WHERE id')) {
        return mockTables.files.get(params[0]) ?? null;
      }
      return null;
    }),
    getAllAsync: jest.fn(async (sql: string) => {
      if (sql.includes('FROM folders')) return Array.from(mockTables.folders.values());
      if (sql.includes('FROM files')) return Array.from(mockTables.files.values());
      return [];
    }),
    runAsync: jest.fn(async (sql: string, params: any[]) => {
      if (sql.includes('INSERT OR REPLACE INTO settings')) {
        mockTables.settings.set(params[0], params[1]);
      } else if (sql.includes('INSERT INTO folders')) {
        mockTables.folders.set(params[0], {
          id: params[0],
          parent_id: params[1],
          name: params[2],
          created_at: params[3],
          modified_at: params[4],
        });
      } else if (sql.includes('UPDATE folders SET name')) {
        const row = mockTables.folders.get(params[2]);
        if (row) {
          row.name = params[0];
          row.modified_at = params[1];
        }
      } else if (sql.includes('UPDATE folders SET parent_id')) {
        const row = mockTables.folders.get(params[2]);
        if (row) {
          row.parent_id = params[0];
          row.modified_at = params[1];
        }
      } else if (sql.includes('DELETE FROM folders')) {
        mockTables.folders.delete(params[0]);
      } else if (sql.includes('INSERT OR REPLACE INTO files')) {
        mockTables.files.set(params[0], {
          id: params[0],
          folder_id: params[1],
          name: params[2],
          extension: params[3],
          category: params[4],
          size_bytes: params[5],
          sha256: params[6],
          telegram_chat_id: params[7],
          telegram_message_id: params[8],
          telegram_file_id: params[9],
          iv_base64: params[10],
          is_encrypted: params[11],
          created_at: params[12],
          modified_at: params[13],
          last_opened_at: params[14],
        });
      } else if (sql.includes('UPDATE files SET last_opened_at')) {
        const row = mockTables.files.get(params[1]);
        if (row) row.last_opened_at = params[0];
      } else if (sql.includes('UPDATE files SET folder_id')) {
        const row = mockTables.files.get(params[2]);
        if (row) {
          row.folder_id = params[0];
          row.modified_at = params[1];
        }
      } else if (sql.includes('DELETE FROM files WHERE folder_id')) {
        for (const [k, v] of mockTables.files.entries()) {
          if (v.folder_id === params[0]) mockTables.files.delete(k);
        }
      } else if (sql.includes('DELETE FROM files WHERE id')) {
        mockTables.files.delete(params[0]);
      }
    }),
  })),
}));

jest.mock('expo-secure-store', () => ({
  setItemAsync: jest.fn(async () => {}),
  getItemAsync: jest.fn(async () => null),
  deleteItemAsync: jest.fn(async () => {}),
}));

describe('TeleDrive Core Integration Suite', () => {
  beforeEach(() => {
    mockTables.settings.clear();
    mockTables.folders.clear();
    mockTables.files.clear();
  });

  test('persists valid settings and rejects invalid proxy port', async () => {
    const next = {
      ...DEFAULT_TELEDRIVE_SETTINGS,
      wifiOnlyUploads: true,
      wifiOnlyDownloads: true,
      autoRetryUploads: false,
      themeMode: 'light' as const,
      language: 'ar' as const,
    };
    await SettingsRepository.save(next);
    const loaded = await SettingsRepository.load();
    expect(loaded.wifiOnlyUploads).toBe(true);
    expect(loaded.wifiOnlyDownloads).toBe(true);
    expect(loaded.autoRetryUploads).toBe(false);
    expect(loaded.themeMode).toBe('light');
    expect(loaded.language).toBe('ar');

    await expect(
      SettingsRepository.save({
        ...DEFAULT_TELEDRIVE_SETTINGS,
        proxyEnabled: true,
        proxyHost: '127.0.0.1',
        proxyPort: 70000,
      }),
    ).rejects.toThrow('Proxy port must be between 1 and 65535.');
  });

  test('creates, renames, and recursively deletes folders and nested files in VaultRepository', async () => {
    const parent = await VaultRepository.createFolder('Documents', null);
    expect(parent).not.toBeNull();
    expect(parent?.name).toBe('Documents');

    await VaultRepository.renameFolder(parent!.id, 'Work Docs');
    const child = await VaultRepository.createFolder('Reports', parent!.id);
    expect(child).not.toBeNull();

    const now = Date.now();
    await VaultRepository.insertUploadedFile({
      id: 'nested_file_1',
      folderId: child!.id,
      name: 'summary',
      extension: 'pdf',
      category: 'documents',
      sizeBytes: 1024,
      sha256: 'nestedsha256',
      telegramChatId: '-100123',
      telegramMessageId: 99,
      telegramFileId: 'tg_99',
      ivBase64: 'YWJjZGVmZ2hpamts',
      isEncrypted: true,
      createdAt: now,
      modifiedAt: now,
      lastOpenedAt: null,
    });

    const fetched = await VaultRepository.getFileById('nested_file_1');
    expect(fetched?.ivBase64).toBe('YWJjZGVmZ2hpamts');

    const deletedFiles = await VaultRepository.deleteFolder(parent!.id);
    expect(deletedFiles.map((f) => f.id)).toEqual(['nested_file_1']);
    expect(await VaultRepository.listFolders()).toHaveLength(0);
    expect(await VaultRepository.listFiles()).toHaveLength(0);
  });

  test('detects encrypted SHA-256 duplicates and tracks Recent opened timestamp', async () => {
    const now = Date.now();
    mockTables.files.set('f1', {
      id: 'f1',
      folder_id: null,
      name: 'report',
      extension: 'pdf',
      category: 'documents',
      size_bytes: 2048,
      sha256: 'abc123sha256',
      telegram_chat_id: '-100123',
      telegram_message_id: 42,
      telegram_file_id: 'tg_42',
      is_encrypted: 1,
      created_at: now,
      modified_at: now,
      last_opened_at: null,
    });

    const dup = await VaultRepository.findDuplicateBySha256('abc123sha256');
    expect(dup?.id).toBe('f1');

    await VaultRepository.markFileOpened('f1');
    const files = await VaultRepository.listFiles();
    expect(files[0].lastOpenedAt).not.toBeNull();
  });

  test('groups recent files chronologically into Today, Yesterday, Previous 7 days, Earlier', () => {
    const base = new Date(2026, 11, 26, 12, 0, 0).getTime();
    const day = 24 * 60 * 60 * 1000;
    const sections = groupRecentFilesByDate(
      [
        {
          id: '1',
          name: 'a',
          extension: 'txt',
          category: 'documents',
          sizeLabel: '1 KB',
          timestampMs: base - 1000,
          displayTimeLabel: 'Today',
        },
        {
          id: '2',
          name: 'b',
          extension: 'png',
          category: 'images',
          sizeLabel: '2 KB',
          timestampMs: base - day,
          displayTimeLabel: 'Yesterday',
        },
        {
          id: '3',
          name: 'c',
          extension: 'mp4',
          category: 'videos',
          sizeLabel: '3 MB',
          timestampMs: base - 4 * day,
          displayTimeLabel: '4d ago',
        },
        {
          id: '4',
          name: 'd',
          extension: 'zip',
          category: 'archives',
          sizeLabel: '4 MB',
          timestampMs: base - 20 * day,
          displayTimeLabel: 'Older',
        },
      ],
      base,
    );

    expect(sections.map((s) => s.key)).toEqual([
      'today',
      'yesterday',
      'previous7Days',
      'earlier',
    ]);
  });

  test('blocks plaintext upload when native TeleDriveCrypto is unavailable', async () => {
    expect(CryptoBridge.isNativeAvailable()).toBe(false);
    await expect(
      CryptoBridge.encryptBeforeUpload('/tmp/plain.txt', '/tmp/enc.tdenc'),
    ).rejects.toThrow('Refusing upload: native AES-256-GCM encryption module is unavailable.');
  });

  test('reports TDLib unavailable when native libtdjson.so is not linked', async () => {
    expect(TelegramClient.isNativeAvailable()).toBe(false);
    await expect(
      TelegramClient.uploadEncryptedArtifact('-100123', '/tmp/enc.tdenc', 'cap'),
    ).rejects.toThrow('TDLib native Android module (libtdjson.so) is not linked in this build.');
  });

  test('formats file sizes accurately', () => {
    expect(formatFileSize(0)).toBe('0 B');
    expect(formatFileSize(1536)).toBe('1.5 KB');
    expect(formatFileSize(2 * 1024 * 1024)).toBe('2.0 MB');
  });

  test('moves files and folders safely while preventing folder cycles', async () => {
    const parent = await VaultRepository.createFolder('Parent', null);
    const child = await VaultRepository.createFolder('Child', parent!.id);
    const target = await VaultRepository.createFolder('Target', null);

    await VaultRepository.insertUploadedFile({
      id: 'f_move',
      folderId: null,
      name: 'note',
      extension: 'txt',
      category: 'documents',
      sizeBytes: 128,
      sha256: 'hash_move',
      telegramChatId: '-1001',
      telegramMessageId: 7,
      telegramFileId: 'tg_7',
      isEncrypted: true,
      createdAt: 1000,
      modifiedAt: 1000,
      lastOpenedAt: null,
    });

    await VaultRepository.moveFile('f_move', target!.id);
    const filesAfterMove = await VaultRepository.listFiles();
    expect(filesAfterMove.find((f) => f.id === 'f_move')?.folderId).toBe(target!.id);

    // Moving Parent into its Child should be blocked (parentId stays null)
    await VaultRepository.moveFolder(parent!.id, child!.id);
    let folders = await VaultRepository.listFolders();
    expect(folders.find((f) => f.id === parent!.id)?.parentId).toBeNull();

    // Moving Parent into Target should succeed
    await VaultRepository.moveFolder(parent!.id, target!.id);
    folders = await VaultRepository.listFolders();
    expect(folders.find((f) => f.id === parent!.id)?.parentId).toBe(target!.id);
  });
});
