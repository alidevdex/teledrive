# Changelog

All notable changes to TeleDrive are documented in this file.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.0.6-beta.1] - 2026-12-30

### Fixed
- Guarded all remaining static `@onlymoein/liquidglass-native` imports (`UpdatePromptModal`, `TeleDriveBottomNav`, `PillSegmentedControl`, `GlassModalSheet`, `SettingsPrimitives`) behind `liquidGlassCompat.tsx` with React Native fallbacks so missing native modules cannot crash startup.
- Eliminated tab-switch fade/blank flicker by setting `animation: 'none'` on primary tabs, switching `TeleDriveBottomNav` from `router.replace` to `router.navigate`, and memoizing `AppStateProvider` context value.
- Removed the duplicate `availableBackups` row on the Backup Overview screen (`backup/index.tsx`).

### Improved
- File Details sheet now displays real encryption status (`isEncrypted` / `AES-256-GCM`) and creation/upload date (`createdAt`).
- Android release workflow now marks `-alpha`, `-beta`, and `-rc` tags as GitHub pre-releases.
- Added Phase 0 architecture and monorepo audit (`docs/architecture/monorepo-audit.md`).

## [0.0.5] - 2026-12-28

### Fixed
- Startup crash in release builds: R8 stripped the no-arg constructor of WorkManager's Room database (`androidx.work.impl.WorkDatabase_Impl`), so `androidx.startup.InitializationProvider` crashed the app before the first screen (`NoSuchMethodException: WorkDatabase_Impl.<init>`). The `teledrive-tdlib` module now ships consumer ProGuard/R8 keep rules for `androidx.work`, `RoomDatabase` subclasses, `androidx.startup` initializers, and `ListenableWorker` subclasses.

## [0.0.4] - 2026-12-28

### Fixed
- Startup crash hardening: the native Liquid Glass module is now loaded defensively with a plain-surface fallback, so a missing or unregistered native module cannot crash the app before the first screen.
- Added a root error boundary with retry, and splash-screen promise guards.

### Added
- Repository governance and automation: GitHub issue forms (`bug_report.yml`, `feature_request.yml`, `question.yml`), PR template, `CODEOWNERS`, `dependabot.yml`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `SUPPORT.md`, and `docs/` engineering guides.
- Pinned-SHA GitHub Actions workflows: `ci.yml`, `dependency-review.yml`, `codeql.yml`, `release.yml`, and hardened `desktop-build.yml`.
- Linux `.deb` maintainer metadata (`homepage`, `author`) in `desktop/package.json`.

## [0.0.3] - 2026-12-28

### Added
- Official `@onlymoein/liquidglass-native` Android rendering fix and native component adoption (`Glass`, `Backdrop`, `TabBar`, `SegmentedControl`, `Switch`, `Slider`, `Button`).
- Automatic Upload system on Android using Storage Access Framework (`ACTION_OPEN_DOCUMENT_TREE`), persisted URI permissions, `WorkManager` periodic background constraints, and SHA-256 deduplication.
- External Android system notifications with official monochrome vector status-bar icon (`ic_stat_teledrive.xml`), app large icon, progress bar, and wired Pause / Resume / Cancel / Retry actions.
- Automatic startup update availability popup (`UpdatePromptModal.tsx`) using Liquid Glass.
- Standalone Desktop application (`desktop/`) built with Electron 33, React 19, TypeScript 5.7, and Vite 6, including `DesktopCryptoService` (AES-256-GCM + `.tdbackup` v1 + JVM ↔ Node interop tests), `DesktopFolderWatcher`, `DesktopNotificationService`, and `DesktopVaultStore`.
- Mandatory authentication route guard (`src/core/authGuard.ts` + `src/app/_layout.tsx`) blocking unauthenticated access and deep links to protected routes.

### Changed
- Reworked main Settings screen (`src/app/profile.tsx`) to a minimal 6-row layout with zero secondary status labels.
- Rewrote root `README.md` with accurate architecture diagrams, platform support matrix, security model, and build instructions.

### Removed
- Removed internal in-app notification banner (`TransferProgressBanner.tsx`) and duplicate in-app transfer completion alerts.
- Removed guest / "Continue without signing in" bypass from `src/app/auth.tsx` and obsolete `authPromptDismissed` state from `AppStateProvider.tsx`.

### Security
- Enabled Electron `sandbox: true`, `webSecurity: true`, external navigation blocking, `webUtils.getPathForFile`, Electron `safeStorage` Vault Key wrapping, atomic `.tmp` staging, and strict IPC input validation & filename sanitization.

## [0.0.2] - 2026-12-26

### Added
- Signed Android release APK builds (`arm64-v8a`, `armeabi-v7a`, `x86_64`, `universal`) with official TDLib JNI bindings and `SHA256SUMS.txt`.
- Encrypted `.tdbackup` backup/restore engine and GitHub Releases update manager.

## [0.0.1] - 2026-12-26

### Added
- Initial Android TeleDrive release with TDLib integration, private Telegram storage channel, AES-256-GCM encryption, and local SQLite vault index.
