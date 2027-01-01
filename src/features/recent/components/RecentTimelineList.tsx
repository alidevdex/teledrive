import {
  Archive,
  Clock,
  FileText,
  Film,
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
import { RecentFileItem, RecentSection } from '../types';

export interface RecentTimelineListProps {
  sections: RecentSection[];
  searchQuery: string;
  onOpenFile: (file: RecentFileItem) => void;
  onOpenMenu: (file: RecentFileItem) => void;
  onLongPressFile?: (file: RecentFileItem) => void;
}

function renderFileIcon(category: RecentFileItem['category'], color: string) {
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

export function RecentTimelineList({
  sections,
  searchQuery,
  onOpenFile,
  onOpenMenu,
  onLongPressFile,
}: RecentTimelineListProps) {
  const theme = useTeleDriveTheme();
  const { rtl, t } = useAppI18n();

  if (sections.length === 0) {
    return (
      <View style={styles.emptyBox}>
        <Clock
          size={28}
          color={theme.textMuted}
          strokeWidth={TeleDriveIcons.strokeWidth}
        />
        <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>
          {searchQuery ? t.home.noResultsTitle : t.recent.emptyTitle}
        </Text>
        <Text style={[styles.emptyBody, { color: theme.textMuted }]}>
          {searchQuery
            ? t.home.noResultsBody(searchQuery)
            : t.recent.emptyBody}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.sections}>
      {sections.map((section) => (
        <View key={section.key} style={styles.section}>
          <Text
            style={[
              styles.sectionTitle,
              { color: theme.accentSecondary, textAlign: rtl ? 'right' : 'left' },
            ]}
          >
            {section.title}
          </Text>
          <View style={styles.list}>
            {section.items.map((file) => (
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
                    {renderFileIcon(file.category, theme.accent)}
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
                      {file.sizeLabel} · {file.displayTimeLabel}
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
        </View>
      ))}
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
  sectionTitle: {
    ...TeleDriveTypography.caption,
    fontWeight: '600',
    writingDirection: 'auto',
  },
  list: {
    gap: TeleDriveSpacing.xs,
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
