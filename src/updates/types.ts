export type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'no_update'
  | 'update_available'
  | 'downloading'
  | 'paused'
  | 'verifying'
  | 'ready_to_install'
  | 'installing'
  | 'completed'
  | 'failed'
  | 'network_error'
  | 'incompatible';

export type ApkArchitecture =
  | 'arm64-v8a'
  | 'armeabi-v7a'
  | 'x86_64'
  | 'x86'
  | 'universal';

export interface ReleaseAsset {
  id: number;
  name: string;
  sizeBytes: number;
  downloadUrl: string;
  sha256: string | null;
  architecture: ApkArchitecture;
  state: string;
}

export interface GitHubRelease {
  id: number;
  tagName: string;
  version: string;
  name: string;
  publishedAt: string;
  htmlUrl: string;
  body: string;
  summary: string;
  changelog: string[];
  prerelease: boolean;
  draft: boolean;
  mandatory: boolean;
  assets: ReleaseAsset[];
}

export interface ResolvedReleaseUpdate {
  release: GitHubRelease;
  selectedAsset: ReleaseAsset | null;
  deviceAbis: string[];
  compatible: boolean;
  incompatibilityReason: string | null;
}

export interface InstalledAppInfo {
  packageName: string;
  version: string;
  buildNumber: number;
  platform: 'android' | 'ios' | 'web';
  supportedAbis: string[];
  apiLevel: number | null;
}

export type UpdateSourceMode = 'app' | 'reference';

export interface ChecksumResult {
  status: 'verified' | 'mismatch' | 'unavailable' | 'missing_file' | 'size_mismatch';
  expectedSha256: string | null;
  actualSha256: string | null;
  actualSizeBytes: number | null;
  message: string;
}

export interface UpdateLogEntry {
  id: string;
  level: 'info' | 'warn' | 'error';
  status: UpdateStatus;
  message: string;
  createdAt: number;
}

export interface UpdateManagerState {
  status: UpdateStatus;
  sourceMode: UpdateSourceMode;
  appRepo: string;
  referenceRepo: string;
  activeRepo: string;
  installedVersion: string;
  installedBuildNumber: number;
  deviceAbis: string[];
  latestRelease: GitHubRelease | null;
  selectedAsset: ReleaseAsset | null;
  previousReleases: GitHubRelease[];
  isUpdateAvailable: boolean;
  isMandatory: boolean;
  isReferenceOnly: boolean;
  progress: number;
  downloadedBytes: number;
  totalBytes: number;
  speedBytesPerSec: number;
  localFileUri: string | null;
  checksumStatus: ChecksumResult['status'] | null;
  verifiedSha256: string | null;
  requiresInstallPermission: boolean;
  lastCheckedAt: number | null;
  errorMessage: string | null;
  incompatibilityReason: string | null;
  dismissedTag: string | null;
  dialogVisible: boolean;
}
