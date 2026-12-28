import * as SQLite from 'expo-sqlite';
import { Platform } from 'react-native';

import { logger } from '@/core/logger';

let dbInstance: SQLite.SQLiteDatabase | null = null;

export const TELEDRIVE_SCHEMA_SQL = `
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS folders (
    id TEXT PRIMARY KEY NOT NULL,
    parent_id TEXT NULL,
    name TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    modified_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS files (
    id TEXT PRIMARY KEY NOT NULL,
    folder_id TEXT NULL,
    name TEXT NOT NULL,
    extension TEXT NOT NULL,
    category TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    sha256 TEXT NOT NULL,
    telegram_chat_id TEXT NULL,
    telegram_message_id INTEGER NULL,
    telegram_file_id TEXT NULL,
    iv_base64 TEXT NULL,
    is_encrypted INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL,
    modified_at INTEGER NOT NULL,
    last_opened_at INTEGER NULL
  );

  CREATE INDEX IF NOT EXISTS idx_files_sha256 ON files(sha256);
  CREATE INDEX IF NOT EXISTS idx_files_folder ON files(folder_id);
  CREATE INDEX IF NOT EXISTS idx_files_last_opened ON files(last_opened_at);

  CREATE TABLE IF NOT EXISTS transfer_tasks (
    id TEXT PRIMARY KEY NOT NULL,
    kind TEXT NOT NULL,
    file_id TEXT NULL,
    local_uri TEXT NULL,
    file_name TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    sha256 TEXT NULL,
    status TEXT NOT NULL,
    progress REAL NOT NULL DEFAULT 0,
    error_message TEXT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS update_releases (
    id TEXT PRIMARY KEY NOT NULL,
    version TEXT NOT NULL,
    build_number INTEGER NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    changelog TEXT NOT NULL,
    release_date TEXT NOT NULL,
    download_url TEXT NOT NULL,
    file_size_bytes INTEGER NOT NULL,
    sha256 TEXT NOT NULL,
    mandatory INTEGER NOT NULL DEFAULT 0,
    min_supported_version TEXT NOT NULL,
    min_android_api_level INTEGER NOT NULL DEFAULT 24,
    supported_abis TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL,
    platform TEXT NOT NULL DEFAULT 'android',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS update_downloads (
    release_id TEXT PRIMARY KEY NOT NULL,
    version TEXT NOT NULL,
    local_uri TEXT NOT NULL,
    sha256 TEXT NOT NULL,
    file_size_bytes INTEGER NOT NULL,
    verified INTEGER NOT NULL DEFAULT 0,
    resume_data TEXT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS update_logs (
    id TEXT PRIMARY KEY NOT NULL,
    level TEXT NOT NULL,
    status TEXT NOT NULL,
    message TEXT NOT NULL,
    meta TEXT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS backup_records (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    size_bytes INTEGER NOT NULL,
    destination TEXT NOT NULL,
    format_version INTEGER NOT NULL DEFAULT 1,
    algorithm TEXT NOT NULL DEFAULT 'AES-256-GCM',
    verification_status TEXT NOT NULL,
    local_file_path TEXT NULL,
    telegram_chat_id TEXT NULL,
    telegram_message_id INTEGER NULL,
    telegram_file_id TEXT NULL,
    file_sha256 TEXT NOT NULL,
    verified_at INTEGER NULL
  );

  CREATE INDEX IF NOT EXISTS idx_backup_records_created ON backup_records(created_at DESC);

  CREATE TABLE IF NOT EXISTS auto_upload_folders (
    uri TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'idle',
    synced_count INTEGER NOT NULL DEFAULT 0,
    last_sync_at INTEGER NULL,
    last_error TEXT NULL,
    added_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS auto_upload_files (
    file_uri TEXT PRIMARY KEY NOT NULL,
    folder_uri TEXT NOT NULL,
    file_name TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    last_modified INTEGER NOT NULL,
    sha256 TEXT NULL,
    status TEXT NOT NULL,
    uploaded_file_id TEXT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_auto_upload_files_folder ON auto_upload_files(folder_uri);
`;

async function ensureSchemaMigrations(db: SQLite.SQLiteDatabase): Promise<void> {
  try {
    await db.execAsync('ALTER TABLE files ADD COLUMN iv_base64 TEXT NULL;');
  } catch {
    // Column already exists on fresh or already-migrated databases
  }
}

export async function getTeleDriveDatabase(): Promise<SQLite.SQLiteDatabase | null> {
  if (Platform.OS === 'web') {
    // expo-sqlite on web requires COOP/COEP headers for OPFS; fall back cleanly if unavailable
    try {
      if (!dbInstance) {
        dbInstance = await SQLite.openDatabaseAsync('teledrive.db');
        await dbInstance.execAsync(TELEDRIVE_SCHEMA_SQL);
        await ensureSchemaMigrations(dbInstance);
      }
      return dbInstance;
    } catch (error) {
      logger.warn('Database', 'Web SQLite unavailable in current browser context', {
        error: String(error),
      });
      return null;
    }
  }

  if (!dbInstance) {
    dbInstance = await SQLite.openDatabaseAsync('teledrive.db');
    await dbInstance.execAsync(TELEDRIVE_SCHEMA_SQL);
    await ensureSchemaMigrations(dbInstance);
  }
  return dbInstance;
}
