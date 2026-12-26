export { ApkArchitectureResolver } from './ApkArchitectureResolver';
export type { ArchitectureResolutionResult } from './ApkArchitectureResolver';
export { ChecksumVerifier, isValidSha256 } from './ChecksumVerifier';
export {
  APP_GITHUB_REPO,
  GitHubReleaseService,
  isValidGitHubRepoSlug,
  normalizeGitHubRelease,
  REFERENCE_TELEDRIVE_REPO,
} from './GitHubReleaseService';
export type { GitHubFetchResult } from './GitHubReleaseService';
export { InstallationHandler } from './InstallationHandler';
export {
  createUpdateManagerController,
  hasCompatibleAvailableUpdate,
  startUpdateManagerMonitors,
  UpdateManager,
  UpdateManagerController,
  useUpdateManager,
} from './UpdateManager';
export type { UpdateStateListener } from './UpdateManager';
export {
  isNetworkOnline,
  makeDownloadKey,
  UpdateDownloader,
} from './UpdateDownloader';
export type { DownloadOutcome, DownloadProgressInfo } from './UpdateDownloader';
export { UpdateRepository } from './UpdateRepository';
export type { StoredDownloadRecord } from './UpdateRepository';
export { VersionComparator } from './VersionComparator';
export type {
  ApkArchitecture,
  ChecksumResult,
  GitHubRelease,
  InstalledAppInfo,
  ReleaseAsset,
  ResolvedReleaseUpdate,
  UpdateLogEntry,
  UpdateManagerState,
  UpdateSourceMode,
  UpdateStatus,
} from './types';
