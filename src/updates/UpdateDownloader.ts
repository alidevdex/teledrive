import { Directory, File, Paths } from 'expo-file-system';
import {
  createDownloadResumable,
  DownloadResumable,
} from 'expo-file-system/legacy';
import * as Linking from 'expo-linking';
import * as Network from 'expo-network';
import { Platform } from 'react-native';

import { ChecksumVerifier } from './ChecksumVerifier';
import { UpdateRepository } from './UpdateRepository';
import { GitHubRelease, ReleaseAsset } from './types';

export interface DownloadProgressInfo {
  downloadedBytes: number;
  totalBytes: number;
  fraction: number;
  speedBytesPerSec: number;
}

export interface DownloadOutcome {
  localUri: string;
  outcome: 'completed' | 'paused' | 'cancelled' | 'network_interrupted';
}

let activeTask: DownloadResumable | null = null;
let activeDownloadKey: string | null = null;
let controlAction: 'pause' | 'cancel' | null = null;

export function makeDownloadKey(repo: string, release: GitHubRelease, asset: ReleaseAsset): string {
  return `${repo}:${release.tagName}:${asset.name}`;
}

function resolveTargetFileUri(asset: ReleaseAsset): string {
  const dir = new Directory(Paths.cache, 'teledrive-updates');
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  const safeName = asset.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  return new File(dir, safeName).uri;
}

export async function isNetworkOnline(): Promise<boolean> {
  try {
    const net = await Network.getNetworkStateAsync();
    if (net.isConnected === false) return false;
    if (net.isInternetReachable === false) return false;
    return true;
  } catch {
    return typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
  }
}

/**
 * Resumable APK downloader with live byte progress, smoothed transfer speed,
 * pause/resume, cancel cleanup, duplicate-download prevention, and network recovery.
 */
