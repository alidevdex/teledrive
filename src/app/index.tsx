import { Redirect, router } from 'expo-router';
import { ArrowDown, Cloud, LayoutGrid, List, User } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import {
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
import { isWebPreviewMode } from '@/core/webPreviewData';
import {
  FileActionMode,
  FileActionSheets,
  FileActionTarget,
  FileContextMenuSheet,
  useStoredFileActions,
} from '@/features/files';
import {
  HomeFileItem,
  HomeFolderItem,
  HomeQuickAccessGrid,
  HomeSearchBar,
  QuickAccessDestination,
  QuickAccessFolders,
  RecentFilesList,
  StorageOverviewCard,
} from '@/features/home';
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
 * TeleDrive Home Screen — Google Drive-inspired UX with Cream Liquid Glass identity.
 *
 * - Compact Top App Bar (TeleDrive brand mark, update badge when available, profile avatar)
 * - Search Bar
 * - Real Storage Overview (indexed size, file/folder counts, cloud vs local, category bar — no fake quota)
 * - Quick Access shortcuts (All Files, Recent, Images, Videos, Documents, Audio)
 * - Folders (when present) & Recent Files with context menu
 * - Independent Upload FAB & persistent Material 3 bottom navigation bar
 */
export default function TeleDriveHomeScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTeleDriveTheme();
  const { isArabic, rtl, t } = useAppI18n();
  const previewMode = isWebPreviewMode();

  const [searchQuery, setSearchQuery] = useState('');
  const [recentViewMode, setRecentViewMode] = useState<'list' | 'grid'>('list');
  const [selectedFile, setSelectedFile] = useState<HomeFileItem | null>(null);
  const [actionTarget, setActionTarget] = useState<FileActionTarget | null>(null);
  const [actionMode, setActionMode] = useState<FileActionMode>(null);

  const {
    ready,
    onboardingState,
    account,
    folders: storedFolders,
    files: storedFiles,
  } = useTeleDriveState();
  const storedFileActions = useStoredFileActions();
  const { state: updateState, openDialog: openUpdateDialog } = useUpdateManager();
  const showUpdateIndicator = hasCompatibleAvailableUpdate(updateState);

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
      [...storedFiles]
        .sort((a, b) => (b.lastOpenedAt ?? b.modifiedAt) - (a.lastOpenedAt ?? a.modifiedAt))
        .map((f) => ({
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
    if (!q) return files;
    return files.filter(
      (file) =>
        file.name.toLowerCase().includes(q) ||
        file.extension.toLowerCase().includes(q) ||
        file.folderName.toLowerCase().includes(q),
    );
  }, [files, searchQuery]);

  const handleQuickAccess = (dest: QuickAccessDestination) => {
    if (dest === 'all') {
      router.navigate('/files');
    } else if (dest === 'recent') {
      router.navigate('/recent');
    } else {
      router.push({ pathname: '/files', params: { category: dest } });
    }
  };

  if (!ready) {
    return <View style={[styles.root, { backgroundColor: theme.bg }]} />;
  }

  if (!previewMode && !onboardingState.onboardingCompleted) {
    return <Redirect href="/onboarding" />;
  }

  if (!previewMode && !account.connected) {
    return <Redirect href="/auth" />;
  }

  const profileInitial = account.displayName?.trim()?.[0]?.toUpperCase() ?? null;

  return (
    <View style={[styles.root, { backgroundColor: theme.bg }]}>
      <View style={styles.backdrop}>
        {/* Compact Top App Bar */}
        <View
          style={[
            styles.header,
            {
              paddingTop: insets.top + TeleDriveSpacing.xs,
              flexDirection: rtl ? 'row-reverse' : 'row',
            },
          ]}
        >
          <View
            style={[
              styles.brandRow,
              { flexDirection: rtl ? 'row-reverse' : 'row' },
            ]}
          >
            <View style={[styles.brandBadge, { backgroundColor: theme.accentTint }]}>
              <Cloud size={18} color={theme.accent} strokeWidth={TeleDriveIcons.strokeWidth} />
            </View>
            <Text style={[styles.brandTitle, { color: theme.textPrimary }]}>
              TeleDrive
            </Text>
          </View>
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
              onPress={() => router.navigate('/profile')}
              style={({ pressed }) => [
                styles.profileBtn,
                {
                  backgroundColor: theme.surfaceElevated,
                  borderColor: theme.borderSubtle,
                },
                pressed && styles.pressed,
              ]}
            >
              {profileInitial ? (
                <Text style={[styles.avatarInitial, { color: theme.accent }]}>
                  {profileInitial}
                </Text>
              ) : (
                <User
                  size={17}
                  color={theme.accent}
                  strokeWidth={TeleDriveIcons.strokeWidth}
                />
              )}
            </Pressable>
          </View>
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Search Bar */}
          <HomeSearchBar
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder={t.home.searchPlaceholder}
          />

          {/* Real Storage Overview (no fake quota/percentage) */}
          {!searchQuery.trim() ? (
            <StorageOverviewCard
              files={storedFiles}
              folderCount={storedFolders.length}
            />
          ) : null}

          {/* Quick Access Shortcuts */}
          {!searchQuery.trim() ? (
            <View style={styles.section}>
              <Text
                style={[
                  styles.sectionTitle,
                  { color: theme.accentSecondary, textAlign: rtl ? 'right' : 'left' },
                ]}
              >
                {isArabic ? 'وصول سريع' : 'Quick Access'}
              </Text>
              <HomeQuickAccessGrid onSelect={handleQuickAccess} />
            </View>
          ) : null}

          {/* Quick Access Folders (only rendered when real folders exist) */}
          {!searchQuery.trim() && folders.length > 0 ? (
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
                onOpenFolder={() => router.navigate('/files')}
              />
            </View>
          ) : null}

          {/* Recent Files / Minimal Empty State */}
          <View style={styles.section}>
            {files.length > 0 ? (
              <View
                style={[
                  styles.sectionHeaderRow,
                  { flexDirection: rtl ? 'row-reverse' : 'row' },
                ]}
              >
                <Text
                  style={[
                    styles.sectionTitle,
                    { color: theme.accentSecondary, textAlign: rtl ? 'right' : 'left' },
                  ]}
                >
                  {t.home.recentTitle}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    recentViewMode === 'list'
                      ? isArabic
                        ? 'عرض شبكي'
                        : 'Grid view'
                      : isArabic
                        ? 'عرض قائمة'
                        : 'List view'
                  }
                  onPress={() =>
                    setRecentViewMode((prev) => (prev === 'list' ? 'grid' : 'list'))
                  }
                  style={({ pressed }) => [
                    styles.viewToggleBtn,
                    {
                      backgroundColor: pressed ? theme.surfaceMuted : theme.surface,
                      borderColor: theme.borderSubtle,
                    },
                  ]}
                >
                  {recentViewMode === 'list' ? (
                    <LayoutGrid
                      size={16}
                      color={theme.accent}
                      strokeWidth={TeleDriveIcons.strokeWidth}
                    />
                  ) : (
                    <List
                      size={16}
                      color={theme.accent}
                      strokeWidth={TeleDriveIcons.strokeWidth}
                    />
                  )}
                </Pressable>
              </View>
            ) : null}
            <RecentFilesList
              files={filteredFiles}
              searchQuery={searchQuery}
              viewMode={recentViewMode}
              onOpenFile={(file) => {
                if (previewMode) {
                  setActionTarget({ kind: 'file', id: file.id });
                  setActionMode('details');
                } else {
                  storedFileActions.open(file.id);
                }
              }}
              onOpenMenu={(file) => setSelectedFile(file)}
              onLongPressFile={(file) => setSelectedFile(file)}
            />
          </View>
        </ScrollView>
      </View>

      {/* File context menu (shared, state-aware, delete confirms) */}
      <FileContextMenuSheet
        target={selectedFile ? { kind: 'file', id: selectedFile.id } : null}
        onClose={() => setSelectedFile(null)}
        onRequestSheetAction={(mode, target) => {
          setActionTarget(target);
          setActionMode(mode);
        }}
      />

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
  brandRow: {
    alignItems: 'center',
    gap: 10,
  },
  brandBadge: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: {
    ...TeleDriveTypography.titleLarge,
    letterSpacing: -0.3,
  },
  avatarInitial: {
    fontSize: 15,
    fontWeight: '700',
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
  sectionHeaderRow: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: TeleDriveSpacing.sm,
  },
  sectionTitle: {
    ...TeleDriveTypography.callout,
    fontWeight: '600',
    writingDirection: 'auto',
  },
  viewToggleBtn: {
    width: 34,
    height: 34,
    borderRadius: TeleDriveRadii.sm,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
