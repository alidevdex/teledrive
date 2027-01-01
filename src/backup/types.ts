import type {
  RestorePreviewSummary as PackageRestorePreviewSummary,
  RestoreResultSummary as PackageRestoreResultSummary,
} from '@teledrive/backup-format/types';

export {
  BACKUP_ALGORITHM,
  BACKUP_FORMAT_VERSION,
  mapSettingDestinationToRecord,
} from '@teledrive/backup-format/types';
export type {
  BackupCreationProgress,
  BackupCreationStage,
  BackupManifest,
  BackupRecord,
  BackupRecordDestination,
  BackupVerificationStatus,
  DiscoveryResult,
  RestoreMode,
  RestoreProgressUpdate,
  RestoreStage,
} from '@teledrive/backup-format/types';

/**
 * The two restore summaries extend the shared package types with fields the
 * local RestoreEngine reports (unverified Telegram references, vault-key
 * presence/restoration, and a 'partial' outcome instead of a false success).
 * They live here rather than in @teledrive/backup-format only because that
 * package was not part of this change; fold them into the package types when
 * it is next touched.
 */
export interface RestorePreviewSummary extends PackageRestorePreviewSummary {
  /**
   * False when Telegram was unreachable during preview: reference counts
   * then mean "not checked", not "missing".
   */
  referencesVerified: boolean;
  /** Whether the backup carries the vault key needed to decrypt files. */
  hasVaultKey: boolean;
}

export type RestoreResultSummary = Omit<
  PackageRestoreResultSummary,
  'status'
> & {
  /**
   * 'completed' only when everything restorable was restored and verified.
   * Missing/unavailable/failed records, unverified Telegram references, or
   * a backup without a vault key yield 'partial' instead of a false success.
   */
  status: 'completed' | 'partial' | 'failed';
  referencesVerified: boolean;
  vaultKeyRestored: boolean;
};
