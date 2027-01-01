const fs = require('node:fs') as any;
const os = require('node:os') as any;
const path = require('node:path') as any;

const mockFs = fs;
const mockPath = path;
const mockTmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'teledrive-backup-test-'));
const mockTables = {
  settings: new Map<string, string>(),
  folders: new Map<string, any>(),
  files: new Map<string, any>(),
  backups: new Map<string, any>(),
};

let mockConnected = true;
let mockChannelId: string | null = '-100999';
const mockTelegramMessages = new Map<
  number,
  { fileId: string; fileName: string; sizeBytes: number; createdAt: number; caption: string; localPath: string }
>();
let mockNextMsgId = 500;
const mockDeleteChannelCalls: number[] = [];

jest.mock('expo', () => {
  const c = require('node:crypto') as any;
  const f = require('node:fs') as any;
  const p = require('node:path') as any;
  const { Buffer: Buf } = require('node:buffer') as any;

  const normKey = (input: string) =>
    input.trim().toUpperCase().replace(/[\s-]/g, '');
  const hashHex = (buf: any) =>
    c.createHash('sha256').update(buf).digest('hex');

  const gcmEncrypt = (key: any, plain: any) => {
    const iv = c.randomBytes(12);
    const cipher = c.createCipheriv('aes-256-gcm', key, iv);
    const encrypted = Buf.concat([
      cipher.update(plain),
      cipher.final(),
      cipher.getAuthTag(),
    ]);
    return { iv, encrypted };
  };

  const gcmDecrypt = (key: any, iv: any, encryptedWithTag: any) => {
    const tag = encryptedWithTag.subarray(encryptedWithTag.length - 16);
    const data = encryptedWithTag.subarray(0, encryptedWithTag.length - 16);
    const decipher = c.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buf.concat([decipher.update(data), decipher.final()]);
  };

  const wrap = (dek: any, secretUtf8: any) => {
    const salt = c.randomBytes(16);
    const kek = c.pbkdf2Sync(secretUtf8, salt, 1000, 32, 'sha256');
    const { iv, encrypted } = gcmEncrypt(kek, dek);
    return {
      saltBase64: salt.toString('base64'),
      ivBase64: iv.toString('base64'),
      wrappedDekBase64: encrypted.toString('base64'),
    };
  };

  const unwrap = (slot: any, secretUtf8: any) => {
    const salt = Buf.from(slot.saltBase64, 'base64');
    const iv = Buf.from(slot.ivBase64, 'base64');
    const wrapped = Buf.from(slot.wrappedDekBase64, 'base64');
    const kek = c.pbkdf2Sync(secretUtf8, salt, 1000, 32, 'sha256');
    return gcmDecrypt(kek, iv, wrapped);
  };

  const nativeCryptoMock = {
    computeSha256: jest.fn(async (filePath: string) =>
      hashHex(f.readFileSync(filePath.replace(/^file:\/\//, ''))),
    ),
    encryptFile: jest.fn(),
    decryptFile: jest.fn(),
    hasVaultKey: jest.fn(async () => true),
    exportVaultKeyBase64: jest.fn(async () =>
      Buf.alloc(32, 7).toString('base64'),
    ),
    importVaultKeyBase64: jest.fn(async () => true),
    generateRecoveryKey: jest.fn(async () => {
      const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      const raw = c.randomBytes(28);
      let out = 'TDRK';
      for (let i = 0; i < 28; i++) {
        if (i % 4 === 0) out += '-';
        out += alphabet[raw[i] % alphabet.length];
      }
      return out;
    }),
    createBackupSecurityBundle: jest.fn(
      async (password: string, recoveryKey: string) => {
        const { publicKey, privateKey } = c.generateKeyPairSync('rsa', {
          modulusLength: 2048,
        });
        const pubDer = publicKey.export({ type: 'spki', format: 'der' });
        const privDer = privateKey.export({ type: 'pkcs8', format: 'der' });
        const dek = c.randomBytes(32);
        const { iv, encrypted } = gcmEncrypt(dek, privDer);
        return {
          publicKeyBase64: pubDer.toString('base64'),
          wrappedPrivateKeyBundleJson: JSON.stringify({
            formatVersion: 1,
            kdf: 'PBKDF2-HMAC-SHA256',
            iterations: 1000,
            wrappedByPassword: wrap(dek, Buf.from(password, 'utf8')),
            wrappedByRecoveryKey: wrap(
              dek,
              Buf.from(normKey(recoveryKey), 'utf8'),
            ),
            privateKeyIvBase64: iv.toString('base64'),
            encryptedPrivateKeyBase64: encrypted.toString('base64'),
          }),
        };
      },
    ),
    createEncryptedBackup: jest.fn(
      async (
        plaintextManifestJson: string,
        password: string,
        recoveryKey: string,
        outputPath: string,
        backupId: string,
        createdAt: number,
      ) => {
        const cleanOut = outputPath.replace(/^file:\/\//, '');
        f.mkdirSync(p.dirname(cleanOut), { recursive: true });
        const dek = c.randomBytes(32);
        const { iv, encrypted } = gcmEncrypt(
          dek,
          Buf.from(plaintextManifestJson, 'utf8'),
        );
        const payloadIvBase64 = iv.toString('base64');
        const ciphertextBase64 = encrypted.toString('base64');
        const payloadSha256 = hashHex(`${payloadIvBase64}.${ciphertextBase64}`);
        const fileSha256 = hashHex(
          `TELEDRIVE_BACKUP|1|${backupId}|${createdAt}|AES-256-GCM|PBKDF2-HMAC-SHA256|1000|${payloadSha256}`,
        );
        const envelope = {
          magic: 'TELEDRIVE_BACKUP',
          formatVersion: 1,
          backupId,
          createdAt,
          algorithm: 'AES-256-GCM',
          kdf: 'PBKDF2-HMAC-SHA256',
          iterations: 1000,
          payloadIvBase64,
          ciphertextBase64,
          payloadSha256,
          fileSha256,
          wrappedByPassword: wrap(dek, Buf.from(password, 'utf8')),
          wrappedByRecoveryKey: wrap(
            dek,
            Buf.from(normKey(recoveryKey), 'utf8'),
          ),
        };
        f.writeFileSync(cleanOut, JSON.stringify(envelope), 'utf8');
        return {
          filePath: cleanOut,
          sizeBytes: f.statSync(cleanOut).size,
          fileSha256,
          payloadSha256,
          formatVersion: 1,
          algorithm: 'AES-256-GCM',
        };
      },
    ),
    createAutoEncryptedBackup: jest.fn(
      async (
        plaintextManifestJson: string,
        publicKeyBase64: string,
        wrappedPrivateKeyBundleJson: string,
        outputPath: string,
        backupId: string,
        createdAt: number,
      ) => {
        const cleanOut = outputPath.replace(/^file:\/\//, '');
        f.mkdirSync(p.dirname(cleanOut), { recursive: true });
        const dek = c.randomBytes(32);
        const { iv, encrypted } = gcmEncrypt(
          dek,
          Buf.from(plaintextManifestJson, 'utf8'),
        );
        const pubKey = c.createPublicKey({
          key: Buf.from(publicKeyBase64, 'base64'),
          format: 'der',
          type: 'spki',
        });
        const rsaWrappedDek = c.publicEncrypt(
          {
            key: pubKey,
            padding: c.constants.RSA_PKCS1_OAEP_PADDING,
            oaepHash: 'sha256',
          },
          dek,
        );
        const payloadIvBase64 = iv.toString('base64');
        const ciphertextBase64 = encrypted.toString('base64');
        const payloadSha256 = hashHex(`${payloadIvBase64}.${ciphertextBase64}`);
        const fileSha256 = hashHex(
          `TELEDRIVE_BACKUP|1|${backupId}|${createdAt}|AES-256-GCM|PBKDF2-HMAC-SHA256|1000|${payloadSha256}`,
        );
        const envelope = {
          magic: 'TELEDRIVE_BACKUP',
          formatVersion: 1,
          backupId,
          createdAt,
          algorithm: 'AES-256-GCM',
          kdf: 'PBKDF2-HMAC-SHA256',
          iterations: 1000,
          payloadIvBase64,
          ciphertextBase64,
          payloadSha256,
          fileSha256,
          wrappedAutoRsa: {
            rsaWrappedDekBase64: rsaWrappedDek.toString('base64'),
            keyBundle: JSON.parse(wrappedPrivateKeyBundleJson),
          },
        };
        f.writeFileSync(cleanOut, JSON.stringify(envelope), 'utf8');
        return {
          filePath: cleanOut,
          sizeBytes: f.statSync(cleanOut).size,
          fileSha256,
          payloadSha256,
          formatVersion: 1,
          algorithm: 'AES-256-GCM',
        };
      },
    ),
    inspectEncryptedBackup: jest.fn(async (filePath: string) => {
      const clean = filePath.replace(/^file:\/\//, '');
      if (!f.existsSync(clean)) {
        return { valid: false, error: 'Missing file', unsupportedVersion: false };
      }
      const root = JSON.parse(f.readFileSync(clean, 'utf8'));
      if (root.magic !== 'TELEDRIVE_BACKUP') {
        return {
          valid: false,
          error: 'Invalid magic header',
          unsupportedVersion: false,
        };
      }
      if (root.formatVersion !== 1) {
        return {
          valid: false,
          formatVersion: root.formatVersion,
          unsupportedVersion: true,
          error: `Unsupported version ${root.formatVersion}`,
        };
      }
      const actualPayloadSha = hashHex(
        `${root.payloadIvBase64}.${root.ciphertextBase64}`,
      );
      const actualFileSha = hashHex(
        `${root.magic}|${root.formatVersion}|${root.backupId}|${root.createdAt}|${root.algorithm}|${root.kdf}|${root.iterations}|${actualPayloadSha}`,
      );
      const ok =
        actualPayloadSha === root.payloadSha256 &&
        actualFileSha === root.fileSha256;
      return {
        valid: ok,
        integrityVerified: ok,
        unsupportedVersion: false,
        formatVersion: root.formatVersion,
        backupId: root.backupId,
        createdAt: root.createdAt,
        algorithm: root.algorithm,
        sizeBytes: f.statSync(clean).size,
        fileSha256: root.fileSha256,
        payloadSha256: root.payloadSha256,
        error: ok ? null : 'Checksum mismatch',
      };
    }),
    decryptEncryptedBackup: jest.fn(
      async (
        filePath: string,
        credential: string,
        credentialType: 'password' | 'recovery_key',
      ) => {
        const clean = filePath.replace(/^file:\/\//, '');
        const root = JSON.parse(f.readFileSync(clean, 'utf8'));
        const credBuf =
          credentialType === 'recovery_key'
            ? Buf.from(normKey(credential), 'utf8')
            : Buf.from(credential, 'utf8');
        const slotName =
          credentialType === 'recovery_key'
            ? 'wrappedByRecoveryKey'
            : 'wrappedByPassword';
        let dek: any;
        if (root.wrappedAutoRsa) {
          const bundle = root.wrappedAutoRsa.keyBundle;
          const bundleDek = unwrap(bundle[slotName], credBuf);
          const privDer = gcmDecrypt(
            bundleDek,
            Buf.from(bundle.privateKeyIvBase64, 'base64'),
            Buf.from(bundle.encryptedPrivateKeyBase64, 'base64'),
          );
          const privKey = c.createPrivateKey({
            key: privDer,
            format: 'der',
            type: 'pkcs8',
          });
          dek = c.privateDecrypt(
            {
              key: privKey,
              padding: c.constants.RSA_PKCS1_OAEP_PADDING,
              oaepHash: 'sha256',
            },
            Buf.from(root.wrappedAutoRsa.rsaWrappedDekBase64, 'base64'),
          );
        } else {
          dek = unwrap(root[slotName], credBuf);
        }
        const plain = gcmDecrypt(
          dek,
          Buf.from(root.payloadIvBase64, 'base64'),
          Buf.from(root.ciphertextBase64, 'base64'),
        );
        return plain.toString('utf8');
      },
    ),
  };

  return {
    requireOptionalNativeModule: jest.fn((name: string) =>
      name === 'TeleDriveCrypto' ? nativeCryptoMock : null,
    ),
  };
});

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '1.0.0' } },
}));

jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn(async () => ({
    execAsync: jest.fn(async () => {}),
    getFirstAsync: jest.fn(async (sql: string, params: any[]) => {
      if (sql.includes('FROM settings')) {
        const v = mockTables.settings.get(params[0]);
        return v ? { value: v } : null;
      }
      if (sql.includes('FROM backup_records WHERE id')) {
        return mockTables.backups.get(params[0]) ?? null;
      }
      if (sql.includes('FROM backup_records WHERE verification_status')) {
        const all = Array.from(mockTables.backups.values())
          .filter((r) => r.verification_status === 'verified')
          .sort((a, b) => b.created_at - a.created_at);
        return all[0] ?? null;
      }
      return null;
    }),
    getAllAsync: jest.fn(async (sql: string) => {
      if (sql.includes('FROM folders')) return Array.from(mockTables.folders.values());
      if (sql.includes('FROM files')) return Array.from(mockTables.files.values());
      if (sql.includes('FROM backup_records')) {
        return Array.from(mockTables.backups.values()).sort((a, b) => b.created_at - a.created_at);
      }
      return [];
    }),
    runAsync: jest.fn(async (sql: string, params: any[] = []) => {
      if (sql.includes('INSERT OR REPLACE INTO settings')) {
        mockTables.settings.set(params[0], params[1]);
      } else if (sql.includes('DELETE FROM settings WHERE key')) {
        mockTables.settings.delete(params[0]);
      } else if (sql.includes('INSERT INTO folders') || sql.includes('INSERT OR REPLACE INTO folders')) {
        mockTables.folders.set(params[0], {
          id: params[0],
          parent_id: params[1],
          name: params[2],
          created_at: params[3],
          modified_at: params[4],
        });
      } else if (sql.includes('DELETE FROM folders')) {
        mockTables.folders.clear();
      } else if (sql.includes('INSERT OR REPLACE INTO files') || sql.includes('INSERT INTO files')) {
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
      } else if (sql.includes('DELETE FROM files')) {
        mockTables.files.clear();
      } else if (sql.includes('INSERT OR REPLACE INTO backup_records')) {
        mockTables.backups.set(params[0], {
          id: params[0],
          name: params[1],
          created_at: params[2],
          size_bytes: params[3],
          destination: params[4],
          format_version: params[5],
          algorithm: params[6],
          verification_status: params[7],
          local_file_path: params[8],
          telegram_chat_id: params[9],
          telegram_message_id: params[10],
          telegram_file_id: params[11],
          file_sha256: params[12],
          verified_at: params[13],
        });
      } else if (sql.includes('UPDATE backup_records SET verification_status')) {
        const rec = mockTables.backups.get(params[2]);
        if (rec) {
          rec.verification_status = params[0];
          rec.verified_at = params[1];
        }
      } else if (sql.includes('DELETE FROM backup_records WHERE id')) {
        mockTables.backups.delete(params[0]);
      }
    }),
  })),
}));

