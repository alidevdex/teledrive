<div align="center">

<img src="assets/images/icon.png" alt="TeleDrive" width="160" height="160" />

# TeleDrive

Encrypted Telegram Cloud Storage for Android

[![GitHub release](https://img.shields.io/github/v/release/alidevdex/teledrive?style=for-the-badge&color=F2E8D5&labelColor=111110)](https://github.com/alidevdex/teledrive/releases)
[![GitHub downloads](https://img.shields.io/github/downloads/alidevdex/teledrive/total?style=for-the-badge&color=D8C7A9&labelColor=111110)](https://github.com/alidevdex/teledrive/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-F2E8D5.svg?style=for-the-badge&labelColor=111110)](LICENSE)

[Features](#features) · [Screenshots](#screenshots) · [Download](#download) · [Build](#build) · [License](#license)

</div>

> [!IMPORTANT]
> Independent client built on the official Telegram Database Library (TDLib). Not affiliated with Telegram Messenger Inc.

---

<p id="screenshots" align="center">
  <img src="Banner.png" alt="TeleDrive screenshots" width="100%" />
</p>

## Features

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>File Encryption</h3>
      <p>AES-256-GCM encryption via Android Keystore with 12-byte nonces prior to upload, paired with streaming SHA-256 hashing.</p>
    </td>
    <td width="50%" valign="top">
      <h3>TDLib Storage Backend</h3>
      <p>Uses official Android TDLib JSON/JNI bindings (<code>libtdjsonjava.so</code>) and manages a private Telegram channel for file storage.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>Encrypted Backup &amp; Restore</h3>
      <p>Password-protected and recovery-key-backed <code>.tdbackup</code> archives encrypted with PBKDF2-HMAC-SHA256 and AES-256-GCM.</p>
    </td>
    <td width="50%" valign="top">
      <h3>Transfers &amp; Network</h3>
      <p>Wi-Fi-only rules, retry policies, foreground transfer notifications, and MTProto / SOCKS5 / HTTP proxy configuration.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>File Browser</h3>
      <p>Home, Files, Recent, and Profile views with folder navigation, list/grid toggle, sorting, search, and document/folder upload actions.</p>
    </td>
    <td width="50%" valign="top">
      <h3>Localization &amp; Themes</h3>
      <p>English (LTR) and Arabic (RTL) support, Light/Dark/System appearance options, and certificate-verified GitHub APK updates.</p>
    </td>
  </tr>
</table>

---

## Download

Android APK builds (`arm64-v8a`, `armeabi-v7a`, `x86_64`, and universal) are published on the [Releases](https://github.com/alidevdex/teledrive/releases) page.

## Build

```bash
npm install
npx jest --ci
npx tsc --noEmit
npx expo prebuild --platform android
cd android && ./gradlew assembleRelease
```

The GitHub Actions workflow in [`.github/workflows/android-tdlib-build.yml`](.github/workflows/android-tdlib-build.yml) compiles OpenSSL 1.1.1w and official TDLib (`TD_ANDROID_JSON_JAVA=ON`) for Android ABIs before building signed release APKs and `SHA256SUMS.txt`.

## License

[MIT](LICENSE)
