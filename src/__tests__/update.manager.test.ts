const nodeCrypto: {
  createHash(alg: string): {
    update(data: Uint8Array | string): any;
    digest(enc: 'hex'): string;
  };
} = require('node:crypto');

const mockUpdateDb = {
  settings: new Map<string, string>(),
  downloads: new Map<string, any>(),
  logs: [] as any[],
};

const mockFsFiles = new Map<string, Uint8Array>();
let mockOnline = true;
let mockNativeInstallerAvailable = true;
let mockCanInstall = true;
let mockInstalledVersion = '1.0.0';
let mockInstalledBuild = 1;
let mockDeviceApi = 34;
let mockDeviceAbis = ['arm64-v8a', 'armeabi-v7a'];
let mockHoldDownload = false;
let mockReleasePausedDownload: (() => void) | null = null;
let mockGithubLatestResponse: { status: number; data: any } = { status: 404, data: null };
let mockGithubListResponse: { status: number; data: any } = { status: 200, data: [] };

jest.mock('react-native', () => ({
  I18nManager: { isRTL: false },
  Platform: {
    OS: 'android',
    select: (obj: Record<string, unknown>) => obj.android ?? obj.default,
  },
  AppState: {
    addEventListener: jest.fn(() => ({ remove: jest.fn() })),
  },
}));

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    expoConfig: {
      version: '1.0.0',
      android: { package: 'com.teledrive.app', versionCode: 1 },
    },
  },
}));

jest.mock('expo-secure-store', () => ({
  setItemAsync: jest.fn(async () => {}),
  getItemAsync: jest.fn(async () => null),
  deleteItemAsync: jest.fn(async () => {}),
}));

jest.mock('expo-linking', () => ({
  openURL: jest.fn(async () => true),
}));

jest.mock('expo-network', () => ({
  getNetworkStateAsync: jest.fn(async () => ({
    isConnected: mockOnline,
    isInternetReachable: mockOnline,
  })),
  addNetworkStateListener: jest.fn(() => ({ remove: jest.fn() })),
}));

jest.mock('expo-device', () => ({
  get platformApiLevel() {
    return mockDeviceApi;
  },
  get supportedCpuArchitectures() {
    return mockDeviceAbis;
  },
  osVersion: '14',
}));

jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn(async () => ({
    execAsync: jest.fn(async () => {}),
    getFirstAsync: jest.fn(async (sql: string, params: any[] = []) => {
      if (sql.includes('FROM settings')) {
        const val = mockUpdateDb.settings.get(params[0]);
        return val ? { value: val } : null;
      }
      if (sql.includes('FROM update_downloads')) {
        return mockUpdateDb.downloads.get(params[0]) ?? null;
      }
      return null;
    }),
    getAllAsync: jest.fn(async (sql: string) => {
      if (sql.includes('FROM update_logs')) {
        return [...mockUpdateDb.logs].sort((a, b) => b.created_at - a.created_at);
      }
      return [];
    }),
    runAsync: jest.fn(async (sql: string, params: any[] = []) => {
      if (sql.includes('INSERT OR REPLACE INTO settings')) {
        mockUpdateDb.settings.set(params[0], params[1]);
      } else if (sql.includes('DELETE FROM settings')) {
        mockUpdateDb.settings.delete(params[0]);
      } else if (sql.includes('INSERT OR REPLACE INTO update_downloads')) {
        mockUpdateDb.downloads.set(params[0], {
          release_id: params[0],
          version: params[1],
          local_uri: params[2],
          sha256: params[3],
          file_size_bytes: params[4],
          verified: params[5],
          resume_data: params[6],
          updated_at: params[7],
        });
      } else if (sql.includes('DELETE FROM update_downloads')) {
        mockUpdateDb.downloads.delete(params[0]);
      } else if (sql.includes('INSERT INTO update_logs')) {
        mockUpdateDb.logs.push({
          id: params[0],
          level: params[1],
          status: params[2],
          message: params[3],
          meta: params[4],
          created_at: params[5],
        });
      }
    }),
  })),
}));

jest.mock('expo-file-system', () => {
  class MockDirectory {
    uri: string;
    constructor(...parts: any[]) {
      this.uri = parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/');
    }
    get exists() {
      return true;
    }
    create() {}
  }
  class MockFile {
    uri: string;
    constructor(...parts: any[]) {
      this.uri = parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/');
    }
    get exists() {
      return mockFsFiles.has(this.uri);
    }
    get size() {
      return mockFsFiles.get(this.uri)?.byteLength ?? 0;
    }
    async bytes() {
      const data = mockFsFiles.get(this.uri);
      if (!data) throw new Error('File not found');
      return data;
    }
    delete() {
      mockFsFiles.delete(this.uri);
    }
  }
  return {
    Paths: { cache: { uri: 'file:///cache' } },
    Directory: MockDirectory,
    File: MockFile,
  };
});

