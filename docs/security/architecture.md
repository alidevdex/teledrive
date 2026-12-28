# Security Architecture

## Cryptographic Specification

- **File Cipher**: `AES-256-GCM` (`AES/GCM/NoPadding` on Android; Node.js `aes-256-gcm` on Desktop).
- **IV / Nonce**: Fresh random 12-byte (96-bit) IV per file, stored as Base64.
- **Authentication Tag**: 128-bit (16-byte) tag appended to the end of ciphertext (`ciphertext || authTag16`).
- **Deduplication Hash**: Streaming lowercase hex `SHA-256`.
- **Portable Vault Key**: 256-bit random key (`32 bytes`), wrapped by Android Keystore AES-256-GCM master key on Android, or Electron `safeStorage` (with `0o600` fallback) on Desktop.

## `.tdbackup` v1 Envelope

- Magic header `TELEDRIVE_BACKUP`, `formatVersion: 1`.
- Random 256-bit DEK per backup, wrapped using `PBKDF2-HMAC-SHA256` (`120,000` iterations, 16-byte random salt) for both backup password and Recovery Key (`TDRK-...`).
- Scheduled Android backups wrap the DEK with RSA-2048 OAEP-SHA256.
- Integrity checked via `payloadSha256` and canonical `fileSha256` prior to decryption.

## Electron Desktop Hardening

- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`, `allowRunningInsecureContent: false`.
- External navigation (`will-navigate`) and popup windows (`setWindowOpenHandler`) are denied.
- All IPC handlers in `desktop/src/platform/electronMain.ts` validate argument types and sanitize filenames against path traversal.
- Atomic `.tmp` file staging with guaranteed cleanup on decryption/encryption failure.

## Audit Status

TeleDrive has not undergone an independent third-party security audit. Report vulnerabilities privately via [SECURITY.md](../../SECURITY.md).
