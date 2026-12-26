import * as Network from 'expo-network';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { ApkArchitectureResolver } from './ApkArchitectureResolver';
import { ChecksumVerifier } from './ChecksumVerifier';
import {
  APP_GITHUB_REPO,
  GitHubReleaseService,
  REFERENCE_TELEDRIVE_REPO,
} from './GitHubReleaseService';
import { InstallationHandler } from './InstallationHandler';
import {
  isNetworkOnline,
  makeDownloadKey,
  UpdateDownloader,
} from './UpdateDownloader';
import { UpdateRepository } from './UpdateRepository';
import { VersionComparator } from './VersionComparator';
import {
  UpdateManagerState,
  UpdateSourceMode,
  UpdateStatus,
} from './types';

export type UpdateStateListener = (state: UpdateManagerState) => void;

export function hasCompatibleAvailableUpdate(
  state: UpdateManagerState,
): boolean {
  return Boolean(
    state.status !== 'checking' &&
      state.status !== 'incompatible' &&
      state.isUpdateAvailable &&
      state.latestRelease !== null &&
      state.selectedAsset !== null &&
      !state.incompatibilityReason,
  );
}

function createInitialState(): UpdateManagerState {
  return {
    status: 'idle',
    sourceMode: 'app',
    appRepo: APP_GITHUB_REPO,
    referenceRepo: REFERENCE_TELEDRIVE_REPO,
    activeRepo: APP_GITHUB_REPO,
    installedVersion: '1.0.0',
    installedBuildNumber: 1,
    deviceAbis: [],
    latestRelease: null,
    selectedAsset: null,
    previousReleases: [],
    isUpdateAvailable: false,
    isMandatory: false,
    isReferenceOnly: false,
    progress: 0,
    downloadedBytes: 0,
    totalBytes: 0,
    speedBytesPerSec: 0,
    localFileUri: null,
    checksumStatus: null,
    verifiedSha256: null,
    requiresInstallPermission: false,
    lastCheckedAt: null,
    errorMessage: null,
    incompatibilityReason: null,
    dismissedTag: null,
    dialogVisible: false,
  };
}

export class UpdateManagerController {
  private state: UpdateManagerState = createInitialState();
  private listeners = new Set<UpdateStateListener>();
  private checkInFlight: Promise<UpdateManagerState> | null = null;
  private initialized = false;

  getState(): UpdateManagerState {
    return this.state;
  }

