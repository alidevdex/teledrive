# Testing Guide

## Mobile Unit & Integration Tests (Jest)

Run from the repository root:

```bash
npx jest --ci
```

Suites under `src/__tests__/`:

- `auth.mandatory.test.ts` — Mandatory authentication route guard and protected-route redirects.
- `autoUpload.test.ts` — Automatic upload folder scanning, deduplication, and queue integration.
- `backup.system.test.ts` — Encrypted `.tdbackup` lifecycle and restore verification.
- `channel.lifecycle.test.ts` — Private `TeleDrive Storage` channel lifecycle.
- `onboarding.tour.test.ts` — Onboarding and product tour state transitions.
- `profile.navigation.test.ts` — Settings navigation, RTL/LTR labels, and zero secondary labels on main Settings.
- `teledrive.integration.test.ts` — Core vault and pipeline integration.
- `transferCoordinator.test.ts` — Upload/download queue, retry, pause/resume, and cancellation.
- `update.manager.test.ts` — GitHub release parsing, SHA-256 verification, and dismissal policies.

## Cross-Platform Crypto & Desktop Interoperability Tests

Run from `desktop/`:

```bash
npm test
```

`desktop/tests/cryptoInterop.test.mjs` compiles and runs a real JVM `javax.crypto` (`AES/GCM/NoPadding` + `MessageDigest SHA-256`) harness alongside `DesktopCryptoService` to verify:

- Encrypt on JVM/Android -> Decrypt on Desktop.
- Encrypt on Desktop -> Decrypt on JVM/Android.
- Corrupted ciphertext, flipped GCM auth tag, wrong key, truncated file, and invalid IV rejection without leaving `.tmp` files.
- `.tdbackup` v1 password/recovery-key wrapping, integrity checks, and tamper rejection.
- `DesktopFolderWatcher` isolation (monitors only explicitly selected folders; ignores dotfiles and unselected directories).
