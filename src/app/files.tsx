import { router, useLocalSearchParams } from 'expo-router';
import {
  ArrowDownToLine,
  ArrowUpDown,
  FolderInput,
  FolderOpen,
  Info,
  LayoutGrid,
  List,
  Pencil,
  Share2,
  Trash2,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useTeleDriveState } from '@/core/AppStateProvider';
import { formatFileSize, formatShortDate } from '@/core/format';
import { useAppI18n } from '@/core/i18n';
import {
  FileActionMode,
  FileActionSheets,
  FileActionTarget,
  FilesBrowserContent,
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
  LiquidGlassBackdrop,
  ScreenHeader,
  TeleDriveBottomNav,
  TeleDriveUploadAction,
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
  const { isArabic, rtl, t } = useAppI18n();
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
  const [contextTarget, setContextTarget] = useState<
    { kind: 'folder'; item: FilesFolderNode } | { kind: 'file'; item: FilesFileNode } | null
  >(null);
  const [actionTarget, setActionTarget] = useState<FileActionTarget | null>(null);
  const [actionMode, setActionMode] = useState<FileActionMode>(null);

  const {
    account,
    settings,
    folders: storedFolders,
    files: storedFiles,
    openFile,
    downloadFile,
    shareFile,
    deleteFile,
    deleteFolder,
  } = useTeleDriveState();

  const promptSignInForDownload = () => {
    Alert.alert(
      t.files.downloadUnavailableTitle,
      t.files.downloadUnavailableBody,
      [
        { text: t.actions.cancel, style: 'cancel' },
        { text: t.uploadMenu.signIn, onPress: () => router.push('/auth') },
      ],
    );
  };

  const handleDownloadFile = async (fileItem: FilesFileNode) => {
    if (!account.connected) {
      promptSignInForDownload();
      return;
    }
    try {
      await downloadFile(fileItem.id);
    } catch (error) {
      Alert.alert(
        t.files.downloadFailedTitle,
        error instanceof Error ? error.message : t.files.downloadFailedTitle,
      );
    }
  };

  const handleBulkDownload = async () => {
    if (!account.connected) {
      promptSignInForDownload();
      setSelectedIds([]);
      return;
    }
    const fileIds = selectedIds.filter((id) =>
      storedFiles.some((f) => f.id === id),
    );
    setSelectedIds([]);
    if (fileIds.length === 0) return;

    let lastError: string | null = null;
    for (const id of fileIds) {
      try {
        await downloadFile(id);
      } catch (error) {
        lastError =
          error instanceof Error ? error.message : t.files.downloadFailedTitle;
      }
    }
    if (lastError) {
      Alert.alert(t.files.downloadFailedTitle, lastError);
    }
  };

  const handleBulkDelete = () => {
    const idsToDelete = [...selectedIds];
    if (idsToDelete.length === 0) return;
    Alert.alert(
      t.actions.delete,
      isArabic
        ? `هل تريد حذف ${idsToDelete.length} عناصر محددة؟`
        : `Delete ${idsToDelete.length} selected ${idsToDelete.length === 1 ? 'item' : 'items'}?`,
      [
        { text: t.actions.cancel, style: 'cancel' },
        {
          text: t.actions.delete,
          style: 'destructive',
          onPress: () => {
            void (async () => {
              const folderIds = new Set(storedFolders.map((f) => f.id));
              for (const id of idsToDelete) {
                if (folderIds.has(id)) {
                  await deleteFolder(id);
                } else {
                  await deleteFile(id);
                }
              }
              setSelectedIds([]);
            })();
          },
        },
      ],
    );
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
      <LiquidGlassBackdrop style={styles.backdrop}>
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
                onNavigateRoot={() => setFolderTrailIds([])}
                onNavigateFolder={(id) => {
                  const idx = folderTrailIds.indexOf(id);
                  if (idx >= 0) setFolderTrailIds(folderTrailIds.slice(0, idx + 1));
                }}
                onBack={() => setFolderTrailIds((prev) => prev.slice(0, -1))}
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
            selectedIds={selectedIds}
            searchQuery={searchQuery}
            onOpenFolder={(folder) => setFolderTrailIds((prev) => [...prev, folder.id])}
            onFolderMenu={(item) => setContextTarget({ kind: 'folder', item })}
            onOpenFile={(item) => setContextTarget({ kind: 'file', item })}
            onFileMenu={(item) => setContextTarget({ kind: 'file', item })}
            onToggleSelect={toggleSelect}
          />
        </ScrollView>
      </LiquidGlassBackdrop>

      {/* Independent Google Drive-style Upload FAB & Action Menu */}
      {selectedIds.length === 0 ? (
        <TeleDriveUploadAction currentFolderId={currentFolderId} />
      ) : null}

      {/* 7. 4-Destination Floating Navigation (Files active) or Selection Bar */}
      {selectedIds.length > 0 ? (
        <FloatingSelectionBar
          selectedCount={selectedIds.length}
          selectedLabel={t.files.selected}
          onSelectAll={() =>
            setSelectedIds([
              ...visibleFolders.map((f) => f.id),
              ...visibleFiles.map((f) => f.id),
            ])
          }
          onClear={() => setSelectedIds([])}
          actions={[
            {
              key: 'download',
              label: t.actions.download,
              icon: (
                <ArrowDownToLine
                  size={18}
                  color={theme.accent}
                  strokeWidth={TeleDriveIcons.strokeWidth}
                />
              ),
              onPress: () => {
                void handleBulkDownload();
              },
            },
            {
              key: 'delete',
              label: t.actions.delete,
              destructive: true,
              icon: (
                <Trash2
                  size={18}
                  color={theme.danger}
                  strokeWidth={TeleDriveIcons.strokeWidth}
                />
              ),
              onPress: handleBulkDelete,
            },
          ]}
        />
      ) : (
        <TeleDriveBottomNav activeKey="files" />
      )}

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

      {/* File / Folder Context Menu Sheet */}
      <GlassModalSheet
        visible={contextTarget !== null}
        title={
          contextTarget
            ? contextTarget.kind === 'file'
              ? `${contextTarget.item.name}.${contextTarget.item.extension}`
              : contextTarget.item.name
            : undefined
        }
        onClose={() => setContextTarget(null)}
      >
        {contextTarget ? (
          <GlassContextMenu
            items={[
              {
                key: 'open',
                label: t.actions.open,
                icon: (
                  <FolderOpen
                    size={16}
                    color={theme.accent}
                    strokeWidth={TeleDriveIcons.strokeWidth}
                  />
                ),
                onPress: () => {
                  const target = contextTarget;
                  setContextTarget(null);
                  if (target.kind === 'folder') {
                    setFolderTrailIds((prev) => [...prev, target.item.id]);
                  } else {
                    void openFile(target.item.id).catch((error) => {
                      Alert.alert(
                        t.files.downloadFailedTitle,
                        error instanceof Error
                          ? error.message
                          : t.files.downloadFailedTitle,
                      );
                    });
                  }
                },
              },
              ...(contextTarget.kind === 'file'
                ? [
                    {
                      key: 'download',
                      label: t.actions.download,
                      icon: (
                        <ArrowDownToLine
                          size={16}
                          color={theme.accent}
                          strokeWidth={TeleDriveIcons.strokeWidth}
                        />
                      ),
                      onPress: () => {
                        const fileItem = contextTarget.item;
                        setContextTarget(null);
                        void handleDownloadFile(fileItem);
                      },
                    },
                    {
                      key: 'share',
                      label: isArabic ? 'مشاركة' : 'Share',
                      icon: (
                        <Share2
                          size={16}
                          color={theme.accentSecondary}
                          strokeWidth={TeleDriveIcons.strokeWidth}
                        />
                      ),
                      onPress: () => {
                        const fileItem = contextTarget.item;
                        setContextTarget(null);
                        void shareFile(fileItem.id).catch((error) => {
                          Alert.alert(
                            t.files.downloadFailedTitle,
                            error instanceof Error
                              ? error.message
                              : t.files.downloadFailedTitle,
                          );
                        });
                      },
                    },
                  ]
                : []),
              {
                key: 'rename',
                label: t.actions.rename,
                icon: (
                  <Pencil
                    size={16}
                    color={theme.accentSecondary}
                    strokeWidth={TeleDriveIcons.strokeWidth}
                  />
                ),
                onPress: () => {
                  setActionTarget({
                    kind: contextTarget.kind,
                    id: contextTarget.item.id,
                  });
                  setActionMode('rename');
                  setContextTarget(null);
                },
              },
              {
                key: 'move',
                label: t.actions.move,
                icon: (
                  <FolderInput
                    size={16}
                    color={theme.accentSecondary}
                    strokeWidth={TeleDriveIcons.strokeWidth}
                  />
                ),
                onPress: () => {
                  setActionTarget({
                    kind: contextTarget.kind,
                    id: contextTarget.item.id,
                  });
                  setActionMode('move');
                  setContextTarget(null);
                },
              },
              {
                key: 'details',
                label: t.actions.details,
                icon: (
                  <Info
                    size={16}
                    color={theme.accentSecondary}
                    strokeWidth={TeleDriveIcons.strokeWidth}
                  />
                ),
                onPress: () => {
                  setActionTarget({
                    kind: contextTarget.kind,
                    id: contextTarget.item.id,
                  });
                  setActionMode('details');
                  setContextTarget(null);
                },
              },
              {
                key: 'delete',
                label: t.actions.delete,
                destructive: true,
                icon: (
                  <Trash2
                    size={16}
                    color={theme.danger}
                    strokeWidth={TeleDriveIcons.strokeWidth}
                  />
                ),
                onPress: () => {
                  const target = contextTarget;
                  setContextTarget(null);
                  const displayName =
                    target.kind === 'folder'
                      ? target.item.name
                      : `${target.item.name}.${target.item.extension}`;
                  Alert.alert(t.actions.delete, displayName, [
                    { text: t.actions.cancel, style: 'cancel' },
                    {
                      text: t.actions.delete,
                      style: 'destructive',
                      onPress: () => {
                        if (target.kind === 'folder') {
                          void deleteFolder(target.item.id);
                        } else {
                          void deleteFile(target.item.id);
                        }
                      },
                    },
                  ]);
                },
              },
            ]}
          />
        ) : null}
      </GlassModalSheet>

      <FileActionSheets
        target={actionTarget}
        mode={actionMode}
        onClose={() => {
          setActionMode(null);
          setActionTarget(null);
        }}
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
