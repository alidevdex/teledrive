# Release Process & Semantic Versioning

TeleDrive follows [Semantic Versioning](https://semver.org/) (`MAJOR.MINOR.PATCH`):

- **Stable releases**: `v1.0.0`, `v1.1.0`, `v1.1.1`
- **Pre-releases**: `v1.1.0-alpha.1`, `v1.1.0-beta.1`, `v1.1.0-rc.1` (automatically marked as pre-release on GitHub)

## Pre-Release Checklist

1. Update version consistently across `app.json`, `package.json`, and `desktop/package.json`.
2. Update `CHANGELOG.md` with verified changes (Highlights, Added, Improved, Fixed, Security, Known Issues).
3. Run all quality gates locally:
   - Root: `npx tsc --noEmit && npm run lint && npx jest --ci`
   - Desktop: `cd desktop && npm run typecheck && npm run build && npm test`
4. Commit and push to `main`, then push an annotated SemVer tag:

```bash
git tag -a vX.Y.Z -m "TeleDrive vX.Y.Z"
git push origin vX.Y.Z
```

## Automated Release Pipelines

- **Android APKs** (`.github/workflows/android-tdlib-build.yml`): Compiles/loads cached TDLib JNI libraries (`arm64-v8a`, `armeabi-v7a`, `x86_64`), builds signed Release APKs + `SHA256SUMS.txt`, and publishes them to the GitHub Release.
- **Release Validation & Desktop Artifacts** (`.github/workflows/release.yml`): Validates SemVer format and version consistency, runs mobile and desktop test suites, packages Linux/Windows/macOS desktop artifacts, generates `SHA256SUMS-desktop.txt`, and attaches them to the GitHub Release.

## Standard Release Notes Structure

Every GitHub Release must document:

1. **Highlights**
2. **Added / Improved / Fixed / Security**
3. **Platform Compatibility** (honest status for Android, Linux, Windows, macOS)
4. **Known Issues**
5. **Downloads & SHA-256 Checksums**
