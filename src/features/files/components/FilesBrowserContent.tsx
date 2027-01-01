import { Image } from 'expo-image';
import {
  Archive,
  Check,
  FileText,
  Film,
  Folder,
  FolderOpen,
  Image as ImageIcon,
  MoreVertical,
  Music,
} from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppI18n } from '@/core/i18n';
import {
  TeleDriveIcons,
  TeleDriveRadii,
  TeleDriveSpacing,
  TeleDriveTypography,
  useTeleDriveTheme,
} from '@/ui/tokens';
import { FilesFileNode, FilesFolderNode, FilesViewMode } from '../types';

export interface FilesBrowserContentProps {
  viewMode: FilesViewMode;
  folders: FilesFolderNode[];
  files: FilesFileNode[];
  selectedIds: string[];
  searchQuery: string;
  onOpenFolder: (folder: FilesFolderNode) => void;
  onFolderMenu: (folder: FilesFolderNode) => void;
  onOpenFile: (file: FilesFileNode) => void;
  onFileMenu: (file: FilesFileNode) => void;
  onToggleSelect: (id: string) => void;
  /** Long press: select the item and open its context menu. */
  onFolderLongPress?: (folder: FilesFolderNode) => void;
  onFileLongPress?: (file: FilesFileNode) => void;
}

function renderFileVisual(file: FilesFileNode, iconColor: string) {
  if (file.category === 'images' && file.thumbnailUri) {
    return (
      <Image
        source={{ uri: file.thumbnailUri }}
        style={styles.thumbnail}
        contentFit="cover"
      />
    );
  }
  const props = {
    size: TeleDriveIcons.size.md,
    color: iconColor,
    strokeWidth: TeleDriveIcons.strokeWidth,
  };
  switch (file.category) {
    case 'images':
      return <ImageIcon {...props} />;
    case 'videos':
      return <Film {...props} />;
    case 'audio':
      return <Music {...props} />;
    case 'archives':
      return <Archive {...props} />;
    default:
      return <FileText {...props} />;
  }
}

