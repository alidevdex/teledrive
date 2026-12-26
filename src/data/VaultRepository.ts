import { getTeleDriveDatabase } from '@/database/TeleDriveDatabase';
import { StorageFolder, StoredFile } from '@/domain/models';

interface FolderRow {
  id: string;
  parent_id: string | null;
  name: string;
  created_at: number;
  modified_at: number;
}

interface FileRow {
  id: string;
  folder_id: string | null;
  name: string;
  extension: string;
  category: StoredFile['category'];
  size_bytes: number;
  sha256: string;
  telegram_chat_id: string | null;
  telegram_message_id: number | null;
  telegram_file_id: string | null;
  iv_base64?: string | null;
  is_encrypted: number;
  created_at: number;
  modified_at: number;
  last_opened_at: number | null;
}

function mapFolder(row: FolderRow): StorageFolder {
  return {
    id: row.id,
    parentId: row.parent_id,
    name: row.name,
    createdAt: row.created_at,
    modifiedAt: row.modified_at,
  };
}

function mapFile(row: FileRow): StoredFile {
  return {
    id: row.id,
    folderId: row.folder_id,
    name: row.name,
    extension: row.extension,
    category: row.category,
    sizeBytes: row.size_bytes,
    sha256: row.sha256,
    telegramChatId: row.telegram_chat_id,
    telegramMessageId: row.telegram_message_id,
    telegramFileId: row.telegram_file_id,
    ivBase64: row.iv_base64 ?? null,
    isEncrypted: row.is_encrypted === 1,
    createdAt: row.created_at,
    modifiedAt: row.modified_at,
    lastOpenedAt: row.last_opened_at,
  };
}

/**
 * Local SQLite vault index repository for folders, encrypted file records,
 * SHA-256 deduplication lookups, and Recent access timestamps.
 */
