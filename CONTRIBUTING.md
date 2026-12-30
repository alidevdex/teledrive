# Contributing to TeleDrive

Thank you for your interest in contributing to TeleDrive. This guide covers development workflow, commit standards, testing expectations, and pull request requirements.

## Project Scope & Architecture Rules

- **Android (Root Workspace)**: Expo ~58 + React Native 0.88 + custom Kotlin native modules (`modules/teledrive-tdlib`, `modules/teledrive-crypto`). Do not hand-edit generated `android/` or `ios/` folders (Expo Continuous Native Generation).
- **Desktop (`desktop/` Workspace)**: Standalone Electron 33 + React 19 + TypeScript 5.7 application. Keep desktop dependencies strictly inside `desktop/package.json` so Android builds are never affected.
- **Cryptographic Compatibility**: Never modify the AES-256-GCM wire layout (`ciphertext || authTag16`, 12-byte random IV), SHA-256 deduplication hashing, or `.tdbackup` v1 envelope format without a documented backward-compatible migration plan.

## Commit Message Convention

TeleDrive uses [Conventional Commits](https://www.conventionalcommits.org/):

```text
<type>(<optional scope>): <concise imperative summary>
```

Allowed types:

- `feat`: new user-facing capability
- `fix`: bug fix
- `perf`: performance improvement
- `refactor`: internal code restructuring without behavior change
- `docs`: documentation updates
- `test`: adding or updating automated tests
- `build`: build system, Gradle, native module, or packaging changes
- `ci`: GitHub Actions workflows or automation
- `chore`: routine maintenance or dependency updates
- `security`: security hardening or vulnerability fixes

Examples:

- `feat(auto-upload): add Android SAF folder permission persistence`
- `fix(transfers): prevent duplicate retry notifications on resume`
- `security(desktop): enable Electron sandbox and IPC input validation`
- `test(crypto): add JVM javax.crypto to Node AES-256-GCM interop suite`

## Local Verification Before Opening a Pull Request

### Mobile (Root Directory)

```bash
npm install
npx tsc --noEmit
npm run lint
npx jest --ci
```

### Desktop (`desktop/` Directory)

```bash
cd desktop
npm install
npm run typecheck
npm run build
npm test
```

## Pull Request Process

1. Fork the repository and create a focused feature or fix branch from `main`.
2. Keep pull requests scoped to one logical change.
3. Fill out every section of the [Pull Request Template](.github/pull_request_template.md).
4. Include screenshots for UI changes (English LTR and Arabic RTL where applicable).
5. Ensure all required CI checks (`CI`, `Dependency Review`, `CodeQL`, and `TeleDrive Desktop Build` when `desktop/` changes) pass before requesting review.
6. Never commit secrets, Telegram API hashes, signing keystores, or personal user data.

## Dependency Update Policy

- Dependabot opens weekly grouped PRs for minor/patch updates across root npm, `desktop/` npm, and GitHub Actions, and monthly PRs for Android Gradle dependencies.
- Major version updates are kept separate for explicit manual review.
- Risky or major dependency updates are never auto-merged; all updates must pass full CI before merging.
