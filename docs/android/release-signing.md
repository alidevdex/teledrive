# Android release signing

TeleDrive release APKs must be signed with the dedicated release key
(alias `teledrive-release`). Never commit the keystore or its passwords.

## Certificate fingerprints (public)

- SHA-256: `34:E3:54:81:0C:20:95:82:3B:85:31:60:4D:26:52:31:36:90:73:12:B6:01:69:A6:AE:A4:B6:82:40:3B:B7:E5`
- SHA-1: `C6:1A:29:CD:BA:51:2E:16:0D:B5:5C:52:09:C1:CB:DB:59:AD:E0:23`

Verify any APK with:

```bash
apksigner verify --print-certs TeleDrive-<version>-arm64-v8a-release.apk
```

The signer certificate SHA-256 must match the value above.

## Required GitHub Actions secrets (owner sets these)

- `ANDROID_KEYSTORE_BASE64` — base64 of the PKCS12 keystore file
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS` — `teledrive-release`
- `ANDROID_KEY_PASSWORD`

Set them in GitHub: repository Settings -> Secrets and variables -> Actions.
Never paste them into issues, PRs, or chat.

## CI signing step (to wire into the Android workflow)

Decode the keystore to a temporary file outside the workspace, pass its
path/passwords to Gradle through environment variables, build, then verify
with `apksigner verify --print-certs` and publish `SHA256SUMS.txt` with the
release. Fail the job if any secret is missing; never publish an unsigned
or debug-signed release.
