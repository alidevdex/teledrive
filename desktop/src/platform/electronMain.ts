import { app, BrowserWindow, dialog, ipcMain, safeStorage } from 'electron';
import fs from 'fs';
import path from 'path';

import { DesktopCryptoService, VaultKeyProtector } from '../services/DesktopCryptoService';
import { DesktopFolderWatcher } from '../services/DesktopFolderWatcher';
import { DesktopNotificationService } from '../services/DesktopNotificationService';
import { DesktopTdlibAdapter } from '../services/DesktopTdlibAdapter';
import { DesktopVaultStore } from '../storage/DesktopVaultStore';
import type {
  DesktopFileCategory,
  DesktopSettings,
  DesktopStateSnapshot,
} from './ipcTypes';

let mainWindow: BrowserWindow | null = null;
let store: DesktopVaultStore;
let cryptoService: DesktopCryptoService;
let watcher: DesktopFolderWatcher;
let notifier: DesktopNotificationService;
let tdlibAdapter: DesktopTdlibAdapter;

function classifyExt(ext: string): DesktopFileCategory {
  const e = ext.toLowerCase();
  if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'heic'].includes(e)) return 'images';
  if (['mp4', 'mov', 'mkv', 'webm', 'avi'].includes(e)) return 'videos';
  if (['mp3', 'wav', 'aac', 'ogg', 'flac', 'm4a'].includes(e)) return 'audio';
  if (['zip', 'rar', '7z', 'tar', 'gz'].includes(e)) return 'archives';
  return 'documents';
}

function sanitizeFilenameSegment(raw: string, fallback: string): string {
  const cleaned = path
    .basename(raw)
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
    .replace(/^\.+/, '')
    .trim();
  return cleaned || fallback;
}

function assertNonEmptyString(val: unknown, label: string): string {
  if (typeof val !== 'string' || !val.trim()) {
    throw new Error(`Invalid ${label}.`);
  }
  return val.trim();
}

function assertStringArray(val: unknown, label: string): string[] {
  if (!Array.isArray(val) || !val.every((item) => typeof item === 'string' && item.trim().length > 0)) {
    throw new Error(`Invalid ${label}.`);
  }
  return val.map((item) => item.trim());
}

function sanitizeSettingsPatch(patch: unknown): Partial<DesktopSettings> {
  if (!patch || typeof patch !== 'object') {
    throw new Error('Invalid settings patch.');
  }
  const src = patch as Record<string, unknown>;
  const safe: Partial<DesktopSettings> = {};
  if (typeof src.autoUploadEnabled === 'boolean') {
    safe.autoUploadEnabled = src.autoUploadEnabled;
  }
  if (typeof src.downloadDirectory === 'string' && src.downloadDirectory.trim()) {
    safe.downloadDirectory = path.resolve(src.downloadDirectory.trim());
  }
  if (typeof src.proxyEnabled === 'boolean') {
    safe.proxyEnabled = src.proxyEnabled;
  }
  if (src.proxyType === 'SOCKS5' || src.proxyType === 'HTTP' || src.proxyType === 'MTProto') {
    safe.proxyType = src.proxyType;
  }
  if (typeof src.proxyHost === 'string') {
    safe.proxyHost = src.proxyHost.trim();
  }
  if (src.proxyPort === null || (typeof src.proxyPort === 'number' && src.proxyPort >= 1 && src.proxyPort <= 65535)) {
    safe.proxyPort = src.proxyPort;
  }
  if (src.language === 'en' || src.language === 'ar') {
    safe.language = src.language;
  }
  if (src.themeMode === 'dark' || src.themeMode === 'light') {
    safe.themeMode = src.themeMode;
  }
  return safe;
}

function buildSnapshot(): DesktopStateSnapshot {
  return {
    files: store.getFiles(),
    watchedFolders: store.getWatchedFolders(),
    settings: store.getSettings(),
    platform: process.platform,
    tdlibAvailable: tdlibAdapter.isAvailable(),
  };
}

function broadcastState(): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('teledrive:state-changed', buildSnapshot());
  }
}

