import {
  Archive,
  FileText,
  Film,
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
import { HomeFileItem } from '../types';

export interface RecentFilesListProps {
  files: HomeFileItem[];
  searchQuery: string;
  viewMode?: 'list' | 'grid';
  onOpenFile: (file: HomeFileItem) => void;
  onOpenMenu: (file: HomeFileItem) => void;
  onLongPressFile?: (file: HomeFileItem) => void;
  onAddFiles?: () => void;
}

function renderFileTypeIcon(category: HomeFileItem['category'], color: string) {
  const props = {
    size: TeleDriveIcons.size.md,
    color,
    strokeWidth: TeleDriveIcons.strokeWidth,
  };
  switch (category) {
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

/**
 * Organized list/grid of recent files with a minimal, non-promotional empty state.
 */
export function RecentFilesList({
  files,
  searchQuery,
  viewMode = 'list',
  onOpenFile,
  onOpenMenu,
  onLongPressFile,
  onAddFiles,
}: RecentFilesListProps) {
  const theme = useTeleDriveTheme();
  const { rtl, t } = useAppI18n();

  if (files.length === 0) {
    return (
      <View style={styles.emptyState}>
        <FolderOpen
          size={28}
          color={theme.textMuted}
          strokeWidth={TeleDriveIcons.strokeWidth}
        />
        <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>
          {searchQuery ? t.home.noResultsTitle : t.home.noFilesTitle}
        </Text>
        <Text style={[styles.emptyBody, { color: theme.textMuted }]}>
          {searchQuery
            ? t.home.noResultsBody(searchQuery)
            : t.home.noFilesBody}
        </Text>
        {!searchQuery && onAddFiles ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.home.addFiles}
            onPress={onAddFiles}
            style={({ pressed }) => [
              styles.addBtn,
              {
                backgroundColor: pressed ? theme.surfaceMuted : theme.surfaceElevated,
                borderColor: theme.borderStrong,
              },
            ]}
          >
            <Text style={[styles.addBtnText, { color: theme.textPrimary }]}>
              {t.home.addFiles}
            </Text>
          </Pressable>
        ) : null}
      </View>
    );
  }

  if (viewMode === 'grid') {
    return (
      <View style={[styles.grid, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
        {files.map((file) => (
          <View
            key={file.id}
            style={[
              styles.gridCard,
              {
                backgroundColor: theme.surface,
                borderColor: theme.borderSubtle,
              },
            ]}
          >
            <View
              style={[
                styles.gridHeader,
                { flexDirection: rtl ? 'row-reverse' : 'row' },
              ]}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${file.name}.${file.extension}`}
                onPress={() => onOpenFile(file)}
                delayLongPress={350}
                onLongPress={() => (onLongPressFile ?? onOpenMenu)(file)}
                style={({ pressed }) => [
                  styles.typeBox,
                  { backgroundColor: theme.surfaceElevated },
                  pressed && { opacity: 0.72 },
                ]}
              >
                {renderFileTypeIcon(file.category, theme.accent)}
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${file.name} options`}
                hitSlop={8}
                onPress={() => onOpenMenu(file)}
                style={({ pressed }) => [
                  styles.moreBtn,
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
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${file.name}.${file.extension}`}
              onPress={() => onOpenFile(file)}
              delayLongPress={350}
              onLongPress={() => (onLongPressFile ?? onOpenMenu)(file)}
              style={({ pressed }) => [
                styles.gridBody,
                pressed && { opacity: 0.72 },
              ]}
            >
              <Text
                numberOfLines={1}
                style={[
                  styles.fileName,
                  { color: theme.textPrimary, textAlign: rtl ? 'right' : 'left' },
                ]}
              >
                {file.name}.{file.extension}
              </Text>
              <Text
                numberOfLines={1}
                style={[
                  styles.fileMeta,
                  { color: theme.textMuted, textAlign: rtl ? 'right' : 'left' },
                ]}
              >
                {file.sizeLabel} · {file.modifiedAt}
              </Text>
            </Pressable>
          </View>
        ))}
      </View>
    );
  }

  return (
    <View style={styles.list}>
      {files.map((file) => (
        <View
          key={file.id}
          style={[
            styles.row,
            {
              flexDirection: rtl ? 'row-reverse' : 'row',
              backgroundColor: theme.surface,
              borderColor: theme.borderSubtle,
            },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${file.name}.${file.extension}`}
            onPress={() => onOpenFile(file)}
            delayLongPress={350}
            onLongPress={() => (onLongPressFile ?? onOpenMenu)(file)}
            style={({ pressed }) => [
              styles.rowMain,
              { flexDirection: rtl ? 'row-reverse' : 'row' },
              pressed && { opacity: 0.72 },
            ]}
          >
            <View style={[styles.typeBox, { backgroundColor: theme.surfaceElevated }]}>
              {renderFileTypeIcon(file.category, theme.accent)}
            </View>
            <View style={styles.metaWrap}>
              <Text
                numberOfLines={1}
                style={[styles.fileName, { color: theme.textPrimary, textAlign: rtl ? 'right' : 'left' }]}
              >
                {file.name}.{file.extension}
              </Text>
              <Text
                numberOfLines={1}
                style={[styles.fileMeta, { color: theme.textMuted, textAlign: rtl ? 'right' : 'left' }]}
              >
                {file.sizeLabel} · {file.modifiedAt}
              </Text>
            </View>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${file.name} options`}
            hitSlop={8}
            onPress={() => onOpenMenu(file)}
            style={({ pressed }) => [
              styles.moreBtn,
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
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: TeleDriveSpacing.xs,
  },
  grid: {
    flexWrap: 'wrap',
    gap: 10,
  },
  gridCard: {
    width: '48.2%',
    borderRadius: TeleDriveRadii.md,
    borderWidth: 1,
    padding: TeleDriveSpacing.sm,
    gap: 10,
  },
  gridHeader: {
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  gridBody: {
    gap: 3,
  },
  row: {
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
  typeBox: {
    width: 40,
    height: 40,
    borderRadius: TeleDriveRadii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaWrap: {
    flex: 1,
    gap: 2,
  },
  fileName: {
    ...TeleDriveTypography.headline,
    writingDirection: 'auto',
  },
  fileMeta: {
    ...TeleDriveTypography.caption,
    fontVariant: ['tabular-nums'],
    writingDirection: 'auto',
  },
  moreBtn: {
    width: 40,
    height: 40,
    borderRadius: TeleDriveRadii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyState: {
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
  addBtn: {
    marginTop: TeleDriveSpacing.xs,
    paddingHorizontal: TeleDriveSpacing.md,
    height: 36,
    borderRadius: TeleDriveRadii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtnText: {
    ...TeleDriveTypography.caption,
    fontWeight: '600',
  },
});
