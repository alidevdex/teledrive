# TeleDrive Desktop

Dedicated cross-platform desktop application for **Windows**, **Linux**, and **macOS**, isolated under `desktop/` so the Expo Android/iOS codebase remains unaffected.

## Architecture Evaluation

| Option | Windows | macOS | Linux | Notes |
| --- | --- | --- | --- | --- |
| React Native Windows | Yes | No | No | Requires separate MSVC/WinUI native rewrite; no Linux support. |
| React Native macOS | No | Yes | No | macOS only; no Windows/Linux support. |
| **Electron + React + TypeScript** | **Yes** | **Yes** | **Yes** | Single maintainable codebase; native Node `crypto` (AES-256-GCM / SHA-256), native `fs.watch`, OS dialogs, native OS `Notification`, drag-and-drop, keyboard shortcuts, and `tdjson` shared-library adapter. |

## Platform Limitations & Notes

- **TDLib Desktop Binaries:** `DesktopTdlibAdapter` loads platform-specific `libtdjson.so` (Linux), `tdjson.dll` (Windows), or `libtdjson.dylib` (macOS) from `resources/tdlib/` when bundled; until compiled per OS, files are encrypted locally with AES-256-GCM and SHA-256 deduplication in `userData/encrypted_vault`.
- **Liquid Glass on Desktop:** `@onlymoein/liquidglass-native` targets iOS 26+ UIKit and Android `BackdropView`/`GlassView`. On Desktop, TeleDrive preserves its creamy dark/light visual identity (`#111110`, `#252522`, `#F2E8D5`, `#D8C7A9`) using native Chromium `backdrop-filter` surfaces.

## Build Commands

```bash
cd desktop
npm install
npm run typecheck
npm run build
npm run package:linux   # AppImage + .deb
npm run package:win     # NSIS + portable
npm run package:mac     # .dmg
```