export const UpdateDownloader = {
  isDownloading(): boolean {
    return activeTask !== null;
  },

  async findReusableVerifiedArtifact(params: {
    repo: string;
    release: GitHubRelease;
    asset: ReleaseAsset;
  }): Promise<{ localUri: string; sha256: string | null } | null> {
    if (Platform.OS === 'web') return null;
    const key = makeDownloadKey(params.repo, params.release, params.asset);
    const record = await UpdateRepository.getDownloadRecord(key);
    const candidateUri = record?.localUri ?? resolveTargetFileUri(params.asset);

    const check = await ChecksumVerifier.verifyFile({
      localUri: candidateUri,
      expectedSha256: params.asset.sha256,
      expectedSizeBytes: params.asset.sizeBytes,
    });

    if (check.status !== 'verified' && !(check.status === 'unavailable' && check.actualSizeBytes === params.asset.sizeBytes)) {
      return null;
    }

    await UpdateRepository.saveDownloadRecord({
      key,
      version: params.release.version,
      localUri: candidateUri,
      sha256: check.actualSha256 ?? params.asset.sha256,
      fileSizeBytes: check.actualSizeBytes ?? params.asset.sizeBytes,
      verified: true,
      resumeData: null,
      updatedAt: Date.now(),
    });

    return {
      localUri: candidateUri,
      sha256: check.actualSha256 ?? params.asset.sha256,
    };
  },

  async download(
    params: {
      repo: string;
      release: GitHubRelease;
      asset: ReleaseAsset;
      useSavedResumeData?: boolean;
    },
    onProgress: (info: DownloadProgressInfo) => void,
  ): Promise<DownloadOutcome> {
    const key = makeDownloadKey(params.repo, params.release, params.asset);
    if (activeTask && activeDownloadKey === key) {
      throw new Error('Download already in progress.');
    }

    const online = await isNetworkOnline();
    if (!online) {
      const err = new Error('No internet connection.');
      err.name = 'NetworkError';
      throw err;
    }

    if (Platform.OS === 'web') {
      await Linking.openURL(params.asset.downloadUrl);
      onProgress({
        downloadedBytes: params.asset.sizeBytes,
        totalBytes: params.asset.sizeBytes,
        fraction: 1,
        speedBytesPerSec: 0,
      });
      return { localUri: params.asset.downloadUrl, outcome: 'completed' };
    }

    const targetUri = resolveTargetFileUri(params.asset);
    const existing = await UpdateRepository.getDownloadRecord(key);
    const resumeData = params.useSavedResumeData
      ? existing?.resumeData ?? undefined
      : undefined;

    controlAction = null;
    activeDownloadKey = key;

    let lastTimestamp = Date.now();
    let lastBytes = 0;
    let smoothedSpeed = 0;

    const task = createDownloadResumable(
      params.asset.downloadUrl,
      targetUri,
      {},
      (data) => {
        const now = Date.now();
        const elapsedMs = Math.max(1, now - lastTimestamp);
        const deltaBytes = Math.max(0, data.totalBytesWritten - lastBytes);
        if (elapsedMs >= 180 || deltaBytes > 0) {
          const instantSpeed = (deltaBytes * 1000) / elapsedMs;
          smoothedSpeed =
            smoothedSpeed > 0
              ? smoothedSpeed * 0.65 + instantSpeed * 0.35
              : instantSpeed;
          lastTimestamp = now;
          lastBytes = data.totalBytesWritten;
        }
        const total =
          data.totalBytesExpectedToWrite > 0
            ? data.totalBytesExpectedToWrite
            : params.asset.sizeBytes;
        const fraction =
          total > 0 ? Math.min(1, Math.max(0, data.totalBytesWritten / total)) : 0;

        onProgress({
          downloadedBytes: data.totalBytesWritten,
          totalBytes: total,
          fraction,
          speedBytesPerSec: Math.round(smoothedSpeed),
        });
      },
      resumeData,
    );

    activeTask = task;

    try {
      const result = resumeData
        ? await task.resumeAsync()
        : await task.downloadAsync();

      if (controlAction === 'cancel') {
        await this.cleanupArtifact(key, targetUri);
        return { localUri: targetUri, outcome: 'cancelled' };
      }

      if (controlAction === 'pause') {
        return { localUri: targetUri, outcome: 'paused' };
      }

      if (!result || !result.uri) {
        const onlineAfter = await isNetworkOnline();
        if (!onlineAfter) {
          return { localUri: targetUri, outcome: 'network_interrupted' };
        }
        throw new Error('Download did not complete.');
      }

      if (result.status >= 400) {
        throw new Error(`Download failed with HTTP ${result.status}.`);
      }

      await UpdateRepository.saveDownloadRecord({
        key,
        version: params.release.version,
        localUri: result.uri,
        sha256: params.asset.sha256,
        fileSizeBytes: params.asset.sizeBytes,
        verified: false,
        resumeData: null,
        updatedAt: Date.now(),
      });

      return { localUri: result.uri, outcome: 'completed' };
    } catch (error) {
      if (controlAction === 'cancel') {
        await this.cleanupArtifact(key, targetUri);
        return { localUri: targetUri, outcome: 'cancelled' };
      }
      if (controlAction === 'pause') {
        return { localUri: targetUri, outcome: 'paused' };
      }
      const onlineAfter = await isNetworkOnline();
      if (!onlineAfter) {
        try {
          const savable = task.savable();
          await UpdateRepository.saveDownloadRecord({
            key,
            version: params.release.version,
            localUri: targetUri,
            sha256: params.asset.sha256,
            fileSizeBytes: params.asset.sizeBytes,
            verified: false,
            resumeData: savable?.resumeData ?? null,
            updatedAt: Date.now(),
          });
        } catch {
          // Ignore savable error
        }
        return { localUri: targetUri, outcome: 'network_interrupted' };
      }
      throw error;
    } finally {
      if (activeTask === task) {
        activeTask = null;
        activeDownloadKey = null;
      }
    }
  },

  async pause(params: {
    repo: string;
    release: GitHubRelease;
    asset: ReleaseAsset;
  }): Promise<void> {
    if (!activeTask) return;
    controlAction = 'pause';
    const key = makeDownloadKey(params.repo, params.release, params.asset);
    try {
      const state = await activeTask.pauseAsync();
      await UpdateRepository.saveDownloadRecord({
        key,
        version: params.release.version,
        localUri: state.fileUri,
        sha256: params.asset.sha256,
        fileSizeBytes: params.asset.sizeBytes,
        verified: false,
        resumeData: state.resumeData ?? null,
        updatedAt: Date.now(),
      });
    } finally {
      activeTask = null;
      activeDownloadKey = null;
    }
  },

  async cancel(params: {
    repo: string;
    release: GitHubRelease;
    asset: ReleaseAsset;
  }): Promise<void> {
    const key = makeDownloadKey(params.repo, params.release, params.asset);
    const targetUri = resolveTargetFileUri(params.asset);
    if (activeTask) {
      controlAction = 'cancel';
      try {
        await activeTask.cancelAsync();
      } catch {
        // Ignore cancel failure if task already finished
      } finally {
        activeTask = null;
        activeDownloadKey = null;
      }
    }
    await this.cleanupArtifact(key, targetUri);
  },

  async cleanupArtifact(key: string, localUri: string | null): Promise<void> {
    if (localUri && Platform.OS !== 'web') {
      try {
        const file = new File(localUri);
        if (file.exists) file.delete();
      } catch {
        // Ignore delete failure
      }
    }
    await UpdateRepository.deleteDownloadRecord(key);
  },
};
