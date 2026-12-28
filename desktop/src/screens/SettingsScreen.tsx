import { FolderPlus, FolderSync, Trash2 } from 'lucide-react';
import React from 'react';

import type {
  DesktopSettings,
  DesktopWatchedFolder,
} from '../platform/ipcTypes';

interface SettingsScreenProps {
  settings: DesktopSettings;
  watchedFolders: DesktopWatchedFolder[];
  tdlibAvailable: boolean;
  onUpdateSettings: (patch: Partial<DesktopSettings>) => void;
  onPickDownloadDir: () => void;
  onAddWatchedFolder: () => void;
  onRemoveWatchedFolder: (folderPath: string) => void;
}

export function SettingsScreen({
  settings,
  watchedFolders,
  tdlibAvailable,
  onUpdateSettings,
  onPickDownloadDir,
  onAddWatchedFolder,
  onRemoveWatchedFolder,
}: SettingsScreenProps) {
  const isArabic = settings.language === 'ar';

  return (
    <div className="td-settings-page">
      <h2>{isArabic ? 'الإعدادات' : 'Settings'}</h2>

      <section className="td-card">
        <h3>{isArabic ? 'الرفع التلقائي' : 'Automatic Upload'}</h3>
        <label className="td-setting-row">
          <span>{isArabic ? 'تفعيل مراقبة المجلدات المحددة' : 'Enable automatic folder monitoring'}</span>
          <input
            type="checkbox"
            checked={settings.autoUploadEnabled}
            onChange={(e) => onUpdateSettings({ autoUploadEnabled: e.target.checked })}
          />
        </label>

        <div className="td-folder-list">
          {watchedFolders.length === 0 ? (
            <p className="td-muted">
              {isArabic ? 'لا توجد مجلدات محددة بعد.' : 'No folders selected.'}
            </p>
          ) : (
            watchedFolders.map((folder) => (
              <div key={folder.path} className="td-folder-item">
                <div className="td-folder-meta">
                  <FolderSync size={16} />
                  <div>
                    <div className="td-folder-name">{folder.name}</div>
                    <div className="td-muted">{folder.path} · {folder.status} ({folder.syncedCount})</div>
                  </div>
                </div>
                <button
                  className="td-icon-btn danger"
                  onClick={() => onRemoveWatchedFolder(folder.path)}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))
          )}
        </div>

        <button className="td-secondary-btn" onClick={onAddWatchedFolder}>
          <FolderPlus size={15} />
          <span>{isArabic ? 'إضافة مجلد' : 'Add folder'}</span>
        </button>
      </section>

      <section className="td-card">
        <h3>{isArabic ? 'مجلد التنزيلات' : 'Download Directory'}</h3>
        <div className="td-setting-row">
          <span className="td-muted">{settings.downloadDirectory}</span>
          <button className="td-secondary-btn" onClick={onPickDownloadDir}>
            {isArabic ? 'تغيير' : 'Change'}
          </button>
        </div>
      </section>

      <section className="td-card">
        <h3>{isArabic ? 'المظهر واللغة' : 'Appearance & Language'}</h3>
        <div className="td-setting-row">
          <span>{isArabic ? 'اللغة' : 'Language'}</span>
          <select
            value={settings.language}
            onChange={(e) =>
              onUpdateSettings({ language: e.target.value as 'en' | 'ar' })
            }
          >
            <option value="en">English</option>
            <option value="ar">العربية</option>
          </select>
        </div>
        <div className="td-setting-row">
          <span>{isArabic ? 'المظهر' : 'Theme'}</span>
          <select
            value={settings.themeMode}
            onChange={(e) =>
              onUpdateSettings({ themeMode: e.target.value as 'dark' | 'light' })
            }
          >
            <option value="dark">{isArabic ? 'داكن' : 'Dark'}</option>
            <option value="light">{isArabic ? 'فاتح' : 'Light'}</option>
          </select>
        </div>
      </section>

      <section className="td-card">
        <h3>{isArabic ? 'حول التطبيق' : 'About App'}</h3>
        <div className="td-setting-row">
          <span>TeleDrive Desktop</span>
          <span className="td-muted">v0.0.2 · TDLib: {tdlibAvailable ? 'Linked' : 'Local Vault'}</span>
        </div>
      </section>
    </div>
  );
}