export const VaultRepository = {
  async listFolders(): Promise<StorageFolder[]> {
    const db = await getTeleDriveDatabase();
    if (!db) return [];
    const rows = await db.getAllAsync<FolderRow>(
      'SELECT * FROM folders ORDER BY name COLLATE NOCASE ASC',
    );
    return rows.map(mapFolder);
  },

  async listFiles(): Promise<StoredFile[]> {
    const db = await getTeleDriveDatabase();
    if (!db) return [];
    const rows = await db.getAllAsync<FileRow>(
      'SELECT * FROM files ORDER BY modified_at DESC',
    );
    return rows.map(mapFile);
  },

  async getFileById(id: string): Promise<StoredFile | null> {
    const db = await getTeleDriveDatabase();
    if (!db) return null;
    const row = await db.getFirstAsync<FileRow>(
      'SELECT * FROM files WHERE id = ? LIMIT 1',
      [id],
    );
    return row ? mapFile(row) : null;
  },

  async createFolder(name: string, parentId: string | null): Promise<StorageFolder | null> {
    const trimmed = name.trim();
    if (!trimmed) return null;
    const db = await getTeleDriveDatabase();
    if (!db) return null;
    const now = Date.now();
    const folder: StorageFolder = {
      id: `fld_${now}_${Math.random().toString(36).slice(2, 8)}`,
      parentId,
      name: trimmed,
      createdAt: now,
      modifiedAt: now,
    };
    await db.runAsync(
      'INSERT INTO folders (id, parent_id, name, created_at, modified_at) VALUES (?, ?, ?, ?, ?)',
      [folder.id, folder.parentId, folder.name, folder.createdAt, folder.modifiedAt],
    );
    return folder;
  },

  async renameFolder(id: string, nextName: string): Promise<void> {
    const trimmed = nextName.trim();
    if (!trimmed) return;
    const db = await getTeleDriveDatabase();
    if (!db) return;
    await db.runAsync(
      'UPDATE folders SET name = ?, modified_at = ? WHERE id = ?',
      [trimmed, Date.now(), id],
    );
  },

  async deleteFolder(id: string): Promise<StoredFile[]> {
    const db = await getTeleDriveDatabase();
    if (!db) return [];

    // Collect the target folder and all descendant subfolders iteratively
    const allFolders = await this.listFolders();
    const folderIdsToDelete = new Set<string>([id]);
    let added = true;
    while (added) {
      added = false;
      for (const folder of allFolders) {
        if (
          folder.parentId &&
          folderIdsToDelete.has(folder.parentId) &&
          !folderIdsToDelete.has(folder.id)
        ) {
          folderIdsToDelete.add(folder.id);
          added = true;
        }
      }
    }

    const allFiles = await this.listFiles();
    const deletedFiles = allFiles.filter(
      (file) => file.folderId !== null && folderIdsToDelete.has(file.folderId),
    );

    for (const folderId of folderIdsToDelete) {
      await db.runAsync('DELETE FROM files WHERE folder_id = ?', [folderId]);
      await db.runAsync('DELETE FROM folders WHERE id = ?', [folderId]);
    }
    return deletedFiles;
  },

  async findDuplicateBySha256(sha256: string): Promise<StoredFile | null> {
    const db = await getTeleDriveDatabase();
    if (!db) return null;
    const row = await db.getFirstAsync<FileRow>(
      'SELECT * FROM files WHERE sha256 = ? AND is_encrypted = 1 LIMIT 1',
      [sha256],
    );
    return row ? mapFile(row) : null;
  },

  async markFileOpened(id: string): Promise<void> {
    const db = await getTeleDriveDatabase();
    if (!db) return;
    await db.runAsync('UPDATE files SET last_opened_at = ? WHERE id = ?', [
      Date.now(),
      id,
    ]);
  },

  async renameFile(id: string, nextName: string): Promise<void> {
    const trimmed = nextName.trim();
    if (!trimmed) return;
    const db = await getTeleDriveDatabase();
    if (!db) return;
    await db.runAsync('UPDATE files SET name = ?, modified_at = ? WHERE id = ?', [
      trimmed,
      Date.now(),
      id,
    ]);
  },

  async deleteFile(id: string): Promise<void> {
    const db = await getTeleDriveDatabase();
    if (!db) return;
    await db.runAsync('DELETE FROM files WHERE id = ?', [id]);
  },

  async moveFile(id: string, targetFolderId: string | null): Promise<void> {
    const db = await getTeleDriveDatabase();
    if (!db) return;
    await db.runAsync('UPDATE files SET folder_id = ?, modified_at = ? WHERE id = ?', [
      targetFolderId,
      Date.now(),
      id,
    ]);
  },

  async moveFolder(id: string, targetParentId: string | null): Promise<void> {
    if (id === targetParentId) return;
    const db = await getTeleDriveDatabase();
    if (!db) return;

    // Guard against moving a folder into one of its descendants
    const all = await this.listFolders();
    let cursor = targetParentId;
    while (cursor) {
      if (cursor === id) {
        return;
      }
      cursor = all.find((f) => f.id === cursor)?.parentId ?? null;
    }

    await db.runAsync(
      'UPDATE folders SET parent_id = ?, modified_at = ? WHERE id = ?',
      [targetParentId, Date.now(), id],
    );
  },

  async insertUploadedFile(file: StoredFile): Promise<void> {
    const db = await getTeleDriveDatabase();
    if (!db) return;
    await db.runAsync(
      `INSERT OR REPLACE INTO files (
        id, folder_id, name, extension, category, size_bytes, sha256,
        telegram_chat_id, telegram_message_id, telegram_file_id, iv_base64,
        is_encrypted, created_at, modified_at, last_opened_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        file.id,
        file.folderId,
        file.name,
        file.extension,
        file.category,
        file.sizeBytes,
        file.sha256,
        file.telegramChatId,
        file.telegramMessageId,
        file.telegramFileId,
        file.ivBase64 ?? null,
        file.isEncrypted ? 1 : 0,
        file.createdAt,
        file.modifiedAt,
        file.lastOpenedAt,
      ],
    );
  },

  async replaceIndexAtomically(
    folders: StorageFolder[],
    files: StoredFile[],
  ): Promise<void> {
    const db = await getTeleDriveDatabase();
    if (!db) {
      throw new Error('Local vault database is unavailable.');
    }
    await db.execAsync('BEGIN TRANSACTION');
    try {
      await db.runAsync('DELETE FROM files', []);
      await db.runAsync('DELETE FROM folders', []);
      for (const folder of folders) {
        await db.runAsync(
          'INSERT INTO folders (id, parent_id, name, created_at, modified_at) VALUES (?, ?, ?, ?, ?)',
          [
            folder.id,
            folder.parentId,
            folder.name,
            folder.createdAt,
            folder.modifiedAt,
          ],
        );
      }
      for (const file of files) {
        await db.runAsync(
          `INSERT INTO files (
            id, folder_id, name, extension, category, size_bytes, sha256,
            telegram_chat_id, telegram_message_id, telegram_file_id, iv_base64,
            is_encrypted, created_at, modified_at, last_opened_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            file.id,
            file.folderId,
            file.name,
            file.extension,
            file.category,
            file.sizeBytes,
            file.sha256,
            file.telegramChatId,
            file.telegramMessageId,
            file.telegramFileId,
            file.ivBase64 ?? null,
            file.isEncrypted ? 1 : 0,
            file.createdAt,
            file.modifiedAt,
            file.lastOpenedAt,
          ],
        );
      }
      await db.execAsync('COMMIT');
    } catch (error) {
      await db.execAsync('ROLLBACK').catch(() => {});
      throw error;
    }
  },

  async upsertFolderRecord(folder: StorageFolder): Promise<void> {
    const db = await getTeleDriveDatabase();
    if (!db) return;
    await db.runAsync(
      'INSERT OR REPLACE INTO folders (id, parent_id, name, created_at, modified_at) VALUES (?, ?, ?, ?, ?)',
      [folder.id, folder.parentId, folder.name, folder.createdAt, folder.modifiedAt],
    );
  },
};
