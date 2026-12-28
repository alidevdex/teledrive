import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const AES_ALGO = 'aes-256-gcm';
const IV_BYTES = 12;
const TAG_BYTES = 16;
const KEY_BYTES = 32;

const BACKUP_MAGIC = 'TELEDRIVE_BACKUP';
const BACKUP_FORMAT_VERSION = 1;
const BACKUP_KDF = 'PBKDF2-HMAC-SHA256';
const BACKUP_KDF_ITERATIONS = 120_000;
const MAX_BACKUP_INSPECT_BYTES = 64 * 1024 * 1024;
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const WRAPPED_KEY_HEADER = Buffer.from('TDVK1', 'ascii');

export interface VaultKeyProtector {
  encrypt(raw: Buffer): Buffer;
  decrypt(wrapped: Buffer): Buffer;
}

export interface DesktopBackupInspection {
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

export interface DesktopCreatedBackupInfo {
  filePath: string;
  sizeBytes: number;
  fileSha256: string;
  payloadSha256: string;
  formatVersion: number;
  algorithm: 'AES-256-GCM';
}

interface KeyWrapSlot {
  saltBase64: string;
  ivBase64: string;
  wrappedDekBase64: string;
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function normalizeRecoveryKey(input: string): string {
  return input.trim().toUpperCase().replace(/[\s-]/g, '');
}

function computeEnvelopeDigest(
  magic: string,
  version: number,
  backupId: string,
  createdAt: number,
  algorithm: string,
  kdf: string,
  iterations: number,
  payloadSha256: string,
): string {
  const canonical = `${magic}|${version}|${backupId}|${createdAt}|${algorithm}|${kdf}|${iterations}|${payloadSha256}`;
  return sha256Hex(Buffer.from(canonical, 'utf8'));
}

function aesGcmEncryptBuffer(keyBytes: Buffer, plain: Buffer): { iv: Buffer; cipherWithTag: Buffer } {
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(AES_ALGO, keyBytes, iv);
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final()]);
  const tag = cipher.getAuthTag();
  return { iv, cipherWithTag: Buffer.concat([encrypted, tag]) };
}

