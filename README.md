<div align="center">

<img src="assets/images/icon.png" alt="TeleDrive icon" width="180" height="180" />

# TeleDrive

**Encrypted Personal Cloud Storage on Telegram.**

[![GitHub release](https://img.shields.io/github/v/release/alidevdex/teledrive?style=for-the-badge&color=F2E8D5&labelColor=111110)](https://github.com/alidevdex/teledrive/releases)
[![GitHub downloads](https://img.shields.io/github/downloads/alidevdex/teledrive/total?style=for-the-badge&color=D8C7A9&labelColor=111110)](https://github.com/alidevdex/teledrive/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-F2E8D5.svg?style=for-the-badge&labelColor=111110)](LICENSE)

[Features](#features) · [Screenshots](#screenshots) · [Download](#download) · [Build](#build-from-source) · [Disclaimer](#disclaimer) · [License](#license)

</div>

> [!IMPORTANT]
> TeleDrive is an independent open-source client built on the official Telegram Database Library (TDLib). It is not affiliated with, endorsed by, or sponsored by Telegram Messenger Inc.

---

<p id="screenshots" align="center">
  <img src="Banner.png" alt="TeleDrive App Screenshots" width="100%" />
</p>

## Features

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>Client-Side AES-256-GCM Encryption</h3>
      <p>Every file is encrypted locally on Android using AES-256-GCM backed by Android Keystore keys and unique 12-byte nonces before any upload begins. Keys never leave the device.</p>
    </td>
    <td width="50%" valign="top">
      <h3>Official TDLib & Private Storage Channel</h3>
      <p>Uses official Android TDLib native bindings (<code>libtdjsonjava.so</code> + <code>org.drinkless.tdlib</code>) and automatically manages a dedicated private Telegram channel for your files.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>SHA-256 Duplicate Detection</h3>
      <p>Streams SHA-256 hashes prior to upload so identical files are detected early and storage stays clean without re-encrypting duplicates.</p>
    </td>
    <td width="50%" valign="top">
      <h3>Encrypted Backup & Restore (<code>.tdbackup</code>)</h3>
      <p>Creates password-protected and recovery-key-backed encrypted vault backups using PBKDF2-HMAC-SHA256 + AES-256-GCM, stored locally or in your Telegram channel.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>Unified Transfer & Notification Manager</h3>
      <p>Configure Wi-Fi-only rules, automatic retries with backoff, background continuation, and unified Android system notifications for uploads and downloads from one screen.</p>
    </td>
    <td width="50%" valign="top">
      <h3>Proxy Support & Signed APK Updater</h3>
      <p>Configure MTProto, SOCKS5, or HTTP proxies right from authentication or Settings, and verify in-app GitHub release updates against installed APK signing certificates.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>Liquid Glass Floating Navigation</h3>
      <p>Drive-inspired browsing across Home, Files, Recent, and Profile with a floating translucent bottom bar and expandable upload action menu.</p>
    </td>
    <td width="50%" valign="top">
      <h3>Arabic RTL & English LTR + Light / Dark</h3>
      <p>Complete bilingual English and Arabic interface with proper RTL mirroring and Dark, Light, or System theme switching.</p>
    </td>
  </tr>
</table>

---

## Download

Prebuilt Android APKs (compiled with official TDLib native binaries for `arm64-v8a`, `armeabi-v7a`, `x86_64`, and universal builds) are published via GitHub Actions on the [Releases](https://github.com/alidevdex/teledrive/releases) page.

---

## Build from Source

TeleDrive is built with **Expo (React Native + TypeScript)** and custom native **Android Kotlin** modules for AES-256-GCM encryption (`modules/teledrive-crypto`) and official TDLib bindings (`modules/teledrive-tdlib`).

```bash
# 1. Install JavaScript dependencies
npm install

# 2. Run test suite, TypeScript, and ESLint verification
npx jest --ci
npx tsc --noEmit
npx eslint . --quiet

# 3. Prebuild Android native project & build Release APK
npx expo prebuild --platform android
cd android && ./gradlew assembleRelease
```

The automated workflow in [`.github/workflows/android-tdlib-build.yml`](.github/workflows/android-tdlib-build.yml) compiles OpenSSL 1.1.1w and official TDLib `libtdjsonjava.so` (`TD_ANDROID_JSON_JAVA=ON`) for `arm64-v8a`, `armeabi-v7a`, and `x86_64`, then bundles verified Android APKs with `SHA256SUMS.txt`.

---

## Disclaimer

This software interacts with the Telegram MTProto API using your own Telegram account and optional API credentials. You are responsible for complying with Telegram's Terms of Service and safeguarding your backup password and recovery key.

## License

Licensed under the [MIT License](LICENSE).
