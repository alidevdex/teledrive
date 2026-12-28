<div align="center">

<img src="assets/images/icon.png" alt="TeleDrive" width="128" height="128" />

# TeleDrive

**Encrypted Personal Cloud Storage Built on Telegram Infrastructure**

[![GitHub Release](https://img.shields.io/github/v/release/alidevdex/teledrive?style=flat-square&color=F2E8D5&labelColor=111110)](https://github.com/alidevdex/teledrive/releases)
[![Android CI](https://img.shields.io/github/actions/workflow/status/alidevdex/teledrive/android-tdlib-build.yml?branch=main&label=Android%20Build&style=flat-square&labelColor=111110)](https://github.com/alidevdex/teledrive/actions/workflows/android-tdlib-build.yml)
[![Desktop CI](https://img.shields.io/github/actions/workflow/status/alidevdex/teledrive/desktop-build.yml?branch=main&label=Desktop%20Build&style=flat-square&labelColor=111110)](https://github.com/alidevdex/teledrive/actions/workflows/desktop-build.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-D8C7A9?style=flat-square&labelColor=111110)](LICENSE)

[Overview](#overview) · [Platform Support](#platform-support) · [Features](#features) · [Architecture](#architecture) · [Security](#security-architecture) · [Setup & Build](#installation-and-requirements) · [CI/CD](#cicd-and-releases) · [Development](#development-guide)

</div>

> [!IMPORTANT]
> TeleDrive is an independent open-source project built on the official Telegram Database Library (TDLib). It is not affiliated with, sponsored by, or endorsed by Telegram Messenger Inc.

<p align="center">
  <img src="Banner.png" alt="TeleDrive interface preview" width="100%" />
</p>

---

## Overview

TeleDrive turns a user's own private Telegram channel into a structured, client-side encrypted personal cloud drive:

- **Private Storage Channel**: After authenticating with Telegram through TDLib, TeleDrive creates or reconnects to a private channel (`TeleDrive Storage`) owned exclusively by the user's Telegram account.
- **Client-Side Encryption Before Upload**: Files are hashed with streaming SHA-256 for deduplication and encrypted locally with **AES-256-GCM** before any bytes leave the device.
- **Local Metadata Index**: File names, folder hierarchy, sizes, SHA-256 digests, AES-GCM initialization vectors, and Telegram message/file references are indexed locally (SQLite on Android; JSON vault store on Desktop).
- **Encrypted Portability**: Library metadata and the portable 256-bit Vault Key can be exported into password- and recovery-key-protected `.tdbackup` archives.

---

## Platform Support

### Android (Primary Platform)

Built with **Expo (SDK 58)** and **React Native (0.88.2)** using custom Kotlin Expo native modules:

- Official TDLib JSON/JNI bindings (`modules/teledrive-tdlib`, `libtdjsonjava.so`) for Telegram authentication, proxy routing, private channel management, and chunked file transfers.
- Native `javax.crypto` + Android Keystore module (`modules/teledrive-crypto`) for AES-256-GCM, SHA-256, and `.tdbackup` operations.
- Native Liquid Glass components via `@onlymoein/liquidglass-native`.
- Automatic folder backup using Android Storage Access Framework (`ACTION_OPEN_DOCUMENT_TREE`) and `WorkManager`.
- Exclusive Android system notifications (no in-app notification center) with monochrome vector small icon and Pause / Resume / Cancel / Retry actions.

### Desktop (Windows, Linux, macOS)

Implemented in the isolated [`desktop/`](desktop/) workspace using **Electron 33 + React 19 + TypeScript 5.7 + Vite 6**:

- Desktop-native sidebar navigation, file table, keyboard shortcuts, drag-and-drop via Electron `webUtils.getPathForFile`, and OS file/folder dialogs.
- Native Node.js `crypto` service (`DesktopCryptoService`) byte-for-byte compatible with Android's AES-256-GCM file layout, 256-bit Vault Key format, SHA-256 hashing, and `.tdbackup` v1 archives.
- Native OS folder watching (`DesktopFolderWatcher` via `fs.watch`) restricted strictly to user-selected directories.
- Native OS notifications via Electron `Notification` (Windows Toast, Linux `libnotify`, macOS Notification Center).
- **Current Desktop Limitation**: `DesktopTdlibAdapter` detects bundled `tdjson` shared libraries (`libtdjson.so`, `tdjson.dll`, `libtdjson.dylib`), but precompiled desktop TDLib binaries are **not yet bundled** in the repository, and desktop file ingestion currently encrypts into the local desktop vault without live Telegram channel sync. Desktop installers have not yet been published as verified GitHub Releases.

### Platform Support Matrix

| Platform | Framework / Runtime | Implementation Status | CI Build Status | Runtime Verification Status |
| --- | --- | --- | --- | --- |
| **Android** | Expo ~58 / React Native 0.88 / Kotlin + TDLib | Implemented | Verified (`v0.0.1`, `v0.0.2` APKs on Releases) | Unit tested (8 suites / 44 tests); physical-device testing required per release for Liquid Glass & WorkManager |
| **Linux** | Electron 33 / React 19 / TypeScript | Implemented (local encrypted vault; TDLib binary pending) | Workflow configured (`AppImage`, `deb`) | Electron startup verified under Xvfb; JVM ↔ Node crypto interop tested (5/5 tests) |
| **Windows** | Electron 33 / React 19 / TypeScript | Implemented (local encrypted vault; TDLib binary pending) | Workflow configured (`nsis`, `portable`) | Not yet runtime-verified on Windows hardware |
| **macOS** | Electron 33 / React 19 / TypeScript | Implemented (local encrypted vault; TDLib binary pending) | Workflow configured (`dmg`) | Not yet runtime-verified on macOS hardware |
| **iOS** | Expo configuration present (`app.json`) | Not implemented (Android-only native TDLib & Crypto modules) | Not configured | Not supported |

---

## Features

### Telegram Storage
- Authenticates directly against Telegram servers via TDLib (`modules/teledrive-tdlib`).
- Automatically creates, validates, and manages the user's private `TeleDrive Storage` channel (`src/telegram/StorageChannelManager.ts`).
- Supports viewing channel details, changing the channel photo, deleting the storage channel with confirmation, and signing out.

### File Encryption
- **Cipher**: AES-256-GCM (`AES/GCM/NoPadding` on Android; `aes-256-gcm` in Node.js on Desktop).
- **Nonce / IV**: Fresh cryptographically random 12-byte (96-bit) IV per file, stored as Base64 alongside file metadata.
- **Authentication Tag**: 128-bit (16-byte) GCM authentication tag appended directly after the ciphertext (`ciphertext || authTag16`).
- **Key Management**:
  - Android generates a random 256-bit portable Vault Key (`teledrive_vault_key_v1.bin`) wrapped at rest using an Android Keystore AES-256-GCM master key (`teledrive_master_aes_key_v1`).
  - Desktop persists the 256-bit Vault Key wrapped via Electron `safeStorage` when available (falling back to `0o600` file permissions in headless environments).
- **Deduplication**: Streaming SHA-256 checksums (`computeSha256`) prevent re-uploading identical files already indexed in the vault.

### Backup & Restore
- **Format**: `.tdbackup` JSON envelope (`magic: "TELEDRIVE_BACKUP"`, `formatVersion: 1`).
- **Key Derivation**: `PBKDF2-HMAC-SHA256` with `120,000` iterations and random 16-byte salts.
- **Dual Credential Protection**: Each backup wraps its random 256-bit data encryption key (DEK) with both the user's backup password and a generated Recovery Key (`TDRK-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX`).
- **Scheduled Auto-Backups (Android)**: Uses an RSA-2048 OAEP-SHA256 public key to encrypt scheduled backups without storing plaintext passwords, with the private key encrypted inside a password/recovery-key-wrapped bundle.
- **Integrity Verification**: Validates `payloadSha256` and canonical `fileSha256` digests before attempting decryption (`BackupEngine.ts`, `RestoreEngine.ts`, `DesktopCryptoService.ts`).

### File Management
- **Navigation**: Home (`src/app/index.tsx`), Files (`src/app/files.tsx`), Recent (`src/app/recent.tsx`), and Settings (`src/app/profile.tsx`).
- **Operations**: Folder creation and hierarchy navigation, real-time search, sorting, list/grid layout toggle, file upload, encrypted download/decryption, rename, and delete.

### Automatic Upload
- **Folder Selection**: Uses Android Storage Access Framework (`ACTION_OPEN_DOCUMENT_TREE`) with persisted read URI permissions (`takePersistableUriPermission`). Only folders explicitly chosen by the user are monitored.
- **Background Execution**: Schedules periodic Android `WorkManager` jobs (`TeleDriveAutoUploadWorker.kt`) constrained by network type (`UNMETERED` when Wi-Fi-only is enabled, or `CONNECTED`) and `BatteryNotLow`.
- **Pipeline Reuse**: Detected files are staged, deduplicated by SHA-256, encrypted with AES-256-GCM, and enqueued into the existing `TransferCoordinator` targeting the user's `TeleDrive Storage` channel (`src/storage/AutoUploadManager.ts`).

### Transfer Management & External Notifications
- Unified transfer queue (`src/storage/TransferCoordinator.ts`) with progress tracking, Wi-Fi-only enforcement, automatic retries, pause, resume, and cancel.
- Android uses **system notifications exclusively** (`TeleDriveTransferNotifier.kt`) with the monochrome TeleDrive status-bar icon (`ic_stat_teledrive.xml`), app large icon, progress bar, and wired Pause / Resume / Cancel / Retry actions.

### Network & Proxy
- Configurable **MTProto**, **SOCKS5**, and **HTTP** proxy support routed through TDLib (`src/app/settings/proxy.tsx`).

### Localization & Appearance
- Full **English (LTR)** and **Arabic (RTL)** localization (`src/core/i18n.ts`).
- Light, Dark, and System theme modes preserving TeleDrive's warm cream/charcoal palette (`src/ui/theme.ts`).

### Updates
- Automatic startup update check against GitHub Releases (`alidevdex/teledrive`) via `src/updates/UpdateManager.ts`.
- Displays a Liquid Glass update availability dialog (`src/features/updates/UpdatePromptModal.tsx`) with current/new version numbers, release notes, optional-version dismissal memory, SHA-256 checksum verification, and Android APK installer launch.

---

## Architecture

### Repository Structure

```text
teledrive/
├── src/
│   ├── app/                  # Expo Router screens (Home, Files, Recent, Profile, Settings/*)
│   ├── backup/               # BackupEngine, RestoreEngine, BackupRepository, manifest types
│   ├── core/                 # AppStateProvider, i18n (EN/AR), logger, error types
│   ├── data/                 # VaultRepository, SettingsRepository
│   ├── database/             # SQLite schema & migrations (TeleDriveDatabase.ts)
│   ├── domain/               # Core TypeScript domain models
│   ├── features/             # Feature UI modules (profile settings primitives, updates modal, etc.)
│   ├── security/             # CryptoBridge (JS <-> native Android TeleDriveCrypto module)
│   ├── storage/              # EncryptedTransferPipeline, TransferCoordinator, AutoUploadManager, TransferNotificationManager
│   ├── telegram/             # TelegramClient, StorageChannelManager, Proxy/Auth integration
│   ├── ui/                   # LiquidGlassSurface, TeleDriveBottomNav, GlassModalSheet, theme tokens
│   ├── updates/              # GitHub release checker, downloader, SHA-256 verifier
│   └── __tests__/            # Jest test suites (8 suites, 44 tests)
├── modules/
│   ├── teledrive-crypto/     # Native Android AES-256-GCM, Keystore, SHA-256, .tdbackup Kotlin module
│   └── teledrive-tdlib/      # Native Android TDLib JNI bridge, SAF picker, WorkManager, TransferNotifier
├── desktop/
│   ├── config/               # electron-builder.yml (Linux, Windows, macOS packaging)
│   ├── src/
│   │   ├── components/       # Sidebar, FileTable
│   │   ├── navigation/       # DesktopShell (responsive desktop layout, shortcuts, drag-and-drop)
│   │   ├── platform/         # electronMain.ts, preload.ts, ipcTypes.ts
│   │   ├── screens/          # SettingsScreen
│   │   ├── services/         # DesktopCryptoService, DesktopFolderWatcher, DesktopNotificationService, DesktopTdlibAdapter
│   │   └── storage/          # DesktopVaultStore
│   └── tests/                # Node crypto & folder-watcher interoperability tests (JVM <-> Node)
└── .github/workflows/
    ├── android-tdlib-build.yml   # OpenSSL + TDLib native build + Android Release APKs + GitHub Release
    └── desktop-build.yml         # Linux, Windows, macOS Electron test & packaging matrix
```

### 1. Android Application Architecture

```mermaid
flowchart TD
    UI["Expo Router UI (src/app, LiquidGlassSurface)"]
    State["AppStateProvider & Repositories (src/core, src/data)"]
    SQLite["expo-sqlite (TeleDriveDatabase)"]
    Pipeline["Storage & Transfer Layer (EncryptedTransferPipeline, TransferCoordinator, AutoUploadManager)"]
    CryptoJS["CryptoBridge (src/security)"]
    TgJS["TelegramClient & StorageChannelManager (src/telegram)"]
    CryptoNative["Native Kotlin: TeleDriveCryptoModule (AES-256-GCM, Keystore, .tdbackup)"]
    TdlibNative["Native Kotlin: TeleDriveTdlibModule (TDLib JNI, SAF, WorkManager, TransferNotifier)"]
    Telegram["Telegram Cloud (Private Channel: TeleDrive Storage)"]

    UI --> State
    UI --> Pipeline
    State --> SQLite
    Pipeline --> SQLite
    Pipeline --> CryptoJS
    Pipeline --> TgJS
    CryptoJS --> CryptoNative
    TgJS --> TdlibNative
    TdlibNative --> Telegram
```

### 2. Telegram Upload and Encryption Flow

```mermaid
sequenceDiagram
    participant User as User / AutoUploadManager
    participant Coord as TransferCoordinator
    participant Crypto as TeleDriveCryptoModule
    participant DB as SQLite VaultRepository
    participant TDLib as TeleDriveTdlibModule
    participant TG as Telegram Private Channel

    User->>Coord: Enqueue file upload
    Coord->>Crypto: computeSha256(localUri)
    Crypto-->>Coord: sha256 hex
    Coord->>DB: findDuplicateBySha256(sha256)
    alt Duplicate exists
        DB-->>Coord: Existing StoredFile (skip upload)
    else New file
        Coord->>Crypto: encryptFile(localUri, temp.tdenc)
        Crypto-->>Coord: ivBase64 + ciphertext||tag16
        Coord->>TDLib: uploadEncryptedArtifact(channelId, temp.tdenc)
        TDLib->>TG: sendMessage (document)
        TDLib-->>Coord: Progress events -> Android System Notification
        TG-->>TDLib: messageId + remoteFileId
        Coord->>DB: insertUploadedFile(metadata + ivBase64 + sha256)
    end
```

### 3. Backup and Restore Flow

```mermaid
flowchart LR
    Manifest["Vault Metadata + Exported 256-bit Vault Key (JSON)"]
    DEK["Random 256-bit DEK"]
    Encrypt["AES-256-GCM Encrypt Manifest"]
    PW["Password -> PBKDF2-HMAC-SHA256 (120k) -> Wrap DEK"]
    RK["Recovery Key -> PBKDF2-HMAC-SHA256 (120k) -> Wrap DEK"]
    Envelope[".tdbackup Envelope (magic, v1, payloadSha256, fileSha256)"]
    Verify["Inspect & Verify SHA-256 Digests"]
    Unwrap["Unwrap DEK via Password or Recovery Key"]
    Restore["AES-256-GCM Decrypt -> Import Vault Key & Restore SQLite"]

    Manifest --> Encrypt
    DEK --> Encrypt
    DEK --> PW
    DEK --> RK
    Encrypt --> Envelope
    PW --> Envelope
    RK --> Envelope
    Envelope --> Verify
    Verify --> Unwrap
    Unwrap --> Restore
```

### 4. Desktop Electron Architecture

Android native Kotlin modules (`teledrive-crypto`, `teledrive-tdlib`) do **not** run inside Electron. The desktop application uses dedicated Node.js and Electron main-process adapters isolated behind a sandboxed preload bridge:

```mermaid
flowchart TD
    Renderer["React 19 Renderer (Vite, sandbox: true, nodeIntegration: false)"]
    Preload["Preload Bridge (contextBridge + webUtils.getPathForFile)"]
    Main["Electron Main Process (IPC Validation & Sanitization)"]
    Crypto["DesktopCryptoService (Node crypto AES-256-GCM, PBKDF2, safeStorage)"]
    Watcher["DesktopFolderWatcher (fs.watch on selected folders)"]
    Store["DesktopVaultStore (JSON metadata index)"]
    Notify["DesktopNotificationService (OS native Notification)"]
    TDLib["DesktopTdlibAdapter (tdjson shared library loader — binaries pending)"]

    Renderer <-->|"Typed IPC (window.teledriveDesktop)"| Preload
    Preload <-->|"ipcRenderer.invoke / ipcMain.handle"| Main
    Main --> Crypto
    Main --> Watcher
    Main --> Store
    Main --> Notify
    Main --> TDLib
```

### 5. Shared Storage Concepts (Mobile & Desktop)

```mermaid
flowchart LR
    subgraph Android["Android Native (Kotlin)"]
        AK["Android Keystore -> Vault Key (32B)"]
        AC["javax.crypto AES/GCM/NoPadding"]
        AB[".tdbackup v1 (PBKDF2-HMAC-SHA256)"]
    end
    subgraph Format["Shared Wire Format"]
        F1["Ciphertext || 16-byte GCM Auth Tag"]
        F2["12-byte Random IV (Base64)"]
        F3["Lowercase Hex SHA-256"]
        F4["Portable 32-byte Vault Key (Base64)"]
    end
    subgraph Desktop["Desktop (Node.js / Electron)"]
        DK["Electron safeStorage -> Vault Key (32B)"]
        DC["Node crypto aes-256-gcm"]
        DB[".tdbackup v1 (PBKDF2-HMAC-SHA256)"]
    end

    AK <--> F4
    DK <--> F4
    AC <--> F1
    DC <--> F1
    AC <--> F2
    DC <--> F2
    AB <--> DB
```

---

## Security Architecture

- **Pre-Upload Encryption**: Plaintext files are never passed to TDLib upload APIs. `CryptoBridge` refuses to upload if the native encryption module is unavailable.
- **Key Handling**:
  - Android wraps the portable 256-bit Vault Key using an Android Keystore AES-256-GCM master key (`teledrive_master_aes_key_v1`) before writing `teledrive_vault_key_v1.bin` to private app storage.
  - Desktop wraps `teledrive_vault_key.bin` with Electron `safeStorage` (OS Keychain / DPAPI / Secret Service) when available, with `0o600` file permissions and zeroization (`Buffer.fill(0)`) of key buffers after use.
- **Nonce & Authentication Tag**: Every encryption generates a fresh 12-byte random IV via `SecureRandom` (Android) or `crypto.randomBytes` (Desktop). Decryption verifies the 128-bit GCM authentication tag and rejects modified, truncated, or wrong-key inputs before committing output.
- **Temporary File Staging**: Both Android (`TeleDriveCryptoModule.kt`) and Desktop (`DesktopCryptoService.ts`) write to `.tmp` files, atomically rename only after authentication succeeds, and delete `.tmp` artifacts on any failure.
- **Desktop IPC Boundaries**: `BrowserWindow` runs with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`, and `allowRunningInsecureContent: false`. External navigation and popup windows are blocked, and `electronMain.ts` validates all IPC arguments and sanitizes filenames against path traversal.
- **Security Audit Status**: TeleDrive has **not** undergone an independent third-party cryptographic or penetration security audit. The guarantees above reflect the current source implementation and automated tests.

---

## Installation and Requirements

### Android Requirements

Verified against [`package.json`](package.json) and [`.github/workflows/android-tdlib-build.yml`](.github/workflows/android-tdlib-build.yml):

- **Node.js**: 22.x (with `npm`)
- **JDK**: 17 (Temurin)
- **Android SDK**: Platform `android-36`, Build Tools `36.0.0`, `platform-tools`
- **Android NDK**: `27.1.12297006`
- **Native TDLib Build Tools** (when building `libtdjsonjava.so` from source): `cmake`, `ninja-build`, `gperf`, `php-cli`, `perl`, `make`, `curl`, `tar`, OpenSSL `1.1.1w`
- **Telegram API Credentials**: `EXPO_PUBLIC_TELEGRAM_API_ID` and `EXPO_PUBLIC_TELEGRAM_API_HASH` (from [my.telegram.org](https://my.telegram.org))
- **Runtime Note**: Because TeleDrive uses custom native modules (`teledrive-tdlib`, `teledrive-crypto`, `@onlymoein/liquidglass-native`), it requires an **Expo development build or release APK** and cannot run in Expo Go.

### Desktop Requirements

Verified against [`desktop/package.json`](desktop/package.json):

- **Node.js**: 22.x (with `npm`)
- **Core Stack**: `electron ^33.2.1`, `react ^19.0.0`, `typescript ^5.7.2`, `vite ^6.0.3`, `electron-builder ^25.1.8`
- **Native TDLib (Optional / Future Live Sync)**: Platform-compiled `tdjson` shared library (`libtdjson.so`, `tdjson.dll`, or `libtdjson.dylib`) placed under `resources/tdlib/`

---

## Build Instructions

### Android

```bash
# 1. Install dependencies
npm install

# 2. Run unit tests, typecheck, and lint
npm test -- --ci
npx tsc --noEmit
npm run lint

# 3. Generate native Android project (Continuous Native Generation)
npx expo prebuild --platform android --no-install

# 4. Build Android Release APK (requires compiled libtdjsonjava.so under modules/teledrive-tdlib/android/src/main/jniLibs/)
cd android
./gradlew assembleRelease --no-daemon -PreactNativeArchitectures=arm64-v8a
```

### Desktop

All commands run inside `desktop/`:

```bash
cd desktop
npm install

# Development renderer server (Vite)
npm run dev

# Type check renderer + Electron main process
npm run typecheck

# Production build (Vite bundle + TypeScript Electron main/preload compilation)
npm run build

# Run cross-platform crypto (JVM <-> Node) & folder watcher tests
npm test

# Package platform installers (output in desktop/release/)
npm run package:linux   # AppImage + deb
npm run package:win     # NSIS installer + portable exe
npm run package:mac     # macOS DMG
```

---

## CI/CD and Releases

- **Releases**: [github.com/alidevdex/teledrive/releases](https://github.com/alidevdex/teledrive/releases) (`v0.0.1`, `v0.0.2` Android APKs published)
- **Actions**: [github.com/alidevdex/teledrive/actions](https://github.com/alidevdex/teledrive/actions)

### Android Workflow ([`.github/workflows/android-tdlib-build.yml`](.github/workflows/android-tdlib-build.yml))
- Compiles (and caches) OpenSSL `1.1.1w` and official TDLib (`TD_ANDROID_JSON_JAVA=ON`) for `arm64-v8a`, `armeabi-v7a`, and `x86_64`.
- Runs `npx jest --ci` and `npx tsc --noEmit`.
- Runs `npx expo prebuild --platform android --no-install` and builds per-ABI (`arm64-v8a`, `armeabi-v7a`, `x86_64`) and `universal` Release APKs.
- Generates `SHA256SUMS.txt` via `sha256sum *.apk`, uploads artifacts, and publishes a GitHub Release on `v*` tag pushes.

### Desktop Workflow ([`.github/workflows/desktop-build.yml`](.github/workflows/desktop-build.yml))
- Matrix build across `ubuntu-latest` (`package:linux`), `windows-latest` (`package:win`), and `macos-latest` (`package:mac`).
- Runs `npm run typecheck`, `npm run build`, `npm test`, packages installers with `electron-builder`, and uploads build artifacts.

---

## Development Guide

- **Expo CNG Rule**: Root `android/` and `ios/` directories are generated by `npx expo prebuild` and gitignored. Configure native behavior via `app.json` and Expo modules under `modules/`.
- **Dependency Isolation**: Keep desktop packages strictly inside `desktop/package.json` (`desktop/` is excluded from root `tsconfig.json`, `eslint.config.js`, and Jest `testPathIgnorePatterns`) so desktop changes never break Android builds.
- **Verification Before Opening a PR**:
  - Mobile: `npx tsc --noEmit`, `npm run lint`, and `npx jest --ci` (8 suites, 44 tests).
  - Desktop: `cd desktop && npm run typecheck && npm run build && npm test` (5 interoperability & watcher tests).

---

## Troubleshooting

- **TDLib native library missing (`libtdjsonjava.so`)**: Local Gradle builds require compiled TDLib JNI binaries in `modules/teledrive-tdlib/android/src/main/jniLibs/<abi>/libtdjsonjava.so`. Either build them using the steps in `.github/workflows/android-tdlib-build.yml` or use the GitHub Actions workflow.
- **Expo Go incompatibility**: Running in Expo Go will fail because `TeleDriveTdlib`, `TeleDriveCrypto`, and `@onlymoein/liquidglass-native` require native compilation. Use a development build or release APK.
- **Android storage & background upload restrictions**: Automatic upload relies on persisted SAF URI permissions (`ACTION_OPEN_DOCUMENT_TREE`) and Android `WorkManager`. If the OS or user revokes folder permission, re-select the folder in Upload settings. OEM battery optimizers and Android Doze may defer periodic background runs.
- **Desktop TDLib unavailable**: `DesktopTdlibAdapter` reports `tdlibAvailable: false` until platform-matched `libtdjson.so` / `tdjson.dll` / `libtdjson.dylib` binaries are placed in `resources/tdlib/`.
- **Electron binary missing after `npm install`**: If npm lifecycle scripts were skipped, run `node node_modules/electron/install.js` inside `desktop/`.

---

## Contributing

Contributions are welcome via GitHub Issues and Pull Requests:

1. **Bug Reports & Feature Requests**: Include target platform (Android version/ABI or desktop OS), steps to reproduce, and relevant logs without sharing personal Telegram credentials or keys.
2. **Pull Requests**:
   - Keep mobile and desktop dependencies strictly separated.
   - Ensure all existing Android tests, TypeScript checks, and ESLint checks pass (`npx tsc --noEmit && npm run lint && npx jest --ci`).
   - Ensure desktop changes pass `npm run typecheck`, `npm run build`, and `npm test` inside `desktop/`.
   - Do not break the existing AES-256-GCM wire format or `.tdbackup` v1 compatibility without a documented migration path.

---

## License and Disclaimer

TeleDrive is released under the [MIT License](LICENSE).

TeleDrive is an independent open-source project and is not affiliated with, maintained by, or endorsed by Telegram Messenger Inc. Telegram and TDLib are trademarks or software of their respective owners.
