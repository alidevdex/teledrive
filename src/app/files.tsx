import { useLocalSearchParams } from 'expo-router';
import {
  ArrowDownToLine,
  ArrowUpDown,
  FolderInput,
  LayoutGrid,
  List,
  Trash2,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useTeleDriveState } from '@/core/AppStateProvider';
import { formatFileSize, formatShortDate } from '@/core/format';
import { useAppI18n } from '@/core/i18n';
import {
  DeleteConfirmationDialog,
  FileActionMode,
  FileActionSheets,
  FileActionTarget,
  FileContextMenuSheet,
  FilesBrowserContent,
  runBulk,
  selectionAfterBulk,
  summarizeSelection,
  useStoredFileActions,
  FilesFileNode,
  FilesFilterCategory,
  FilesFolderNode,
  FilesSortDirection,
  FilesSortField,
  FilesViewMode,
  FolderBreadcrumbs,
} from '@/features/files';
import { CategoryFilterStrip, HomeSearchBar } from '@/features/home';
import {
  FloatingSelectionBar,
  GlassContextMenu,
  GlassModalSheet,
  ScreenHeader,
  useShellChromeOverrides,
} from '@/ui/components';
import {
  TeleDriveIcons,
  TeleDriveRadii,
  TeleDriveSpacing,
  useTeleDriveTheme,
} from '@/ui/tokens';

const VALID_FILTER_CATEGORIES = new Set<FilesFilterCategory>([
  'all',
  'documents',
  'images',
  'videos',
  'audio',
]);

/**
 * TeleDrive Files Screen
 *
 * Google Drive-inspired folder & file browsing experience with
 * Breadcrumbs, List/Grid toggle, Sorting, Category Filtering,
 * and Cream Liquid Glass floating navigation (`Files` active).
 */