async function ingestEncryptedFile(filePath: string): Promise<'uploaded' | 'deduplicated'> {
  const stat = fs.statSync(filePath);
  const sha256 = await cryptoService.computeSha256(filePath);
  const duplicate = store.findDuplicateBySha256(sha256);
  if (duplicate) return 'deduplicated';

  const fullName = path.basename(filePath);
  const dotIdx = fullName.lastIndexOf('.');
  const name = sanitizeFilenameSegment(dotIdx > 0 ? fullName.slice(0, dotIdx) : fullName, 'file');
  const extension = sanitizeFilenameSegment(dotIdx > 0 ? fullName.slice(dotIdx + 1) : 'bin', 'bin');
  const now = Date.now();
  const id = `desk_${now}_${Math.random().toString(36).slice(2, 8)}`;
  const vaultDir = path.join(app.getPath('userData'), 'encrypted_vault');
  const encryptedLocalPath = path.join(vaultDir, `${id}.tdenc`);

  const { ivBase64 } = await cryptoService.encryptFile(filePath, encryptedLocalPath);
  store.addFile({
    id,
    folderId: null,
    name,
    extension,
    category: classifyExt(extension),
    sizeBytes: stat.size,
    sha256,
    ivBase64,
    encryptedLocalPath,
    telegramChatId: null,
    telegramMessageId: null,
    isEncrypted: true,
    createdAt: now,
    modifiedAt: now,
    lastOpenedAt: null,
  });
  return 'uploaded';
}

async function ingestPaths(paths: string[]): Promise<{ uploaded: number; deduplicated: number }> {
  let uploaded = 0;
  let deduplicated = 0;

  const walk = async (targetPath: string) => {
    const resolved = path.resolve(targetPath);
    if (!fs.existsSync(resolved)) return;
    const stat = fs.statSync(resolved);
    if (stat.isDirectory()) {
      for (const entry of fs.readdirSync(resolved)) {
        if (entry.startsWith('.')) continue;
        await walk(path.join(resolved, entry));
      }
    } else if (stat.isFile() && stat.size > 0) {
      const outcome = await ingestEncryptedFile(resolved);
      if (outcome === 'deduplicated') deduplicated += 1;
      else uploaded += 1;
    }
  };

  for (const p of paths) {
    await walk(p);
  }
  broadcastState();
  if (uploaded > 0) {
    notifier.notify(
      'TeleDrive Upload Complete',
      `Encrypted and indexed ${uploaded} ${uploaded === 1 ? 'file' : 'files'}.`,
    );
  }
  return { uploaded, deduplicated };
}

function createWindow(): void {
  const iconPath = path.join(__dirname, '../../assets/icon.png');
  mainWindow = new BrowserWindow({
    width: 1180,
    height: 760,
    minWidth: 860,
    minHeight: 580,
    backgroundColor: '#111110',
    title: 'TeleDrive',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });

  // Block untrusted external navigation and popup windows
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const devUrl = process.env.VITE_DEV_SERVER_URL;
    if (devUrl && url.startsWith(devUrl)) return;
    if (url.startsWith('file://')) return;
    event.preventDefault();
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    void mainWindow.loadURL(devUrl);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '../../dist/index.html'));
  }
}

