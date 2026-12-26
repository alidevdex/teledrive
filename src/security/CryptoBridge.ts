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
      return await nativeCrypto.computeSha256(cleanPath);
    } catch (error) {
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
      return await nativeCrypto.encryptFile(cleanIn, cleanOut);
    } catch (error) {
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
    if (!ivBase64.trim()) {
      throw new TeleDriveError('DECRYPTION_AUTH_FAILED', 'Missing AES-GCM IV.');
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
    return nativeCrypto.generateRecoveryKey();
  },

  async createBackupSecurityBundle(
    password: string,
    recoveryKey: string,
  ): Promise<NativeBackupSecurityBundle> {
    if (!nativeCrypto) {
      throw new TeleDriveError(
        'CRYPTO_UNAVAILABLE',
        'Native Android TeleDriveCrypto module is required for backup security setup.',
      );
    }
    try {
      return await nativeCrypto.createBackupSecurityBundle(password, recoveryKey);
    } catch (error) {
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
    if (!nativeCrypto) {
      throw new TeleDriveError(
        'CRYPTO_UNAVAILABLE',
        'Refusing backup creation: native AES-256-GCM module is unavailable.',
      );
    }
    try {
      return await nativeCrypto.createEncryptedBackup(
        params.plaintextManifestJson,
        params.password,
        params.recoveryKey,
        cleanOut,
        params.backupId,
        params.createdAt,
      );
    } catch (error) {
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
      return await nativeCrypto.createAutoEncryptedBackup(
        params.plaintextManifestJson,
        params.publicKeyBase64,
        params.wrappedPrivateKeyBundleJson,
        cleanOut,
        params.backupId,
        params.createdAt,
      );
    } catch (error) {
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
    return nativeCrypto.inspectEncryptedBackup(cleanPath);
  },

  async decryptEncryptedBackup(
    filePath: string,
    credential: string,
    credentialType: 'password' | 'recovery_key',
  ): Promise<string> {
    const cleanPath = assertValidPath(filePath, 'Backup file');
    if (!credential.trim()) {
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
      return await nativeCrypto.decryptEncryptedBackup(
        cleanPath,
        credential,
        credentialType,
      );
    } catch (error) {
      logger.error('CryptoBridge', 'Backup credential verification failed');
      throw new TeleDriveError(
        'DECRYPTION_AUTH_FAILED',
        error instanceof Error ? error.message : 'Backup authentication failed.',
      );
    }
  },

  async exportVaultKeyBase64(): Promise<string | null> {
    if (!nativeCrypto?.exportVaultKeyBase64) return null;
    try {
      return await nativeCrypto.exportVaultKeyBase64();
    } catch (error) {
      logger.warn('CryptoBridge', 'Unable to export Vault Key for backup', {
        error: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
  },

  async importVaultKeyBase64(keyBase64: string): Promise<boolean> {
    if (!keyBase64.trim() || !nativeCrypto?.importVaultKeyBase64) return false;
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
