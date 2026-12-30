import { Cloud, FileText, Folder, HardDrive } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { formatFileSize } from '@/core/format';
import { useAppI18n } from '@/core/i18n';
import type { FileCategory, StoredFile } from '@/domain/models';
import {
  TeleDriveIcons,
  TeleDriveRadii,
  TeleDriveSpacing,
  TeleDriveTypography,
  useTeleDriveTheme,
} from '@/ui/tokens';

export interface StorageOverviewCardProps {
  files: StoredFile[];
  folderCount: number;
}

const CATEGORY_ORDER: FileCategory[] = [
  'images',
  'videos',
  'documents',
  'audio',
  'archives',
];

const CATEGORY_COLORS_DARK: Record<FileCategory, string> = {
  images: '#84A98C',
  videos: '#E6DFCE',
  documents: '#D4AF6A',
  audio: '#5C7B66',
  archives: '#7D827A',
};

const CATEGORY_COLORS_LIGHT: Record<FileCategory, string> = {
  images: '#3F614D',
  videos: '#222623',
  documents: '#B88A3E',
  audio: '#6D8D77',
  archives: '#8B877C',
};

/**
 * Real Storage Overview computed strictly from indexed SQLite file metadata.
 * Intentionally displays used storage WITHOUT inventing a fake Telegram quota
 * or max-capacity progress percentage.
 */