export default function TeleDriveFilesScreen() {
  const theme = useTeleDriveTheme();
  const { rtl, t } = useAppI18n();
  const params = useLocalSearchParams<{ category?: string }>();
  const initialCategory: FilesFilterCategory =
    params.category && VALID_FILTER_CATEGORIES.has(params.category as FilesFilterCategory)
      ? (params.category as FilesFilterCategory)
      : 'all';
  const [viewMode, setViewMode] = useState<FilesViewMode>('list');
  const [sortField, setSortField] = useState<FilesSortField>('name');
  const [sortDirection, setSortDirection] = useState<FilesSortDirection>('asc');
  const [category, setCategory] = useState<FilesFilterCategory>(initialCategory);
  const [prevParamCategory, setPrevParamCategory] = useState<string | undefined>(params.category);
  if (params.category !== prevParamCategory) {
    setPrevParamCategory(params.category);
    if (params.category && VALID_FILTER_CATEGORIES.has(params.category as FilesFilterCategory)) {
      setCategory(params.category as FilesFilterCategory);
    }
  }
  const [searchQuery, setSearchQuery] = useState('');
  const [sortSheetOpen, setSortSheetOpen] = useState(false);
  const [folderTrailIds, setFolderTrailIds] = useState<string[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [contextTarget, setContextTarget] = useState<FileActionTarget | null>(null);
  const [actionTarget, setActionTarget] = useState<FileActionTarget | null>(null);
  const [actionMode, setActionMode] = useState<FileActionMode>(null);
  const [bulkMoveTargets, setBulkMoveTargets] = useState<FileActionTarget[] | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkDeleteError, setBulkDeleteError] = useState<string | null>(null);

  const {
    account,
    folders: storedFolders,
    files: storedFiles,
    downloadFile,
    deleteFile,
    deleteFolder,
  } = useTeleDriveState();
  const storedFileActions = useStoredFileActions();

  const selection = summarizeSelection(selectedIds, storedFiles, storedFolders);
  const validSelectedIds = selectedIds.filter(
    (id) => selection.fileIds.includes(id) || selection.folderIds.includes(id),
  );

  const handleBulkDownload = async () => {
    if (bulkBusy || selection.downloadableFileIds.length === 0) return;
    if (!account.connected) {
      storedFileActions.promptSignIn();
      return;
    }
    setBulkBusy(true);
    try {
      const result = await runBulk(selection.downloadableFileIds, async (id) => {
        await downloadFile(id);
      });
      // Downloaded files leave the selection; folders, not-yet-uploaded
      // files, and failures stay selected so nothing is silently dropped.
      const downloaded = new Set(result.succeededIds);
      setSelectedIds((prev) => prev.filter((id) => !downloaded.has(id)));
      const notDownloaded =
        result.failed.length + selection.undownloadableFileIds.length;
      if (notDownloaded > 0 && result.succeededIds.length > 0) {
        Alert.alert(
          t.files.bulkPartialTitle,
          t.files.bulkPartialBody(result.succeededIds.length, notDownloaded),
        );
      } else if (result.failed.length > 0) {
        const first = result.failed[0]?.error;
        Alert.alert(
          t.files.downloadFailedTitle,
          first instanceof Error ? first.message : t.files.downloadFailedTitle,
        );
      }
    } finally {
      setBulkBusy(false);
    }
  };

  const confirmBulkDelete = async () => {
    if (bulkBusy || selection.total === 0) return;
    setBulkBusy(true);
    setBulkDeleteError(null);
    try {
      const folderIdSet = new Set(selection.folderIds);
      const result = await runBulk(validSelectedIds, async (id) => {
        if (folderIdSet.has(id)) await deleteFolder(id);
        else await deleteFile(id);
      });
      if (result.failed.length === 0) {
        setSelectedIds([]);
        setBulkDeleteOpen(false);
      } else if (result.succeededIds.length > 0) {
        setSelectedIds(selectionAfterBulk(result));
        setBulkDeleteOpen(false);
        Alert.alert(
          t.files.bulkPartialTitle,
          t.files.bulkPartialBody(result.succeededIds.length, result.failed.length),
        );
      } else {
        const first = result.failed[0]?.error;
        setBulkDeleteError(
          first instanceof Error ? first.message : t.actions.deleteFailedTitle,
        );
      }
    } finally {
      setBulkBusy(false);
    }
  };

  const openBulkMove = () => {
    if (bulkBusy || selection.total === 0) return;
    setBulkMoveTargets([
      ...selection.folderIds.map((id) => ({ kind: 'folder' as const, id })),
      ...selection.fileIds.map((id) => ({ kind: 'file' as const, id })),
    ]);
    setActionTarget(null);
    setActionMode('move');
  };

  const allFolders: FilesFolderNode[] = useMemo(
    () =>
      storedFolders.map((f) => ({
        id: f.id,
        parentId: f.parentId,
        name: f.name,
        itemCount: storedFiles.filter((file) => file.folderId === f.id).length,
        modifiedAt: formatShortDate(f.modifiedAt),
        modifiedTimestamp: f.modifiedAt,
      })),
    [storedFolders, storedFiles],
  );

  const allFiles: FilesFileNode[] = useMemo(
    () =>
      storedFiles.map((f) => ({
        id: f.id,
        folderId: f.folderId,
        name: f.name,
        extension: f.extension,
        category: f.category,
        sizeBytes: f.sizeBytes,
        sizeLabel: formatFileSize(f.sizeBytes),
        modifiedAt: formatShortDate(f.modifiedAt),
        modifiedTimestamp: f.modifiedAt,
        lastOpenedTimestamp: f.lastOpenedAt ?? undefined,
      })),
    [storedFiles],
  );

  const currentFolderId =
    folderTrailIds.length > 0 ? folderTrailIds[folderTrailIds.length - 1] : null;

  // Persistent shell (root layout) owns nav + upload; publish folder/selection.
  useShellChromeOverrides({
    uploadFolderId: currentFolderId,
    chromeHidden: selectedIds.length > 0,
  });

  const trail = useMemo(
    () =>
      folderTrailIds
        .map((id) => allFolders.find((f) => f.id === id))
        .filter((f): f is FilesFolderNode => Boolean(f)),
    [allFolders, folderTrailIds],
  );

  const visibleFolders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = allFolders.filter((f) => {
      if (f.parentId !== currentFolderId) return false;
      if (!q) return true;
      return f.name.toLowerCase().includes(q);
    });
    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortField === 'modifiedAt') {
        cmp = a.modifiedTimestamp - b.modifiedTimestamp;
      } else if (sortField === 'lastOpenedAt') {
        cmp = (a.lastOpenedTimestamp ?? a.modifiedTimestamp) - (b.lastOpenedTimestamp ?? b.modifiedTimestamp);
      } else {
        cmp = a.name.localeCompare(b.name);
      }
      return sortDirection === 'asc' ? cmp : -cmp;
    });
  }, [allFolders, currentFolderId, searchQuery, sortField, sortDirection]);

  const visibleFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = allFiles.filter((f) => {
      if (f.folderId !== currentFolderId) return false;
      if (category !== 'all' && f.category !== category) return false;
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        f.extension.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortField === 'name') cmp = a.name.localeCompare(b.name);
      else if (sortField === 'modifiedAt') cmp = a.modifiedTimestamp - b.modifiedTimestamp;
      else if (sortField === 'lastOpenedAt') {
        cmp = (a.lastOpenedTimestamp ?? a.modifiedTimestamp) - (b.lastOpenedTimestamp ?? b.modifiedTimestamp);
      } else if (sortField === 'size') cmp = a.sizeBytes - b.sizeBytes;
      return sortDirection === 'asc' ? cmp : -cmp;
    });
  }, [allFiles, currentFolderId, category, searchQuery, sortField, sortDirection]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  // Long press selects the item (never deselects) and opens its menu.
  const longPressItem = (target: FileActionTarget) => {
    setSelectedIds((prev) => (prev.includes(target.id) ? prev : [...prev, target.id]));
    setContextTarget(target);
  };

  const openFolder = (folderId: string) => {
    setSelectedIds([]);
    setFolderTrailIds((prev) => [...prev, folderId]);
  };

  const applySort = (field: FilesSortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
    setSortSheetOpen(false);
  };

  return (
    <View style={[styles.root, { backgroundColor: theme.bg }]}>
      <View style={styles.backdrop}>
        <ScreenHeader title={t.files.title} />

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <HomeSearchBar
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder={t.files.searchPlaceholder}
          />

          {/* Location Breadcrumbs + Compact Sort & View Controls */}
          <View
            style={[
              styles.locationBar,
              { flexDirection: rtl ? 'row-reverse' : 'row' },
            ]}
          >
            <View style={styles.breadcrumbsWrap}>
              <FolderBreadcrumbs
                trail={trail}
                onNavigateRoot={() => { setSelectedIds([]); setFolderTrailIds([]); }}
                onNavigateFolder={(id) => {
                  const idx = folderTrailIds.indexOf(id);
                  if (idx >= 0) {
                    setSelectedIds([]);
                    setFolderTrailIds(folderTrailIds.slice(0, idx + 1));
                  }
                }}
                onBack={() => {
                  setSelectedIds([]);
                  setFolderTrailIds((prev) => prev.slice(0, -1));
                }}
              />
            </View>
            <View
              style={[
                styles.inlineActions,
                { flexDirection: rtl ? 'row-reverse' : 'row' },
              ]}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.files.sortBy(sortDirection.toUpperCase())}
                onPress={() => setSortSheetOpen(true)}
                style={({ pressed }) => [styles.inlineBtn, pressed && styles.pressed]}
              >
                <ArrowUpDown
                  size={17}
                  color={theme.accentSecondary}
                  strokeWidth={TeleDriveIcons.strokeWidth}
                />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => setViewMode((prev) => (prev === 'list' ? 'grid' : 'list'))}
                style={({ pressed }) => [styles.inlineBtn, pressed && styles.pressed]}
              >
                {viewMode === 'list' ? (
                  <LayoutGrid
                    size={17}
                    color={theme.accentSecondary}
                    strokeWidth={TeleDriveIcons.strokeWidth}
                  />
                ) : (
                  <List
                    size={17}
                    color={theme.accentSecondary}
                    strokeWidth={TeleDriveIcons.strokeWidth}
                  />
                )}
              </Pressable>
            </View>
          </View>

          {/* 6. Category Filtering */}
          <CategoryFilterStrip selected={category} onSelect={setCategory} />

          {/* 4 & 5. Folder & File Display (List / Grid) */}
          <FilesBrowserContent
            viewMode={viewMode}
            folders={visibleFolders}
            files={visibleFiles}
            selectedIds={validSelectedIds}
            searchQuery={searchQuery}
            onOpenFolder={(folder) => openFolder(folder.id)}
            onFolderMenu={(item) => setContextTarget({ kind: 'folder', id: item.id })}
            onOpenFile={(item) => storedFileActions.open(item.id)}
            onFileMenu={(item) => setContextTarget({ kind: 'file', id: item.id })}
            onToggleSelect={toggleSelect}
            onFolderLongPress={(folder) =>
              longPressItem({ kind: 'folder', id: folder.id })
            }
            onFileLongPress={(file) => longPressItem({ kind: 'file', id: file.id })}
          />
        </ScrollView>
      </View>

      {/* Selection bar replaces the persistent shell chrome while selecting */}
      {selection.total > 0 ? (
        <FloatingSelectionBar
          selectedCount={selection.total}
          selectedLabel={t.files.selected}
          totalCount={visibleFolders.length + visibleFiles.length}
          busy={bulkBusy}
          onSelectAll={() =>
            setSelectedIds([
              ...visibleFolders.map((f) => f.id),
              ...visibleFiles.map((f) => f.id),
            ])
          }
          onClear={() => setSelectedIds([])}
          actions={[
            ...(selection.fileIds.length > 0
              ? [
                  {
                    key: 'download',
                    label: t.actions.download,
                    disabled: !selection.canDownload,
                    icon: (
                      <ArrowDownToLine
                        size={20}
                        color={theme.accent}
                        strokeWidth={TeleDriveIcons.strokeWidth}
                      />
                    ),
                    onPress: () => {
                      void handleBulkDownload();
                    },
                  },
                ]
              : []),
            {
              key: 'move',
              label: t.actions.move,
              icon: (
                <FolderInput
                  size={20}
                  color={theme.accent}
                  strokeWidth={TeleDriveIcons.strokeWidth}
                />
              ),
              onPress: openBulkMove,
            },
            {
              key: 'delete',
              label: t.actions.delete,
              destructive: true,
              icon: (
                <Trash2
                  size={20}
                  color={theme.danger}
                  strokeWidth={TeleDriveIcons.strokeWidth}
                />
              ),
              onPress: () => {
                setBulkDeleteError(null);
                setBulkDeleteOpen(true);
              },
            },
          ]}
        />
      ) : null}

      {/* Sort Sheet (Google Drive Order Options) */}
      <GlassModalSheet
        visible={sortSheetOpen}
        title={t.files.sortBy(sortDirection.toUpperCase())}
        onClose={() => setSortSheetOpen(false)}
      >
        <GlassContextMenu
          items={[
            { key: 'name', label: t.files.sortName, onPress: () => applySort('name') },
            { key: 'modifiedAt', label: t.files.sortModified, onPress: () => applySort('modifiedAt') },
            { key: 'lastOpenedAt', label: t.files.sortOpened, onPress: () => applySort('lastOpenedAt') },
            { key: 'size', label: t.files.sortSize, onPress: () => applySort('size') },
          ]}
        />
      </GlassModalSheet>

      {/* File / Folder Context Menu (shared, state-aware, delete confirms) */}
      <FileContextMenuSheet
        target={contextTarget}
        onClose={() => setContextTarget(null)}
        onOpenFolder={openFolder}
        onRequestSheetAction={(mode, target) => {
          setBulkMoveTargets(null);
          setActionTarget(target);
          setActionMode(mode);
        }}
        onDeleted={(deleted) =>
          setSelectedIds((prev) => prev.filter((id) => id !== deleted.id))
        }
      />

      <FileActionSheets
        target={actionTarget}
        mode={actionMode}
        bulkMoveTargets={bulkMoveTargets}
        onBulkMoveComplete={(result) =>
          setSelectedIds(selectionAfterBulk(result))
        }
        onClose={() => {
          setActionMode(null);
          setActionTarget(null);
          setBulkMoveTargets(null);
        }}
      />

      <DeleteConfirmationDialog
        visible={bulkDeleteOpen}
        title={t.actions.deleteItemsTitle(selection.total)}
        body={t.actions.deleteItemsBody(selection.total)}
        busy={bulkBusy}
        errorMessage={bulkDeleteError}
        onCancel={() => {
          if (!bulkBusy) setBulkDeleteOpen(false);
        }}
        onConfirm={() => void confirmBulkDelete()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
  },
  locationBar: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: TeleDriveSpacing.xs,
  },
  breadcrumbsWrap: {
    flex: 1,
  },
  inlineActions: {
    alignItems: 'center',
    gap: 4,
  },
  inlineBtn: {
    width: 34,
    height: 34,
    borderRadius: TeleDriveRadii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.72,
  },
  scrollContent: {
    paddingHorizontal: TeleDriveSpacing.md,
    paddingTop: TeleDriveSpacing.sm,
    paddingBottom: TeleDriveSpacing.floatingNavInset + 72,
    gap: TeleDriveSpacing.md,
  },
});
