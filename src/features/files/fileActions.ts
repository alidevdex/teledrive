import type { StorageFolder, StoredFile } from '@/domain/models';

/**
 * Pure availability + bulk-operation logic for file/folder context menus
 * and multi-selection. Kept free of React Native so it is unit-testable.
 *
 * Only actions that really exist in AppStateProvider are ever offered:
 * open / download / share (files only), rename, move, details, delete.
 * There is no copy/duplicate action in the app, so none is offered.
 */

export type FileActionKey =
  | 'open'
  | 'download'
  | 'share'
  | 'rename'
  | 'move'
  | 'details'
  | 'delete';

export interface FileActionDescriptor {
  key: FileActionKey;
  destructive?: boolean;
  /** True when the action exists for this kind but cannot run in its state. */
  disabled?: boolean;
  /** Render a Material 3 divider above this item. */
  dividerBefore?: boolean;
}

/**
 * A file can only be opened/downloaded/shared once its encrypted payload
 * is on Telegram: both the Telegram file reference and the IV are required
 * by EncryptedTransferPipeline (see AppStateProvider.downloadToLocalCache).
 */
export function hasRemoteRef(
  file: Pick<StoredFile, 'telegramFileId' | 'ivBase64'>,
): boolean {
  return Boolean(file.telegramFileId && file.ivBase64);
}

export function getFileActionDescriptors(input: {
  kind: 'file' | 'folder';
  /** Files only: whether the payload is actually downloadable yet. */
  downloadable?: boolean;
}): FileActionDescriptor[] {
  if (input.kind === 'folder') {
    return [
      { key: 'open' },
      { key: 'rename', dividerBefore: true },
      { key: 'move' },
      { key: 'details' },
      { key: 'delete', destructive: true, dividerBefore: true },
    ];
  }

  const remote = input.downloadable === true;
  return [
    { key: 'open', disabled: !remote },
    { key: 'download', disabled: !remote },
    { key: 'share', disabled: !remote },
    { key: 'rename', dividerBefore: true },
    { key: 'move' },
    { key: 'details' },
    { key: 'delete', destructive: true, dividerBefore: true },
  ];
}

export interface SelectionSummary {
  total: number;
  fileIds: string[];
  folderIds: string[];
  /** Selected files whose payload can actually be downloaded. */
  downloadableFileIds: string[];
  /** Selected files that exist but are not downloadable yet. */
  undownloadableFileIds: string[];
  canDownload: boolean;
  canMove: boolean;
  canDelete: boolean;
}

/** Classify a selection against the real stored records (stale ids dropped). */
export function summarizeSelection(
  selectedIds: readonly string[],
  files: readonly StoredFile[],
  folders: readonly StorageFolder[],
): SelectionSummary {
  const fileById = new Map(files.map((f) => [f.id, f]));
  const folderIds = new Set(folders.map((f) => f.id));

  const fileIds: string[] = [];
  const selectedFolderIds: string[] = [];
  const downloadableFileIds: string[] = [];
  const undownloadableFileIds: string[] = [];

  for (const id of selectedIds) {
    const file = fileById.get(id);
    if (file) {
      fileIds.push(id);
      if (hasRemoteRef(file)) downloadableFileIds.push(id);
      else undownloadableFileIds.push(id);
    } else if (folderIds.has(id)) {
      selectedFolderIds.push(id);
    }
    // Unknown ids (already deleted / stale) are ignored entirely.
  }

  const total = fileIds.length + selectedFolderIds.length;
  return {
    total,
    fileIds,
    folderIds: selectedFolderIds,
    downloadableFileIds,
    undownloadableFileIds,
    canDownload: downloadableFileIds.length > 0,
    canMove: total > 0,
    canDelete: total > 0,
  };
}

export interface BulkResult {
  succeededIds: string[];
  failed: { id: string; error: unknown }[];
}

/**
 * Run one operation per id, sequentially (transfers/deletes share the
 * Telegram session), collecting partial failures instead of aborting.
 */
export async function runBulk<T extends string>(
  ids: readonly T[],
  operation: (id: T) => Promise<void>,
): Promise<BulkResult> {
  const succeededIds: string[] = [];
  const failed: { id: string; error: unknown }[] = [];
  for (const id of ids) {
    try {
      await operation(id);
      succeededIds.push(id);
    } catch (error) {
      failed.push({ id, error });
    }
  }
  return { succeededIds, failed };
}

/** After a bulk action, only the failed items stay selected for a retry. */
export function selectionAfterBulk(result: BulkResult): string[] {
  return result.failed.map((f) => f.id);
}

export interface FolderContents {
  fileCount: number;
  folderCount: number;
  totalSizeBytes: number;
}

/** Recursive real contents of a folder (all descendants). */
export function countFolderContents(
  folderId: string,
  files: readonly StoredFile[],
  folders: readonly StorageFolder[],
): FolderContents {
  const descendantIds = new Set<string>();
  let changed = true;
  while (changed) {
    changed = false;
    for (const folder of folders) {
      if (
        folder.parentId &&
        (folder.parentId === folderId || descendantIds.has(folder.parentId)) &&
        !descendantIds.has(folder.id)
      ) {
        descendantIds.add(folder.id);
        changed = true;
      }
    }
  }

  let fileCount = 0;
  let totalSizeBytes = 0;
  for (const file of files) {
    if (file.folderId === folderId || (file.folderId && descendantIds.has(file.folderId))) {
      fileCount += 1;
      totalSizeBytes += file.sizeBytes;
    }
  }
  return { fileCount, folderCount: descendantIds.size, totalSizeBytes };
}

/**
 * Folder ids that may not be chosen as a move destination for the given
 * targets: each selected folder itself plus all of its descendants
 * (moving a folder into itself/its child would create a cycle).
 */
export function invalidMoveDestinationIds(
  targetFolderIds: readonly string[],
  folders: readonly StorageFolder[],
): Set<string> {
  const excluded = new Set<string>(targetFolderIds);
  let changed = true;
  while (changed) {
    changed = false;
    for (const folder of folders) {
      if (folder.parentId && excluded.has(folder.parentId) && !excluded.has(folder.id)) {
        excluded.add(folder.id);
        changed = true;
      }
    }
  }
  return excluded;
}
