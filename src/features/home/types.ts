export type HomeCategory = 'all' | 'documents' | 'images' | 'videos' | 'audio' | 'archives';

export interface HomeFolderItem {
  id: string;
  name: string;
  itemCount: number;
  updatedAt: string;
}

export interface HomeFileItem {
  id: string;
  name: string;
  extension: string;
  category: Exclude<HomeCategory, 'all'>;
  sizeLabel: string;
  modifiedAt: string;
  folderName: string;
}

export type HomeFileAction = 'open' | 'rename' | 'move' | 'share' | 'info' | 'delete';
