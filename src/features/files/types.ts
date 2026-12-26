export type FilesViewMode = 'list' | 'grid';

export type FilesSortField = 'name' | 'modifiedAt' | 'lastOpenedAt' | 'size';

export type FilesSortDirection = 'asc' | 'desc';

export type FilesFilterCategory =
  | 'all'
  | 'documents'
  | 'images'
  | 'videos'
  | 'audio'
  | 'archives';

export interface FilesFolderNode {
  id: string;
  parentId: string | null;
  name: string;
  itemCount: number;
  modifiedAt: string;
  modifiedTimestamp: number;
  lastOpenedTimestamp?: number;
}

export interface FilesFileNode {
  id: string;
  folderId: string | null;
  name: string;
  extension: string;
  category: Exclude<FilesFilterCategory, 'all'>;
  sizeBytes: number;
  sizeLabel: string;
  modifiedAt: string;
  modifiedTimestamp: number;
  lastOpenedTimestamp?: number;
  thumbnailUri?: string;
}
