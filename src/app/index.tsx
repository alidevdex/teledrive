import { Redirect, router } from 'expo-router';
import {
  ArrowDown,
  ArrowDownToLine,
  FolderInput,
  FolderOpen,
  Info,
  Pencil,
  Share2,
  Trash2,
  User,
} from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTeleDriveState } from '@/core/AppStateProvider';
import { formatFileSize, formatShortDate } from '@/core/format';
import { useAppI18n } from '@/core/i18n';
import {
  FileActionMode,
  FileActionSheets,
  FileActionTarget,
} from '@/features/files';
import {
  CategoryFilterStrip,
  HomeCategory,
  HomeFileItem,
  HomeFolderItem,
  HomeSearchBar,
  QuickAccessFolders,
  RecentFilesList,
} from '@/features/home';
import {
  GlassContextMenu,
  GlassModalSheet,
  LiquidGlassBackdrop,
  TeleDriveBottomNav,
  TeleDriveUploadAction,
} from '@/ui/components';
import {
  TeleDriveIcons,
  TeleDriveRadii,
  TeleDriveSpacing,
  TeleDriveTypography,
  useTeleDriveTheme,
} from '@/ui/tokens';
import {
  hasCompatibleAvailableUpdate,
  useUpdateManager,
} from '@/updates';

/**
 * TeleDrive Home Screen
 *
 * Clean, functional cloud storage layout:
 * - Compact Header (TeleDrive title + separated Profile access)
 * - Clean Search Bar
 * - Compact Horizontal Category Filters
 * - Folders (when present) & Recent Files / Minimal Empty State
 * - Independent Cream Upload FAB
 * - 4-Item Floating Liquid Glass Navigation (Home active)
 */
