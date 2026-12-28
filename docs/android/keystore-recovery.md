# Keystore backup and recovery

The release keystore is the app's signing identity. Losing it means future
updates cannot be installed over existing installs with the same identity.

## Backup rules

- Keep at least two offline copies (for example an encrypted USB drive and
  a password-manager attachment), separate from the passwords.
- Never store the only copy in the repository, CI, or a single cloud drive.
- Record the certificate SHA-256 fingerprint from
  `docs/android/release-signing.md` with the backup so a restored copy can
  be verified before use.

## Verify a restored copy

```bash
keytool -list -v -keystore teledrive-release.p12 -alias teledrive-release
```

Compare the SHA-256 fingerprint with the documented value. If it differs,
it is not the production key — do not sign releases with it.

## If the key is lost or leaked

- Lost: generate a new key, accept that users must reinstall, and announce
  the new fingerprint in the release notes and on the website.
- Leaked: treat every APK signed after the leak as untrusted, rotate to a
  new key immediately, and announce the new fingerprint the same way.
