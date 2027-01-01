import { requireOptionalNativeModule } from 'expo';

import { TeleDriveError } from '@/core/errors';
import { logger } from '@/core/logger';

export interface NativeBackupSecurityBundle {
  publicKeyBase64: string;
  wrappedPrivateKeyBundleJson: string;
}

export interface NativeCreatedBackupInfo {
  filePath: string;
  sizeBytes: number;
  fileSha256: string;
  payloadSha256: string;
  formatVersion: number;
  algorithm: string;
}

export interface NativeBackupInspection {
  valid: boolean;
  integrityVerified?: boolean;
  unsupportedVersion?: boolean;
  formatVersion?: number;
  backupId?: string;
  createdAt?: number;
  algorithm?: string;
  sizeBytes?: number;
  fileSha256?: string;
  payloadSha256?: string;
  hasPasswordWrap?: boolean;
  hasRecoveryKeyWrap?: boolean;
  /** True for envelopes written before the full-envelope digest existed. */
  legacyEnvelope?: boolean;
  error?: string | null;
}

interface NativeTeleDriveCrypto {
  computeSha256(filePath: string): Promise<string>;
  encryptFile(
    inputPath: string,
    outputPath: string,
  ): Promise<{
    algorithm: 'AES-256-GCM';
    ivBase64: string;
    keyAlias: string;
    plaintextBytes?: number;
    encryptedBytes: number;
  }>;
  decryptFile(
    inputPath: string,
    outputPath: string,
    ivBase64: string,
  ): Promise<string>;
  generateRecoveryKey(): Promise<string>;
  createBackupSecurityBundle(
    password: string,
    recoveryKey: string,
  ): Promise<NativeBackupSecurityBundle>;
  createEncryptedBackup(
    plaintextManifestJson: string,
    password: string,
    recoveryKey: string,
    outputPath: string,
    backupId: string,
    createdAt: number,
  ): Promise<NativeCreatedBackupInfo>;
  createAutoEncryptedBackup(
    plaintextManifestJson: string,
    publicKeyBase64: string,
    wrappedPrivateKeyBundleJson: string,
    outputPath: string,
    backupId: string,
    createdAt: number,
  ): Promise<NativeCreatedBackupInfo>;
  inspectEncryptedBackup(filePath: string): Promise<NativeBackupInspection>;
  decryptEncryptedBackup(
    filePath: string,
    credential: string,
    credentialType: 'password' | 'recovery_key',
  ): Promise<string>;
  hasVaultKey?: () => Promise<boolean>;
  exportVaultKeyBase64?: () => Promise<string>;
  importVaultKeyBase64?: (keyBase64: string) => Promise<boolean>;
}

const nativeCrypto =
  requireOptionalNativeModule<NativeTeleDriveCrypto>('TeleDriveCrypto');

function assertValidPath(path: string, label: string): string {
  const trimmed = path.trim();
  if (!trimmed) {
    throw new TeleDriveError('STORAGE_ERROR', `${label} path cannot be empty.`);
  }
  return trimmed;
}

const BASE64_RE = /^[A-Za-z0-9+/]+={0,2}$/;
const SHA256_HEX_RE = /^[0-9a-f]{64}$/i;
const RECOVERY_KEY_RE = /^TDRK(?:-[A-Z2-9]{4}){7}$/;

/** Decoded byte length of a base64 string, or -1 when malformed. */
function base64ByteLength(value: string): number {
  const clean = value.trim();
  if (!clean || clean.length % 4 !== 0 || !BASE64_RE.test(clean)) return -1;
  const padding = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  return (clean.length / 4) * 3 - padding;
}

function assertBackupPassword(password: string): void {
  // Exact bytes are used for key derivation: never trim a password, or a
  // password created with surrounding spaces could never unlock its backup.
  if (password.length < 6) {
    throw new TeleDriveError(
      'INVALID_SETTING',
      'Backup password must be at least 6 characters.',
    );
  }
}

function assertRecoveryKey(recoveryKey: string): void {
  const normalized = recoveryKey.trim().toUpperCase().replace(/[\s-]/g, '');
  if (normalized.length < 16) {
    throw new TeleDriveError('INVALID_SETTING', 'Valid Recovery Key required.');
  }
}