export default function TeleDriveHomeScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTeleDriveTheme();
  const { isArabic, rtl, t } = useAppI18n();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<HomeCategory>('all');
  const [selectedFile, setSelectedFile] = useState<HomeFileItem | null>(null);
  const [actionTarget, setActionTarget] = useState<FileActionTarget | null>(null);
  const [actionMode, setActionMode] = useState<FileActionMode>(null);

  const {
    ready,
    onboardingState,
    account,
    settings,
    authPromptDismissed,
    folders: storedFolders,
    files: storedFiles,
    openFile,
    downloadFile,
    shareFile,
    deleteFile,
  } = useTeleDriveState();
  const { state: updateState, openDialog: openUpdateDialog } = useUpdateManager();
  const showUpdateIndicator = hasCompatibleAvailableUpdate(updateState);

  const handleDownloadFile = async (fileItem: HomeFileItem) => {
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
    const fullName = fileItem.extension
      ? `${fileItem.name}.${fileItem.extension}`
      : fileItem.name;
    try {
      await downloadFile(fileItem.id);
      if (settings.downloadNotifications) {
        Alert.alert(
          t.files.downloadCompleteTitle,
          t.files.downloadCompleteBody(fullName),
        );
      }
    } catch (error) {
      Alert.alert(
        t.files.downloadFailedTitle,
        error instanceof Error ? error.message : t.files.downloadFailedTitle,
      );
    }
  };

  const folders: HomeFolderItem[] = useMemo(
    () =>
      storedFolders.slice(0, 6).map((f) => ({
        id: f.id,
        name: f.name,
        itemCount: storedFiles.filter((file) => file.folderId === f.id).length,
        updatedAt: formatShortDate(f.modifiedAt),
      })),
    [storedFolders, storedFiles],
  );

  const files: HomeFileItem[] = useMemo(
    () =>
      storedFiles.map((f) => ({
        id: f.id,
        name: f.name,
        extension: f.extension,
        category: f.category,
        sizeLabel: formatFileSize(f.sizeBytes),
        modifiedAt: formatShortDate(f.modifiedAt),
        folderName:
          storedFolders.find((fld) => fld.id === f.folderId)?.name ?? t.home.myDrive,
      })),
    [storedFiles, storedFolders, t.home.myDrive],
  );

  const filteredFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return files.filter((file) => {
      const matchesCategory =
        selectedCategory === 'all' || file.category === selectedCategory;
      if (!matchesCategory) return false;
      if (!q) return true;
      return (
        file.name.toLowerCase().includes(q) ||
        file.extension.toLowerCase().includes(q) ||
        file.folderName.toLowerCase().includes(q)
      );
    });
  }, [files, searchQuery, selectedCategory]);

  if (!ready) {
    return <View style={[styles.root, { backgroundColor: theme.bg }]} />;
  }

  if (!onboardingState.onboardingCompleted) {
    return <Redirect href="/onboarding" />;
  }

  if (!account.connected && !authPromptDismissed) {
    return <Redirect href="/auth" />;
  }

  return (
    <View style={[styles.root, { backgroundColor: theme.bg }]}>
      <LiquidGlassBackdrop style={styles.backdrop}>
        {/* Compact Header: Brand + Separated Profile Access */}
        <View
          style={[
            styles.header,
            {
              paddingTop: insets.top + TeleDriveSpacing.xs,
              flexDirection: rtl ? 'row-reverse' : 'row',
            },
          ]}
        >
          <Text style={[styles.brandTitle, { color: theme.textPrimary }]}>
            TeleDrive
          </Text>
          <View
            style={[
              styles.headerActions,
              { flexDirection: rtl ? 'row-reverse' : 'row' },
            ]}
          >
            {showUpdateIndicator ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.updates.screenTitle}
                onPress={openUpdateDialog}
                style={({ pressed }) => [
                  styles.profileBtn,
                  {
                    backgroundColor: theme.accentTint,
                    borderColor: theme.borderAccent,
                  },
                  pressed && styles.pressed,
                ]}
              >
                <ArrowDown
                  size={17}
                  color={theme.accent}
                  strokeWidth={TeleDriveIcons.strokeWidth}
                />
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.profile.title}
              onPress={() => router.push('/profile')}
              style={({ pressed }) => [
                styles.profileBtn,
                {
                  backgroundColor: theme.surfaceElevated,
                  borderColor: theme.borderSubtle,
                },
                pressed && styles.pressed,
              ]}
            >
              <User
                size={17}
                color={theme.accent}
                strokeWidth={TeleDriveIcons.strokeWidth}
              />
            </Pressable>
          </View>
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Clean Search Bar */}
          <HomeSearchBar
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder={t.home.searchPlaceholder}
          />

          {/* Compact Category Filters */}
          <CategoryFilterStrip
            selected={selectedCategory}
            onSelect={setSelectedCategory}
          />

          {/* Quick Access Folders (only rendered when real folders exist) */}
          {folders.length > 0 ? (
            <View style={styles.section}>
              <Text
                style={[
                  styles.sectionTitle,
                  { color: theme.accentSecondary, textAlign: rtl ? 'right' : 'left' },
                ]}
              >
                {t.home.foldersTitle}
              </Text>
              <QuickAccessFolders
                folders={folders}
                onOpenFolder={() => router.push('/files')}
              />
            </View>
          ) : null}

          {/* Recent Files / Minimal Empty State */}
          <View style={styles.section}>
            {files.length > 0 ? (
              <Text
                style={[
                  styles.sectionTitle,
                  { color: theme.accentSecondary, textAlign: rtl ? 'right' : 'left' },
                ]}
              >
                {t.home.recentTitle}
              </Text>
            ) : null}
            <RecentFilesList
              files={filteredFiles}
              searchQuery={searchQuery}
              onOpenFile={(file) => setSelectedFile(file)}
              onOpenMenu={(file) => setSelectedFile(file)}
            />
          </View>
        </ScrollView>
      </LiquidGlassBackdrop>

      {/* Independent Google Drive-style Upload FAB & Action Menu */}
      <TeleDriveUploadAction />

      {/* 4-Item Floating Liquid Glass Navigation (Home always active here) */}
      <TeleDriveBottomNav activeKey="home" />

      {/* File Actions Sheet */}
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
                label: t.actions.fileInfo,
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
                  deleteFile(selectedFile.id);
                  setSelectedFile(null);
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
  header: {
    paddingHorizontal: TeleDriveSpacing.md,
    paddingBottom: TeleDriveSpacing.xs,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerActions: {
    alignItems: 'center',
    gap: TeleDriveSpacing.xs,
  },
  brandTitle: {
    ...TeleDriveTypography.titleLarge,
    letterSpacing: -0.3,
  },
  profileBtn: {
    width: 36,
    height: 36,
    borderRadius: TeleDriveRadii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.78,
  },
  scrollContent: {
    paddingHorizontal: TeleDriveSpacing.md,
    paddingTop: TeleDriveSpacing.xs,
    paddingBottom: TeleDriveSpacing.floatingNavInset + 72,
    gap: TeleDriveSpacing.sm,
  },
  section: {
    gap: TeleDriveSpacing.xs,
  },
  sectionTitle: {
    ...TeleDriveTypography.callout,
    fontWeight: '600',
    writingDirection: 'auto',
  },
});