jest.mock('expo-secure-store', () => ({
  setItemAsync: jest.fn(async () => {}),
  getItemAsync: jest.fn(async () => null),
  deleteItemAsync: jest.fn(async () => {}),
}));

jest.mock('expo-network', () => ({
  NetworkStateType: { WIFI: 'WIFI', ETHERNET: 'ETHERNET', CELLULAR: 'CELLULAR' },
  getNetworkStateAsync: jest.fn(async () => ({ isConnected: true, type: 'WIFI' })),
  addNetworkStateListener: jest.fn(() => ({ remove: jest.fn() })),
}));

jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn(async () => ({ canceled: true, assets: [] })),
}));

jest.mock('expo-file-system', () => {
  const f = require('node:fs') as any;
  const o = require('node:os') as any;
  const p = require('node:path') as any;
  const rootDir = f.mkdtempSync(p.join(o.tmpdir(), 'teledrive-efs-'));

  const toPath = (item: any) =>
    String(typeof item === 'string' ? item : item?.uri ?? '').replace(/^file:\/\//, '');

  class MockFile {
    uri: string;
    constructor(...parts: any[]) {
      this.uri = parts.map(toPath).filter(Boolean).join('/');
    }
    get exists() {
      return f.existsSync(this.uri);
    }
    delete() {
      if (f.existsSync(this.uri)) f.unlinkSync(this.uri);
    }
    copy(dest: MockFile) {
      f.mkdirSync(p.dirname(dest.uri), { recursive: true });
      f.copyFileSync(this.uri, dest.uri);
    }
  }
  class MockDirectory {
    uri: string;
    constructor(...parts: any[]) {
      this.uri = parts.map(toPath).filter(Boolean).join('/');
    }
    get exists() {
      return f.existsSync(this.uri);
    }
    create() {
      f.mkdirSync(this.uri, { recursive: true });
    }
    createFile(name: string) {
      return new MockFile(p.join(this.uri, name));
    }
  }
  return {
    Directory: MockDirectory,
    File: MockFile,
    Paths: {
      document: new MockDirectory(rootDir),
      cache: new MockDirectory(rootDir),
    },
  };
});

jest.mock('react-native', () => ({
  I18nManager: { isRTL: false },
  AppState: { currentState: 'active', addEventListener: jest.fn(() => ({ remove: jest.fn() })) },
  PermissionsAndroid: {
    PERMISSIONS: { POST_NOTIFICATIONS: 'android.permission.POST_NOTIFICATIONS' },
    RESULTS: { GRANTED: 'granted' },
    check: jest.fn(async () => true),
    request: jest.fn(async () => 'granted'),
  },
  Platform: { OS: 'android', Version: 34 },
}));

jest.mock('@/telegram/StorageChannelManager', () => ({
  StorageChannelManager: {
    ensureReadyChannel: jest.fn(async () => ({
      channelId: mockChannelId ?? '-100999',
      title: 'TeleDrive Storage',
      isPrivate: true,
      hasPublicUsername: false,
      accessible: true,
    })),
    getLinkedChannelInfo: jest.fn(async () =>
      mockChannelId
        ? {
            channelId: mockChannelId,
            title: 'TeleDrive Storage',
            isPrivate: true,
            hasPublicUsername: false,
            accessible: true,
          }
        : null,
    ),
  },
}));

jest.mock('@/telegram/TelegramClient', () => ({
  TelegramClient: {
    getAccountState: jest.fn(async () => ({
      connected: mockConnected,
      displayName: 'Test User',
      userId: '100',
      storageChannelId: mockChannelId,
    })),
    uploadEncryptedArtifact: jest.fn(async (_chatId: string, filePath: string, caption: string) => {
      const msgId = mockNextMsgId++;
      const clean = filePath.replace(/^file:\/\//, '');
      const copyPath = mockPath.join(mockTmpDir, `tg_remote_${msgId}.tdbackup`);
      mockFs.copyFileSync(clean, copyPath);
      mockTelegramMessages.set(msgId, {
        fileId: `tg_file_${msgId}`,
        fileName: mockPath.basename(clean),
        sizeBytes: mockFs.statSync(copyPath).size,
        createdAt: Date.now(),
        caption,
        localPath: copyPath,
      });
      return { messageId: msgId, fileId: `tg_file_${msgId}` };
    }),
    downloadEncryptedArtifact: jest.fn(async (fileId: string, dest: string) => {
      const entry = Array.from(mockTelegramMessages.values()).find((m) => m.fileId === fileId);
      if (!entry) throw new Error('Remote backup missing');
      const cleanDest = dest.replace(/^file:\/\//, '');
      mockFs.mkdirSync(mockPath.dirname(cleanDest), { recursive: true });
      mockFs.copyFileSync(entry.localPath, cleanDest);
      return cleanDest;
    }),
    listBackupMessages: jest.fn(async () =>
      Array.from(mockTelegramMessages.entries()).map(([messageId, v]) => ({
        messageId,
        fileId: v.fileId,
        fileName: v.fileName,
        sizeBytes: v.sizeBytes,
        createdAt: v.createdAt,
        caption: v.caption,
      })),
    ),
    verifyMessageFiles: jest.fn(async (_chatId: string, ids: number[]) =>
      ids.filter((id) => mockTelegramMessages.has(id) || id === 701),
    ),
    deleteChannelMessage: jest.fn(async (_chatId: string, msgId: number) => {
      mockDeleteChannelCalls.push(msgId);
      mockTelegramMessages.delete(msgId);
      return true;
    }),
    showTransferNotification: jest.fn(async () => true),
    addTransferProgressListener: jest.fn(() => () => {}),
    addTransferNotificationActionListener: jest.fn(() => () => {}),
  },
}));

import { BackupEngine } from '@/backup/BackupEngine';
import { BackupRepository } from '@/backup/BackupRepository';
import { RestoreEngine, RestoreSessionStore } from '@/backup/RestoreEngine';
import { SettingsRepository } from '@/data/SettingsRepository';
import { VaultRepository } from '@/data/VaultRepository';
import { CryptoBridge } from '@/security/CryptoBridge';

describe('TeleDrive Encrypted Backup & Restore System', () => {
  beforeEach(() => {
    mockTables.settings.clear();
    mockTables.folders.clear();
    mockTables.files.clear();
    mockTables.backups.clear();
    mockTelegramMessages.clear();
    mockDeleteChannelCalls.length = 0;
    mockConnected = true;
    mockChannelId = '-100999';
    RestoreSessionStore.reset();
  });

  afterAll(() => {
    fs.rmSync(mockTmpDir, { recursive: true, force: true });
  });

  test('creates AES-256-GCM .tdbackup, verifies SHA-256, rejects wrong credentials, and unlocks with Password or Recovery Key', async () => {
    const folder = await VaultRepository.createFolder('Projects', null);
    await VaultRepository.insertUploadedFile({
      id: 'f_alive',
      folderId: folder!.id,
      name: 'contract',
      extension: 'pdf',
      category: 'documents',
      sizeBytes: 4096,
      sha256: 'sha_contract',
      telegramChatId: '-100999',
      telegramMessageId: 701,
      telegramFileId: 'tg_701',
      ivBase64: 'AQEBAQEBAQEBAQEB',
      isEncrypted: true,
      createdAt: 1000,
      modifiedAt: 1000,
      lastOpenedAt: null,
    });
    await VaultRepository.insertUploadedFile({
      id: 'f_missing_on_tg',
      folderId: null,
      name: 'gone',
      extension: 'zip',
      category: 'archives',
      sizeBytes: 2048,
      sha256: 'sha_gone',
      telegramChatId: '-100999',
      telegramMessageId: 9999, // Does NOT exist on Telegram mock
      telegramFileId: 'tg_9999',
      ivBase64: 'AgICAgICAgICAgIC',
      isEncrypted: true,
      createdAt: 2000,
      modifiedAt: 2000,
      lastOpenedAt: null,
    });

    const recoveryKey = await BackupEngine.generateRecoveryKey();
    expect(recoveryKey.startsWith('TDRK-')).toBe(true);

    const record = await BackupEngine.createBackupWithCredentials({
      password: 'StrongPassword!99',
      recoveryKey,
      destination: 'both',
    });

    expect(record.verificationStatus).toBe('verified');
    expect(record.telegramMessageId).not.toBeNull();
    expect(record.localFilePath).not.toBeNull();

    // Inspection reveals envelope info without decrypting file names
    const envelope = await CryptoBridge.inspectEncryptedBackup(record.localFilePath!);
    expect(envelope.valid).toBe(true);
    expect(JSON.stringify(envelope)).not.toContain('contract');

    // Wrong password fails authentication
    await expect(
      RestoreEngine.authenticateAndBuildPreview({
        record,
        credential: 'WrongPassword',
        credentialType: 'password',
      }),
    ).rejects.toThrow();

    // Wrong Recovery Key fails authentication
    await expect(
      RestoreEngine.authenticateAndBuildPreview({
        record,
        credential: 'TDRK-AAAA-BBBB-CCCC-DDDD-EEEE-FFFF-GGGG',
        credentialType: 'recovery_key',
      }),
    ).rejects.toThrow();

    // Clear current SQLite library to simulate clean phone restore via Recovery Key!
    mockTables.files.clear();
    mockTables.folders.clear();

    const { preview } = await RestoreEngine.authenticateAndBuildPreview({
      record,
      credential: recoveryKey,
      credentialType: 'recovery_key',
    });
    expect(preview.fileCount).toBe(2);
    expect(preview.folderCount).toBe(1);
    expect(preview.availableTelegramReferences).toBe(1);
    expect(preview.missingFiles).toBe(1);

    // Replace restore rebuilds ONLY existing valid files and preserves cloud files
    const result = await RestoreEngine.executeRestore({ mode: 'replace' });
    // One referenced file is missing from Telegram, so the restore is
    // honestly reported as partial, not completed.
    expect(result.status).toBe('partial');
    expect(result.restoredFiles).toBe(1);
    expect(result.restoredFolders).toBe(1);
    expect(result.missingTelegramFiles).toBe(1);
    expect(mockDeleteChannelCalls).toHaveLength(0);

    const restoredFiles = await VaultRepository.listFiles();
    expect(restoredFiles.map((f) => f.id)).toEqual(['f_alive']);

    // Second pass using Merge detects duplicates accurately
    await RestoreEngine.authenticateAndBuildPreview({
      record,
      credential: 'StrongPassword!99',
      credentialType: 'password',
    });
    const mergePreview = RestoreSessionStore.getState().preview!;
    expect(mergePreview.duplicateRecords).toBe(1);

    const mergeResult = await RestoreEngine.executeRestore({ mode: 'merge' });
    expect(mergeResult.restoredFiles).toBe(0);
    expect(mergeResult.duplicatesSkipped).toBe(2); // 1 folder + 1 file
  });

  test('detects tampered .tdbackup checksum and handles Telegram disconnected discovery gracefully', async () => {
    const recoveryKey = await BackupEngine.generateRecoveryKey();
    const record = await BackupEngine.createBackupWithCredentials({
      password: 'BackupPass123',
      recoveryKey,
      destination: 'local',
    });

    // Tamper payload character inside encrypted file
    const raw = JSON.parse(fs.readFileSync(record.localFilePath!, 'utf8'));
    raw.ciphertextBase64 = `AAAA${raw.ciphertextBase64.slice(4)}`;
    fs.writeFileSync(record.localFilePath!, JSON.stringify(raw), 'utf8');

    const verified = await BackupEngine.verifyBackupRecord(record);
    expect(verified.verificationStatus).toBe('corrupted');

    mockConnected = false;
    const discovery = await RestoreEngine.discoverBackups();
    expect(discovery.telegramConnected).toBe(false);
    expect(discovery.errorCode).toBe('TELEGRAM_DISCONNECTED');
    expect(discovery.backups).toHaveLength(1);
  });

  test('creates scheduled automatic backup using public key bundle without storing plaintext secrets', async () => {
    const recoveryKey = await BackupEngine.generateRecoveryKey();
    const bundle = await CryptoBridge.createBackupSecurityBundle('AutoPass99!', recoveryKey);
    await SettingsRepository.saveBackupSecurityBundle(bundle);
    await SettingsRepository.save({
      ...(await SettingsRepository.load()),
      autoBackupEnabled: true,
      backupFrequency: 'daily',
      backupDestination: 'local',
      backupPasswordConfigured: true,
      recoveryKeyConfigured: true,
      lastBackupAt: null,
      lastAutoBackupCheckAt: null,
    });

    const folder = await VaultRepository.createFolder('AutoFolder', null);
    expect(folder).not.toBeNull();

    const created = await BackupEngine.createScheduledAutoBackup();
    expect(created).not.toBeNull();
    expect(created?.verificationStatus).toBe('verified');

    // Immediate duplicate schedule attempt is blocked
    const duplicateRun = await BackupEngine.createScheduledAutoBackup();
    expect(duplicateRun).toBeNull();

    // Auto-created backup decrypts with user's Password!
    const { preview } = await RestoreEngine.authenticateAndBuildPreview({
      record: created!,
      credential: 'AutoPass99!',
      credentialType: 'password',
    });
    expect(preview.folderCount).toBe(1);

    // Deleting backup removes SQLite record & local file
    await BackupEngine.deleteBackup(created!);
    expect(await BackupRepository.listRecords()).toHaveLength(0);
    expect(fs.existsSync(created!.localFilePath!)).toBe(false);
  });
});