  subscribe(listener: UpdateStateListener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private setState(patch: Partial<UpdateManagerState>) {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }

  private async transition(
    status: UpdateStatus,
    message: string,
    patch: Partial<UpdateManagerState> = {},
    level: 'info' | 'warn' | 'error' = 'info',
  ) {
    this.setState({ status, ...patch });
    await UpdateRepository.appendLog(level, status, message);
  }

  async initialize(): Promise<UpdateManagerState> {
    if (this.initialized) return this.state;
    this.initialized = true;

    const [
      installed,
      appRepo,
      sourceMode,
      lastCheckedAt,
      dismissedTag,
      pendingVersion,
      canInstall,
    ] = await Promise.all([
      InstallationHandler.getInstalledAppInfo(),
      UpdateRepository.getAppRepo(),
      UpdateRepository.getSourceMode(),
      UpdateRepository.getLastCheckedAt(),
      UpdateRepository.getDismissedTag(),
      UpdateRepository.getPendingInstallVersion(),
      InstallationHandler.canRequestPackageInstalls(),
    ]);

    const activeRepo =
      sourceMode === 'reference' ? REFERENCE_TELEDRIVE_REPO : appRepo;
    const cached = await UpdateRepository.getCachedReleases(activeRepo);

    this.setState({
      appRepo,
      sourceMode,
      activeRepo,
      isReferenceOnly: sourceMode === 'reference',
      installedVersion: installed.version,
      installedBuildNumber: installed.buildNumber,
      deviceAbis: installed.supportedAbis,
      previousReleases: cached.slice(1),
      lastCheckedAt,
      dismissedTag,
      requiresInstallPermission: Platform.OS === 'android' && !canInstall,
    });

    if (
      pendingVersion &&
      VersionComparator.compare(installed.version, pendingVersion) >= 0
    ) {
      await UpdateRepository.setPendingInstallVersion(null);
      await this.transition(
        'completed',
        `System confirmed installation of v${installed.version}.`,
        {
          isUpdateAvailable: false,
          progress: 1,
          dialogVisible: false,
        },
      );
    }

    return this.state;
  }

  async refreshSystemState(): Promise<void> {
    const [installed, canInstall, pendingVersion] = await Promise.all([
      InstallationHandler.getInstalledAppInfo(),
      InstallationHandler.canRequestPackageInstalls(),
      UpdateRepository.getPendingInstallVersion(),
    ]);

    const patch: Partial<UpdateManagerState> = {
      installedVersion: installed.version,
      installedBuildNumber: installed.buildNumber,
      deviceAbis: installed.supportedAbis,
      requiresInstallPermission: Platform.OS === 'android' && !canInstall,
    };

    if (
      pendingVersion &&
      VersionComparator.compare(installed.version, pendingVersion) >= 0
    ) {
      await UpdateRepository.setPendingInstallVersion(null);
      await this.transition(
        'completed',
        `Updated to v${installed.version}.`,
        {
          ...patch,
          isUpdateAvailable: false,
          progress: 1,
          dialogVisible: false,
        },
      );
      return;
    }

    this.setState(patch);
  }

  async setSourceMode(mode: UpdateSourceMode): Promise<void> {
    await this.initialize();
    await UpdateRepository.setSourceMode(mode);
    const activeRepo =
      mode === 'reference' ? REFERENCE_TELEDRIVE_REPO : this.state.appRepo;
    this.setState({
      sourceMode: mode,
      activeRepo,
      isReferenceOnly: mode === 'reference',
      latestRelease: null,
      selectedAsset: null,
      previousReleases: [],
      isUpdateAvailable: false,
      localFileUri: null,
      verifiedSha256: null,
      checksumStatus: null,
      progress: 0,
      downloadedBytes: 0,
      totalBytes: 0,
      speedBytesPerSec: 0,
      errorMessage: null,
      incompatibilityReason: null,
      dialogVisible: false,
      status: 'idle',
    });
    await this.checkForUpdates({ silent: false, openDialogIfAvailable: false });
  }

  async setAppRepo(repo: string): Promise<string> {
    await this.initialize();
    const saved = await UpdateRepository.setAppRepo(repo);
    const activeRepo =
      this.state.sourceMode === 'reference' ? REFERENCE_TELEDRIVE_REPO : saved;
    this.setState({ appRepo: saved, activeRepo });
    if (this.state.sourceMode === 'app') {
      await this.checkForUpdates({ silent: false, openDialogIfAvailable: false });
    }
    return saved;
  }

  async checkForUpdates(options?: {
    silent?: boolean;
    openDialogIfAvailable?: boolean;
    respectCooldown?: boolean;
  }): Promise<UpdateManagerState> {
    if (this.checkInFlight) return this.checkInFlight;

    const run = async (): Promise<UpdateManagerState> => {
      try {
        await this.initialize();
        if (
          options?.respectCooldown &&
          this.state.lastCheckedAt &&
          Date.now() - this.state.lastCheckedAt < 15 * 60 * 1000 &&
          this.state.status !== 'idle'
        ) {
          return this.state;
        }
        const repo =
          this.state.sourceMode === 'reference'
            ? REFERENCE_TELEDRIVE_REPO
            : this.state.appRepo;

        await this.transition('checking', `Checking ${repo} releases...`, {
          activeRepo: repo,
          isReferenceOnly: this.state.sourceMode === 'reference',
          errorMessage: null,
          incompatibilityReason: null,
        });

        const online = await isNetworkOnline();
        if (!online) {
          await this.transition(
            'network_error',
            'No internet connection while checking GitHub Releases.',
            { errorMessage: 'No internet connection.' },
            'warn',
          );
          return this.state;
        }

        const [installed, result] = await Promise.all([
          InstallationHandler.getInstalledAppInfo(),
          GitHubReleaseService.fetchReleases(repo),
        ]);

        const now = Date.now();
        await UpdateRepository.setLastCheckedAt(now);

        if (result.releases.length > 0) {
          await UpdateRepository.saveCachedReleases(repo, result.releases);
        }

        const latest = result.latest;
        if (!latest) {
          await this.transition(
            'no_update',
            result.repoNotFound
              ? `No published releases found on ${repo}.`
              : 'No updates available.',
            {
              installedVersion: installed.version,
              installedBuildNumber: installed.buildNumber,
              deviceAbis: installed.supportedAbis,
              latestRelease: null,
              selectedAsset: null,
              previousReleases: [],
              isUpdateAvailable: false,
              lastCheckedAt: now,
              progress: 0,
              downloadedBytes: 0,
              totalBytes: 0,
            },
          );
          return this.state;
        }

        const previousReleases = result.releases.filter(
          (r) => r.id !== latest.id && r.tagName !== latest.tagName,
        );

        const newer = VersionComparator.isNewer(latest.version, installed.version);
        if (!newer) {
          await this.transition('no_update', 'TeleDrive is up to date.', {
            installedVersion: installed.version,
            installedBuildNumber: installed.buildNumber,
            deviceAbis: installed.supportedAbis,
            latestRelease: latest,
            selectedAsset: null,
            previousReleases,
            isUpdateAvailable: false,
            lastCheckedAt: now,
            progress: 0,
            downloadedBytes: 0,
            totalBytes: 0,
          });
          return this.state;
        }

        const archResolution = ApkArchitectureResolver.resolveBestApk(
          latest.assets,
          installed.supportedAbis,
          installed.platform,
        );

        if (!archResolution.compatible || !archResolution.asset) {
          await this.transition(
            'incompatible',
            archResolution.reason ?? 'No compatible APK asset for this device.',
            {
              installedVersion: installed.version,
              installedBuildNumber: installed.buildNumber,
              deviceAbis: installed.supportedAbis,
              latestRelease: latest,
              selectedAsset: null,
              previousReleases,
              isUpdateAvailable: false,
              incompatibilityReason: archResolution.reason,
              lastCheckedAt: now,
              dialogVisible: options?.openDialogIfAvailable ?? false,
            },
            'warn',
          );
          return this.state;
        }

        const asset = archResolution.asset;
        const reusable = await UpdateDownloader.findReusableVerifiedArtifact({
          repo,
          release: latest,
          asset,
        });
        const canInstall = await InstallationHandler.canRequestPackageInstalls();
        const shouldOpenDialog =
          options?.openDialogIfAvailable ??
          (!options?.silent &&
            this.state.sourceMode === 'app' &&
            (latest.mandatory || this.state.dismissedTag !== latest.tagName));

        if (reusable) {
          await this.transition(
            'ready_to_install',
            `Verified ${asset.name} already cached and ready.`,
            {
              installedVersion: installed.version,
              installedBuildNumber: installed.buildNumber,
              deviceAbis: installed.supportedAbis,
              latestRelease: latest,
              selectedAsset: asset,
              previousReleases,
              isUpdateAvailable: true,
              isMandatory: latest.mandatory,
              progress: 1,
              downloadedBytes: asset.sizeBytes,
              totalBytes: asset.sizeBytes,
              speedBytesPerSec: 0,
              localFileUri: reusable.localUri,
              checksumStatus: reusable.sha256 ? 'verified' : 'unavailable',
              verifiedSha256: reusable.sha256,
              requiresInstallPermission: Platform.OS === 'android' && !canInstall,
              lastCheckedAt: now,
              dialogVisible: shouldOpenDialog,
            },
          );
          return this.state;
        }

        await this.transition(
          'update_available',
          `New release ${latest.tagName} (${asset.architecture}) found on ${repo}.`,
          {
            installedVersion: installed.version,
            installedBuildNumber: installed.buildNumber,
            deviceAbis: installed.supportedAbis,
            latestRelease: latest,
            selectedAsset: asset,
            previousReleases,
            isUpdateAvailable: true,
            isMandatory: latest.mandatory,
            progress: 0,
            downloadedBytes: 0,
            totalBytes: asset.sizeBytes,
            speedBytesPerSec: 0,
            localFileUri: null,
            checksumStatus: null,
            verifiedSha256: null,
            requiresInstallPermission: Platform.OS === 'android' && !canInstall,
            lastCheckedAt: now,
            dialogVisible: shouldOpenDialog,
          },
        );
        return this.state;
      } catch (error) {
        const msg =
          error instanceof Error ? error.message : 'Unable to check GitHub Releases.';
        const isNet =
          msg.toLowerCase().includes('network') ||
          msg.toLowerCase().includes('abort') ||
          msg.toLowerCase().includes('fetch');
        await this.transition(
          isNet ? 'network_error' : 'failed',
          msg,
          { errorMessage: msg },
          'error',
        );
        return this.state;
      } finally {
        this.checkInFlight = null;
      }
    };

    this.checkInFlight = run();
    return this.checkInFlight;
  }

  async startDownload(options?: { resume?: boolean }): Promise<void> {
    const release = this.state.latestRelease;
    const asset = this.state.selectedAsset;
    const repo = this.state.activeRepo;
    if (!release || !asset) {
      await this.checkForUpdates({ openDialogIfAvailable: true });
      return;
    }
    if (this.state.status === 'incompatible') return;
    if (UpdateDownloader.isDownloading()) return;

    const reusable = await UpdateDownloader.findReusableVerifiedArtifact({
      repo,
      release,
      asset,
    });
    if (reusable) {
      const canInstall = await InstallationHandler.canRequestPackageInstalls();
      await this.transition(
        'ready_to_install',
        `Reusing cached ${asset.name} without re-downloading.`,
        {
          progress: 1,
          downloadedBytes: asset.sizeBytes,
          totalBytes: asset.sizeBytes,
          speedBytesPerSec: 0,
          localFileUri: reusable.localUri,
          checksumStatus: reusable.sha256 ? 'verified' : 'unavailable',
          verifiedSha256: reusable.sha256,
          requiresInstallPermission: Platform.OS === 'android' && !canInstall,
          errorMessage: null,
        },
      );
      return;
    }

    await this.transition(
      'downloading',
      options?.resume ? `Resuming ${asset.name}...` : `Downloading ${asset.name}...`,
      {
        errorMessage: null,
        totalBytes: asset.sizeBytes,
        speedBytesPerSec: 0,
      },
    );

    try {
      const result = await UpdateDownloader.download(
        {
          repo,
          release,
          asset,
          useSavedResumeData: options?.resume,
        },
        (progressInfo) => {
          if (this.state.status === 'downloading') {
            this.setState({
              downloadedBytes: progressInfo.downloadedBytes,
              totalBytes: progressInfo.totalBytes,
              progress: progressInfo.fraction,
              speedBytesPerSec: progressInfo.speedBytesPerSec,
            });
          }
        },
      );

      if (result.outcome === 'cancelled') {
        await this.transition(
          'update_available',
          `Cancelled download for ${asset.name}.`,
          {
            progress: 0,
            downloadedBytes: 0,
            speedBytesPerSec: 0,
            localFileUri: null,
            verifiedSha256: null,
            checksumStatus: null,
          },
        );
        return;
      }

      if (result.outcome === 'paused') {
        await this.transition('paused', `Paused download for ${asset.name}.`, {
          speedBytesPerSec: 0,
        });
        return;
      }

      if (result.outcome === 'network_interrupted') {
        await this.transition(
          'network_error',
          'Download interrupted by network disconnection.',
          {
            speedBytesPerSec: 0,
            errorMessage: 'Network connection interrupted.',
          },
          'warn',
        );
        return;
      }

      if (Platform.OS === 'web') {
        await this.transition(
          'completed',
          `Opened download URL for ${asset.name}.`,
          { progress: 1, downloadedBytes: asset.sizeBytes, speedBytesPerSec: 0 },
        );
        return;
      }

      await this.transition('verifying', `Verifying ${asset.name}...`, {
        progress: 1,
        speedBytesPerSec: 0,
        localFileUri: result.localUri,
      });

      const check = await ChecksumVerifier.verifyFile({
        localUri: result.localUri,
        expectedSha256: asset.sha256,
        expectedSizeBytes: asset.sizeBytes,
      });

      if (
        check.status === 'mismatch' ||
        check.status === 'missing_file' ||
        check.status === 'size_mismatch'
      ) {
        const key = makeDownloadKey(repo, release, asset);
        await UpdateDownloader.cleanupArtifact(key, result.localUri);
        await this.transition(
          'failed',
          check.message,
          {
            localFileUri: null,
            checksumStatus: check.status,
            verifiedSha256: null,
            progress: 0,
            errorMessage: check.message,
          },
          'error',
        );
        return;
      }

      const key = makeDownloadKey(repo, release, asset);
      await UpdateRepository.saveDownloadRecord({
        key,
        version: release.version,
        localUri: result.localUri,
        sha256: check.actualSha256 ?? asset.sha256,
        fileSizeBytes: check.actualSizeBytes ?? asset.sizeBytes,
        verified: true,
        resumeData: null,
        updatedAt: Date.now(),
      });

      const canInstall = await InstallationHandler.canRequestPackageInstalls();
      await this.transition(
        'ready_to_install',
        check.message,
        {
          localFileUri: result.localUri,
          checksumStatus: check.status,
          verifiedSha256: check.actualSha256,
          requiresInstallPermission: Platform.OS === 'android' && !canInstall,
          progress: 1,
          errorMessage: null,
        },
      );
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : 'Update download failed.';
      const online = await isNetworkOnline();
      await this.transition(
        online ? 'failed' : 'network_error',
        msg,
        {
          speedBytesPerSec: 0,
          errorMessage: msg,
        },
        'error',
      );
    }
  }

  async pauseDownload(): Promise<void> {
    const release = this.state.latestRelease;
    const asset = this.state.selectedAsset;
    if (!release || !asset || this.state.status !== 'downloading') return;
    await UpdateDownloader.pause({
      repo: this.state.activeRepo,
      release,
      asset,
    });
    await this.transition('paused', `Paused download for ${asset.name}.`, {
      speedBytesPerSec: 0,
    });
  }

  async cancelDownload(): Promise<void> {
    const release = this.state.latestRelease;
    const asset = this.state.selectedAsset;
    if (!release || !asset) return;
    await UpdateDownloader.cancel({
      repo: this.state.activeRepo,
      release,
      asset,
    });
    await this.transition('update_available', `Cancelled download for ${asset.name}.`, {
      progress: 0,
      downloadedBytes: 0,
      speedBytesPerSec: 0,
      localFileUri: null,
      checksumStatus: null,
      verifiedSha256: null,
    });
  }

  async verifyCurrentArtifact(): Promise<void> {
    const release = this.state.latestRelease;
    const asset = this.state.selectedAsset;
    const localUri = this.state.localFileUri;
    if (!release || !asset || !localUri) return;

    await this.transition('verifying', `Verifying ${asset.name}...`);
    const check = await ChecksumVerifier.verifyFile({
      localUri,
      expectedSha256: asset.sha256,
      expectedSizeBytes: asset.sizeBytes,
    });
    if (
      check.status === 'mismatch' ||
      check.status === 'missing_file' ||
      check.status === 'size_mismatch'
    ) {
      const key = makeDownloadKey(this.state.activeRepo, release, asset);
      await UpdateDownloader.cleanupArtifact(key, localUri);
      await this.transition(
        'failed',
        check.message,
        {
          localFileUri: null,
          checksumStatus: check.status,
          verifiedSha256: null,
          progress: 0,
          errorMessage: check.message,
        },
        'error',
      );
      return;
    }

    const canInstall = await InstallationHandler.canRequestPackageInstalls();
    await this.transition('ready_to_install', check.message, {
      checksumStatus: check.status,
      verifiedSha256: check.actualSha256,
      requiresInstallPermission: Platform.OS === 'android' && !canInstall,
      errorMessage: null,
    });
  }

  async installUpdate(): Promise<void> {
    const release = this.state.latestRelease;
    const asset = this.state.selectedAsset;
    const localUri = this.state.localFileUri;
    if (!release || !asset || !localUri) {
      await this.transition(
        'failed',
        'No verified APK package ready to install.',
        { errorMessage: 'No verified APK package ready to install.' },
        'error',
      );
      return;
    }

    await this.verifyCurrentArtifact();
    if (this.state.status !== 'ready_to_install') return;

    await this.transition('installing', `Launching Android installer for ${release.tagName}...`);
    try {
      await UpdateRepository.setPendingInstallVersion(release.version);
      const outcome = await InstallationHandler.installPackage({
        localUri,
        isReferenceSource: this.state.isReferenceOnly,
        releaseHtmlUrl: release.htmlUrl,
        downloadUrl: asset.downloadUrl,
      });

      if (outcome === 'permission_required') {
        await UpdateRepository.setPendingInstallVersion(null);
        await this.transition(
          'ready_to_install',
          'Install permission required in Android settings.',
          { requiresInstallPermission: true },
          'warn',
        );
        await InstallationHandler.openInstallPermissionSettings();
        return;
      }

      if (outcome === 'opened_release_page') {
        await UpdateRepository.setPendingInstallVersion(null);
        await this.transition('completed', `Opened release page for ${release.tagName}.`);
      }
      // For 'installer_launched', stay in 'installing' until Android confirms new version via refreshSystemState()
    } catch (error) {
      await UpdateRepository.setPendingInstallVersion(null);
      const msg =
        error instanceof Error ? error.message : 'Unable to launch system installer.';
      await this.transition('failed', msg, { errorMessage: msg }, 'error');
    }
  }

  async openInstallPermissionSettings(): Promise<void> {
    await InstallationHandler.openInstallPermissionSettings();
  }

  async retry(): Promise<void> {
    if (!this.state.latestRelease || !this.state.selectedAsset) {
      await this.checkForUpdates({ openDialogIfAvailable: true });
      return;
    }
    if (this.state.localFileUri && this.state.checksumStatus === 'verified') {
      await this.installUpdate();
      return;
    }
    await this.startDownload({
      resume: this.state.status === 'paused' || this.state.status === 'network_error',
    });
  }

  async dismissLater(): Promise<void> {
    if (this.state.isMandatory) return;
    const tag = this.state.latestRelease?.tagName ?? null;
    if (tag) {
      await UpdateRepository.setDismissedTag(tag);
    }
    this.setState({ dismissedTag: tag, dialogVisible: false });
  }

  openDialog(): void {
    this.setState({ dialogVisible: true });
  }

  closeDialog(): void {
    if (this.state.isMandatory && this.state.isUpdateAvailable) return;
    this.setState({ dialogVisible: false });
  }

  async handleNetworkRestored(): Promise<void> {
    if (this.state.status !== 'network_error') return;
    if (this.state.latestRelease && this.state.selectedAsset) {
      await this.startDownload({ resume: true });
      return;
    }
    await this.checkForUpdates({ silent: true });
  }

  async getLogs(limit = 25) {
    return UpdateRepository.listLogs(limit);
  }
}

export const UpdateManager = new UpdateManagerController();

export function createUpdateManagerController(): UpdateManagerController {
  return new UpdateManagerController();
}

let monitorsAttached = false;

export function startUpdateManagerMonitors(): () => void {
  if (monitorsAttached) return () => {};
  monitorsAttached = true;

  let wasOnline = true;
  const netSub = Network.addNetworkStateListener((event) => {
    const online = event.isConnected !== false && event.isInternetReachable !== false;
    if (!wasOnline && online) {
      UpdateManager.handleNetworkRestored().catch(() => {});
    }
    wasOnline = online;
  });

  const appStateSub = AppState.addEventListener('change', (nextState) => {
    if (nextState === 'active') {
      UpdateManager.refreshSystemState().catch(() => {});
    }
  });

  return () => {
    monitorsAttached = false;
    netSub.remove();
    appStateSub.remove();
  };
}

export function useUpdateManager() {
  const [state, setState] = useState<UpdateManagerState>(() => UpdateManager.getState());

  useEffect(() => UpdateManager.subscribe(setState), []);

  return {
    state,
    checkForUpdates: (opts?: { silent?: boolean; openDialogIfAvailable?: boolean }) =>
      UpdateManager.checkForUpdates(opts),
    setSourceMode: (mode: UpdateSourceMode) => UpdateManager.setSourceMode(mode),
    setAppRepo: (repo: string) => UpdateManager.setAppRepo(repo),
    startDownload: () => UpdateManager.startDownload({ resume: false }),
    pauseDownload: () => UpdateManager.pauseDownload(),
    resumeDownload: () => UpdateManager.startDownload({ resume: true }),
    cancelDownload: () => UpdateManager.cancelDownload(),
    verifyUpdate: () => UpdateManager.verifyCurrentArtifact(),
    installUpdate: () => UpdateManager.installUpdate(),
    openInstallPermissionSettings: () => UpdateManager.openInstallPermissionSettings(),
    retry: () => UpdateManager.retry(),
    dismissLater: () => UpdateManager.dismissLater(),
    openDialog: () => UpdateManager.openDialog(),
    closeDialog: () => UpdateManager.closeDialog(),
    getLogs: (limit?: number) => UpdateManager.getLogs(limit),
  };
}
