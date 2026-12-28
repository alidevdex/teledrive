import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, test } from 'node:test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { DesktopCryptoService } = require('../dist-electron/services/DesktopCryptoService.js');
const { DesktopFolderWatcher } = require('../dist-electron/services/DesktopFolderWatcher.js');

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function hasJavac() {
  try {
    execFileSync('javac', ['-version'], { stdio: 'pipe' });
    return true;
  } catch {
    return false;
  }
}

describe('Cross-Platform Encryption, Backup & Folder Watcher Interoperability', () => {
  let workDir;

  beforeEach(() => {
    workDir = makeTempDir('teledrive-interop-');
  });

  afterEach(() => {
    fs.rmSync(workDir, { recursive: true, force: true });
  });

  test('Vault Key export/import round-trip and AES-256-GCM encrypt/decrypt across instances', async () => {
    const deviceA = new DesktopCryptoService(path.join(workDir, 'deviceA'));
    const deviceB = new DesktopCryptoService(path.join(workDir, 'deviceB'));

    const exportedKey = deviceA.exportVaultKeyBase64();
    assert.equal(Buffer.from(exportedKey, 'base64').length, 32);
    assert.equal(deviceB.importVaultKeyBase64(exportedKey), true);
    assert.equal(deviceB.exportVaultKeyBase64(), exportedKey);

    const plaintextPath = path.join(workDir, 'sample.bin');
    const payload = crypto.randomBytes(150_000);
    fs.writeFileSync(plaintextPath, payload);

    const encA = path.join(workDir, 'from_a.tdenc');
    const decB = path.join(workDir, 'dec_on_b.bin');
    const { ivBase64, encryptedBytes } = await deviceA.encryptFile(plaintextPath, encA);
    assert.equal(Buffer.from(ivBase64, 'base64').length, 12);
    assert.equal(encryptedBytes, payload.length + 16);

    await deviceB.decryptFile(encA, decB, ivBase64);
    assert.equal(fs.readFileSync(decB).equals(payload), true);

    const encB = path.join(workDir, 'from_b.tdenc');
    const decA = path.join(workDir, 'dec_on_a.bin');
    const resB = await deviceB.encryptFile(plaintextPath, encB);
    await deviceA.decryptFile(encB, decA, resB.ivBase64);
    assert.equal(fs.readFileSync(decA).equals(payload), true);

    const shaA = await deviceA.computeSha256(plaintextPath);
    const shaB = await deviceB.computeSha256(plaintextPath);
    const expectedSha = crypto.createHash('sha256').update(payload).digest('hex');
    assert.equal(shaA, expectedSha);
    assert.equal(shaB, expectedSha);
  });

  test('rejects corrupted ciphertext, wrong key, truncated artifact, and bad IV without leaving temp files', async () => {
    const svcA = new DesktopCryptoService(path.join(workDir, 'a'));
    const svcWrongKey = new DesktopCryptoService(path.join(workDir, 'wrong'));

    const plainPath = path.join(workDir, 'secret.txt');
    fs.writeFileSync(plainPath, 'TeleDrive zero-knowledge test payload', 'utf8');

    const encPath = path.join(workDir, 'secret.tdenc');
    const { ivBase64 } = await svcA.encryptFile(plainPath, encPath);

    const outWrongKey = path.join(workDir, 'out_wrong.txt');
    await assert.rejects(() => svcWrongKey.decryptFile(encPath, outWrongKey, ivBase64));
    assert.equal(fs.existsSync(outWrongKey), false);
    assert.equal(fs.existsSync(`${outWrongKey}.tmp`), false);

    const corruptedPath = path.join(workDir, 'corrupted.tdenc');
    const raw = Buffer.from(fs.readFileSync(encPath));
    raw[raw.length - 1] ^= 0x01;
    fs.writeFileSync(corruptedPath, raw);

    const outCorrupt = path.join(workDir, 'out_corrupt.txt');
    await assert.rejects(() => svcA.decryptFile(corruptedPath, outCorrupt, ivBase64));
    assert.equal(fs.existsSync(outCorrupt), false);
    assert.equal(fs.existsSync(`${outCorrupt}.tmp`), false);

    const truncPath = path.join(workDir, 'trunc.tdenc');
    fs.writeFileSync(truncPath, Buffer.from([1, 2, 3, 4]));
    await assert.rejects(
      () => svcA.decryptFile(truncPath, path.join(workDir, 'out_trunc.txt'), ivBase64),
      /truncated|corrupted/i,
    );

    await assert.rejects(
      () =>
        svcA.decryptFile(
          encPath,
          path.join(workDir, 'out_bad_iv.txt'),
          Buffer.from('short').toString('base64'),
        ),
      /Invalid AES-GCM IV/i,
    );
  });

  test('.tdbackup format compatibility: PBKDF2-HMAC-SHA256 dual-wrap, integrity checks, and tamper rejection', () => {
    const svc = new DesktopCryptoService(path.join(workDir, 'backup_svc'));
    const recoveryKey = svc.generateRecoveryKey();
    assert.match(recoveryKey, /^TDRK(-[A-Z2-9]{4}){7}$/);

    const manifest = JSON.stringify({
      formatVersion: 1,
      vaultKeyBase64: svc.exportVaultKeyBase64(),
      files: [{ id: 'f1', name: 'report', extension: 'pdf', sha256: 'abc123' }],
    });
    const backupPath = path.join(workDir, 'teledrive.tdbackup');

    const created = svc.createEncryptedBackup({
      plaintextManifestJson: manifest,
      password: 'CorrectHorseBatteryStaple!',
      recoveryKey,
      outputPath: backupPath,
      backupId: 'bkp_interop_001',
      createdAt: 1766900000000,
    });

    assert.equal(created.algorithm, 'AES-256-GCM');
    assert.equal(created.formatVersion, 1);

    const inspection = svc.inspectEncryptedBackup(backupPath);
    assert.equal(inspection.valid, true);
    assert.equal(inspection.integrityVerified, true);
    assert.equal(inspection.hasPasswordWrap, true);
    assert.equal(inspection.hasRecoveryKeyWrap, true);
    assert.equal(inspection.fileSha256, created.fileSha256);

    assert.equal(
      svc.decryptEncryptedBackup(backupPath, 'CorrectHorseBatteryStaple!', 'password'),
      manifest,
    );

    assert.equal(
      svc.decryptEncryptedBackup(
        backupPath,
        recoveryKey.toLowerCase().replace(/-/g, ' '),
        'recovery_key',
      ),
      manifest,
    );

    assert.throws(
      () => svc.decryptEncryptedBackup(backupPath, 'WrongPassword999', 'password'),
      /Incorrect backup password/i,
    );

    const parsed = JSON.parse(fs.readFileSync(backupPath, 'utf8'));
    parsed.ciphertextBase64 = `AAAA${parsed.ciphertextBase64.slice(4)}`;
    const tamperedPath = path.join(workDir, 'tampered.tdbackup');
    fs.writeFileSync(tamperedPath, JSON.stringify(parsed), 'utf8');
    assert.equal(svc.inspectEncryptedBackup(tamperedPath).valid, false);
    assert.throws(
      () => svc.decryptEncryptedBackup(tamperedPath, 'CorrectHorseBatteryStaple!', 'password'),
      /checksum/i,
    );
  });

  test('JVM javax.crypto (Android exact AES/GCM/NoPadding + SHA-256) <-> Desktop Node crypto interoperability', async () => {
    assert.equal(hasJavac(), true, 'javac must be available to run JVM <-> Node crypto interop');

    const javaSrc = path.join(workDir, 'AndroidCryptoHarness.java');
    fs.writeFileSync(
      javaSrc,
      `
import java.io.*;
import java.security.*;
import java.util.Base64;
import javax.crypto.*;
import javax.crypto.spec.*;

public class AndroidCryptoHarness {
  public static void main(String[] args) throws Exception {
    String mode = args[0];
    byte[] keyBytes = Base64.getDecoder().decode(args[1]);
    SecretKeySpec key = new SecretKeySpec(keyBytes, "AES");
    if (mode.equals("encrypt")) {
      File inFile = new File(args[2]);
      File outFile = new File(args[3]);
      byte[] iv = new byte[12];
      new SecureRandom().nextBytes(iv);
      Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
      cipher.init(Cipher.ENCRYPT_MODE, key, new GCMParameterSpec(128, iv));
      try (FileInputStream fis = new FileInputStream(inFile);
           FileOutputStream fos = new FileOutputStream(outFile);
           CipherOutputStream cos = new CipherOutputStream(fos, cipher)) {
        byte[] buf = new byte[65536];
        int n;
        while ((n = fis.read(buf)) != -1) cos.write(buf, 0, n);
      }
      System.out.print(Base64.getEncoder().encodeToString(iv));
    } else if (mode.equals("decrypt")) {
      File inFile = new File(args[2]);
      File outFile = new File(args[3]);
      byte[] iv = Base64.getDecoder().decode(args[4]);
      Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
      cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, iv));
      try (FileInputStream fis = new FileInputStream(inFile);
           CipherInputStream cis = new CipherInputStream(fis, cipher);
           FileOutputStream fos = new FileOutputStream(outFile)) {
        byte[] buf = new byte[65536];
        int n;
        while ((n = cis.read(buf)) != -1) fos.write(buf, 0, n);
      }
    } else if (mode.equals("sha256")) {
      MessageDigest md = MessageDigest.getInstance("SHA-256");
      try (FileInputStream fis = new FileInputStream(new File(args[2]))) {
        byte[] buf = new byte[65536];
        int n;
        while ((n = fis.read(buf)) != -1) md.update(buf, 0, n);
      }
      StringBuilder sb = new StringBuilder();
      for (byte b : md.digest()) sb.append(String.format("%02x", b));
      System.out.print(sb.toString());
    }
  }
}
`,
      'utf8',
    );
    execFileSync('javac', [javaSrc], { cwd: workDir });

    const desktop = new DesktopCryptoService(path.join(workDir, 'desktop_jvm'));
    const vaultKeyB64 = desktop.exportVaultKeyBase64();

    const plainPath = path.join(workDir, 'interop_payload.bin');
    const originalBytes = crypto.randomBytes(98_321);
    fs.writeFileSync(plainPath, originalBytes);

    // 1. Encrypt on JVM/Android -> Decrypt on Desktop
    const androidEncPath = path.join(workDir, 'android_encrypted.tdenc');
    const androidIvB64 = execFileSync(
      'java',
      ['-cp', workDir, 'AndroidCryptoHarness', 'encrypt', vaultKeyB64, plainPath, androidEncPath],
      { encoding: 'utf8' },
    ).trim();

    const desktopDecPath = path.join(workDir, 'desktop_decrypted.bin');
    await desktop.decryptFile(androidEncPath, desktopDecPath, androidIvB64);
    assert.equal(fs.readFileSync(desktopDecPath).equals(originalBytes), true);

    // 2. Encrypt on Desktop -> Decrypt on JVM/Android
    const desktopEncPath = path.join(workDir, 'desktop_encrypted.tdenc');
    const { ivBase64: desktopIvB64 } = await desktop.encryptFile(plainPath, desktopEncPath);

    const androidDecPath = path.join(workDir, 'android_decrypted.bin');
    execFileSync(
      'java',
      [
        '-cp',
        workDir,
        'AndroidCryptoHarness',
        'decrypt',
        vaultKeyB64,
        desktopEncPath,
        androidDecPath,
        desktopIvB64,
      ],
      { encoding: 'utf8' },
    );
    assert.equal(fs.readFileSync(androidDecPath).equals(originalBytes), true);

    // 3. SHA-256 byte-for-byte match between JVM and Desktop
    const androidSha = execFileSync(
      'java',
      ['-cp', workDir, 'AndroidCryptoHarness', 'sha256', vaultKeyB64, plainPath],
      { encoding: 'utf8' },
    ).trim();
    const desktopSha = await desktop.computeSha256(plainPath);
    assert.equal(desktopSha, androidSha);
  });

  test('DesktopFolderWatcher monitors ONLY explicitly selected folders and ignores dotfiles/unselected folders', async () => {
    const selectedDir = path.join(workDir, 'selected');
    const unselectedDir = path.join(workDir, 'unselected');
    fs.mkdirSync(selectedDir, { recursive: true });
    fs.mkdirSync(unselectedDir, { recursive: true });

    const detected = [];
    const watcher = new DesktopFolderWatcher(async (_folder, filePath) => {
      detected.push(path.basename(filePath));
    });

    try {
      watcher.syncWatchers(true, [
        {
          path: selectedDir,
          name: 'selected',
          enabled: true,
          status: 'idle',
          syncedCount: 0,
          lastSyncAt: null,
          lastError: null,
        },
      ]);

      fs.writeFileSync(path.join(selectedDir, '.hidden.tmp'), 'ignore');
      fs.writeFileSync(path.join(unselectedDir, 'outside.txt'), 'ignore');
      fs.writeFileSync(path.join(selectedDir, 'photo.jpg'), 'jpeg-bytes');

      await new Promise((r) => setTimeout(r, 250));
      assert.ok(detected.includes('photo.jpg'));
      assert.ok(!detected.includes('.hidden.tmp'));
      assert.ok(!detected.includes('outside.txt'));
    } finally {
      watcher.closeAll();
    }
  });
});
