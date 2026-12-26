import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Linking from 'expo-linking';
import { getContentUriAsync } from 'expo-file-system/legacy';
import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

import { InstalledAppInfo } from './types';

interface NativeTeleDriveUpdater {
  getInstalledBuildInfo(): Promise<{
    packageName: string;
    versionName: string;
    versionCode: number;
    sdkInt: number;
    supportedAbis: string[];
  }>;
  canRequestPackageInstalls(): Promise<boolean>;
  openInstallPermissionSettings(): Promise<boolean>;
  verifyApkSignature(filePath: string): Promise<{ compatible: boolean; reason?: string | null }>;
  launchApkInstaller(fileOrContentUri: string): Promise<boolean>;
}

const nativeUpdater =
  requireOptionalNativeModule<NativeTeleDriveUpdater>('TeleDriveUpdater');

export function computeVersionCodeFromSemver(version: string): number {
  const clean = version.trim().replace(/^v/i, '').split('-')[0] ?? '1.0.0';
  const [majRaw, minRaw, patRaw] = clean.split('.');
  const maj = Math.max(0, Number.parseInt(majRaw ?? '1', 10) || 0);
  const min = Math.max(0, Number.parseInt(minRaw ?? '0', 10) || 0);
  const pat = Math.max(0, Number.parseInt(patRaw ?? '0', 10) || 0);
  const computed = maj * 10000 + min * 100 + pat;
  return computed > 0 ? computed : 1;
}

/**
 * Handles build inspection, Android install-packages permission checks,
 * FileProvider content URI handoff, and strict safety against cross-app APK installs.
 */
export const InstallationHandler = {
  isNativeInstallerAvailable(): boolean {
    return Platform.OS === 'android' && nativeUpdater !== null;
  },

  async getInstalledAppInfo(): Promise<InstalledAppInfo> {
    const platform: InstalledAppInfo['platform'] =
      Platform.OS === 'android'
        ? 'android'
        : Platform.OS === 'ios'
          ? 'ios'
          : 'web';

    if (Platform.OS === 'android' && nativeUpdater) {
      try {
        const info = await nativeUpdater.getInstalledBuildInfo();
        return {
          packageName: info.packageName,
          version: info.versionName || '1.0.0',
          buildNumber: Number(info.versionCode) || 1,
          platform: 'android',
          supportedAbis:
            Array.isArray(info.supportedAbis) && info.supportedAbis.length > 0
              ? info.supportedAbis
              : Device.supportedCpuArchitectures ?? [],
          apiLevel: info.sdkInt ?? Device.platformApiLevel ?? null,
        };
      } catch {
        // Fallback below
      }
    }

    const expoVersion = Constants.expoConfig?.version ?? '1.0.0';
    const rawCode = Constants.expoConfig?.android?.versionCode;
    return {
      packageName: Constants.expoConfig?.android?.package ?? 'com.teledrive.app',
      version: expoVersion,
      buildNumber:
        typeof rawCode === 'number' && rawCode > 0
          ? rawCode
          : computeVersionCodeFromSemver(expoVersion),
      platform,
      supportedAbis: Device.supportedCpuArchitectures ?? [],
      apiLevel: Device.platformApiLevel ?? null,
    };
  },

  async canRequestPackageInstalls(): Promise<boolean> {
    if (Platform.OS !== 'android') return true;
    if (!nativeUpdater) return false;
    try {
      return await nativeUpdater.canRequestPackageInstalls();
    } catch {
      return false;
    }
  },

  async openInstallPermissionSettings(): Promise<boolean> {
    if (Platform.OS !== 'android' || !nativeUpdater) return false;
    return nativeUpdater.openInstallPermissionSettings();
  },

  async installPackage(params: {
    localUri: string;
    isReferenceSource: boolean;
    releaseHtmlUrl?: string;
    downloadUrl?: string;
  }): Promise<'installer_launched' | 'opened_release_page' | 'permission_required'> {
    // Safety guard: never hand an external reference repo's APK to the system installer for our app.
    if (params.isReferenceSource) {
      throw new Error(
        'Reference source is for testing and inspection only; installing a third-party APK over this app is blocked.',
      );
    }

    if (Platform.OS === 'web') {
      const target = params.downloadUrl || params.releaseHtmlUrl;
      if (target) {
        await Linking.openURL(target);
        return 'opened_release_page';
      }
      throw new Error('No release download link available.');
    }

    if (Platform.OS !== 'android') {
      if (params.releaseHtmlUrl) {
        await Linking.openURL(params.releaseHtmlUrl);
        return 'opened_release_page';
      }
      throw new Error('Direct APK installation is supported on Android only.');
    }

    if (!nativeUpdater) {
      throw new Error(
        'Native Android installer module (TeleDriveUpdater) is not included in this build.',
      );
    }

    const permitted = await this.canRequestPackageInstalls();
    if (!permitted) {
      return 'permission_required';
    }

    if (typeof nativeUpdater.verifyApkSignature === 'function') {
      const sigResult = await nativeUpdater.verifyApkSignature(params.localUri);
      if (!sigResult.compatible) {
        throw new Error(
          sigResult.reason ??
            'Update signing certificate does not match the installed application.',
        );
      }
    }

    let installUri = params.localUri;
    try {
      installUri = await getContentUriAsync(params.localUri);
    } catch {
      installUri = params.localUri;
    }

    await nativeUpdater.launchApkInstaller(installUri);
    return 'installer_launched';
  },
};
