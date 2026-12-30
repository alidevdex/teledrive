# Platform Support Matrix

| Platform | Runtime / Stack | Implementation | CI / Packaging | Hardware / Live Verification |
| --- | --- | --- | --- | --- |
| **Android** | Expo ~58, React Native 0.88, Kotlin, TDLib `libtdjsonjava.so`, `@onlymoein/liquidglass-native` | Complete (auth, private channel, AES-256-GCM, backups, auto-upload, system notifications, updates) | Release APKs (`arm64-v8a`, `armeabi-v7a`, `x86_64`, universal) + `SHA256SUMS.txt` | Unit tested (9 suites, 49 tests); physical/cloud device verification required per release |
| **Linux** | Electron 33, React 19, TypeScript 5.7, Vite 6 | Local encrypted vault, folder watcher, OS notifications, drag-and-drop; live TDLib binary pending | `AppImage` + `deb` workflow configured | Electron startup verified under Xvfb; JVM ↔ Node crypto interop verified (5/5 tests) |
| **Windows** | Electron 33, React 19, TypeScript 5.7, Vite 6 | Same desktop codebase; live TDLib binary pending | `nsis` + `portable` verified on `windows-latest` CI | Not yet verified on physical Windows machine |
| **macOS** | Electron 33, React 19, TypeScript 5.7, Vite 6 | Same desktop codebase; live TDLib binary pending | `dmg` workflow configured (unsigned) | Not yet verified on physical macOS machine |
| **iOS** | Expo config only | Not implemented (Android-only native modules) | Not configured | Not supported |
