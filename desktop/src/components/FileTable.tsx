import { Download, FileText, Trash2 } from 'lucide-react';
import React from 'react';

import type { DesktopStoredFile } from '../platform/ipcTypes';

interface FileTableProps {
  files: DesktopStoredFile[];
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  onDownload: (id: string) => void;
  onDelete: (ids: string[]) => void;
  isArabic: boolean;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function FileTable({
  files,
  selectedIds,
  onToggleSelect,
  onDownload,
  onDelete,
  isArabic,
}: FileTableProps) {
  if (files.length === 0) {
    return (
      <div className="td-empty">
        <FileText size={34} />
        <p>{isArabic ? 'اسحب الملفات هنا أو اضغط رفع ملفات للبدء.' : 'Drag and drop files here or click Upload files.'}</p>
      </div>
    );
  }

  return (
    <table className="td-table">
      <thead>
        <tr>
          <th style={{ width: 36 }} />
          <th>{isArabic ? 'الاسم' : 'Name'}</th>
          <th>{isArabic ? 'الحجم' : 'Size'}</th>
          <th>{isArabic ? 'التاريخ' : 'Modified'}</th>
          <th style={{ width: 110 }}>{isArabic ? 'إجراءات' : 'Actions'}</th>
        </tr>
      </thead>
      <tbody>
        {files.map((file) => {
          const checked = selectedIds.has(file.id);
          return (
            <tr key={file.id} className={checked ? 'selected' : ''}>
              <td>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => onToggleSelect(file.id)}
                />
              </td>
              <td>{`${file.name}.${file.extension}`}</td>
              <td>{formatSize(file.sizeBytes)}</td>
              <td>{new Date(file.modifiedAt).toLocaleDateString()}</td>
              <td>
                <div className="td-row-actions">
                  <button
                    className="td-icon-btn"
                    title={isArabic ? 'تنزيل' : 'Download'}
                    onClick={() => onDownload(file.id)}
                  >
                    <Download size={15} />
                  </button>
                  <button
                    className="td-icon-btn danger"
                    title={isArabic ? 'حذف' : 'Delete'}
                    onClick={() => onDelete([file.id])}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
