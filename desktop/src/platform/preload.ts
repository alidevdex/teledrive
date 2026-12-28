import { contextBridge, ipcRenderer, webUtils } from 'electron';

import type { DesktopSettings, DesktopStateSnapshot, TeleDriveDesktopAPI } from './ipcTypes';

const api: TeleDriveDesktopAPI = {
  getState: () => ipcRenderer.invoke('teledrive:get-state'),
  pickFilesToUpload: () => ipcRenderer.invoke('teledrive:pick-files'),
  uploadPaths: (paths: string[]) => ipcRenderer.invoke('teledrive:upload-paths', paths),
  downloadFile: (fileId: string) => ipcRenderer.invoke('teledrive:download-file', fileId),
  deleteFiles: (fileIds: string[]) => ipcRenderer.invoke('teledrive:delete-files', fileIds),
  renameFile: (fileId: string, nextName: string) =>
    ipcRenderer.invoke('teledrive:rename-file', fileId, nextName),
  pickDownloadDirectory: () => ipcRenderer.invoke('teledrive:pick-download-dir'),
  addWatchedFolder: () => ipcRenderer.invoke('teledrive:add-watched-folder'),
  removeWatchedFolder: (folderPath: string) =>
    ipcRenderer.invoke('teledrive:remove-watched-folder', folderPath),
  updateSettings: (patch: Partial<DesktopSettings>) =>
    ipcRenderer.invoke('teledrive:update-settings', patch),
  getPathForFile: (file: File) => {
    try {
      return webUtils.getPathForFile(file);
    } catch {
      return '';
    }
  },
  onStateChanged: (cb: (snapshot: DesktopStateSnapshot) => void) => {
    const listener = (_evt: Electron.IpcRendererEvent, snapshot: DesktopStateSnapshot) => {
      cb(snapshot);
    };
    ipcRenderer.on('teledrive:state-changed', listener);
    return () => {
      ipcRenderer.removeListener('teledrive:state-changed', listener);
    };
  },
};

contextBridge.exposeInMainWorld('teledriveDesktop', api);