export function StorageOverviewCard({ files, folderCount }: StorageOverviewCardProps) {
  const theme = useTeleDriveTheme();
  const { isArabic, rtl, t } = useAppI18n();

  const stats = useMemo(() => {
    let totalBytes = 0;
    let cloudBytes = 0;
    let cloudCount = 0;
    let localBytes = 0;
    let localCount = 0;

    const byCategory: Record<FileCategory, { bytes: number; count: number }> = {
      documents: { bytes: 0, count: 0 },
      images: { bytes: 0, count: 0 },
      videos: { bytes: 0, count: 0 },
      audio: { bytes: 0, count: 0 },
      archives: { bytes: 0, count: 0 },
    };

    for (const file of files) {
      const size = Math.max(0, file.sizeBytes || 0);
      totalBytes += size;
      byCategory[file.category].bytes += size;
      byCategory[file.category].count += 1;

      const isCloudStored = Boolean(file.telegramMessageId || file.telegramFileId);
      if (isCloudStored) {
        cloudBytes += size;
        cloudCount += 1;
      } else {
        localBytes += size;
        localCount += 1;
      }
    }

    const activeCategories = CATEGORY_ORDER.filter(
      (cat) => byCategory[cat].bytes > 0 || byCategory[cat].count > 0,
    ).map((cat) => ({
      category: cat,
      bytes: byCategory[cat].bytes,
      count: byCategory[cat].count,
      share: totalBytes > 0 ? byCategory[cat].bytes / totalBytes : 0,
    }));

    return {
      totalBytes,
      cloudBytes,
      cloudCount,
      localBytes,
      localCount,
      activeCategories,
    };
  }, [files]);

  const palette = theme.isDark ? CATEGORY_COLORS_DARK : CATEGORY_COLORS_LIGHT;

  const categoryLabel = (cat: FileCategory): string => {
    switch (cat) {
      case 'images':
        return t.categories.images;
      case 'videos':
        return t.categories.videos;
      case 'documents':
        return t.categories.documents;
      case 'audio':
        return t.categories.audio;
      case 'archives':
        return isArabic ? 'أرشيف' : 'Archives';
    }
  };

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: theme.surface,
          borderColor: theme.borderSubtle,
        },
      ]}
    >
      {/* Header row: Total Used Storage */}
      <View
        style={[
          styles.topRow,
          { flexDirection: rtl ? 'row-reverse' : 'row' },
        ]}
      >
        <View style={[styles.metricMain, { alignItems: rtl ? 'flex-end' : 'flex-start' }]}>
          <Text style={[styles.eyebrow, { color: theme.textMuted }]}>
            {isArabic ? 'التخزين المستخدم' : 'Storage used'}
          </Text>
          <Text style={[styles.totalValue, { color: theme.textPrimary }]}>
            {formatFileSize(stats.totalBytes)}
          </Text>
        </View>

        <View
          style={[
            styles.countsRow,
            { flexDirection: rtl ? 'row-reverse' : 'row' },
          ]}
        >
          <View style={[styles.countPill, { backgroundColor: theme.surfaceElevated }]}>
            <FileText size={13} color={theme.accent} strokeWidth={TeleDriveIcons.strokeWidth} />
            <Text style={[styles.countText, { color: theme.textPrimary }]}>
              {files.length}
            </Text>
          </View>
          <View style={[styles.countPill, { backgroundColor: theme.surfaceElevated }]}>
            <Folder size={13} color={theme.accentSecondary} strokeWidth={TeleDriveIcons.strokeWidth} />
            <Text style={[styles.countText, { color: theme.textPrimary }]}>
              {folderCount}
            </Text>
          </View>
        </View>
      </View>

      {/* Horizontal breakdown of REAL used storage (no fake max capacity) */}
      <View style={[styles.barTrack, { backgroundColor: theme.surfaceElevated }]}>
        {stats.totalBytes > 0 ? (
          stats.activeCategories.map((item) => (
            <View
              key={item.category}
              style={{
                flex: Math.max(item.share, 0.04),
                height: '100%',
                backgroundColor: palette[item.category],
              }}
            />
          ))
        ) : (
          <View style={styles.barEmpty} />
        )}
      </View>

      {/* Cloud vs Local breakdown */}
      <View
        style={[
          styles.storageSplitRow,
          { flexDirection: rtl ? 'row-reverse' : 'row' },
        ]}
      >
        <View style={[styles.splitItem, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          <Cloud size={14} color={theme.accent} strokeWidth={TeleDriveIcons.strokeWidth} />
          <Text style={[styles.splitLabel, { color: theme.textSecondary }]}>
            {isArabic
              ? `سحابي: ${formatFileSize(stats.cloudBytes)} (${stats.cloudCount})`
              : `Cloud: ${formatFileSize(stats.cloudBytes)} (${stats.cloudCount})`}
          </Text>
        </View>
        <View style={[styles.splitItem, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
          <HardDrive size={14} color={theme.textMuted} strokeWidth={TeleDriveIcons.strokeWidth} />
          <Text style={[styles.splitLabel, { color: theme.textMuted }]}>
            {isArabic
              ? `محلي: ${formatFileSize(stats.localBytes)} (${stats.localCount})`
              : `Local: ${formatFileSize(stats.localBytes)} (${stats.localCount})`}
          </Text>
        </View>
      </View>

      {/* Category legend (only categories with real files) */}
      {stats.activeCategories.length > 0 ? (
        <View
          style={[
            styles.legendWrap,
            { flexDirection: rtl ? 'row-reverse' : 'row' },
          ]}
        >
          {stats.activeCategories.map((item) => (
            <View
              key={item.category}
              style={[
                styles.legendItem,
                { flexDirection: rtl ? 'row-reverse' : 'row' },
              ]}
            >
              <View
                style={[styles.legendDot, { backgroundColor: palette[item.category] }]}
              />
              <Text style={[styles.legendText, { color: theme.textMuted }]}>
                {categoryLabel(item.category)} · {formatFileSize(item.bytes)}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: TeleDriveRadii.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: TeleDriveSpacing.md,
    gap: 12,
  },
  topRow: {
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: TeleDriveSpacing.sm,
  },
  metricMain: {
    gap: 2,
  },
  eyebrow: {
    ...TeleDriveTypography.caption,
    fontWeight: '500',
  },
  totalValue: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  countsRow: {
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  countPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: TeleDriveRadii.pill,
  },
  countText: {
    fontSize: 13,
    fontWeight: '600',
  },
  barTrack: {
    height: 10,
    borderRadius: TeleDriveRadii.pill,
    overflow: 'hidden',
    flexDirection: 'row',
    gap: 2,
  },
  barEmpty: {
    flex: 1,
  },
  storageSplitRow: {
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  splitItem: {
    alignItems: 'center',
    gap: 6,
  },
  splitLabel: {
    fontSize: 12.5,
    fontWeight: '500',
  },
  legendWrap: {
    flexWrap: 'wrap',
    gap: 10,
    paddingTop: 2,
  },
  legendItem: {
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 12,
    fontWeight: '500',
  },
});
