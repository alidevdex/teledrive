# Security Policy

## Supported Versions

Security fixes are applied to the latest minor/patch release on `main`.

| Version | Supported |
| --- | --- |
| `0.0.3` (latest) | Yes |
| `< 0.0.3` | No — upgrade to the latest release |

## Reporting a Vulnerability

**Please do not report security vulnerabilities through public GitHub issues.**

Instead, report vulnerabilities responsibly using **GitHub Private Vulnerability Reporting** on the repository's [Security tab](https://github.com/alidevdex/teledrive/security/advisories/new).

Please include:

- Affected platform (Android or Desktop OS) and TeleDrive version/commit SHA.
- Clear reproduction steps or proof-of-concept.
- Potential impact (e.g., key exposure, IPC privilege escalation, ciphertext tampering, authentication bypass).
- Suggested mitigation if known.

### Expected Response Process

- **Acknowledgment**: Within 72 hours of receiving a private report.
- **Triage & Assessment**: Severity and affected versions confirmed as soon as reproducible.
- **Fix & Disclosure**: A patched release is prepared and published before public advisory disclosure.

## Security Architecture Summary

- **Client-Side Encryption**: Files are encrypted with AES-256-GCM (12-byte random IV, 128-bit GCM authentication tag) prior to Telegram upload. Plaintext uploads are refused if native encryption is unavailable.
- **Key Protection**:
  - Android wraps the portable 256-bit Vault Key with an Android Keystore AES-256-GCM master key.
  - Desktop wraps the Vault Key with Electron `safeStorage` (OS Keychain / DPAPI / Secret Service) when available and enforces `0o600` file permissions.
- **Desktop IPC Boundaries**: Electron runs with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`, external navigation blocking, and strict main-process IPC validation and filename sanitization.
- **Temporary File Handling**: Encrypted and decrypted artifacts are written to `.tmp` files, atomically renamed only after authentication succeeds, and deleted on error.
- **Audit Disclaimer**: TeleDrive has not yet undergone an independent third-party cryptographic or penetration audit.
