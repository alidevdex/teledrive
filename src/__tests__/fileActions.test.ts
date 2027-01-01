import { it } from '@jest/globals';
import type { StorageFolder, StoredFile } from '@/domain/models';
import {
  countFolderContents,
  getFileActionDescriptors,
  hasRemoteRef,
  invalidMoveDestinationIds,
  runBulk,
  selectionAfterBulk,
  summarizeSelection,
} from '@/features/files/fileActions';

function makeFile(patch: Partial<StoredFile>): StoredFile {
  return {
    id: 'file-1',
    folderId: null,
    name: 'doc',
    extension: 'pdf',
    category: 'documents',
    sizeBytes: 100,
    sha256: 'abc',
    telegramChatId: 'chat',
    telegramMessageId: 1,
    telegramFileId: 'tg-file',
    ivBase64: 'aXY=',
    isEncrypted: true,
    createdAt: 1,
    modifiedAt: 2,
    lastOpenedAt: null,
    ...patch,
  };
}

function makeFolder(patch: Partial<StorageFolder>): StorageFolder {
  return { id: 'folder-1', parentId: null, name: 'Folder', createdAt: 1, modifiedAt: 2, ...patch };
}

describe('getFileActionDescriptors', () => {
  it('offers only real folder actions (no download/share/copy)', () => {
    const keys = getFileActionDescriptors({ kind: 'folder' }).map((a) => a.key);
    expect(keys).toEqual(['open', 'rename', 'move', 'details', 'delete']);
  });

  it('offers open/download/share for an uploaded file, delete last and destructive', () => {
    const actions = getFileActionDescriptors({ kind: 'file', downloadable: true });
    expect(actions.map((a) => a.key)).toEqual([
      'open',
      'download',
      'share',
      'rename',
      'move',
      'details',
      'delete',
    ]);
    expect(actions.every((a) => !a.disabled)).toBe(true);
    expect(actions[actions.length - 1]).toMatchObject({ key: 'delete', destructive: true });
  });

  it('disables open/download/share when the file is not on Telegram yet', () => {
    const actions = getFileActionDescriptors({ kind: 'file', downloadable: false });
    for (const key of ['open', 'download', 'share'] as const) {
      expect(actions.find((a) => a.key === key)?.disabled).toBe(true);
    }
    for (const key of ['rename', 'move', 'details', 'delete'] as const) {
      expect(actions.find((a) => a.key === key)?.disabled).toBeFalsy();
    }
  });
});

describe('hasRemoteRef', () => {
  it('requires both the Telegram file id and the IV', () => {
    expect(hasRemoteRef(makeFile({}))).toBe(true);
    expect(hasRemoteRef(makeFile({ telegramFileId: null }))).toBe(false);
    expect(hasRemoteRef(makeFile({ ivBase64: null }))).toBe(false);
    expect(hasRemoteRef(makeFile({ ivBase64: undefined }))).toBe(false);
  });
});

describe('summarizeSelection', () => {
  const files = [
    makeFile({ id: 'ready' }),
    makeFile({ id: 'pending', telegramFileId: null, ivBase64: null }),
  ];
  const folders = [makeFolder({ id: 'dir' })];

  it('classifies files, folders, downloadable files, and drops stale ids', () => {
    const summary = summarizeSelection(['ready', 'pending', 'dir', 'gone'], files, folders);
    expect(summary.total).toBe(3);
    expect(summary.fileIds).toEqual(['ready', 'pending']);
    expect(summary.folderIds).toEqual(['dir']);
    expect(summary.downloadableFileIds).toEqual(['ready']);
    expect(summary.undownloadableFileIds).toEqual(['pending']);
    expect(summary.canDownload).toBe(true);
    expect(summary.canMove).toBe(true);
    expect(summary.canDelete).toBe(true);
  });

  it('cannot download a folder-only or not-yet-uploaded selection', () => {
    expect(summarizeSelection(['dir'], files, folders).canDownload).toBe(false);
    expect(summarizeSelection(['pending'], files, folders).canDownload).toBe(false);
    expect(summarizeSelection([], files, folders).total).toBe(0);
  });
});

describe('runBulk partial failure', () => {
  it('continues past failures and reports both sides', async () => {
    const attempted: string[] = [];
    const result = await runBulk(['a', 'b', 'c'], async (id) => {
      attempted.push(id);
      if (id === 'b') throw new Error('boom');
    });
    expect(attempted).toEqual(['a', 'b', 'c']);
    expect(result.succeededIds).toEqual(['a', 'c']);
    expect(result.failed.map((f) => f.id)).toEqual(['b']);
    expect(selectionAfterBulk(result)).toEqual(['b']);
  });

  it('handles an empty selection', async () => {
    const result = await runBulk([], async () => undefined);
    expect(result).toEqual({ succeededIds: [], failed: [] });
  });
});

describe('countFolderContents', () => {
  it('counts descendants recursively with real sizes', () => {
    const folders = [
      makeFolder({ id: 'root' }),
      makeFolder({ id: 'child', parentId: 'root' }),
      makeFolder({ id: 'grandchild', parentId: 'child' }),
      makeFolder({ id: 'other' }),
    ];
    const files = [
      makeFile({ id: 'f1', folderId: 'root', sizeBytes: 10 }),
      makeFile({ id: 'f2', folderId: 'grandchild', sizeBytes: 30 }),
      makeFile({ id: 'f3', folderId: 'other', sizeBytes: 99 }),
      makeFile({ id: 'f4', folderId: null, sizeBytes: 7 }),
    ];
    expect(countFolderContents('root', files, folders)).toEqual({
      fileCount: 2,
      folderCount: 2,
      totalSizeBytes: 40,
    });
    expect(countFolderContents('other', files, folders)).toEqual({
      fileCount: 1,
      folderCount: 0,
      totalSizeBytes: 99,
    });
  });
});

describe('invalidMoveDestinationIds', () => {
  it('excludes selected folders and all their descendants', () => {
    const folders = [
      makeFolder({ id: 'a' }),
      makeFolder({ id: 'a-child', parentId: 'a' }),
      makeFolder({ id: 'b' }),
      makeFolder({ id: 'b-child', parentId: 'b' }),
    ];
    expect([...invalidMoveDestinationIds(['a'], folders)].sort()).toEqual(['a', 'a-child']);
    expect([...invalidMoveDestinationIds(['a', 'b'], folders)].sort()).toEqual([
      'a',
      'a-child',
      'b',
      'b-child',
    ]);
    expect(invalidMoveDestinationIds([], folders).size).toBe(0);
  });
});
