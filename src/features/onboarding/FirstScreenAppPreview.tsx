import { Plus, User } from 'lucide-react-native';
import React from 'react';
import { I18nManager, StyleSheet, Text, View } from 'react-native';

import { useTeleDriveState } from '@/core/AppStateProvider';
import { formatFileSize, formatShortDate } from '@/core/format';
import {
  CategoryFilterStrip,
  HomeFileItem,
  HomeSearchBar,
  RecentFilesList,
} from '@/features/home';
import { resolveOnboardingLocale } from '@/features/onboarding/strings';
import {
  TeleDriveColors,
  TeleDriveIcons,
  TeleDriveRadii,
  TeleDriveSpacing,
  TeleDriveTypography,
} from '@/ui/tokens';

/**
 * Renders the actual implemented TeleDrive Home UI components inside a
 * realistic, non-interactive device frame using real application state.
 * Never fabricates file names, storage statistics, or user data.
 */
export function FirstScreenAppPreview() {
  const { files: storedFiles, folders: storedFolders, settings } = useTeleDriveState();
  const rtl = resolveOnboardingLocale(settings.language) === 'ar' || I18nManager.isRTL;

  const realFiles: HomeFileItem[] = storedFiles.slice(0, 3).map((f) => ({
    id: f.id,
    name: f.name,
    extension: f.extension,
    category: f.category,
    sizeLabel: formatFileSize(f.sizeBytes),
    modifiedAt: formatShortDate(f.modifiedAt),
    folderName:
      storedFolders.find((fld) => fld.id === f.folderId)?.name ?? 'My Drive',
  }));

  return (
    <View pointerEvents="none" style={styles.deviceShell}>
      {/* Real TeleDrive Home Screen layout inside frame */}
      <View style={styles.screenArea}>
        {/* Actual TeleDrive Header */}
        <View
          style={[
            styles.headerRow,
            { flexDirection: rtl ? 'row-reverse' : 'row' },
          ]}
        >
          <Text style={styles.brandTitle}>TeleDrive</Text>
          <View style={styles.profileBtn}>
            <User
              size={14}
              color={TeleDriveColors.cream}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
          </View>
        </View>

        {/* Actual Search & Category Components */}
        <View style={styles.controlsStack}>
          <HomeSearchBar
            value=""
            onChangeText={() => {}}
            placeholder="Search files and folders"
          />
          <CategoryFilterStrip selected="all" onSelect={() => {}} />
        </View>

        {/* Actual RecentFilesList (real state or honest empty state) */}
        <View style={styles.listWrap}>
          <RecentFilesList
            files={realFiles}
            searchQuery=""
            onOpenFile={() => {}}
            onOpenMenu={() => {}}
          />
        </View>

        {/* Actual Cream "+" FAB */}
        <View
          style={[
            styles.previewFab,
            rtl ? { left: 4 } : { right: 4 },
          ]}
        >
          <Plus
            size={18}
            color={TeleDriveColors.textOnCream}
            strokeWidth={TeleDriveIcons.strokeWidth}
          />
        </View>

        {/* Actual 4-Destination Floating Nav Capsule */}
        <View
          style={[
            styles.previewNav,
            { flexDirection: rtl ? 'row-reverse' : 'row' },
          ]}
        >
          <View style={[styles.navPill, styles.navPillActive]}>
            <Text style={styles.navLabelActive}>Home</Text>
          </View>
          <View style={styles.navPill}>
            <Text style={styles.navLabel}>Files</Text>
          </View>
          <View style={styles.navPill}>
            <Text style={styles.navLabel}>Recent</Text>
          </View>
          <View style={styles.navPill}>
            <Text style={styles.navLabel}>Profile</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  deviceShell: {
    flex: 1,
    width: '100%',
    maxWidth: 330,
    alignSelf: 'center',
    borderRadius: 28,
    backgroundColor: TeleDriveColors.deepBlack,
    borderWidth: 1,
    borderColor: TeleDriveColors.rimHighlight,
    padding: TeleDriveSpacing.sm,
    overflow: 'hidden',
  },
  screenArea: {
    flex: 1,
    gap: TeleDriveSpacing.xs,
    position: 'relative',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 2,
  },
  brandTitle: {
    ...TeleDriveTypography.titleMedium,
    color: TeleDriveColors.cream,
    letterSpacing: -0.3,
  },
  profileBtn: {
    width: 30,
    height: 30,
    borderRadius: TeleDriveRadii.pill,
    backgroundColor: TeleDriveColors.graphite,
    borderWidth: 1,
    borderColor: TeleDriveColors.rimSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlsStack: {
    gap: TeleDriveSpacing.xs,
  },
  listWrap: {
    flex: 1,
    justifyContent: 'center',
    paddingBottom: 92,
  },
  previewFab: {
    position: 'absolute',
    bottom: 50,
    width: 40,
    height: 40,
    borderRadius: TeleDriveRadii.pill,
    backgroundColor: TeleDriveColors.cream,
    borderWidth: 1,
    borderColor: TeleDriveColors.sand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 4,
    borderRadius: TeleDriveRadii.pill,
    backgroundColor: TeleDriveColors.glassElevated,
    borderWidth: 1,
    borderColor: TeleDriveColors.rimHighlight,
  },
  navPill: {
    flex: 1,
    height: 30,
    borderRadius: TeleDriveRadii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navPillActive: {
    backgroundColor: TeleDriveColors.creamTint,
    borderWidth: 1,
    borderColor: TeleDriveColors.rimCream,
  },
  navLabelActive: {
    ...TeleDriveTypography.micro,
    fontSize: 10,
    color: TeleDriveColors.cream,
  },
  navLabel: {
    ...TeleDriveTypography.micro,
    fontSize: 10,
    color: TeleDriveColors.warmGray,
  },
});
