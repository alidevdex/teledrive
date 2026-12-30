# TeleDrive — Phase 0 Architecture & Monorepo Audit

Date: 2026-12-30  
Repository baseline: `e8581a4` (`v0.0.5`)

## 1. Current Repository Summary

TeleDrive currently contains two real, implemented application targets:

| Target | Location | Framework | Native Modules | Status |
|---|---|---|---|---|
| Android (primary) | Root (`src/`, `app.json`, `package.json`) | Expo SDK 58 + React Native 0.88.2 + Expo Router 58 | `modules/teledrive-tdlib`, `modules/teledrive-crypto` | Implemented, built via CI (v0.0.1–v0.0.5) |
| Desktop | `desktop/` | Electron + React + TypeScript + Vite | Node `crypto`, `fs`, optional native TDLib addon loader | Implemented, built via CI (Windows/Linux; macOS matrix) |

iOS and Web standalone apps are **not** separately implemented as production targets. Per the architecture rules, no empty or placeholder platform directories should be created.

## 2. Entry Points & Module Boundaries

- **Mobile entry point:** `expo-router/entry` → `src/app/_layout.tsx`
- **Desktop entry points:** `desktop/src/platform/electronMain.ts` (main), `desktop/src/platform/preload.ts` (preload bridge), `desktop/src/main.tsx` (renderer)
- **Shared-capable domain logic currently inside `src/`:**
  - `src/domain/models.ts` — Core entities (`StoredFile`, `StorageFolder`, `StorageAccount`, `TeleDriveSettings`)
  - `src/core/authGuard.ts` — Pure authentication redirect logic
  - `src/core/errors.ts` — Shared typed error model
  - `src/core/format.ts` — Platform-independent formatting helpers
  - `src/backup/types.ts` — Versioned `.tdbackup` format constants and interfaces
- **Android-specific native modules:**
  - `modules/teledrive-tdlib/` — Official TDLib JNI bindings (`libtdjsonjava.so`), WorkManager auto-upload worker, R8 consumer rules (`consumer-rules.pro`)
  - `modules/teledrive-crypto/` — `TeleDriveCryptoModule.kt` (AES-256-GCM, Android Keystore, portable Vault Key, `.tdbackup` envelope with PBKDF2-HMAC-SHA256 120,000 iterations) and `TeleDriveUpdaterModule.kt`
- **Desktop-specific implementations:**
  - `desktop/src/services/DesktopCryptoService.ts` — Node `crypto` AES-256-GCM + `.tdbackup` interoperability implementation
  - `desktop/src/services/DesktopTdlibAdapter.ts`
  - `desktop/src/services/DesktopFolderWatcher.ts`
  - `desktop/src/services/DesktopNotificationService.ts`
  - `desktop/src/storage/DesktopVaultStore.ts`

## 3. Root Causes Found in Phase 0 Audit

### A. Startup Crash Risk (Unguarded Native Liquid Glass Imports)
Commit `6f2c5ca` guarded `@onlymoein/liquidglass-native` inside `src/ui/components/LiquidGlassSurface.tsx`, and `e8581a4` added R8 keep rules for WorkManager/Room/startup. However, five other files still perform static top-level imports of `@onlymoein/liquidglass-native`:
1. `src/features/updates/UpdatePromptModal.tsx` (imported directly by `src/app/_layout.tsx`)
2. `src/ui/components/TeleDriveBottomNav.tsx`
3. `src/ui/components/PillSegmentedControl.tsx`
4. `src/ui/components/GlassModalSheet.tsx`
5. `src/features/profile/components/SettingsPrimitives.tsx`

If the native module is absent or fails to register in a build, evaluating any of these modules crashes the bundle before the root `ErrorBoundary` can render.

### B. Screen Transition Flicker
1. **Bottom navigation uses `router.replace()` inside a `<Stack>` navigator** (`src/ui/components/TeleDriveBottomNav.tsx`). Every tab switch unmounts the previous screen (including `LiquidGlassBackdrop`, `ScrollView`, and the tab bar itself) and mounts a fresh screen with a fade animation, causing a visible blank/flash frame and losing scroll position and local state.
2. **`AppStateProvider` context value is not memoized** (`src/core/AppStateProvider.tsx`), forcing all consumers to re-render on unrelated state updates.
3. **Top-level route structure** has `index.tsx`, `files.tsx`, `recent.tsx`, and `profile.tsx` directly under `<Stack>` rather than a persistent shell that stays mounted across tab switches.

### C. Android Release Signing
- Existing releases `v0.0.1`–`v0.0.3` were signed with the public React Native debug keystore (`CN=Android Debug`, SHA-256 `fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c`).
- A new RSA-2048 PKCS12 release keystore was generated outside the repository at `~/.teledrive-signing/teledrive-release.jks` (SHA-256 `E7:D0:D4:D8:60:84:78:07:7C:58:51:DE:D2:60:44:DF:B9:B7:36:FA:A9:B9:61:CC:01:A2:F4:0C:CD:6D:53:73`).
- `plugins/withAndroidReleaseSigning.js` and GitHub Secrets upload remain to be completed safely without overwriting existing keys.

## 4. Incremental Monorepo Strategy (Phase 3)

Instead of a disruptive big-bang move that risks breaking Expo CNG, Jest module resolution, or Android CI, we adopt a safe, incremental workspace approach:
1. Extract pure, platform-independent TypeScript modules into `packages/` (starting with `packages/domain`, `packages/shared-utils`, `packages/backup-format`) while keeping Expo's root app entry (`src/app/`) intact and working.
2. Keep `modules/teledrive-tdlib/` and `modules/teledrive-crypto/` strictly scoped to Android.
3. Keep `desktop/` isolated with its own `package.json`, `tsconfig.json`, and Electron dependencies.
4. Configure root `tsconfig.json` and `jest` path mappings cleanly without circular dependencies.
5. Verify `npx tsc --noEmit`, `npm test -- --ci`, `npm run lint`, and desktop `typecheck`/`build`/`test` after every step.
