import { getTeleDriveDatabase } from '@/database/TeleDriveDatabase';
import { BackupRecord, BackupRecordDestination, BackupVerificationStatus } from './types';

interface BackupRecordRow {
  id: string;
  name: string;
  created_at: number;
  size_bytes: number;
  destination: BackupRecordDestination;
  format_version: number;
  algorithm: 'AES-256-GCM';
  verification_status: BackupVerificationStatus;
  local_file_path: string | null;
  telegram_chat_id: string | null;
  telegram_message_id: number | null;
  telegram_file_id: string | null;
  file_sha256: string;
  verified_at: number | null;
}

function mapRow(row: BackupRecordRow): BackupRecord {
  return {
    id: row.id,
    name: row.name,
    createdAt: row.created_at,
    sizeBytes: row.size_bytes,
    destination: row.destination,
    formatVersion: row.format_version,
    algorithm: row.algorithm,
    verificationStatus: row.verification_status,
    localFilePath: row.local_file_path,
    telegramChatId: row.telegram_chat_id,
    telegramMessageId: row.telegram_message_id,
    telegramFileId: row.telegram_file_id,
    fileSha256: row.file_sha256,
    verifiedAt: row.verified_at,
  };
}

/**
 * Persistent SQLite repository for TeleDrive backup records (`backup_records`).
 * Stores only envelope metadata—never plaintext credentials or unauthenticated file trees.
 */
export const BackupRepository = {
  async listRecords(): Promise<BackupRecord[]> {
    const db = await getTeleDriveDatabase();
    if (!db) return [];
    const rows = await db.getAllAsync<BackupRecordRow>(
      'SELECT * FROM backup_records ORDER BY created_at DESC',
    );
    return rows.map(mapRow);
  },

  async getById(id: string): Promise<BackupRecord | null> {
    const db = await getTeleDriveDatabase();
    if (!db) return null;
    const row = await db.getFirstAsync<BackupRecordRow>(
      'SELECT * FROM backup_records WHERE id = ? LIMIT 1',
      [id],
    );
    return row ? mapRow(row) : null;
  },

  async saveRecord(record: BackupRecord): Promise<void> {
    const db = await getTeleDriveDatabase();
    if (!db) return;
    await db.runAsync(
      `INSERT OR REPLACE INTO backup_records (
        id, name, created_at, size_bytes, destination, format_version,
        algorithm, verification_status, local_file_path,
        telegram_chat_id, telegram_message_id, telegram_file_id,
        file_sha256, verified_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        record.id,
        record.name,
        record.createdAt,
        record.sizeBytes,
        record.destination,
        record.formatVersion,
        record.algorithm,
        record.verificationStatus,
        record.localFilePath,
        record.telegramChatId,
        record.telegramMessageId,
        record.telegramFileId,
        record.fileSha256,
        record.verifiedAt,
      ],
    );
  },

  async updateVerification(
    id: string,
    status: BackupVerificationStatus,
    verifiedAt: number | null,
  ): Promise<void> {
    const db = await getTeleDriveDatabase();
    if (!db) return;
    await db.runAsync(
      'UPDATE backup_records SET verification_status = ?, verified_at = ? WHERE id = ?',
      [status, verifiedAt, id],
    );
  },

  async deleteRecord(id: string): Promise<void> {
    const db = await getTeleDriveDatabase();
    if (!db) return;
    await db.runAsync('DELETE FROM backup_records WHERE id = ?', [id]);
  },

  async getLastVerifiedBackup(): Promise<BackupRecord | null> {
    const db = await getTeleDriveDatabase();
    if (!db) return null;
    const row = await db.getFirstAsync<BackupRecordRow>(
      `SELECT * FROM backup_records WHERE verification_status = 'verified' ORDER BY created_at DESC LIMIT 1`,
    );
    return row ? mapRow(row) : null;
  },
};
