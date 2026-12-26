import type * as SQLite from 'expo-sqlite';

import { logger } from '@/core/logger';

export const TELEDRIVE_SCHEMA_SQL = '';

export async function getTeleDriveDatabase(): Promise<SQLite.SQLiteDatabase | null> {
  logger.info('Database', 'Web preview mode: SQLite disabled in browser bundle');
  return null;
}
