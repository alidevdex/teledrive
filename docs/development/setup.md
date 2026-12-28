# Mobile & Desktop Setup Guide

## Prerequisites

- **Node.js**: 22.x and `npm`
- **Android Native Builds**: JDK 17 (Temurin), Android SDK 36, Build Tools 36.0.0, NDK `27.1.12297006`, plus `cmake`, `ninja-build`, `gperf`, `php-cli`, `perl`, and OpenSSL `1.1.1w` if compiling TDLib from source.
- **Telegram Credentials**: `EXPO_PUBLIC_TELEGRAM_API_ID` and `EXPO_PUBLIC_TELEGRAM_API_HASH` from [my.telegram.org](https://my.telegram.org).

## Mobile Setup (Android)

```bash
npm install
npx tsc --noEmit
npm run lint
npx jest --ci
```

To generate the native Android project (Continuous Native Generation):

```bash
npx expo prebuild --platform android --no-install
```

> Do not edit generated `android/` or `ios/` directories directly; configure native settings in `app.json` and `modules/`.

## Desktop Setup (Windows, Linux, macOS)

```bash
cd desktop
npm install
npm run typecheck
npm run build
npm test
```

Start the Vite renderer dev server:

```bash
npm run dev
```

Package installers for your target OS:

```bash
npm run package:linux   # AppImage + deb
npm run package:win     # NSIS + portable
npm run package:mac     # DMG
```
