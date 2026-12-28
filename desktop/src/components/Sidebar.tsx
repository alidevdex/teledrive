import { Clock, Folder, Settings, Upload } from 'lucide-react';
import React from 'react';

export type DesktopNavRoute = 'files' | 'recent' | 'settings';

interface SidebarProps {
  active: DesktopNavRoute;
  onSelect: (route: DesktopNavRoute) => void;
  onUploadClick: () => void;
  fileCount: number;
  isArabic: boolean;
}

export function Sidebar({
  active,
  onSelect,
  onUploadClick,
  fileCount,
  isArabic,
}: SidebarProps) {
  const navItems: { key: DesktopNavRoute; label: string; icon: React.ReactNode }[] = [
    { key: 'files', label: isArabic ? 'الملفات' : 'Files', icon: <Folder size={18} /> },
    { key: 'recent', label: isArabic ? 'الأخيرة' : 'Recent', icon: <Clock size={18} /> },
    { key: 'settings', label: isArabic ? 'الإعدادات' : 'Settings', icon: <Settings size={18} /> },
  ];

  return (
    <aside className="td-sidebar">
      <div className="td-brand">
        <div className="td-brand-dot" />
        <span className="td-brand-title">TeleDrive</span>
      </div>

      <button className="td-primary-btn" onClick={onUploadClick}>
        <Upload size={16} />
        <span>{isArabic ? 'رفع ملفات' : 'Upload files'}</span>
      </button>

      <nav className="td-nav">
        {navItems.map((item) => (
          <button
            key={item.key}
            className={`td-nav-item ${active === item.key ? 'active' : ''}`}
            onClick={() => onSelect(item.key)}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      <div className="td-sidebar-footer">
        <span>{isArabic ? `${fileCount} ملف مشفّر` : `${fileCount} encrypted files`}</span>
      </div>
    </aside>
  );
}