app.whenReady().then(() => {
  const userDataDir = app.getPath('userData');
  const iconPath = path.join(__dirname, '../../assets/icon.png');
  store = new DesktopVaultStore(userDataDir);

  let protector: VaultKeyProtector | undefined;
  try {
    if (safeStorage.isEncryptionAvailable()) {
      protector = {
        encrypt: (raw) => safeStorage.encryptString(raw.toString('base64')),
        decrypt: (wrapped) => Buffer.from(safeStorage.decryptString(wrapped), 'base64'),
      };
    }
  } catch {
    protector = undefined;
  }

  cryptoService = new DesktopCryptoService(userDataDir, protector);
  notifier = new DesktopNotificationService(iconPath);
  tdlibAdapter = new DesktopTdlibAdapter(process.resourcesPath);

  watcher = new DesktopFolderWatcher(async (folderPath, filePath) => {
    store.updateWatchedFolder(folderPath, { status: 'syncing', lastError: null });
    broadcastState();
    try {
      const outcome = await ingestEncryptedFile(filePath);
      const current = store.getWatchedFolders().find((f) => f.path === folderPath);
      store.updateWatchedFolder(folderPath, {
        status: 'synced',
        syncedCount: (current?.syncedCount ?? 0) + (outcome === 'uploaded' ? 1 : 0),
        lastSyncAt: Date.now(),
        lastError: null,
      });
      broadcastState();
    } catch (error) {
      store.updateWatchedFolder(folderPath, {
        status: 'error',
        lastError: error instanceof Error ? error.message : 'Upload failed',
      });
      broadcastState();
    }
  });

  const initialSettings = store.getSettings();
  watcher.syncWatchers(initialSettings.autoUploadEnabled, store.getWatchedFolders());

  ipcMain.handle('teledrive:get-state', () => buildSnapshot());
  ipcMain.handle('teledrive:pick-files', async () => {
    const res = await dialog.showOpenDialog({
      properties: ['openFile', 'multiSelections'],
    });
    if (res.canceled || res.filePaths.length === 0) {
      return { uploaded: 0, deduplicated: 0 };
    }
    return ingestPaths(res.filePaths);
  });
  ipcMain.handle('teledrive:upload-paths', (_evt, paths: unknown) => {
    const validPaths = assertStringArray(paths, 'upload paths');
    return ingestPaths(validPaths);
  });
  ipcMain.handle('teledrive:download-file', async (_evt, fileId: unknown) => {
    const cleanId = assertNonEmptyString(fileId, 'fileId');
    const file = store.getFileById(cleanId);
    if (!file) throw new Error('File not found.');
    const dlDir = path.resolve(store.getSettings().downloadDirectory);
    fs.mkdirSync(dlDir, { recursive: true });
    const safeName = sanitizeFilenameSegment(file.name, 'file');
    const safeExt = sanitizeFilenameSegment(file.extension, 'bin');
    let destPath = path.join(dlDir, `${safeName}.${safeExt}`);
    let suffix = 1;
    while (fs.existsSync(destPath)) {
      destPath = path.join(dlDir, `${safeName}_${suffix}.${safeExt}`);
      suffix += 1;
    }
    const savedPath = await cryptoService.decryptFile(
      file.encryptedLocalPath,
      destPath,
      file.ivBase64,
    );
    notifier.notify('TeleDrive Download Complete', `Saved to ${savedPath}`);
    return { savedPath };
  });
  ipcMain.handle('teledrive:delete-files', (_evt, fileIds: unknown) => {
    const validIds = assertStringArray(fileIds, 'fileIds');
    const removed = store.deleteFiles(validIds);
    for (const item of removed) {
      try {
        if (fs.existsSync(item.encryptedLocalPath)) {
          fs.unlinkSync(item.encryptedLocalPath);
        }
      } catch {}
    }
    broadcastState();
  });
  ipcMain.handle('teledrive:rename-file', (_evt, fileId: unknown, nextName: unknown) => {
    const cleanId = assertNonEmptyString(fileId, 'fileId');
    const cleanName = sanitizeFilenameSegment(assertNonEmptyString(nextName, 'nextName'), 'file');
    store.renameFile(cleanId, cleanName);
    broadcastState();
  });
  ipcMain.handle('teledrive:pick-download-dir', async () => {
    const res = await dialog.showOpenDialog({ properties: ['openDirectory'] });
    if (res.canceled || res.filePaths.length === 0) return null;
    const chosen = path.resolve(res.filePaths[0]);
    store.updateSettings({ downloadDirectory: chosen });
    broadcastState();
    return chosen;
  });
  ipcMain.handle('teledrive:add-watched-folder', async () => {
    const res = await dialog.showOpenDialog({ properties: ['openDirectory'] });
    if (res.canceled || res.filePaths.length === 0) return null;
    const folder = store.addWatchedFolder(path.resolve(res.filePaths[0]));
    watcher.syncWatchers(store.getSettings().autoUploadEnabled, store.getWatchedFolders());
    broadcastState();
    return folder;
  });
  ipcMain.handle('teledrive:remove-watched-folder', (_evt, folderPath: unknown) => {
    const cleanPath = assertNonEmptyString(folderPath, 'folderPath');
    store.removeWatchedFolder(cleanPath);
    watcher.syncWatchers(store.getSettings().autoUploadEnabled, store.getWatchedFolders());
    broadcastState();
  });
  ipcMain.handle('teledrive:update-settings', (_evt, patch: unknown) => {
    const safePatch = sanitizeSettingsPatch(patch);
    const next = store.updateSettings(safePatch);
    watcher.syncWatchers(next.autoUploadEnabled, store.getWatchedFolders());
    broadcastState();
    return next;
  });

  createWindow();
});

app.on('window-all-closed', () => {
  watcher?.closeAll();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
