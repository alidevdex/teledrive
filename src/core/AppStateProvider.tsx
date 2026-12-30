import { Directory, File, Paths } from 'expo-file-system';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';

import { TeleDriveError } from '@/core/errors';
import {
  DEFAULT_ONBOARDING_STATE,
  OnboardingRepository,
  OnboardingState,
} from '@/data/OnboardingRepository';
import { SettingsRepository } from '@/data/SettingsRepository';
import { VaultRepository } from '@/data/VaultRepository';
import {
  DEFAULT_TELEDRIVE_SETTINGS,
  StorageAccount,
  StorageFolder,
  StoredFile,
  TeleDriveSettings,
} from '@/domain/models';
import { TelegramClient } from '@/telegram/TelegramClient';
import {
  isWebPreviewMode,
  PREVIEW_ACCOUNT,
  PREVIEW_FILES,
  PREVIEW_FOLDERS,
  PREVIEW_SETTINGS,
} from '@/core/webPreviewData';

export interface TourMeasurableNode {
  measureInWindow?: (
    callback: (x: number, y: number, width: number, height: number) => void,
  ) => void;
}

export interface TourRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface AppStateContextValue {
  ready: boolean;
  folders: StorageFolder[];
  files: StoredFile[];
  account: StorageAccount;
  settings: TeleDriveSettings;
  onboardingState: OnboardingState;
  tourActive: boolean;
  tourStep: number;
  tourUploadMenuDismissSignal: number;
  tourUploadMenuOpenSignal: number;
  setTourStep: (step: number) => void;
  setTourUploadMenuDismissSignal: React.Dispatch<React.SetStateAction<number>>;
  setTourUploadMenuOpenSignal: React.Dispatch<React.SetStateAction<number>>;
  registerTourTarget: (id: string, ref: TourMeasurableNode | null) => void;
  getTourTargetRefCallback: (id: string) => (ref: TourMeasurableNode | null) => void;
  measureTourTarget: (
    id: string,
    options?: {
      minDelayMs?: number;
      viewport?: { width: number; height: number };
    },
  ) => Promise<TourRect | null>;
  completeOnboarding: () => Promise<void>;
  skipOnboarding: () => Promise<void>;
  completeTour: () => Promise<void>;
  skipTour: () => Promise<void>;
  restartProductTour: () => Promise<void>;
  restartWelcomeOnboarding: () => Promise<void>;
  refreshAll: () => Promise<void>;
  createFolder: (name: string, parentId?: string | null) => Promise<void>;
  renameFolder: (id: string, name: string) => Promise<void>;
  deleteFolder: (id: string) => Promise<void>;
  openFile: (id: string) => Promise<void>;
  downloadFile: (id: string) => Promise<string>;
  shareFile: (id: string) => Promise<void>;
  renameFile: (id: string, name: string) => Promise<void>;
  moveFile: (id: string, targetFolderId: string | null) => Promise<void>;
  moveFolder: (id: string, targetParentId: string | null) => Promise<void>;
  deleteFile: (id: string) => Promise<void>;
  updateSettings: (patch: Partial<TeleDriveSettings>) => Promise<void>;
}

