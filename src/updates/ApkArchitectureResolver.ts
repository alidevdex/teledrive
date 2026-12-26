import { ApkArchitecture, ReleaseAsset } from './types';

export interface ArchitectureResolutionResult {
  asset: ReleaseAsset | null;
  compatible: boolean;
  reason: string | null;
}

const KNOWN_ABIS: Array<{ token: string; arch: ApkArchitecture }> = [
  { token: 'arm64-v8a', arch: 'arm64-v8a' },
  { token: 'armeabi-v7a', arch: 'armeabi-v7a' },
  { token: 'x86_64', arch: 'x86_64' },
  { token: 'x86', arch: 'x86' },
  { token: 'universal', arch: 'universal' },
];

/**
 * Resolves APK CPU architectures from GitHub Release asset filenames and picks
 * the best matching APK for the current Android device (exact ABI first, then universal).
 */
export const ApkArchitectureResolver = {
  detectArchitecture(assetName: string): ApkArchitecture {
    const lower = assetName.toLowerCase();
    for (const entry of KNOWN_ABIS) {
      if (entry.arch === 'x86') {
        if (/(^|[-_.])x86([-_.]|$)/i.test(lower) && !lower.includes('x86_64')) {
          return 'x86';
        }
      } else if (lower.includes(entry.token)) {
        return entry.arch;
      }
    }
    return 'universal';
  },

  resolveBestApk(
    assets: ReleaseAsset[],
    deviceAbis: string[],
    platform: 'android' | 'ios' | 'web' = 'android',
  ): ArchitectureResolutionResult {
    const apkAssets = assets.filter(
      (a) =>
        a.name.toLowerCase().endsWith('.apk') &&
        (!a.state || a.state === 'uploaded') &&
        Boolean(a.downloadUrl),
    );

    if (apkAssets.length === 0) {
      return {
        asset: null,
        compatible: false,
        reason: 'No APK installer asset is attached to this release.',
      };
    }

    if (platform === 'ios') {
      return {
        asset: null,
        compatible: false,
        reason: 'APK updates apply to Android devices only.',
      };
    }

    const normalizedDeviceAbis = deviceAbis.map((a) => a.trim().toLowerCase()).filter(Boolean);

    // 1. Exact ABI match in device preference order (e.g. arm64-v8a before armeabi-v7a)
    for (const abi of normalizedDeviceAbis) {
      const exact = apkAssets.find((a) => a.architecture.toLowerCase() === abi);
      if (exact) {
        return { asset: exact, compatible: true, reason: null };
      }
    }

    // 2. Universal APK fallback (works on all Android ABIs)
    const universal = apkAssets.find((a) => a.architecture === 'universal');
    if (universal) {
      return { asset: universal, compatible: true, reason: null };
    }

    // 3. No matching ABI and no universal APK -> incompatible device architecture
    const availableAbis = Array.from(new Set(apkAssets.map((a) => a.architecture)));
    return {
      asset: null,
      compatible: false,
      reason: `Device architecture (${normalizedDeviceAbis.join(', ') || 'unknown'}) is incompatible with available APKs (${availableAbis.join(', ')}).`,
    };
  },
};