function aesGcmDecryptBuffer(keyBytes: Buffer, iv: Buffer, cipherWithTag: Buffer): Buffer {
  if (iv.length !== IV_BYTES) {
    throw new Error('Invalid AES-GCM IV length.');
  }
  if (cipherWithTag.length < TAG_BYTES) {
    throw new Error('Encrypted payload is truncated or corrupted.');
  }
  const authTag = cipherWithTag.subarray(cipherWithTag.length - TAG_BYTES);
  const ciphertext = cipherWithTag.subarray(0, cipherWithTag.length - TAG_BYTES);
  const decipher = crypto.createDecipheriv(AES_ALGO, keyBytes, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

function wrapKeyWithSecret(dek: Buffer, secretBytes: Buffer, iterations: number): KeyWrapSlot {
  const salt = crypto.randomBytes(16);
  const kek = crypto.pbkdf2Sync(secretBytes, salt, iterations, KEY_BYTES, 'sha256');
  try {
    const { iv, cipherWithTag } = aesGcmEncryptBuffer(kek, dek);
    return {
      saltBase64: salt.toString('base64'),
      ivBase64: iv.toString('base64'),
      wrappedDekBase64: cipherWithTag.toString('base64'),
    };
  } finally {
    kek.fill(0);
  }
}

function unwrapKeyWithSecret(slot: KeyWrapSlot, secretBytes: Buffer, iterations: number): Buffer {
  const salt = Buffer.from(slot.saltBase64, 'base64');
  const iv = Buffer.from(slot.ivBase64, 'base64');
  const wrapped = Buffer.from(slot.wrappedDekBase64, 'base64');
  const kek = crypto.pbkdf2Sync(secretBytes, salt, iterations, KEY_BYTES, 'sha256');
  try {
    return aesGcmDecryptBuffer(kek, iv, wrapped);
  } finally {
    kek.fill(0);
  }
}

/**
 * Desktop AES-256-GCM encryption, streaming SHA-256, and `.tdbackup` backup service
 * using Node.js native crypto — byte-for-byte compatible with Android `TeleDriveCryptoModule`.
 */
export class DesktopCryptoService {
  private readonly keyPath: string;
  private readonly protector?: VaultKeyProtector;

  constructor(dataDir: string, protector?: VaultKeyProtector) {
    this.keyPath = path.join(dataDir, 'teledrive_vault_key.bin');
    this.protector = protector;
  }

  private persistVaultKey(rawKey: Buffer): void {
    if (rawKey.length !== KEY_BYTES) {
      throw new Error('Vault Key must be 256 bits (32 bytes).');
    }
    fs.mkdirSync(path.dirname(this.keyPath), { recursive: true });
    const tmpPath = `${this.keyPath}.tmp`;
    let payload: Buffer = rawKey;
    if (this.protector) {
      try {
        payload = Buffer.concat([WRAPPED_KEY_HEADER, this.protector.encrypt(rawKey)]);
      } catch {
        payload = rawKey;
      }
    }
    try {
      fs.writeFileSync(tmpPath, payload, { mode: 0o600 });
      fs.renameSync(tmpPath, this.keyPath);
    } catch (err) {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {}
      throw err;
    }
  }

  private getOrCreateVaultKey(): Buffer {
    if (fs.existsSync(this.keyPath)) {
      const stored = fs.readFileSync(this.keyPath);
      if (
        this.protector &&
        stored.length > WRAPPED_KEY_HEADER.length &&
        stored.subarray(0, WRAPPED_KEY_HEADER.length).equals(WRAPPED_KEY_HEADER)
      ) {
        const unwrapped = this.protector.decrypt(stored.subarray(WRAPPED_KEY_HEADER.length));
        if (unwrapped.length === KEY_BYTES) return unwrapped;
      }
      if (stored.length === KEY_BYTES) return stored;
    }
    const key = crypto.randomBytes(KEY_BYTES);
    this.persistVaultKey(key);
    return key;
  }

  exportVaultKeyBase64(): string {
    const key = this.getOrCreateVaultKey();
    try {
      return key.toString('base64');
    } finally {
      key.fill(0);
    }
  }

  importVaultKeyBase64(keyBase64: string): boolean {
    const raw = Buffer.from(keyBase64.trim(), 'base64');
    if (raw.length !== KEY_BYTES) {
      raw.fill(0);
      throw new Error('Invalid AES-256 Vault Key length.');
    }
    try {
      this.persistVaultKey(raw);
      return true;
    } finally {
      raw.fill(0);
    }
  }

  generateRecoveryKey(): string {
    const raw = crypto.randomBytes(28);
    let out = 'TDRK';
    for (let i = 0; i < 28; i += 1) {
      if (i % 4 === 0) out += '-';
      out += RECOVERY_ALPHABET[raw[i] % RECOVERY_ALPHABET.length];
    }
    return out;
  }

  computeSha256(filePath: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const hash = crypto.createHash('sha256');
      const stream = fs.createReadStream(filePath);
      stream.on('data', (chunk) => hash.update(chunk));
      stream.on('end', () => resolve(hash.digest('hex')));
      stream.on('error', reject);
    });
  }

  async encryptFile(
    inputPath: string,
    outputPath: string,
  ): Promise<{ ivBase64: string; encryptedBytes: number }> {
    const key = this.getOrCreateVaultKey();
    const iv = crypto.randomBytes(IV_BYTES);
    const cipher = crypto.createCipheriv(AES_ALGO, key, iv);
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    const tempOut = `${outputPath}.tmp`;

    try {
      await new Promise<void>((resolve, reject) => {
        const input = fs.createReadStream(inputPath);
        const output = fs.createWriteStream(tempOut, { mode: 0o600 });
        input.on('error', reject);
        output.on('error', reject);
        cipher.on('error', reject);
        output.on('finish', () => {
          try {
            const tag = cipher.getAuthTag();
            fs.appendFileSync(tempOut, tag);
            resolve();
          } catch (err) {
            reject(err);
          }
        });
        input.pipe(cipher).pipe(output);
      });

      fs.renameSync(tempOut, outputPath);
      const stat = fs.statSync(outputPath);
      return {
        ivBase64: iv.toString('base64'),
        encryptedBytes: stat.size,
      };
    } catch (err) {
      try {
        if (fs.existsSync(tempOut)) fs.unlinkSync(tempOut);
      } catch {}
      throw err;
    } finally {
      key.fill(0);
    }
  }

  async decryptFile(
    inputPath: string,
    outputPath: string,
    ivBase64: string,
  ): Promise<string> {
    const key = this.getOrCreateVaultKey();
    const iv = Buffer.from(ivBase64.trim(), 'base64');
    const tempOut = `${outputPath}.tmp`;

    try {
      if (iv.length !== IV_BYTES) {
        throw new Error('Invalid AES-GCM IV length.');
      }
      const raw = fs.readFileSync(inputPath);
      if (raw.length < TAG_BYTES) {
        throw new Error('Encrypted artifact is truncated or corrupted.');
      }
      const authTag = raw.subarray(raw.length - TAG_BYTES);
      const ciphertext = raw.subarray(0, raw.length - TAG_BYTES);
      const decipher = crypto.createDecipheriv(AES_ALGO, key, iv);
      decipher.setAuthTag(authTag);

      const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
      fs.mkdirSync(path.dirname(outputPath), { recursive: true });
      fs.writeFileSync(tempOut, plaintext);
      fs.renameSync(tempOut, outputPath);
      return outputPath;
    } catch (err) {
      try {
        if (fs.existsSync(tempOut)) fs.unlinkSync(tempOut);
      } catch {}
      throw err;
    } finally {
      key.fill(0);
    }
  }

  createEncryptedBackup(params: {
    plaintextManifestJson: string;
    password: string;
    recoveryKey: string;
    outputPath: string;
    backupId: string;
    createdAt: number;
  }): DesktopCreatedBackupInfo {
    const pwBytes = Buffer.from(params.password, 'utf8');
    const rkBytes = Buffer.from(normalizeRecoveryKey(params.recoveryKey), 'utf8');
    if (params.password.length < 6) {
      throw new Error('Backup password must be at least 6 characters.');
    }
    if (rkBytes.length < 16) {
      throw new Error('Valid Recovery Key required.');
    }

    const dek = crypto.randomBytes(KEY_BYTES);
    const createdLong = Math.trunc(params.createdAt);
    const tempOut = `${params.outputPath}.tmp`;

    try {
      const { iv: payloadIv, cipherWithTag } = aesGcmEncryptBuffer(
        dek,
        Buffer.from(params.plaintextManifestJson, 'utf8'),
      );
      const wrappedByPassword = wrapKeyWithSecret(dek, pwBytes, BACKUP_KDF_ITERATIONS);
      const wrappedByRecoveryKey = wrapKeyWithSecret(dek, rkBytes, BACKUP_KDF_ITERATIONS);

      const payloadIvBase64 = payloadIv.toString('base64');
      const ciphertextBase64 = cipherWithTag.toString('base64');
      const payloadSha256 = sha256Hex(Buffer.from(`${payloadIvBase64}.${ciphertextBase64}`, 'utf8'));
      const fileSha256 = computeEnvelopeDigest(
        BACKUP_MAGIC,
        BACKUP_FORMAT_VERSION,
        params.backupId,
        createdLong,
        'AES-256-GCM',
        BACKUP_KDF,
        BACKUP_KDF_ITERATIONS,
        payloadSha256,
      );

      const envelope = {
        magic: BACKUP_MAGIC,
        formatVersion: BACKUP_FORMAT_VERSION,
        backupId: params.backupId,
        createdAt: createdLong,
        algorithm: 'AES-256-GCM',
        kdf: BACKUP_KDF,
        iterations: BACKUP_KDF_ITERATIONS,
        payloadIvBase64,
        ciphertextBase64,
        payloadSha256,
        fileSha256,
        wrappedByPassword,
        wrappedByRecoveryKey,
      };

      fs.mkdirSync(path.dirname(params.outputPath), { recursive: true });
      fs.writeFileSync(tempOut, JSON.stringify(envelope), { encoding: 'utf8', mode: 0o600 });
      fs.renameSync(tempOut, params.outputPath);
      const stat = fs.statSync(params.outputPath);

      return {
        filePath: path.resolve(params.outputPath),
        sizeBytes: stat.size,
        fileSha256,
        payloadSha256,
        formatVersion: BACKUP_FORMAT_VERSION,
        algorithm: 'AES-256-GCM',
      };
    } catch (err) {
      try {
        if (fs.existsSync(tempOut)) fs.unlinkSync(tempOut);
      } catch {}
      throw err;
    } finally {
      dek.fill(0);
      pwBytes.fill(0);
      rkBytes.fill(0);
    }
  }

  inspectEncryptedBackup(filePath: string): DesktopBackupInspection {
    if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
      return { valid: false, error: 'Backup file does not exist.', unsupportedVersion: false };
    }
    const stat = fs.statSync(filePath);
    if (stat.size <= 0 || stat.size > MAX_BACKUP_INSPECT_BYTES) {
      return {
        valid: false,
        error: 'Backup file size is invalid or corrupted.',
        unsupportedVersion: false,
      };
    }

    let root: Record<string, unknown>;
    try {
      root = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Record<string, unknown>;
    } catch {
      return { valid: false, error: 'Invalid .tdbackup file format.', unsupportedVersion: false };
    }

    const magic = typeof root.magic === 'string' ? root.magic : '';
    if (magic !== BACKUP_MAGIC) {
      return { valid: false, error: 'Unrecognized backup file header.', unsupportedVersion: false };
    }

    const formatVersion = typeof root.formatVersion === 'number' ? root.formatVersion : 0;
    if (formatVersion !== BACKUP_FORMAT_VERSION) {
      return {
        valid: false,
        formatVersion,
        unsupportedVersion: true,
        error: `Unsupported backup format version (${formatVersion}).`,
      };
    }

    const backupId = typeof root.backupId === 'string' ? root.backupId : '';
    const createdAt = typeof root.createdAt === 'number' ? root.createdAt : 0;
    const algorithm = typeof root.algorithm === 'string' ? root.algorithm : 'AES-256-GCM';
    const kdf = typeof root.kdf === 'string' ? root.kdf : BACKUP_KDF;
    const iterations = typeof root.iterations === 'number' ? root.iterations : BACKUP_KDF_ITERATIONS;
    const payloadIv = typeof root.payloadIvBase64 === 'string' ? root.payloadIvBase64 : '';
    const ciphertext = typeof root.ciphertextBase64 === 'string' ? root.ciphertextBase64 : '';
    const payloadSha = typeof root.payloadSha256 === 'string' ? root.payloadSha256 : '';
    const fileSha = typeof root.fileSha256 === 'string' ? root.fileSha256 : '';

    if (!backupId.trim() || createdAt <= 0 || !payloadIv.trim() || !ciphertext.trim()) {
      return {
        valid: false,
        error: 'Corrupted backup envelope metadata.',
        unsupportedVersion: false,
      };
    }

    const actualPayloadSha = sha256Hex(Buffer.from(`${payloadIv}.${ciphertext}`, 'utf8'));
    const actualFileSha = computeEnvelopeDigest(
      magic,
      formatVersion,
      backupId,
      createdAt,
      algorithm,
      kdf,
      iterations,
      actualPayloadSha,
    );
    const integrityOk =
      actualPayloadSha.toLowerCase() === payloadSha.toLowerCase() &&
      actualFileSha.toLowerCase() === fileSha.toLowerCase();

    const autoRsa = root.wrappedAutoRsa as
      | { keyBundle?: Record<string, unknown> }
      | undefined;

    return {
      valid: integrityOk,
      integrityVerified: integrityOk,
      unsupportedVersion: false,
      formatVersion,
      backupId,
      createdAt,
      algorithm,
      sizeBytes: stat.size,
      fileSha256: fileSha,
      payloadSha256: payloadSha,
      hasPasswordWrap: Boolean(root.wrappedByPassword || autoRsa?.keyBundle?.wrappedByPassword),
      hasRecoveryKeyWrap: Boolean(
        root.wrappedByRecoveryKey || autoRsa?.keyBundle?.wrappedByRecoveryKey,
      ),
      error: integrityOk ? null : 'Backup file checksum verification failed.',
    };
  }

  decryptEncryptedBackup(
    filePath: string,
    credential: string,
    credentialType: 'password' | 'recovery_key',
  ): string {
    const inspection = this.inspectEncryptedBackup(filePath);
    if (!inspection.valid) {
      throw new Error(inspection.error ?? 'Corrupted or invalid backup file.');
    }

    const root = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Record<string, unknown>;
    const rawCred = credential.trim();
    const isRecovery = credentialType === 'recovery_key';
    const credBytes = Buffer.from(
      isRecovery ? normalizeRecoveryKey(rawCred) : rawCred,
      'utf8',
    );

    let dek: Buffer;
    try {
      const autoRsa = root.wrappedAutoRsa as
        | {
            rsaWrappedDekBase64: string;
            keyBundle: {
              iterations?: number;
              wrappedByPassword?: KeyWrapSlot;
              wrappedByRecoveryKey?: KeyWrapSlot;
              privateKeyIvBase64: string;
              encryptedPrivateKeyBase64: string;
            };
          }
        | undefined;

      if (autoRsa) {
        const keyBundle = autoRsa.keyBundle;
        const slot = isRecovery ? keyBundle.wrappedByRecoveryKey : keyBundle.wrappedByPassword;
        if (!slot) {
          throw new Error('This backup does not support the selected unlock method.');
        }
        const bundleDek = unwrapKeyWithSecret(
          slot,
          credBytes,
          keyBundle.iterations ?? BACKUP_KDF_ITERATIONS,
        );
        let privKeyBytes: Buffer;
        try {
          privKeyBytes = aesGcmDecryptBuffer(
            bundleDek,
            Buffer.from(keyBundle.privateKeyIvBase64, 'base64'),
            Buffer.from(keyBundle.encryptedPrivateKeyBase64, 'base64'),
          );
        } finally {
          bundleDek.fill(0);
        }
        try {
          const privKey = crypto.createPrivateKey({
            key: privKeyBytes,
            format: 'der',
            type: 'pkcs8',
          });
          dek = crypto.privateDecrypt(
            {
              key: privKey,
              padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
              oaepHash: 'sha256',
            },
            Buffer.from(autoRsa.rsaWrappedDekBase64, 'base64'),
          );
        } finally {
          privKeyBytes.fill(0);
        }
      } else {
        const slot = (
          isRecovery ? root.wrappedByRecoveryKey : root.wrappedByPassword
        ) as KeyWrapSlot | undefined;
        if (!slot) {
          throw new Error('This backup does not support the selected unlock method.');
        }
        const iterations =
          typeof root.iterations === 'number' ? root.iterations : BACKUP_KDF_ITERATIONS;
        dek = unwrapKeyWithSecret(slot, credBytes, iterations);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('Unsupported state or unable to authenticate data')) {
        throw new Error(isRecovery ? 'Invalid Recovery Key.' : 'Incorrect backup password.');
      }
      throw err;
    } finally {
      credBytes.fill(0);
    }

    try {
      const iv = Buffer.from(String(root.payloadIvBase64), 'base64');
      const cipherBytes = Buffer.from(String(root.ciphertextBase64), 'base64');
      const plain = aesGcmDecryptBuffer(dek, iv, cipherBytes);
      return plain.toString('utf8');
    } catch {
      throw new Error('Backup payload failed AES-GCM authentication.');
    } finally {
      dek.fill(0);
    }
  }
}
