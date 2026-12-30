# TeleDrive Architecture Overview

TeleDrive separates its **Mobile (Android / Expo / React Native)** application from its **Desktop (Electron / React / TypeScript)** application while sharing a single cryptographic wire format and metadata model.

## 1. Mobile Application (`src/`, `modules/`)

- **Routing (`src/app/`)**: Expo Router file-based navigation with a centralized mandatory authentication route guard (`src/core/authGuard.ts`, `src/app/_layout.tsx`).
- **State & Persistence (`src/core/`, `src/data/`, `src/database/`)**: `AppStateProvider` coordinates SQLite (`expo-sqlite`) repositories for files, folders, transfer tasks, settings, update logs, backups, and automatic-upload folders.
- **Storage & Transfers (`src/storage/`)**:
  - `EncryptedTransferPipeline`: SHA-256 deduplication -> AES-256-GCM encryption -> TDLib upload -> SQLite index.
  - `TransferCoordinator`: Network policy checks, retry loops, pause/resume/cancel control, and external Android notification updates.
  - `AutoUploadManager`: Tracks user-selected SAF folders and enqueues newly discovered files into `TransferCoordinator`.
- **Native Modules (`modules/`)**:
  - `modules/teledrive-crypto`: Android Keystore master key wrapping, portable 256-bit Vault Key, `AES/GCM/NoPadding`, streaming SHA-256, and `.tdbackup` v1 encryption/verification.
  - `modules/teledrive-tdlib`: Official TDLib JNI bridge (`libtdjsonjava.so`), SAF folder picker with persisted permissions, `WorkManager` periodic worker (`TeleDriveAutoUploadWorker.kt`), and Android system transfer notifications (`TeleDriveTransferNotifier.kt`).

## 2. Desktop Application (`desktop/`)

Android native Kotlin modules do not run inside Electron. The desktop workspace implements equivalent platform services in Node.js and Electron:

- **Main Process (`desktop/src/platform/electronMain.ts`)**: Sandboxed `BrowserWindow` (`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`), validated IPC handlers, filename sanitization, and `safeStorage` Vault Key wrapping.
- **Preload (`desktop/src/platform/preload.ts`)**: Typed `contextBridge` API (`window.teledriveDesktop`) including `webUtils.getPathForFile` for Electron 33+ drag-and-drop.
- **Services (`desktop/src/services/`)**: `DesktopCryptoService` (byte-for-byte compatible with Android), `DesktopFolderWatcher` (`fs.watch` on selected folders only), `DesktopNotificationService` (OS notifications), and `DesktopTdlibAdapter` (native `tdjson` library detector).
