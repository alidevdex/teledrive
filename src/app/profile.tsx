import { Href, router, useFocusEffect } from 'expo-router';
import {
  FolderArchive,
  Globe,
  Info,
  Palette,
  Search,
  Upload,
  User,
  X,
} from 'lucide-react-native';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppI18n } from '@/core/i18n';
import {
  SettingsDivider,
  SettingsGroup,
  SettingsNavigationRow,
  SettingsPageTitle,
  SettingsRow,
} from '@/features/profile/components/SettingsPrimitives';
import {
  LiquidGlassBackdrop,
  TeleDriveBottomNav,
  TeleDriveUploadAction,
} from '@/ui/components';
import {
  TeleDriveIcons,
  TeleDriveSpacing,
  TeleDriveTypography,
  useTeleDriveTheme,
} from '@/ui/tokens';

interface SettingsEntry {
  key: string;
  label: string;
  route: Href;
  icon: React.ReactNode;
  keywords: string[];
}

/**
 * TeleDrive Main Settings Screen.
 * Clean, minimal hierarchy: each row shows only Icon + Title + Navigation indicator.
 * All status summaries, dates, and details live inside their respective detail screens.
 */
export default function TeleDriveProfileScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTeleDriveTheme();
  const { isArabic, rtl, t } = useAppI18n();
  const [searchQuery, setSearchQuery] = useState('');

  const navigatingRef = useRef(false);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useFocusEffect(
    useCallback(() => {
      navigatingRef.current = false;
      return () => {
        if (resetTimerRef.current) {
          clearTimeout(resetTimerRef.current);
          resetTimerRef.current = null;
        }
      };
    }, []),
  );

  const navigateTo = useCallback((route: Href) => {
    if (navigatingRef.current) return;
    navigatingRef.current = true;
    router.push(route);
    resetTimerRef.current = setTimeout(() => {
      navigatingRef.current = false;
      resetTimerRef.current = null;
    }, 600);
  }, []);

  const entries: SettingsEntry[] = useMemo(
    () => [
      {
        key: 'account',
        label: isArabic ? 'الحساب' : 'Account',
        route: '/settings/telegram',
        icon: (
          <User
            size={20}
            color={theme.accent}
            strokeWidth={TeleDriveIcons.strokeWidth}
          />
        ),
        keywords: ['telegram', 'account', 'channel', 'session', 'تيليجرام', 'حساب', 'قناة'],
      },
      {
        key: 'upload',
        label: isArabic ? 'الرفع' : 'Upload',
        route: '/settings/transfers',
        icon: (
          <Upload
            size={20}
            color={theme.accent}
            strokeWidth={TeleDriveIcons.strokeWidth}
          />
        ),
        keywords: [
          'upload',
          'auto',
          'folder',
          'wifi',
          'retry',
          'background',
          'notification',
          'رفع',
          'تلقائي',
          'مجلد',
          'إشعارات',
        ],
      },
      {
        key: 'backup',
        label: t.profile.backupAndRestore,
        route: '/settings/backup',
        icon: (
          <FolderArchive
            size={20}
            color={theme.accent}
            strokeWidth={TeleDriveIcons.strokeWidth}
          />
        ),
        keywords: ['backup', 'restore', 'recovery', 'tdbackup', 'نسخ', 'احتياطي', 'استعادة'],
      },
      {
        key: 'network',
        label: isArabic ? 'الشبكة والبروكسي' : 'Network & Proxy',
        route: '/settings/proxy',
        icon: (
          <Globe
            size={20}
            color={theme.accent}
            strokeWidth={TeleDriveIcons.strokeWidth}
          />
        ),
        keywords: ['proxy', 'socks5', 'http', 'mtproto', 'network', 'بروكسي', 'شبكة'],
      },
      {
        key: 'appearance',
        label: t.profile.appearanceAndLanguage,
        route: '/settings/appearance',
        icon: (
          <Palette
            size={20}
            color={theme.accent}
            strokeWidth={TeleDriveIcons.strokeWidth}
          />
        ),
        keywords: ['theme', 'dark', 'light', 'language', 'arabic', 'english', 'مظهر', 'لغة', 'داكن', 'فاتح'],
      },
      {
        key: 'about',
        label: isArabic ? 'حول التطبيق' : 'About App',
        route: '/settings/about',
        icon: (
          <Info
            size={20}
            color={theme.accent}
            strokeWidth={TeleDriveIcons.strokeWidth}
          />
        ),
        keywords: ['about', 'version', 'github', 'developer', 'حول', 'الإصدار'],
      },
    ],
    [isArabic, t.profile.appearanceAndLanguage, t.profile.backupAndRestore, theme.accent],
  );

  const trimmedQuery = searchQuery.trim().toLowerCase();
  const isSearching = trimmedQuery.length > 0;
  const visibleEntries = useMemo(() => {
    if (!isSearching) return entries;
    return entries.filter(
      (entry) =>
        entry.label.toLowerCase().includes(trimmedQuery) ||
        entry.keywords.some((kw) => kw.toLowerCase().includes(trimmedQuery)),
    );
  }, [entries, isSearching, trimmedQuery]);

  return (
    <View style={[styles.root, { backgroundColor: theme.bg }]}>
      <LiquidGlassBackdrop style={styles.backdrop}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <ScrollView
            contentContainerStyle={[
              styles.scrollContent,
              {
                paddingTop: insets.top + TeleDriveSpacing.sm,
                paddingBottom:
                  Math.max(insets.bottom, TeleDriveSpacing.sm) +
                  TeleDriveSpacing.floatingNavInset +
                  72,
              },
            ]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.responsiveColumn}>
              <SettingsPageTitle title={t.profile.title} />

              <View
                style={[
                  styles.searchBox,
                  {
                    backgroundColor: theme.surface,
                    borderColor: theme.isDark ? 'transparent' : theme.borderSubtle,
                    borderWidth: theme.isDark ? 0 : StyleSheet.hairlineWidth,
                    flexDirection: rtl ? 'row-reverse' : 'row',
                  },
                ]}
              >
                <Search
                  size={17}
                  color={theme.textMuted}
                  strokeWidth={TeleDriveIcons.strokeWidth}
                />
                <TextInput
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder={t.profile.searchPlaceholder}
                  placeholderTextColor={theme.textMuted}
                  returnKeyType="search"
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={[
                    styles.searchInput,
                    {
                      color: theme.textPrimary,
                      textAlign: rtl ? 'right' : 'left',
                    },
                  ]}
                />
                {isSearching ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t.actions.cancel}
                    onPress={() => setSearchQuery('')}
                    hitSlop={8}
                    style={styles.clearBtn}
                  >
                    <X
                      size={16}
                      color={theme.textMuted}
                      strokeWidth={TeleDriveIcons.strokeWidth}
                    />
                  </Pressable>
                ) : null}
              </View>

              {visibleEntries.length > 0 ? (
                <SettingsGroup>
                  {visibleEntries.map((entry, idx) => (
                    <React.Fragment key={entry.key}>
                      {idx > 0 ? <SettingsDivider insetWithIcon /> : null}
                      <SettingsNavigationRow
                        icon={entry.icon}
                        label={entry.label}
                        onPress={() => navigateTo(entry.route)}
                      />
                    </React.Fragment>
                  ))}
                </SettingsGroup>
              ) : (
                <SettingsGroup>
                  <SettingsRow label={t.profile.noMatchingSettings} />
                </SettingsGroup>
              )}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </LiquidGlassBackdrop>

      <TeleDriveUploadAction />
      <TeleDriveBottomNav activeKey="profile" />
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
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  responsiveColumn: {
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
    gap: TeleDriveSpacing.lg,
  },
  searchBox: {
    marginHorizontal: 16,
    height: 40,
    borderRadius: 12,
    paddingHorizontal: 12,
    alignItems: 'center',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    ...TeleDriveTypography.callout,
    paddingVertical: 0,
  },
  clearBtn: {
    padding: 4,
  },
});
