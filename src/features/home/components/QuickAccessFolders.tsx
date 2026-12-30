import { Folder, FolderOpen } from 'lucide-react-native';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useAppI18n } from '@/core/i18n';
import {
  TeleDriveIcons,
  TeleDriveRadii,
  TeleDriveSpacing,
  TeleDriveTypography,
  useTeleDriveTheme,
} from '@/ui/tokens';
import { HomeFolderItem } from '../types';

export interface QuickAccessFoldersProps {
  folders: HomeFolderItem[];
  onOpenFolder: (folder: HomeFolderItem) => void;
}

/**
 * Compact Quick Access folder strip with honest empty state when no folders exist yet.
 */
export function QuickAccessFolders({ folders, onOpenFolder }: QuickAccessFoldersProps) {
  const theme = useTeleDriveTheme();
  const { rtl, t } = useAppI18n();

  if (folders.length === 0) {
    return (
      <View
        style={[
          styles.emptyCard,
          {
            flexDirection: rtl ? 'row-reverse' : 'row',
            backgroundColor: theme.surface,
            borderColor: theme.borderSubtle,
          },
        ]}
      >
        <View style={[styles.emptyIcon, { backgroundColor: theme.surfaceElevated }]}>
          <FolderOpen
            size={TeleDriveIcons.size.md}
            color={theme.textMuted}
            strokeWidth={TeleDriveIcons.strokeWidth}
          />
        </View>
        <View style={styles.emptyTextWrap}>
          <Text style={[styles.emptyTitle, { color: theme.textSecondary, textAlign: rtl ? 'right' : 'left' }]}>
            {t.home.noFoldersTitle}
          </Text>
          <Text style={[styles.emptySubtitle, { color: theme.textMuted, textAlign: rtl ? 'right' : 'left' }]}>
            {t.home.noFoldersSubtitle}
          </Text>
        </View>
      </View>
    );
  }

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={[
        styles.strip,
        { flexDirection: rtl ? 'row-reverse' : 'row' },
      ]}
    >
      {folders.map((folder) => (
        <Pressable
          key={folder.id}
          accessibilityRole="button"
          accessibilityLabel={folder.name}
          onPress={() => onOpenFolder(folder)}
          style={({ pressed }) => [
            styles.card,
            {
              backgroundColor: pressed ? theme.surfaceElevated : theme.surface,
              borderColor: pressed ? theme.borderStrong : theme.borderSubtle,
              alignItems: rtl ? 'flex-end' : 'flex-start',
            },
          ]}
        >
          <View
            style={[
              styles.folderIcon,
              { backgroundColor: theme.goldTint, borderColor: theme.borderSubtle },
            ]}
          >
            <Folder
              size={TeleDriveIcons.size.md}
              color={theme.accentSecondary}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
          </View>
          <Text
            numberOfLines={1}
            style={[styles.folderName, { color: theme.textPrimary, textAlign: rtl ? 'right' : 'left' }]}
          >
            {folder.name}
          </Text>
          <Text
            numberOfLines={1}
            style={[styles.folderMeta, { color: theme.textMuted, textAlign: rtl ? 'right' : 'left' }]}
          >
            {t.home.itemsCount(folder.itemCount)} · {folder.updatedAt}
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  strip: {
    gap: TeleDriveSpacing.xs,
  },
  card: {
    width: 156,
    padding: TeleDriveSpacing.sm,
    borderRadius: TeleDriveRadii.md,
    borderWidth: 1,
    gap: 6,
  },
  folderIcon: {
    width: 34,
    height: 34,
    borderRadius: TeleDriveRadii.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  folderName: {
    ...TeleDriveTypography.callout,
    fontWeight: '600',
    writingDirection: 'auto',
    width: '100%',
  },
  folderMeta: {
    ...TeleDriveTypography.micro,
    writingDirection: 'auto',
    width: '100%',
  },
  emptyCard: {
    padding: TeleDriveSpacing.md,
    borderRadius: TeleDriveRadii.md,
    borderWidth: 1,
    alignItems: 'center',
    gap: TeleDriveSpacing.sm,
  },
  emptyIcon: {
    width: 40,
    height: 40,
    borderRadius: TeleDriveRadii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTextWrap: {
    flex: 1,
    gap: 2,
  },
  emptyTitle: {
    ...TeleDriveTypography.callout,
  },
  emptySubtitle: {
    ...TeleDriveTypography.caption,
  },
});
