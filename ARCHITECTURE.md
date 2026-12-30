# TeleDrive Architecture

This document describes the **actual** repository architecture after the incremental Phase 3 restructuring. See [monorepo-audit.md](docs/architecture/monorepo-audit.md) for the Phase 0 audit.

## Repository Layout

```text
teledrive/
├── packages/                   # Pure, platform-independent shared TypeScript packages
│   ├── domain/                 # @teledrive/domain — core entities, account & settings models
│   ├── shared-utils/           # @teledrive/shared-utils — typed errors, formatting, auth guard
│   └── backup-format/          # @teledrive/backup-format — versioned .tdbackup types & helpers
├── src/                        # Expo / React Native mobile app (Android primary target)
│   ├── app/                    # Expo Router screens (_layout, index, files, recent, profile, auth, settings)
│   ├── core/                   # AppStateProvider, i18n, logger (errors/format/authGuard re-export @teledrive/shared-utils)
│   ├── domain/                 # Re-export shim for @teledrive/domain
│   ├── backup/                 # Backup/restore engines (types re-export @teledrive/backup-format)
│   ├── database/               # SQLite schema & web fallback
│   ├── data/                   # Repositories (Vault, Settings, Onboarding)
│   ├── security/               # CryptoBridge (boundary to Android native TeleDriveCrypto)
│   ├── storage/                # Transfer coordinator, notifications, auto-upload manager
│   ├── telegram/               # TelegramClient & private storage channel lifecycle
│   ├── features/               # Feature UI modules (auth, backup, files, home, onboarding, profile, recent, updates)
│   ├── ui/                     # Design tokens, Liquid Glass compat wrapper, shared components
│   └── updates/                # GitHub release updater & SHA-256 checksum verifier
├── modules/                    # Android-only native Expo modules (never imported by desktop/shared)
│   ├── teledrive-tdlib/        # TDLib JNI bindings (libtdjsonjava.so), WorkManager, R8 keep rules
│   └── teledrive-crypto/       # AES-256-GCM, Android Keystore, .tdbackup envelope, APK updater
├── desktop/                    # Standalone Electron + React + TypeScript + Vite desktop app
│   ├── src/                    # Main process, preload IPC bridge, renderer UI, desktop services
│   ├── tests/                  # Cross-platform JVM <-> Node crypto interoperability tests
│   └── config/                 # electron-builder packaging configuration
├── docs/                       # Architecture, android signing, development, releases, security
└── .github/workflows/          # CI, Android build, Desktop build, Release, CodeQL, Dependency Review
```

## Dependency Rules

1. **Shared packages (`packages/*`) must remain 100% pure TypeScript** — no React Native, Expo, Android, or Electron/Node-only imports.
2. **Dependency direction:**
   - `@teledrive/domain` ← no internal dependencies
   - `@teledrive/shared-utils` ← no internal dependencies
   - `@teledrive/backup-format` ← depends only on `@teledrive/domain`
   - `src/` (mobile) ← imports from `@teledrive/*` (directly or via thin re-export shims) and `modules/*`
   - `desktop/` ← isolated Electron/Node toolchain; mirrors crypto/backup specs verified by `desktop/tests/cryptoInterop.test.mjs`
3. **No placeholder platform apps:** Standalone `ios/` and `web/` apps are not maintained as separate production packages today and are intentionally omitted from `packages/`/`apps/`.
4. **Module resolution:**
   - TypeScript (`tsconfig.json`): `paths` map `@teledrive/*` → `./packages/*/src`.
   - Metro (`metro.config.js`): `resolver.extraNodeModules` maps `@teledrive/*` → `packages/*/src`.
   - Jest (`package.json`): `moduleNameMapper` maps `@teledrive/*` → `packages/*/src`.

## Verification Commands

- **Mobile:** `npx tsc --noEmit`, `npm test -- --ci`, `npm run lint`
- **Desktop:** `cd desktop && npm run typecheck && npm test && npm run build`
