import {
  BackupRecordDestination,
  BackupVerificationStatus,
  RestoreStage,
} from '@/backup/types';
import { AppStrings } from '@/core/i18n';
import { BackupDestinationMode, BackupFrequency } from '@/domain/models';

export function formatBackupDestination(
  destination: BackupRecordDestination | BackupDestinationMode,
  t: AppStrings,
): string {
  switch (destination) {
    case 'telegram':
      return t.backup.destTelegram;
    case 'local':
      return t.backup.destLocal;
    case 'both':
    case 'telegram_and_local':
      return t.backup.destBoth;
  }
}

export function formatVerificationStatus(
  status: BackupVerificationStatus,
  t: AppStrings,
): string {
  switch (status) {
    case 'verified':
      return t.backup.verifiedLabel;
    case 'corrupted':
      return t.backup.corruptedLabel;
    case 'failed':
      return t.backup.failedLabel;
    default:
      return t.backup.unverifiedLabel;
  }
}

export function formatBackupFrequency(
  freq: BackupFrequency,
  t: AppStrings,
): string {
  switch (freq) {
    case 'daily':
      return t.backup.freqDaily;
    case 'monthly':
      return t.backup.freqMonthly;
    default:
      return t.backup.freqWeekly;
  }
}

export function formatRestoreStage(stage: RestoreStage, t: AppStrings): string {
  switch (stage) {
    case 'downloading_backup':
      return t.backup.stageDownloading;
    case 'authenticating_backup':
      return t.backup.stageAuthenticating;
    case 'decrypting_metadata':
      return t.backup.stageDecrypting;
    case 'validating_manifest':
      return t.backup.stageValidating;
    case 'checking_telegram_references':
      return t.backup.stageCheckingRefs;
    case 'rebuilding_library':
      return t.backup.stageRebuilding;
    case 'verifying_restoration':
      return t.backup.stageVerifying;
    case 'completed':
      return t.backup.stageCompleted;
    case 'failed':
      return t.backup.stageFailed;
  }
}
