import { router } from 'expo-router';
import {
  ArrowDownToLine,
  ArrowUpDown,
  FolderInput,
  FolderOpen,
  Info,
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
} from '@/features/files';
import { CategoryFilterStrip, HomeCategory, HomeSearchBar } from '@/features/home';
import {
  groupRecentFilesByDate,
  RecentFileItem,
  RecentSortOption,
  RecentTimelineList,
} from '@/features/recent';
import {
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

/**
 * TeleDrive Recent Screen
 *
 * Chronological file history grouped into Today, Yesterday,
 * Previous 7 days, and Earlier using actual stored timestamps.
 */
export default function TeleDriveRecentScreen() {
  const theme = useTeleDriveTheme();
  const { isArabic, t } = useAppI18n();
  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState<HomeCategory>('all');
  const [sortOption, setSortOption] = useState<RecentSortOption>('newest');
  const [sortSheetOpen, setSortSheetOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<RecentFileItem | null>(null);
  const [actionTarget, setActionTarget] = useState<FileActionTarget | null>(null);
  const [actionMode, setActionMode] = useState<FileActionMode>(null);

  const {
    account,
    settings,
    files: storedFiles,
    openFile,
    downloadFile,
    shareFile,
    deleteFile,
  } = useTeleDriveState();

  const handleDownloadFile = async (fileItem: RecentFileItem) => {
    if (!account.connected) {
      Alert.alert(
        t.files.downloadUnavailableTitle,
        t.files.downloadUnavailableBody,
        [
          { text: t.actions.cancel, style: 'cancel' },
          { text: t.uploadMenu.signIn, onPress: () => router.push('/auth') },
        ],
      );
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

  const recentFiles: RecentFileItem[] = useMemo(
    () =>
      storedFiles
        .filter((f) => f.lastOpenedAt !== null)
        .map((f) => {
          const ts = f.lastOpenedAt ?? f.modifiedAt;
          return {
            id: f.id,
            name: f.name,
            extension: f.extension,
            category: f.category,
            sizeLabel: formatFileSize(f.sizeBytes),
            timestampMs: ts,
            displayTimeLabel: formatShortDate(ts),
          };
        }),
    [storedFiles],
  );

  const filteredAndSorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = recentFiles.filter((file) => {
      if (category !== 'all' && file.category !== category) return false;
      if (!q) return true;
      return (
        file.name.toLowerCase().includes(q) ||
        file.extension.toLowerCase().includes(q)
      );
    });

    return [...filtered].sort((a, b) => {
      if (sortOption === 'newest') return b.timestampMs - a.timestampMs;
      if (sortOption === 'oldest') return a.timestampMs - b.timestampMs;
      if (sortOption === 'name') return a.name.localeCompare(b.name);
      return a.extension.localeCompare(b.extension);
    });
  }, [recentFiles, searchQuery, category, sortOption]);

  const sections = useMemo(() => {
    if (sortOption === 'newest' || sortOption === 'oldest') {
      const grouped = groupRecentFilesByDate(filteredAndSorted).map((sec) => ({
        ...sec,
        title: t.recent[sec.key],
      }));
      return sortOption === 'oldest' ? [...grouped].reverse() : grouped;
    }
    if (filteredAndSorted.length === 0) return [];
    return [
      {
        key: 'today' as const,
        title: sortOption === 'name' ? t.recent.fileName : t.recent.fileType,
        items: filteredAndSorted,
      },
    ];
  }, [filteredAndSorted, sortOption, t]);

  return (
    <View style={[styles.root, { backgroundColor: theme.bg }]}>
      <LiquidGlassBackdrop style={styles.backdrop}>
        <ScreenHeader
          title={t.recent.title}
          trailing={
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.recent.sortTitle}
              onPress={() => setSortSheetOpen(true)}
              style={({ pressed }) => [styles.sortBtn, pressed && styles.pressed]}
            >
              <ArrowUpDown
                size={18}
                color={theme.accentSecondary}
                strokeWidth={TeleDriveIcons.strokeWidth}
              />
            </Pressable>
          }
        />

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <HomeSearchBar
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder={t.recent.searchPlaceholder}
          />

          <CategoryFilterStrip selected={category} onSelect={setCategory} />

          <RecentTimelineList
            sections={sections}
            searchQuery={searchQuery}
            onOpenFile={(file) => setSelectedFile(file)}
            onOpenMenu={(file) => setSelectedFile(file)}
          />
        </ScrollView>
      </LiquidGlassBackdrop>

      <TeleDriveUploadAction />

      {/* 4-Item Floating Liquid Glass Navigation (Recent active) */}
      <TeleDriveBottomNav activeKey="recent" />

      {/* Sort Sheet */}
      <GlassModalSheet
        visible={sortSheetOpen}
        title={t.recent.sortTitle}
        onClose={() => setSortSheetOpen(false)}
      >
        <GlassContextMenu
          items={[
            {
              key: 'newest',
              label: t.recent.newest,
              onPress: () => {
                setSortOption('newest');
                setSortSheetOpen(false);
              },
            },
            {
              key: 'oldest',
              label: t.recent.oldest,
              onPress: () => {
                setSortOption('oldest');
                setSortSheetOpen(false);
              },
            },
            {
              key: 'name',
              label: t.recent.fileName,
              onPress: () => {
                setSortOption('name');
                setSortSheetOpen(false);
              },
            },
            {
              key: 'type',
              label: t.recent.fileType,
              onPress: () => {
                setSortOption('type');
                setSortSheetOpen(false);
              },
            },
          ]}
        />
      </GlassModalSheet>

      {/* File Context Menu Sheet */}
      <GlassModalSheet
        visible={selectedFile !== null}
        title={selectedFile ? `${selectedFile.name}.${selectedFile.extension}` : undefined}
        onClose={() => setSelectedFile(null)}
      >
        {selectedFile ? (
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
                  const fileItem = selectedFile;
                  setSelectedFile(null);
                  void openFile(fileItem.id).catch((error) => {
                    Alert.alert(
                      t.files.downloadFailedTitle,
                      error instanceof Error
                        ? error.message
                        : t.files.downloadFailedTitle,
                    );
                  });
                },
              },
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
                  const fileItem = selectedFile;
                  setSelectedFile(null);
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
                  const fileItem = selectedFile;
                  setSelectedFile(null);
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
                  setActionTarget({ kind: 'file', id: selectedFile.id });
                  setActionMode('rename');
                  setSelectedFile(null);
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
                  setActionTarget({ kind: 'file', id: selectedFile.id });
                  setActionMode('move');
                  setSelectedFile(null);
                },
              },
              {
                key: 'info',
                label: t.actions.details,
                icon: (
                  <Info
                    size={16}
                    color={theme.accentSecondary}
                    strokeWidth={TeleDriveIcons.strokeWidth}
                  />
                ),
                onPress: () => {
                  setActionTarget({ kind: 'file', id: selectedFile.id });
                  setActionMode('details');
                  setSelectedFile(null);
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
                  const targetFile = selectedFile;
                  setSelectedFile(null);
                  Alert.alert(
                    t.actions.delete,
                    `${targetFile.name}.${targetFile.extension}`,
                    [
                      { text: t.actions.cancel, style: 'cancel' },
                      {
                        text: t.actions.delete,
                        style: 'destructive',
                        onPress: () => {
                          void deleteFile(targetFile.id);
                        },
                      },
                    ],
                  );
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
  sortBtn: {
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