function assertCreatedBackupInfo(
  info: NativeCreatedBackupInfo,
): NativeCreatedBackupInfo {
  if (
    !info ||
    info.algorithm !== 'AES-256-GCM' ||
    !Number.isFinite(info.sizeBytes) ||
    info.sizeBytes <= 0 ||
    !SHA256_HEX_RE.test(info.fileSha256 ?? '') ||
    !SHA256_HEX_RE.test(info.payloadSha256 ?? '')
  ) {
    throw new TeleDriveError(
      'ENCRYPTION_FAILED',
      'Native backup encryption returned an invalid result; refusing to use it.',
    );
  }
  return info;
}

/**
 * Mandatory client-side AES-256-GCM & SHA-256 security boundary.
 * Refuses to proceed with plaintext uploads when native Android crypto is unavailable.
 */
export const CryptoBridge = {
  isNativeAvailable(): boolean {
    return nativeCrypto !== null;
  },

  async computeSha256(filePath: string): Promise<string> {
    const cleanPath = assertValidPath(filePath, 'Source file');
    if (!nativeCrypto) {
      throw new TeleDriveError(
        'CRYPTO_UNAVAILABLE',
        'Native Android TeleDriveCrypto module is not built into this runtime.',
      );
    }
    try {
      const digest = await nativeCrypto.computeSha256(cleanPath);
      if (!SHA256_HEX_RE.test(digest ?? '')) {
        throw new TeleDriveError(
          'STORAGE_ERROR',
          'Native SHA-256 returned an invalid digest.',
        );
      }
      return digest.toLowerCase();
    } catch (error) {
      if (error instanceof TeleDriveError) throw error;
      logger.error('CryptoBridge', 'SHA-256 computation failed');
      throw new TeleDriveError(
        'STORAGE_ERROR',
        error instanceof Error ? error.message : 'Failed to compute SHA-256.',
      );
    }
  },

  async encryptBeforeUpload(inputPath: string, outputPath: string) {
    const cleanIn = assertValidPath(inputPath, 'Plaintext input');
    const cleanOut = assertValidPath(outputPath, 'Encrypted output');
    if (!nativeCrypto) {
      throw new TeleDriveError(
        'CRYPTO_UNAVAILABLE',
        'Refusing upload: native AES-256-GCM encryption module is unavailable.',
      );
    }
    try {
      const result = await nativeCrypto.encryptFile(cleanIn, cleanOut);
      if (
        !result ||
        result.algorithm !== 'AES-256-GCM' ||
        base64ByteLength(result.ivBase64 ?? '') !== 12 ||
        !Number.isFinite(result.encryptedBytes) ||
        result.encryptedBytes <= 16 ||
        (result.plaintextBytes !== undefined &&
          result.encryptedBytes !== result.plaintextBytes + 16)
      ) {
        throw new TeleDriveError(
          'ENCRYPTION_FAILED',
          'Native encryption returned an invalid result; refusing upload.',
        );
      }
      return result;
    } catch (error) {
      if (error instanceof TeleDriveError) throw error;
      logger.error('CryptoBridge', 'AES-256-GCM encryption failed');
      throw new TeleDriveError(
        'ENCRYPTION_FAILED',
        error instanceof Error ? error.message : 'AES-256-GCM encryption failed.',
      );
    }
  },

  async decryptAfterDownload(
    inputPath: string,
    outputPath: string,
    ivBase64: string,
  ): Promise<string> {
    const cleanIn = assertValidPath(inputPath, 'Encrypted input');
    const cleanOut = assertValidPath(outputPath, 'Decrypted output');
    if (base64ByteLength(ivBase64) !== 12) {
      throw new TeleDriveError(
        'DECRYPTION_AUTH_FAILED',
        'Missing or invalid AES-GCM IV.',
      );
    }
    if (!nativeCrypto) {
      throw new TeleDriveError(
        'CRYPTO_UNAVAILABLE',
        'Native Android TeleDriveCrypto module is unavailable for decryption.',
      );
    }
    try {
      return await nativeCrypto.decryptFile(cleanIn, cleanOut, ivBase64);
    } catch (error) {
      logger.error('CryptoBridge', 'AES-256-GCM decryption/authentication failed');
      throw new TeleDriveError(
        'DECRYPTION_AUTH_FAILED',
        error instanceof Error
          ? error.message
          : 'Decryption or authentication tag verification failed.',
      );
    }
  },

  async generateRecoveryKey(): Promise<string> {
    if (!nativeCrypto) {
      throw new TeleDriveError(
        'CRYPTO_UNAVAILABLE',
        'Native Android TeleDriveCrypto module is required to generate a Recovery Key.',
      );
    }
    const key = await nativeCrypto.generateRecoveryKey();
    if (!RECOVERY_KEY_RE.test(key ?? '')) {
      throw new TeleDriveError(
        'CRYPTO_UNAVAILABLE',
        'Native module returned a malformed Recovery Key.',
      );
    }
    return key;
  },

  async createBackupSecurityBundle(
    password: string,
    recoveryKey: string,
  ): Promise<NativeBackupSecurityBundle> {
    assertBackupPassword(password);
    assertRecoveryKey(recoveryKey);
    if (!nativeCrypto) {
      throw new TeleDriveError(
        'CRYPTO_UNAVAILABLE',
        'Native Android TeleDriveCrypto module is required for backup security setup.',
      );
    }
    try {
      const bundle = await nativeCrypto.createBackupSecurityBundle(
        password,
        recoveryKey,
      );
      let parsed: Record<string, unknown> | null = null;
      try {
        parsed = JSON.parse(bundle.wrappedPrivateKeyBundleJson) as Record<
          string,
          unknown
        >;
      } catch {
        parsed = null;
      }
      if (
        !bundle.publicKeyBase64 ||
        !parsed ||
        !parsed.wrappedByPassword ||
        !parsed.wrappedByRecoveryKey ||
        !parsed.encryptedPrivateKeyBase64
      ) {
        throw new TeleDriveError(
          'ENCRYPTION_FAILED',
          'Native backup security setup returned an incomplete bundle.',
        );
      }
      return bundle;
    } catch (error) {
      if (error instanceof TeleDriveError) throw error;
      logger.error('CryptoBridge', 'Failed to create backup security bundle');
      throw new TeleDriveError(
        'ENCRYPTION_FAILED',
        error instanceof Error ? error.message : 'Failed to initialize backup security.',
      );
    }
  },

  async createEncryptedBackup(params: {
    plaintextManifestJson: string;
    password: string;
    recoveryKey: string;
    outputPath: string;
    backupId: string;
    createdAt: number;
  }): Promise<NativeCreatedBackupInfo> {
    const cleanOut = assertValidPath(params.outputPath, 'Backup output');
    assertBackupPassword(params.password);
    assertRecoveryKey(params.recoveryKey);
    if (!nativeCrypto) {
      throw new TeleDriveError(
        'CRYPTO_UNAVAILABLE',
        'Refusing backup creation: native AES-256-GCM module is unavailable.',
      );
    }
    try {
      return assertCreatedBackupInfo(
        await nativeCrypto.createEncryptedBackup(
        params.plaintextManifestJson,
        params.password,
        params.recoveryKey,
        cleanOut,
          params.backupId,
          params.createdAt,
        ),
      );
    } catch (error) {
      if (error instanceof TeleDriveError) throw error;
      logger.error('CryptoBridge', 'Encrypted backup creation failed');
      throw new TeleDriveError(
        'ENCRYPTION_FAILED',
        error instanceof Error ? error.message : 'Failed to encrypt backup.',
      );
    }
  },

  async createAutoEncryptedBackup(params: {
    plaintextManifestJson: string;
    publicKeyBase64: string;
    wrappedPrivateKeyBundleJson: string;
    outputPath: string;
    backupId: string;
    createdAt: number;
  }): Promise<NativeCreatedBackupInfo> {
    const cleanOut = assertValidPath(params.outputPath, 'Backup output');
    if (!nativeCrypto) {
      throw new TeleDriveError(
        'CRYPTO_UNAVAILABLE',
        'Refusing scheduled backup: native AES-256-GCM module is unavailable.',
      );
    }
    try {
      return assertCreatedBackupInfo(
        await nativeCrypto.createAutoEncryptedBackup(
          params.plaintextManifestJson,
          params.publicKeyBase64,
          params.wrappedPrivateKeyBundleJson,
          cleanOut,
          params.backupId,
          params.createdAt,
        ),
      );
    } catch (error) {
      if (error instanceof TeleDriveError) throw error;
      logger.error('CryptoBridge', 'Scheduled backup encryption failed');
      throw new TeleDriveError(
        'ENCRYPTION_FAILED',
        error instanceof Error ? error.message : 'Failed to encrypt scheduled backup.',
      );
    }
  },

  async inspectEncryptedBackup(filePath: string): Promise<NativeBackupInspection> {
    const cleanPath = assertValidPath(filePath, 'Backup file');
    if (!nativeCrypto) {
      throw new TeleDriveError(
        'CRYPTO_UNAVAILABLE',
        'Native Android TeleDriveCrypto module is required to verify backup files.',
      );
    }
    const inspection = await nativeCrypto.inspectEncryptedBackup(cleanPath);
    if (!inspection || typeof inspection.valid !== 'boolean') {
      return {
        valid: false,
        integrityVerified: false,
        unsupportedVersion: false,
        error: 'Backup inspection returned an invalid result.',
      };
    }
    if (inspection.valid && inspection.algorithm !== 'AES-256-GCM') {
      return {
        ...inspection,
        valid: false,
        integrityVerified: false,
        error: 'Unsupported backup encryption algorithm.',
      };
    }
    return inspection;
  },

  async decryptEncryptedBackup(
    filePath: string,
    credential: string,
    credentialType: 'password' | 'recovery_key',
  ): Promise<string> {
    const cleanPath = assertValidPath(filePath, 'Backup file');
    const credentialMissing =
      credentialType === 'recovery_key'
        ? !credential.trim()
        : credential.length === 0;
    if (credentialMissing) {
      throw new TeleDriveError(
        'DECRYPTION_AUTH_FAILED',
        credentialType === 'recovery_key'
          ? 'Recovery Key is required.'
          : 'Backup password is required.',
      );
    }
    if (!nativeCrypto) {
      throw new TeleDriveError(
        'CRYPTO_UNAVAILABLE',
        'Native Android TeleDriveCrypto module is required to authenticate backups.',
      );
    }
    try {
      const plaintext = await nativeCrypto.decryptEncryptedBackup(
        cleanPath,
        credential,
        credentialType,
      );
      if (!plaintext) {
        throw new TeleDriveError(
          'DECRYPTION_AUTH_FAILED',
          'Backup authentication returned an empty manifest.',
        );
      }
      return plaintext;
    } catch (error) {
      if (error instanceof TeleDriveError) throw error;
      logger.error('CryptoBridge', 'Backup credential verification failed');
      throw new TeleDriveError(
        'DECRYPTION_AUTH_FAILED',
        error instanceof Error ? error.message : 'Backup authentication failed.',
      );
    }
  },

  /**
   * Whether a vault key already exists on this device. Returns null when
   * the native build cannot answer, so callers can stay conservative.
   */
  async hasVaultKey(): Promise<boolean | null> {
    if (!nativeCrypto?.hasVaultKey) return null;
    try {
      return await nativeCrypto.hasVaultKey();
    } catch {
      return null;
    }
  },

  async exportVaultKeyBase64(): Promise<string | null> {
    if (!nativeCrypto?.exportVaultKeyBase64) return null;
    try {
      const key = await nativeCrypto.exportVaultKeyBase64();
      // A malformed export must fail closed upstream, never be embedded
      // into a backup that would then be unrestorable.
      return base64ByteLength(key ?? '') === 32 ? key : null;
    } catch (error) {
      logger.warn('CryptoBridge', 'Unable to export Vault Key for backup', {
        error: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
  },

  async importVaultKeyBase64(keyBase64: string): Promise<boolean> {
    if (base64ByteLength(keyBase64) !== 32 || !nativeCrypto?.importVaultKeyBase64) {
      return false;
    }
    try {
      return await nativeCrypto.importVaultKeyBase64(keyBase64.trim());
    } catch (error) {
      logger.warn('CryptoBridge', 'Unable to import Vault Key from backup', {
        error: error instanceof Error ? error.message : String(error),
      });
      return false;
    }
  },
};
