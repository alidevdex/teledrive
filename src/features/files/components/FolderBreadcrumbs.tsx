import { ChevronLeft, ChevronRight } from 'lucide-react-native';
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
import { FilesFolderNode } from '../types';

export interface FolderBreadcrumbsProps {
  trail: FilesFolderNode[];
  onNavigateRoot: () => void;
  onNavigateFolder: (folderId: string) => void;
  onBack: () => void;
}

/**
 * Compact single-line breadcrumb navigation (e.g. My Drive / Documents / Projects).
 * Supports back navigation and RTL/LTR mirroring without oversized headers.
 */
export function FolderBreadcrumbs({
  trail,
  onNavigateRoot,
  onNavigateFolder,
  onBack,
}: FolderBreadcrumbsProps) {
  const theme = useTeleDriveTheme();
  const { rtl, t } = useAppI18n();
  const Separator = rtl ? ChevronLeft : ChevronRight;
  const BackIcon = rtl ? ChevronRight : ChevronLeft;

  return (
    <View
      style={[
        styles.row,
        { flexDirection: rtl ? 'row-reverse' : 'row' },
      ]}
    >
      {trail.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          onPress={onBack}
          style={({ pressed }) => [
            styles.backBtn,
            { backgroundColor: theme.surfaceElevated },
            pressed && styles.pressed,
          ]}
        >
          <BackIcon
            size={16}
            color={theme.textPrimary}
            strokeWidth={TeleDriveIcons.strokeWidth}
          />
        </Pressable>
      ) : null}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[
          styles.trail,
          { flexDirection: rtl ? 'row-reverse' : 'row' },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          onPress={onNavigateRoot}
          style={({ pressed }) => [styles.crumbBtn, pressed && styles.pressed]}
        >
          <Text
            style={[
              styles.crumbText,
              { color: trail.length === 0 ? theme.textPrimary : theme.textMuted },
              trail.length === 0 && styles.crumbTextActive,
            ]}
          >
            {t.home.myDrive}
          </Text>
        </Pressable>

        {trail.map((folder, index) => {
          const isLast = index === trail.length - 1;
          return (
            <React.Fragment key={folder.id}>
              <Separator
                size={14}
                color={theme.textMuted}
                strokeWidth={TeleDriveIcons.strokeWidth}
              />
              <Pressable
                accessibilityRole="button"
                onPress={() => onNavigateFolder(folder.id)}
                style={({ pressed }) => [styles.crumbBtn, pressed && styles.pressed]}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    styles.crumbText,
                    { color: isLast ? theme.textPrimary : theme.textMuted },
                    isLast && styles.crumbTextActive,
                  ]}
                >
                  {folder.name}
                </Text>
              </Pressable>
            </React.Fragment>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    gap: TeleDriveSpacing.xs,
    minHeight: 32,
  },
  backBtn: {
    width: 28,
    height: 28,
    borderRadius: TeleDriveRadii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trail: {
    alignItems: 'center',
    gap: 4,
  },
  crumbBtn: {
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderRadius: TeleDriveRadii.xs,
  },
  crumbText: {
    ...TeleDriveTypography.callout,
    writingDirection: 'auto',
  },
  crumbTextActive: {
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.72,
  },
});