export function FilesBrowserContent({
  viewMode,
  folders,
  files,
  selectedIds,
  searchQuery,
  onOpenFolder,
  onFolderMenu,
  onOpenFile,
  onFileMenu,
  onToggleSelect,
  onFolderLongPress,
  onFileLongPress,
}: FilesBrowserContentProps) {
  const theme = useTeleDriveTheme();
  const { rtl, t } = useAppI18n();
  const selectionMode = selectedIds.length > 0;

  if (folders.length === 0 && files.length === 0) {
    return (
      <View style={styles.emptyBox}>
        <FolderOpen
          size={28}
          color={theme.textMuted}
          strokeWidth={TeleDriveIcons.strokeWidth}
        />
        <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>
          {searchQuery ? t.home.noResultsTitle : t.files.emptyTitle}
        </Text>
        <Text style={[styles.emptyBody, { color: theme.textMuted }]}>
          {searchQuery
            ? t.home.noResultsBody(searchQuery)
            : t.files.emptyBody}
        </Text>
      </View>
    );
  }

  if (viewMode === 'grid') {
    return (
      <View style={styles.sections}>
        {folders.length > 0 ? (
          <View style={styles.section}>
            <Text style={[styles.sectionLabel, { color: theme.accentSecondary, textAlign: rtl ? 'right' : 'left' }]}>
              {t.home.foldersTitle}
            </Text>
            <View style={[styles.grid, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              {folders.map((folder) => {
                const selected = selectedIds.includes(folder.id);
                return (
                  <View
                    key={folder.id}
                    style={[
                      styles.gridTile,
                      {
                        backgroundColor: selected ? theme.accentTint : theme.surface,
                        borderColor: selected ? theme.borderAccent : theme.borderSubtle,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.gridTop,
                        { flexDirection: rtl ? 'row-reverse' : 'row' },
                      ]}
                    >
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={folder.name}
                        accessibilityState={{ selected }}
                        delayLongPress={350}
                        onPress={() =>
                          selectionMode ? onToggleSelect(folder.id) : onOpenFolder(folder)
                        }
                        onLongPress={() => (onFolderLongPress ? onFolderLongPress(folder) : onToggleSelect(folder.id))}
                        style={({ pressed }) => [
                          styles.folderBadge,
                          {
                            backgroundColor: selected ? theme.accent : theme.goldTint,
                            borderColor: selected ? theme.accentSecondary : theme.borderSubtle,
                          },
                          pressed && { opacity: 0.72 },
                        ]}
                      >
                        {selected ? (
                          <Check
                            size={16}
                            color={theme.onAccent}
                            strokeWidth={TeleDriveIcons.strokeWidth}
                          />
                        ) : (
                          <Folder
                            size={18}
                            color={theme.accentSecondary}
                            strokeWidth={TeleDriveIcons.strokeWidth}
                          />
                        )}
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`${folder.name} options`}
                        hitSlop={8}
                        onPress={() => onFolderMenu(folder)}
                        style={({ pressed }) => [
                          styles.menuBtn,
                          pressed && { backgroundColor: theme.surfaceMuted },
                        ]}
                      >
                        <MoreVertical
                          size={16}
                          color={theme.textMuted}
                          strokeWidth={TeleDriveIcons.strokeWidth}
                        />
                      </Pressable>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={folder.name}
                      accessibilityState={{ selected }}
                      delayLongPress={350}
                      onPress={() =>
                        selectionMode ? onToggleSelect(folder.id) : onOpenFolder(folder)
                      }
                      onLongPress={() => (onFolderLongPress ? onFolderLongPress(folder) : onToggleSelect(folder.id))}
                      style={({ pressed }) => [pressed && { opacity: 0.72 }]}
                    >
                      <Text
                        numberOfLines={1}
                        style={[styles.tileTitle, { color: theme.textPrimary, textAlign: rtl ? 'right' : 'left' }]}
                      >
                        {folder.name}
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={[styles.tileMeta, { color: theme.textMuted, textAlign: rtl ? 'right' : 'left' }]}
                      >
                        {t.home.itemsCount(folder.itemCount)}
                      </Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}

        {files.length > 0 ? (
          <View style={styles.section}>
            <Text style={[styles.sectionLabel, { color: theme.accentSecondary, textAlign: rtl ? 'right' : 'left' }]}>
              {t.files.title}
            </Text>
            <View style={[styles.grid, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
              {files.map((file) => {
                const selected = selectedIds.includes(file.id);
                return (
                  <View
                    key={file.id}
                    style={[
                      styles.gridTile,
                      {
                        backgroundColor: selected ? theme.accentTint : theme.surface,
                        borderColor: selected ? theme.borderAccent : theme.borderSubtle,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.gridTop,
                        { flexDirection: rtl ? 'row-reverse' : 'row' },
                      ]}
                    >
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`${file.name}.${file.extension}`}
                        accessibilityState={{ selected }}
                        delayLongPress={350}
                        onPress={() =>
                          selectionMode ? onToggleSelect(file.id) : onOpenFile(file)
                        }
                        onLongPress={() => (onFileLongPress ? onFileLongPress(file) : onToggleSelect(file.id))}
                        style={({ pressed }) => [
                          styles.fileBadge,
                          { backgroundColor: selected ? theme.accent : theme.surfaceElevated },
                          pressed && { opacity: 0.72 },
                        ]}
                      >
                        {selected ? (
                          <Check
                            size={16}
                            color={theme.onAccent}
                            strokeWidth={TeleDriveIcons.strokeWidth}
                          />
                        ) : (
                          renderFileVisual(file, theme.accent)
                        )}
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`${file.name} options`}
                        hitSlop={8}
                        onPress={() => onFileMenu(file)}
                        style={({ pressed }) => [
                          styles.menuBtn,
                          pressed && { backgroundColor: theme.surfaceMuted },
                        ]}
                      >
                        <MoreVertical
                          size={16}
                          color={theme.textMuted}
                          strokeWidth={TeleDriveIcons.strokeWidth}
                        />
                      </Pressable>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`${file.name}.${file.extension}`}
                      accessibilityState={{ selected }}
                      delayLongPress={350}
                      onPress={() =>
                        selectionMode ? onToggleSelect(file.id) : onOpenFile(file)
                      }
                      onLongPress={() => (onFileLongPress ? onFileLongPress(file) : onToggleSelect(file.id))}
                      style={({ pressed }) => [pressed && { opacity: 0.72 }]}
                    >
                      <Text
                        numberOfLines={1}
                        style={[styles.tileTitle, { color: theme.textPrimary, textAlign: rtl ? 'right' : 'left' }]}
                      >
                        {file.name}.{file.extension}
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={[styles.tileMeta, { color: theme.textMuted, textAlign: rtl ? 'right' : 'left' }]}
                      >
                        {file.sizeLabel} · {file.modifiedAt}
                      </Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}
      </View>
    );
  }

  return (
    <View style={styles.sections}>
      {folders.length > 0 ? (
        <View style={styles.section}>
          <Text style={[styles.sectionLabel, { color: theme.accentSecondary, textAlign: rtl ? 'right' : 'left' }]}>
            {t.home.foldersTitle}
          </Text>
          <View style={styles.list}>
            {folders.map((folder) => {
              const selected = selectedIds.includes(folder.id);
              return (
                <View
                  key={folder.id}
                  style={[
                    styles.listRow,
                    {
                      flexDirection: rtl ? 'row-reverse' : 'row',
                      backgroundColor: selected ? theme.accentTint : theme.surface,
                      borderColor: selected ? theme.borderAccent : theme.borderSubtle,
                    },
                  ]}
                >
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={folder.name}
                    accessibilityState={{ selected }}
                    delayLongPress={350}
                    onPress={() =>
                      selectionMode ? onToggleSelect(folder.id) : onOpenFolder(folder)
                    }
                    onLongPress={() => (onFolderLongPress ? onFolderLongPress(folder) : onToggleSelect(folder.id))}
                    style={({ pressed }) => [
                      styles.rowMain,
                      { flexDirection: rtl ? 'row-reverse' : 'row' },
                      pressed && { opacity: 0.72 },
                    ]}
                  >
                    <View
                      style={[
                        styles.folderBadge,
                        {
                          backgroundColor: selected ? theme.accent : theme.goldTint,
                          borderColor: selected ? theme.accentSecondary : theme.borderSubtle,
                        },
                      ]}
                    >
                      {selected ? (
                        <Check
                          size={16}
                          color={theme.onAccent}
                          strokeWidth={TeleDriveIcons.strokeWidth}
                        />
                      ) : (
                        <Folder
                          size={18}
                          color={theme.accentSecondary}
                          strokeWidth={TeleDriveIcons.strokeWidth}
                        />
                      )}
                    </View>
                    <View style={styles.rowInfo}>
                      <Text
                        numberOfLines={1}
                        style={[styles.tileTitle, { color: theme.textPrimary, textAlign: rtl ? 'right' : 'left' }]}
                      >
                        {folder.name}
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={[styles.tileMeta, { color: theme.textMuted, textAlign: rtl ? 'right' : 'left' }]}
                      >
                        {folder.modifiedAt}
                      </Text>
                    </View>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${folder.name} options`}
                    hitSlop={8}
                    onPress={() => onFolderMenu(folder)}
                    style={({ pressed }) => [
                      styles.menuBtn,
                      pressed && { backgroundColor: theme.surfaceMuted },
                    ]}
                  >
                    <MoreVertical
                      size={18}
                      color={theme.textMuted}
                      strokeWidth={TeleDriveIcons.strokeWidth}
                    />
                  </Pressable>
                </View>
              );
            })}
          </View>
        </View>
      ) : null}

      {files.length > 0 ? (
        <View style={styles.section}>
          <Text style={[styles.sectionLabel, { color: theme.accentSecondary, textAlign: rtl ? 'right' : 'left' }]}>
            {t.files.title}
          </Text>
          <View style={styles.list}>
            {files.map((file) => {
              const selected = selectedIds.includes(file.id);
              return (
                <View
                  key={file.id}
                  style={[
                    styles.listRow,
                    {
                      flexDirection: rtl ? 'row-reverse' : 'row',
                      backgroundColor: selected ? theme.accentTint : theme.surface,
                      borderColor: selected ? theme.borderAccent : theme.borderSubtle,
                    },
                  ]}
                >
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${file.name}.${file.extension}`}
                    accessibilityState={{ selected }}
                    delayLongPress={350}
                    onPress={() =>
                      selectionMode ? onToggleSelect(file.id) : onOpenFile(file)
                    }
                    onLongPress={() => (onFileLongPress ? onFileLongPress(file) : onToggleSelect(file.id))}
                    style={({ pressed }) => [
                      styles.rowMain,
                      { flexDirection: rtl ? 'row-reverse' : 'row' },
                      pressed && { opacity: 0.72 },
                    ]}
                  >
                    <View
                      style={[
                        styles.fileBadge,
                        { backgroundColor: selected ? theme.accent : theme.surfaceElevated },
                      ]}
                    >
                      {selected ? (
                        <Check
                          size={16}
                          color={theme.onAccent}
                          strokeWidth={TeleDriveIcons.strokeWidth}
                        />
                      ) : (
                        renderFileVisual(file, theme.accent)
                      )}
                    </View>
                    <View style={styles.rowInfo}>
                      <Text
                        numberOfLines={1}
                        style={[styles.tileTitle, { color: theme.textPrimary, textAlign: rtl ? 'right' : 'left' }]}
                      >
                        {file.name}.{file.extension}
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={[styles.tileMeta, { color: theme.textMuted, textAlign: rtl ? 'right' : 'left' }]}
                      >
                        {file.sizeLabel} · {file.modifiedAt}
                      </Text>
                    </View>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${file.name} options`}
                    hitSlop={8}
                    onPress={() => onFileMenu(file)}
                    style={({ pressed }) => [
                      styles.menuBtn,
                      pressed && { backgroundColor: theme.surfaceMuted },
                    ]}
                  >
                    <MoreVertical
                      size={18}
                      color={theme.textMuted}
                      strokeWidth={TeleDriveIcons.strokeWidth}
                    />
                  </Pressable>
                </View>
              );
            })}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  sections: {
    gap: TeleDriveSpacing.md,
  },
  section: {
    gap: TeleDriveSpacing.xs,
  },
  sectionLabel: {
    ...TeleDriveTypography.caption,
    fontWeight: '600',
    writingDirection: 'auto',
  },
  list: {
    gap: TeleDriveSpacing.xs,
  },
  listRow: {
    alignItems: 'center',
    gap: TeleDriveSpacing.xs,
    padding: TeleDriveSpacing.sm,
    borderRadius: TeleDriveRadii.md,
    borderWidth: 1,
  },
  rowMain: {
    flex: 1,
    alignItems: 'center',
    gap: TeleDriveSpacing.sm,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: TeleDriveSpacing.xs,
  },
  gridTile: {
    width: '48.7%',
    padding: TeleDriveSpacing.sm,
    borderRadius: TeleDriveRadii.md,
    borderWidth: 1,
    gap: 6,
  },
  gridTop: {
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  folderBadge: {
    width: 36,
    height: 36,
    borderRadius: TeleDriveRadii.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fileBadge: {
    width: 36,
    height: 36,
    borderRadius: TeleDriveRadii.sm,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumbnail: {
    width: '100%',
    height: '100%',
  },
  rowInfo: {
    flex: 1,
    gap: 2,
  },
  tileTitle: {
    ...TeleDriveTypography.headline,
    writingDirection: 'auto',
  },
  tileMeta: {
    ...TeleDriveTypography.caption,
    fontVariant: ['tabular-nums'],
    writingDirection: 'auto',
  },
  menuBtn: {
    width: 32,
    height: 32,
    borderRadius: TeleDriveRadii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBox: {
    paddingVertical: TeleDriveSpacing.xl,
    paddingHorizontal: TeleDriveSpacing.md,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: {
    ...TeleDriveTypography.headline,
    marginTop: 4,
    textAlign: 'center',
  },
  emptyBody: {
    ...TeleDriveTypography.caption,
    textAlign: 'center',
  },
});
