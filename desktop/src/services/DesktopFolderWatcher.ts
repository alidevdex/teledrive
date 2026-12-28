import fs from 'fs';
import path from 'path';

import type { DesktopWatchedFolder } from '../platform/ipcTypes';

/**
 * Watches ONLY folders explicitly selected by the user using native OS filesystem watchers.
 * Ignores hidden/temporary files and invokes the encrypted upload handler for newly added files.
 */
export class DesktopFolderWatcher {
  private readonly watchers = new Map<string, fs.FSWatcher>();
  private readonly onFileDetected: (folderPath: string, filePath: string) => Promise<void>;

  constructor(onFileDetected: (folderPath: string, filePath: string) => Promise<void>) {
    this.onFileDetected = onFileDetected;
  }

  syncWatchers(enabled: boolean, folders: DesktopWatchedFolder[]): void {
    const desired = new Set(
      enabled ? folders.filter((f) => f.enabled).map((f) => f.path) : [],
    );

    for (const [watchedPath, watcher] of this.watchers.entries()) {
      if (!desired.has(watchedPath)) {
        watcher.close();
        this.watchers.delete(watchedPath);
      }
    }

    for (const folderPath of desired) {
      if (this.watchers.has(folderPath)) continue;
      if (!fs.existsSync(folderPath)) continue;
      try {
        const watcher = fs.watch(folderPath, (_eventType, filename) => {
          if (!filename || filename.startsWith('.')) return;
          const fullPath = path.join(folderPath, filename.toString());
          if (!fs.existsSync(fullPath)) return;
          try {
            const stat = fs.statSync(fullPath);
            if (stat.isFile() && stat.size > 0) {
              void this.onFileDetected(folderPath, fullPath);
            }
          } catch {}
        });
        this.watchers.set(folderPath, watcher);
      } catch {}
    }
  }

  closeAll(): void {
    for (const watcher of this.watchers.values()) {
      watcher.close();
    }
    this.watchers.clear();
  }
}