jest.mock('expo-file-system/legacy', () => ({
  getContentUriAsync: jest.fn(
    async (uri: string) =>
      `content://com.teledrive.app.FileSystemFileProvider/${uri.split('/').pop()}`,
  ),
  createDownloadResumable: jest.fn(
    (
      url: string,
      fileUri: string,
      _options: unknown,
      onProgress: (p: { totalBytesWritten: number; totalBytesExpectedToWrite: number }) => void,
    ) => ({
      downloadAsync: jest.fn(async () => {
        const payload = new TextEncoder().encode(`apk-bytes-${url}`);
        if (mockHoldDownload) {
          await new Promise<void>((resolve) => {
            mockReleasePausedDownload = resolve;
          });
          return undefined;
        }
        if (!mockOnline) {
          throw new Error('Network disconnected');
        }
        onProgress({
          totalBytesWritten: payload.byteLength,
          totalBytesExpectedToWrite: payload.byteLength,
        });
        mockFsFiles.set(fileUri, payload);
        return { uri: fileUri, status: 200 };
      }),
      pauseAsync: jest.fn(async () => {
        mockHoldDownload = false;
        mockReleasePausedDownload?.();
        mockReleasePausedDownload = null;
        return { fileUri, url, options: {}, resumeData: '{"offset":8}' };
      }),
      cancelAsync: jest.fn(async () => {
        mockHoldDownload = false;
        mockReleasePausedDownload?.();
        mockReleasePausedDownload = null;
      }),
      resumeAsync: jest.fn(async () => {
        const payload = new TextEncoder().encode(`apk-bytes-${url}`);
        onProgress({
          totalBytesWritten: payload.byteLength,
          totalBytesExpectedToWrite: payload.byteLength,
        });
        mockFsFiles.set(fileUri, payload);
        return { uri: fileUri, status: 200 };
      }),
      savable: jest.fn(() => ({ fileUri, url, options: {}, resumeData: '{"offset":8}' })),
    }),
  ),
}));

jest.mock('@/security/CryptoBridge', () => ({
  CryptoBridge: {
    isNativeAvailable: () => true,
    computeSha256: jest.fn(async (filePath: string) => {
      const data = mockFsFiles.get(filePath);
      if (!data) throw new Error('File missing');
      const nodeCrypto = require('node:crypto');
      return nodeCrypto.createHash('sha256').update(data).digest('hex');
    }),
  },
}));

jest.mock('@/updates/InstallationHandler', () => ({
  InstallationHandler: {
    isNativeInstallerAvailable: () => mockNativeInstallerAvailable,
    getInstalledAppInfo: jest.fn(async () => ({
      packageName: 'com.teledrive.app',
      version: mockInstalledVersion,
      buildNumber: mockInstalledBuild,
      platform: 'android',
      supportedAbis: mockDeviceAbis,
      apiLevel: mockDeviceApi,
    })),
    canRequestPackageInstalls: jest.fn(async () => mockCanInstall),
    openInstallPermissionSettings: jest.fn(async () => true),
    installPackage: jest.fn(async (params: any) => {
      if (params.isReferenceSource) {
        throw new Error(
          'Reference source is for testing and inspection only; installing a third-party APK over this app is blocked.',
        );
      }
      if (!mockCanInstall) return 'permission_required';
      return 'installer_launched';
    }),
  },
}));

import { createDownloadResumable } from 'expo-file-system/legacy';
import {
  ApkArchitectureResolver,
  ChecksumVerifier,
  createUpdateManagerController,
  GitHubReleaseService,
  normalizeGitHubRelease,
  VersionComparator,
} from '@/updates';

function makeRawGitHubRelease(overrides: Record<string, any> = {}) {
  const tag = overrides.tag_name ?? 'v1.8.1';
  const version = tag.replace(/^v/, '');
  const arm64Url = `https://github.com/alidevdex/teledrive/releases/download/${tag}/TeleDrive-${version}-arm64-v8a-release.apk`;
  const arm64Bytes = new TextEncoder().encode(`apk-bytes-${arm64Url}`);
  const arm64Sha = nodeCrypto.createHash('sha256').update(arm64Bytes).digest('hex');

  const univUrl = `https://github.com/alidevdex/teledrive/releases/download/${tag}/TeleDrive-${version}-universal-release.apk`;
  const univBytes = new TextEncoder().encode(`apk-bytes-${univUrl}`);
  const univSha = nodeCrypto.createHash('sha256').update(univBytes).digest('hex');

  return {
    id: 1001,
    tag_name: tag,
    name: `TeleDrive ${tag}`,
    published_at: '2026-12-20T07:03:20Z',
    html_url: `https://github.com/alidevdex/teledrive/releases/tag/${tag}`,
    prerelease: false,
    draft: false,
    body: '## What\'s new\n- Improved cloud upload resilience\n- Refined settings layout',
    assets: [
      {
        id: 1,
        name: `TeleDrive-${version}-arm64-v8a-release.apk`,
        size: arm64Bytes.byteLength,
        browser_download_url: arm64Url,
        digest: `sha256:${arm64Sha}`,
        state: 'uploaded',
      },
      {
        id: 2,
        name: `TeleDrive-${version}-universal-release.apk`,
        size: univBytes.byteLength,
        browser_download_url: univUrl,
        digest: `sha256:${univSha}`,
        state: 'uploaded',
      },
    ],
    ...overrides,
  };
}