const AppStateContext = createContext<AppStateContextValue | null>(null);

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [folders, setFolders] = useState<StorageFolder[]>([]);
  const [files, setFiles] = useState<StoredFile[]>([]);
  const [account, setAccount] = useState<StorageAccount>({
    connected: false,
    displayName: null,
    userId: null,
    storageChannelId: null,
  });
  const [settings, setSettings] = useState<TeleDriveSettings>(DEFAULT_TELEDRIVE_SETTINGS);
  const [onboardingState, setOnboardingState] = useState<OnboardingState>(
    DEFAULT_ONBOARDING_STATE,
  );
  const [tourActive, setTourActive] = useState(false);
  const [tourStep, setTourStep] = useState(0);
  const [tourUploadMenuDismissSignal, setTourUploadMenuDismissSignal] = useState(0);
  const [tourUploadMenuOpenSignal, setTourUploadMenuOpenSignal] = useState(0);

  const tourTargetsRef = useRef<Map<string, Set<TourMeasurableNode>>>(new Map());
  const tourRefCallbacksRef = useRef<
    Map<string, (ref: TourMeasurableNode | null) => void>
  >(new Map());
  const callbackLastNodeRef = useRef<Map<string, TourMeasurableNode>>(new Map());

  const registerTourTarget = useCallback(
    (id: string, ref: TourMeasurableNode | null) => {
      let set = tourTargetsRef.current.get(id);
      if (ref) {
        if (!set) {
          set = new Set();
          tourTargetsRef.current.set(id, set);
        }
        const prevForCallback = callbackLastNodeRef.current.get(id);
        if (prevForCallback && prevForCallback !== ref) {
          set.delete(prevForCallback);
        }
        set.add(ref);
        callbackLastNodeRef.current.set(id, ref);
      } else {
        const last = callbackLastNodeRef.current.get(id);
        if (last && set) {
          set.delete(last);
          if (set.size === 0) {
            tourTargetsRef.current.delete(id);
          }
        }
        callbackLastNodeRef.current.delete(id);
      }
    },
    [],
  );

  const getTourTargetRefCallback = useCallback(
    (id: string) => {
      let cb = tourRefCallbacksRef.current.get(id);
      if (!cb) {
        cb = (ref: TourMeasurableNode | null) => {
          registerTourTarget(id, ref);
        };
        tourRefCallbacksRef.current.set(id, cb);
      }
      return cb;
    },
    [registerTourTarget],
  );

  const measureOnce = useCallback((view: TourMeasurableNode): Promise<TourRect | null> => {
    if (typeof view.measureInWindow !== 'function') return Promise.resolve(null);
    return new Promise((resolve) => {
      view.measureInWindow!((x, y, width, height) => {
        if (width > 0 && height > 0 && Number.isFinite(x) && Number.isFinite(y)) {
          resolve({ x, y, width, height });
        } else {
          resolve(null);
        }
      });
    });
  }, []);

  const measureTourTarget = useCallback(
    async (
      id: string,
      options?: {
        minDelayMs?: number;
        viewport?: { width: number; height: number };
      },
    ): Promise<TourRect | null> => {
      const minDelay = options?.minDelayMs ?? 120;
      const vp = options?.viewport;
      if (minDelay > 0) {
        await new Promise((r) => setTimeout(r, minDelay));
      }

      const isOnScreen = (r: TourRect) => {
        if (!vp) return true;
        return (
          r.x >= -4 &&
          r.y >= -4 &&
          r.x + r.width <= vp.width + 4 &&
          r.y + r.height <= vp.height + 4
        );
      };

      const pickLiveRect = async (): Promise<TourRect | null> => {
        const candidates = Array.from(tourTargetsRef.current.get(id) ?? []);
        // Prefer most recently mounted target
        for (let i = candidates.length - 1; i >= 0; i--) {
          const rect = await measureOnce(candidates[i]);
          if (rect && isOnScreen(rect)) {
            return rect;
          }
        }
        return null;
      };

      let lastRect: TourRect | null = null;
      for (let attempt = 0; attempt < 20; attempt++) {
        const rect = await pickLiveRect();
        if (rect) {
          if (
            lastRect &&
            Math.abs(rect.x - lastRect.x) <= 1.5 &&
            Math.abs(rect.y - lastRect.y) <= 1.5 &&
            Math.abs(rect.width - lastRect.width) <= 1.5 &&
            Math.abs(rect.height - lastRect.height) <= 1.5
          ) {
            return rect;
          }
          lastRect = rect;
        }
        await new Promise((r) => setTimeout(r, 45));
      }
      return lastRect;
    },
    [measureOnce],
  );

  const refreshAll = useCallback(async () => {
    if (isWebPreviewMode()) {
      setFolders(PREVIEW_FOLDERS);
      setFiles(PREVIEW_FILES);
      setSettings(PREVIEW_SETTINGS);
      setAccount(PREVIEW_ACCOUNT);
      setOnboardingState({
        ...DEFAULT_ONBOARDING_STATE,
        onboardingCompleted: true,
        tourCompleted: true,
        tourSkipped: true,
      });
      setReady(true);
      return;
    }
    try {
      const [
        loadedFolders,
        loadedFiles,
        loadedSettings,
        loadedAccount,
        loadedOnboarding,
      ] = await Promise.all([
        VaultRepository.listFolders(),
        VaultRepository.listFiles(),
        SettingsRepository.load(),
        TelegramClient.getAccountState(),
        OnboardingRepository.load(),
      ]);
      setFolders(loadedFolders);
      setFiles(loadedFiles);
      setSettings(loadedSettings);
      setAccount(loadedAccount);
      setOnboardingState(loadedOnboarding);

      if (
        TelegramClient.isNativeAvailable() &&
        loadedSettings.proxyEnabled &&
        loadedSettings.proxyHost.trim() &&
        loadedSettings.proxyPort
      ) {
        SettingsRepository.loadProxySecret()
          .then((secret) =>
            TelegramClient.configureProxy({
              enabled: true,
              proxyType: loadedSettings.proxyType,
              host: loadedSettings.proxyHost,
              port: loadedSettings.proxyPort,
              secret,
            }),
          )
          .catch(() => {});
      }
      if (
        loadedOnboarding.onboardingCompleted &&
        !loadedOnboarding.tourCompleted &&
        !loadedOnboarding.tourSkipped
      ) {
        setTourActive(true);
        setTourStep(0);
      }
    } catch {
      // Fall back to existing state if an async source fails at startup
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => refreshAll());
  }, [refreshAll]);

  useEffect(() => {
    if (!ready || !settings.autoBackupEnabled) return;
    let active = true;
    const runScheduled = () => {
      void import('@/backup/BackupEngine')
        .then(({ BackupEngine }) =>
          active ? BackupEngine.createScheduledAutoBackup() : null,
        )
        .catch(() => {});
    };
    runScheduled();
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        runScheduled();
      }
    });
    return () => {
      active = false;
      sub.remove();
    };
  }, [ready, settings.autoBackupEnabled]);

  useEffect(() => {
    if (!ready || !settings.autoUploadEnabled) return;
    let cleanup: (() => void) | null = null;
    let cancelled = false;
    void import('@/storage/AutoUploadManager')
      .then(({ AutoUploadManager }) => {
        if (cancelled) return;
        void AutoUploadManager.syncSchedule(settings).catch(() => {});
        cleanup = AutoUploadManager.startMonitors(refreshAll);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [ready, refreshAll, settings]);

  const completeOnboarding = useCallback(async () => {
    const next = await OnboardingRepository.save({
      ...onboardingState,
      onboardingCompleted: true,
    });
    setOnboardingState(next);
    if (!next.tourCompleted && !next.tourSkipped) {
      setTourStep(0);
      setTourActive(true);
    }
  }, [onboardingState]);

  const skipOnboarding = useCallback(async () => {
    const next = await OnboardingRepository.save({
      ...onboardingState,
      onboardingCompleted: true,
    });
    setOnboardingState(next);
    if (!next.tourCompleted && !next.tourSkipped) {
      setTourStep(0);
      setTourActive(true);
    }
  }, [onboardingState]);

  const completeTour = useCallback(async () => {
    setTourActive(false);
    const next = await OnboardingRepository.save({
      ...onboardingState,
      onboardingCompleted: true,
      tourCompleted: true,
    });
    setOnboardingState(next);
  }, [onboardingState]);

  const skipTour = useCallback(async () => {
    setTourActive(false);
    const next = await OnboardingRepository.save({
      ...onboardingState,
      onboardingCompleted: true,
      tourSkipped: true,
    });
    setOnboardingState(next);
  }, [onboardingState]);

  const restartProductTour = useCallback(async () => {
    const next = await OnboardingRepository.save({
      onboardingCompleted: true,
      tourCompleted: false,
      tourSkipped: false,
    });
    setOnboardingState(next);
    setTourStep(0);
    setTourActive(true);
  }, []);

  const restartWelcomeOnboarding = useCallback(async () => {
    const next = await OnboardingRepository.save({
      onboardingCompleted: false,
      tourCompleted: false,
      tourSkipped: false,
    });
    setTourActive(false);
    setTourStep(0);
    setOnboardingState(next);
  }, []);

  const createFolder = useCallback(
    async (name: string, parentId: string | null = null) => {
      await VaultRepository.createFolder(name, parentId);
      setFolders(await VaultRepository.listFolders());
    },
    [],
  );

  const renameFolder = useCallback(async (id: string, name: string) => {
    await VaultRepository.renameFolder(id, name);
    setFolders(await VaultRepository.listFolders());
  }, []);

  const deleteFolder = useCallback(async (id: string) => {
    const deletedFiles = await VaultRepository.deleteFolder(id);
    if (TelegramClient.isNativeAvailable()) {
      for (const file of deletedFiles) {
        if (file.telegramChatId && file.telegramMessageId) {
          await TelegramClient.deleteChannelMessage(
            file.telegramChatId,
            file.telegramMessageId,
          ).catch(() => false);
        }
      }
    }
    const [nextFolders, nextFiles] = await Promise.all([
      VaultRepository.listFolders(),
      VaultRepository.listFiles(),
    ]);
    setFolders(nextFolders);
    setFiles(nextFiles);
  }, []);

  const downloadToLocalCache = useCallback(async (file: StoredFile): Promise<string> => {
    if (!file.telegramFileId) {
      throw new TeleDriveError('STORAGE_ERROR', 'Missing Telegram file reference.');
    }
    if (!file.ivBase64) {
      throw new TeleDriveError(
        'DECRYPTION_AUTH_FAILED',
        'Missing encryption IV for this file. Please re-upload it to enable downloads.',
      );
    }
    const fullName = file.extension ? `${file.name}.${file.extension}` : file.name;
    const safeName = fullName.replace(/[\\/:*?"<>|]/g, '_');
    const previewDir = new Directory(Paths.cache, 'teledrive_downloads');
    if (!previewDir.exists) {
      previewDir.create({ intermediates: true, idempotent: true });
    }
    const encryptedTemp = new File(
      Paths.cache,
      `td_dl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.tdenc`,
    );
    const decryptedDest = new File(previewDir, `${file.id}_${safeName}`);
    try {
      const { EncryptedTransferPipeline } = await import(
        '@/storage/EncryptedTransferPipeline'
      );
      return await EncryptedTransferPipeline.downloadFile(
        file,
        encryptedTemp.uri,
        decryptedDest.uri,
        file.ivBase64,
      );
    } finally {
      try {
        if (encryptedTemp.exists) encryptedTemp.delete();
      } catch {}
    }
  }, []);

  const downloadFile = useCallback(
    async (id: string): Promise<string> => {
      if (!account.connected) {
        throw new TeleDriveError(
          'TDLIB_NOT_CONNECTED',
          'Sign in to Telegram to download files.',
        );
      }
      const target =
        (await VaultRepository.getFileById(id)) ?? files.find((f) => f.id === id) ?? null;
      if (!target) {
        throw new TeleDriveError('STORAGE_ERROR', 'File record not found.');
      }
      const decryptedPath = await downloadToLocalCache(target);
      const fullName = target.extension ? `${target.name}.${target.extension}` : target.name;
      const savedLocation = await TelegramClient.saveFileToDownloads(
        decryptedPath,
        fullName,
      );
      setFiles(await VaultRepository.listFiles());
      return savedLocation;
    },
    [account.connected, downloadToLocalCache, files],
  );

  const openFile = useCallback(
    async (id: string) => {
      await VaultRepository.markFileOpened(id);
      const target =
        (await VaultRepository.getFileById(id)) ?? files.find((f) => f.id === id) ?? null;
      setFiles(await VaultRepository.listFiles());

      if (
        !target ||
        !account.connected ||
        !TelegramClient.isNativeAvailable() ||
        !target.telegramFileId ||
        !target.ivBase64
      ) {
        return;
      }

      const fullName = target.extension ? `${target.name}.${target.extension}` : target.name;
      const safeName = fullName.replace(/[\\/:*?"<>|]/g, '_');
      const previewDir = new Directory(Paths.cache, 'teledrive_downloads');
      const cachedFile = new File(previewDir, `${target.id}_${safeName}`);
      const localPath = cachedFile.exists
        ? cachedFile.uri
        : await downloadToLocalCache(target);
      await TelegramClient.openLocalFile(localPath);
      setFiles(await VaultRepository.listFiles());
    },
    [account.connected, downloadToLocalCache, files],
  );

  const shareFile = useCallback(
    async (id: string) => {
      if (!account.connected) {
        throw new TeleDriveError(
          'TDLIB_NOT_CONNECTED',
          'Sign in to Telegram to share files.',
        );
      }
      const target =
        (await VaultRepository.getFileById(id)) ?? files.find((f) => f.id === id) ?? null;
      if (!target) {
        throw new TeleDriveError('STORAGE_ERROR', 'File record not found.');
      }
      const fullName = target.extension ? `${target.name}.${target.extension}` : target.name;
      const safeName = fullName.replace(/[\\/:*?"<>|]/g, '_');
      const previewDir = new Directory(Paths.cache, 'teledrive_downloads');
      const cachedFile = new File(previewDir, `${target.id}_${safeName}`);
      const localPath = cachedFile.exists
        ? cachedFile.uri
        : await downloadToLocalCache(target);
      await TelegramClient.shareLocalFile(localPath);
      setFiles(await VaultRepository.listFiles());
    },
    [account.connected, downloadToLocalCache, files],
  );

  const renameFile = useCallback(async (id: string, name: string) => {
    if (isWebPreviewMode()) {
      setFiles((prev) =>
        prev.map((f) => (f.id === id ? { ...f, name, modifiedAt: Date.now() } : f)),
      );
      return;
    }
    await VaultRepository.renameFile(id, name);
    setFiles(await VaultRepository.listFiles());
  }, []);

  const moveFile = useCallback(async (id: string, targetFolderId: string | null) => {
    if (isWebPreviewMode()) {
      setFiles((prev) =>
        prev.map((f) =>
          f.id === id ? { ...f, folderId: targetFolderId, modifiedAt: Date.now() } : f,
        ),
      );
      return;
    }
    await VaultRepository.moveFile(id, targetFolderId);
    setFiles(await VaultRepository.listFiles());
  }, []);

  const moveFolder = useCallback(async (id: string, targetParentId: string | null) => {
    if (isWebPreviewMode()) {
      setFolders((prev) =>
        prev.map((fld) =>
          fld.id === id ? { ...fld, parentId: targetParentId, modifiedAt: Date.now() } : fld,
        ),
      );
      return;
    }
    await VaultRepository.moveFolder(id, targetParentId);
    setFolders(await VaultRepository.listFolders());
  }, []);

  const deleteFile = useCallback(
    async (id: string) => {
      if (isWebPreviewMode()) {
        setFiles((prev) => prev.filter((f) => f.id !== id));
        return;
      }
      const target =
        (await VaultRepository.getFileById(id)) ?? files.find((f) => f.id === id) ?? null;
      await VaultRepository.deleteFile(id);
      if (
        target?.telegramChatId &&
        target.telegramMessageId &&
        TelegramClient.isNativeAvailable()
      ) {
        await TelegramClient.deleteChannelMessage(
          target.telegramChatId,
          target.telegramMessageId,
        ).catch(() => false);
      }
      setFiles(await VaultRepository.listFiles());
    },
    [files],
  );

  const updateSettings = useCallback(
    async (patch: Partial<TeleDriveSettings>) => {
      if (isWebPreviewMode()) {
        setSettings((prev) => ({ ...prev, ...patch }));
        return;
      }
      const merged = { ...settings, ...patch };
      const saved = await SettingsRepository.save(merged);
      setSettings(saved);
    },
    [settings],
  );

  const contextValue = React.useMemo<AppStateContextValue>(
    () => ({
      ready,
      folders,
      files,
      account,
      settings,
      onboardingState,
      tourActive,
      tourStep,
      tourUploadMenuDismissSignal,
      tourUploadMenuOpenSignal,
      setTourStep,
      setTourUploadMenuDismissSignal,
      setTourUploadMenuOpenSignal,
      registerTourTarget,
      getTourTargetRefCallback,
      measureTourTarget,
      completeOnboarding,
      skipOnboarding,
      completeTour,
      skipTour,
      restartProductTour,
      restartWelcomeOnboarding,
      refreshAll,
      createFolder,
      renameFolder,
      deleteFolder,
      openFile,
      downloadFile,
      shareFile,
      renameFile,
      moveFile,
      moveFolder,
      deleteFile,
      updateSettings,
    }),
    [
      ready,
      folders,
      files,
      account,
      settings,
      onboardingState,
      tourActive,
      tourStep,
      tourUploadMenuDismissSignal,
      tourUploadMenuOpenSignal,
      registerTourTarget,
      getTourTargetRefCallback,
      measureTourTarget,
      completeOnboarding,
      skipOnboarding,
      completeTour,
      skipTour,
      restartProductTour,
      restartWelcomeOnboarding,
      refreshAll,
      createFolder,
      renameFolder,
      deleteFolder,
      openFile,
      downloadFile,
      shareFile,
      renameFile,
      moveFile,
      moveFolder,
      deleteFile,
      updateSettings,
    ],
  );

  return (
    <AppStateContext.Provider value={contextValue}>
      {children}
    </AppStateContext.Provider>
  );
}

export function useOptionalTeleDriveState(): AppStateContextValue | null {
  return useContext(AppStateContext);
}

export function useTeleDriveState(): AppStateContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) {
    throw new Error('useTeleDriveState must be used inside AppStateProvider');
  }
  return ctx;
}
