## Summary

<!-- Concise summary of what this pull request changes. -->

## Reason for Change

<!-- Explain why this change is needed and link any related issues (e.g. Fixes #123). -->

## Implementation Details

<!-- Key architectural decisions, modified modules, and any native/IPC changes. -->

## Affected Platforms

- [ ] Android (Expo / React Native / Kotlin)
- [ ] Desktop (Linux)
- [ ] Desktop (Windows)
- [ ] Desktop (macOS)
- [ ] CI / Repository Infrastructure / Docs

## Screenshots (if UI changed)

<!-- Attach before/after screenshots for UI changes (English LTR and Arabic RTL where applicable). -->

## Tests Performed

<!-- List exact commands run and observed results. Do not claim untested hardware checks. -->

- [ ] Mobile: `npx tsc --noEmit`, `npm run lint`, `npx jest --ci`
- [ ] Desktop: `cd desktop && npm run typecheck && npm run build && npm test`
- [ ] Verified on physical device / target OS (describe below if checked)

## Breaking Changes

- [ ] None
- [ ] Yes (describe migration path below, especially for SQLite, encryption wire format, or `.tdbackup` schema)

## Security Implications

- [ ] No secrets, API keys, Telegram credentials, or private keys added
- [ ] Encryption format (`AES-256-GCM`, 12-byte IV, 128-bit tag) and SHA-256 deduplication preserved
- [ ] Electron `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, and IPC input validation preserved (if desktop touched)
- [ ] Temporary files cleaned up on error paths

## Checklist

- [ ] Commits follow Conventional Commits (`feat:`, `fix:`, `docs:`, `ci:`, `security:`, etc.)
- [ ] Mobile and Desktop dependencies remain strictly isolated
- [ ] Relevant documentation updated (`README.md`, `CHANGELOG.md`, or `docs/`)