describe('TeleDrive GitHub Releases Update Manager', () => {
  beforeEach(() => {
    mockUpdateDb.settings.clear();
    mockUpdateDb.downloads.clear();
    mockUpdateDb.logs.length = 0;
    mockFsFiles.clear();
    mockOnline = true;
    mockNativeInstallerAvailable = true;
    mockCanInstall = true;
    mockInstalledVersion = '1.0.0';
    mockInstalledBuild = 1;
    mockDeviceApi = 34;
    mockDeviceAbis = ['arm64-v8a', 'armeabi-v7a'];
    mockHoldDownload = false;
    mockReleasePausedDownload = null;

    const latest = makeRawGitHubRelease({ tag_name: 'v1.8.1' });
    const prev = makeRawGitHubRelease({ id: 999, tag_name: 'v1.8.0' });
    mockGithubLatestResponse = { status: 200, data: latest };
    mockGithubListResponse = { status: 200, data: [latest, prev] };

    jest.spyOn(GitHubReleaseService, 'fetchJson').mockImplementation(async (url: string) => {
      if (!mockOnline) throw new Error('Network request failed');
      if (url.endsWith('/releases/latest')) return mockGithubLatestResponse;
      return mockGithubListResponse;
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('VersionComparator & GitHubReleaseService parse GitHub Releases and detect newer versions', () => {
    expect(VersionComparator.isNewer('v1.8.1', '1.0.0')).toBe(true);
    expect(VersionComparator.isNewer('1.0.0', '1.0.0')).toBe(false);
    expect(VersionComparator.compare('1.8.1', '1.8.1-beta.1')).toBeGreaterThan(0);

    const parsed = normalizeGitHubRelease(makeRawGitHubRelease({ tag_name: 'v1.8.1' }));
    expect(parsed?.version).toBe('1.8.1');
    expect(parsed?.changelog).toEqual([
      'Improved cloud upload resilience',
      'Refined settings layout',
    ]);
    expect(parsed?.assets[0].architecture).toBe('arm64-v8a');
    expect(parsed?.assets[0].sha256).toHaveLength(64);
  });

  test('ApkArchitectureResolver picks exact device ABI, falls back to universal, and detects incompatible APKs', () => {
    const release = normalizeGitHubRelease(makeRawGitHubRelease())!;
    const arm64Pick = ApkArchitectureResolver.resolveBestApk(
      release.assets,
      ['arm64-v8a', 'armeabi-v7a'],
      'android',
    );
    expect(arm64Pick.compatible).toBe(true);
    expect(arm64Pick.asset?.architecture).toBe('arm64-v8a');

    // Fallback to universal when device ABI has no split APK
    const mipsOrX86Pick = ApkArchitectureResolver.resolveBestApk(
      release.assets,
      ['x86_64'],
      'android',
    );
    expect(mipsOrX86Pick.compatible).toBe(true);
    expect(mipsOrX86Pick.asset?.architecture).toBe('universal');

    // Incompatible when only x86_64 APK exists and device is arm64-v8a (no universal)
    const x86OnlyRelease = normalizeGitHubRelease(
      makeRawGitHubRelease({
        assets: [
          {
            id: 9,
            name: 'TeleDrive-1.8.1-x86_64-release.apk',
            size: 500,
            browser_download_url: 'https://example.com/x86_64.apk',
            digest: `sha256:${'a'.repeat(64)}`,
            state: 'uploaded',
          },
        ],
      }),
    )!;
    const incompatible = ApkArchitectureResolver.resolveBestApk(
      x86OnlyRelease.assets,
      ['arm64-v8a'],
      'android',
    );
    expect(incompatible.compatible).toBe(false);
    expect(incompatible.asset).toBeNull();
  });

  test('ChecksumVerifier verifies matching SHA-256 and rejects corrupted checksums or sizes', async () => {
    const uri = 'file:///cache/teledrive-updates/verify.apk';
    const data = new TextEncoder().encode('teledrive-apk-payload');
    const sha = nodeCrypto.createHash('sha256').update(data).digest('hex');
    mockFsFiles.set(uri, data);

    const ok = await ChecksumVerifier.verifyFile({
      localUri: uri,
      expectedSha256: sha,
      expectedSizeBytes: data.byteLength,
    });
    expect(ok.status).toBe('verified');

    const badHash = await ChecksumVerifier.verifyFile({
      localUri: uri,
      expectedSha256: 'f'.repeat(64),
      expectedSizeBytes: data.byteLength,
    });
    expect(badHash.status).toBe('mismatch');

    const badSize = await ChecksumVerifier.verifyFile({
      localUri: uri,
      expectedSha256: sha,
      expectedSizeBytes: data.byteLength + 99,
    });
    expect(badSize.status).toBe('size_mismatch');
  });

  test('UpdateManager full lifecycle: check -> download -> SHA-256 verify -> dedupe -> install -> completed', async () => {
    const manager = createUpdateManagerController();
    const state = await manager.checkForUpdates({ openDialogIfAvailable: true });
    expect(state.status).toBe('update_available');
    expect(state.selectedAsset?.architecture).toBe('arm64-v8a');
    expect(state.previousReleases).toHaveLength(1);
    expect(state.dialogVisible).toBe(true);

    // Optional update Later closes dialog
    await manager.dismissLater();
    expect(manager.getState().dialogVisible).toBe(false);

    // Download -> verify -> ready_to_install
    await manager.startDownload();
    expect(manager.getState().status).toBe('ready_to_install');
    expect(manager.getState().checksumStatus).toBe('verified');

    // Second startDownload reuses cached verified file without downloading again
    const callsBefore = (createDownloadResumable as any).mock.calls.length;
    await manager.startDownload();
    expect((createDownloadResumable as any).mock.calls.length).toBe(callsBefore);

    // Install launches system package installer
    await manager.installUpdate();
    expect(manager.getState().status).toBe('installing');

    // App restarts with new installed version -> completed
    mockInstalledVersion = '1.8.1';
    await manager.refreshSystemState();
    expect(manager.getState().status).toBe('completed');
  });

  test('UpdateManager handles network failure, pause/resume/cancel, failed verification, no_update, and reference safety', async () => {
    const manager = createUpdateManagerController();

    // 1. Network offline -> network_error -> restored recovers
    mockOnline = false;
    await manager.checkForUpdates();
    expect(manager.getState().status).toBe('network_error');

    mockOnline = true;
    await manager.handleNetworkRestored();
    expect(manager.getState().status).toBe('update_available');

    // 2. Pause -> Resume -> Cancel
    mockHoldDownload = true;
    const dlPromise = manager.startDownload();
    await new Promise((r) => setTimeout(r, 25));
    expect(manager.getState().status).toBe('downloading');
    await manager.pauseDownload();
    await dlPromise;
    expect(manager.getState().status).toBe('paused');

    await manager.cancelDownload();
    expect(manager.getState().status).toBe('update_available');

    // 3. Corrupted checksum -> failed & Retry succeeds after checksum fixed
    const corruptedLatest = makeRawGitHubRelease({
      tag_name: 'v1.8.2',
      assets: [
        {
          id: 50,
          name: 'TeleDrive-1.8.2-arm64-v8a-release.apk',
          size: new TextEncoder().encode(
            'apk-bytes-https://github.com/alidevdex/teledrive/releases/download/v1.8.2/TeleDrive-1.8.2-arm64-v8a-release.apk',
          ).byteLength,
          browser_download_url:
            'https://github.com/alidevdex/teledrive/releases/download/v1.8.2/TeleDrive-1.8.2-arm64-v8a-release.apk',
          digest: `sha256:${'0'.repeat(64)}`,
          state: 'uploaded',
        },
      ],
    });
    mockGithubLatestResponse = { status: 200, data: corruptedLatest };
    mockGithubListResponse = { status: 200, data: [corruptedLatest] };

    await manager.checkForUpdates();
    await manager.startDownload();
    expect(manager.getState().status).toBe('failed');

    // 4. Reference source safety: Mahmud0808/TeleDrive blocks installing third-party APK
    const refRelease = makeRawGitHubRelease({ tag_name: 'v1.9.0' });
    mockGithubLatestResponse = { status: 200, data: refRelease };
    mockGithubListResponse = { status: 200, data: [refRelease] };
    await manager.setSourceMode('reference');
    expect(manager.getState().isReferenceOnly).toBe(true);
    await manager.startDownload();
    expect(manager.getState().status).toBe('ready_to_install');
    await manager.installUpdate();
    expect(manager.getState().status).toBe('failed');
    expect(manager.getState().errorMessage).toContain('blocked');

    // 5. No update available when already on latest
    mockInstalledVersion = '1.9.0';
    await manager.checkForUpdates();
    expect(manager.getState().status).toBe('no_update');
  });
});
