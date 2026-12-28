import { Search, Trash2 } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';

import { FileTable } from '../components/FileTable';
import { DesktopNavRoute, Sidebar } from '../components/Sidebar';
import type { DesktopStateSnapshot, TeleDriveDesktopAPI } from '../platform/ipcTypes';
import { SettingsScreen } from '../screens/SettingsScreen';

declare global {
  interface Window {
    teledriveDesktop?: TeleDriveDesktopAPI;
  }
}

export function DesktopShell() {
  const [route, setRoute] = useState<DesktopNavRoute>('files');
  const [snapshot, setSnapshot] = useState<DesktopStateSnapshot>({
    files: [],
    watchedFolders: [],
    settings: {
      autoUploadEnabled: false,
      downloadDirectory: '',
      proxyEnabled: false,
      proxyType: 'SOCKS5',
      proxyHost: '',
      proxyPort: null,
      language: 'en',
      themeMode: 'dark',
    },
    platform: 'linux',
    tdlibAvailable: false,
  });
  const [query, setQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [dragActive, setDragActive] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const api = window.teledriveDesktop;
    if (!api) return;
    void api.getState().then(setSnapshot);
    return api.onStateChanged(setSnapshot);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'u') {
        e.preventDefault();
        void window.teledriveDesktop?.pickFilesToUpload();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape') {
        setSelectedIds(new Set());
      } else if (e.key === 'Delete' && selectedIds.size > 0) {
        void window.teledriveDesktop?.deleteFiles(Array.from(selectedIds));
        setSelectedIds(new Set());
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedIds]);

  const isArabic = snapshot.settings.language === 'ar';
  const filteredFiles = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list =
      route === 'recent'
        ? [...snapshot.files].sort((a, b) => b.modifiedAt - a.modifiedAt).slice(0, 30)
        : snapshot.files;
    if (!q) return list;
    return list.filter((f) => `${f.name}.${f.extension}`.toLowerCase().includes(q));
  }, [query, route, snapshot.files]);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const paths: string[] = [];
    for (const file of Array.from(e.dataTransfer.files)) {
      const p =
        window.teledriveDesktop?.getPathForFile(file) ||
        (file as unknown as { path?: string }).path;
      if (p) paths.push(p);
    }
    if (paths.length > 0) {
      void window.teledriveDesktop?.uploadPaths(paths);
    }
  };

  return (
    <div
      className={`td-shell ${snapshot.settings.themeMode}`}
      dir={isArabic ? 'rtl' : 'ltr'}
      onDragOver={(e) => {
        e.preventDefault();
        setDragActive(true);
      }}
      onDragLeave={() => setDragActive(false)}
      onDrop={handleDrop}
    >
      <Sidebar
        active={route}
        onSelect={setRoute}
        onUploadClick={() => {
          void window.teledriveDesktop?.pickFilesToUpload();
        }}
        fileCount={snapshot.files.length}
        isArabic={isArabic}
      />

      <main className="td-main">
        {route !== 'settings' ? (
          <>
            <header className="td-toolbar">
              <div className="td-search">
                <Search size={16} />
                <input
                  ref={searchInputRef}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={isArabic ? 'ابحث في الملفات...' : 'Search files... (Ctrl+F)'}
                />
              </div>
              {selectedIds.size > 0 ? (
                <button
                  className="td-secondary-btn danger"
                  onClick={() => {
                    void window.teledriveDesktop?.deleteFiles(Array.from(selectedIds));
                    setSelectedIds(new Set());
                  }}
                >
                  <Trash2 size={15} />
                  <span>{isArabic ? `حذف (${selectedIds.size})` : `Delete (${selectedIds.size})`}</span>
                </button>
              ) : null}
            </header>

            <div className="td-content">
              <FileTable
                files={filteredFiles}
                selectedIds={selectedIds}
                onToggleSelect={(id) => {
                  setSelectedIds((prev) => {
                    const next = new Set(prev);
                    if (next.has(id)) next.delete(id);
                    else next.add(id);
                    return next;
                  });
                }}
                onDownload={(id) => {
                  void window.teledriveDesktop?.downloadFile(id);
                }}
                onDelete={(ids) => {
                  void window.teledriveDesktop?.deleteFiles(ids);
                  setSelectedIds(new Set());
                }}
                isArabic={isArabic}
              />
            </div>
          </>
        ) : (
          <div className="td-content">
            <SettingsScreen
              settings={snapshot.settings}
              watchedFolders={snapshot.watchedFolders}
              tdlibAvailable={snapshot.tdlibAvailable}
              onUpdateSettings={(patch) => {
                void window.teledriveDesktop?.updateSettings(patch);
              }}
              onPickDownloadDir={() => {
                void window.teledriveDesktop?.pickDownloadDirectory();
              }}
              onAddWatchedFolder={() => {
                void window.teledriveDesktop?.addWatchedFolder();
              }}
              onRemoveWatchedFolder={(folderPath) => {
                void window.teledriveDesktop?.removeWatchedFolder(folderPath);
              }}
            />
          </div>
        )}
      </main>

      {dragActive ? (
        <div className="td-drop-overlay">
          <span>{isArabic ? 'أفلت الملفات للرفع المشفّر' : 'Drop files or folders to encrypt & upload'}</span>
        </div>
      ) : null}
    </div>
  );
}
