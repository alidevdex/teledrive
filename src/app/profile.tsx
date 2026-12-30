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
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useOptionalTeleDriveState } from '@/core/AppStateProvider';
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
  TeleDriveRadii,
  TeleDriveSpacing,
  TeleDriveTypography,
  useTeleDriveTheme,
} from '@/ui/tokens';

type SettingsSectionKey = 'storage' | 'preferences' | 'app';

interface SettingsEntry {
  key: string;
  section: SettingsSectionKey;
  label: string;
  route: Href;
  icon: React.ReactNode;
  keywords: string[];
}

/**
 * TeleDrive Settings Screen — Material Design 3 Layout with Cream Identity.
 *
 * - Profile Identity Card (real connected Telegram account metadata only)
 * - Pill-shaped Search Bar
 * - Distinct M3 Grouped Sections with tonal rounded icon containers:
 *   Account & Storage / Preferences / Application
 * - Preserves all routes and navigation contracts.
 */
export default function TeleDriveProfileScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTeleDriveTheme();
  const { isArabic, rtl, t } = useAppI18n();
  const appState = useOptionalTeleDriveState();
  const account = appState?.account;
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

  const makeNavigateHandler = useCallback(
    (route: Href) => () => {
      navigateTo(route);
    },
    [navigateTo],
  );

  const entries: SettingsEntry[] = useMemo(
    () => [
      {
        key: 'account',
        section: 'storage',
        label: isArabic ? 'الحساب' : 'Account',
        route: '/settings/telegram',
        icon: (
          <User
            size={19}
            color={theme.accent}
            strokeWidth={TeleDriveIcons.strokeWidth}
          />
        ),
        keywords: ['telegram', 'account', 'channel', 'session', 'تيليجرام', 'حساب', 'قناة'],
      },
      {
        key: 'upload',
        section: 'storage',
        label: isArabic ? 'الرفع' : 'Upload',
        route: '/settings/transfers',
        icon: (
          <Upload
            size={19}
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
        section: 'storage',
        label: t.profile.backupAndRestore,
        route: '/settings/backup',
        icon: (
          <FolderArchive
            size={19}
            color={theme.accent}
            strokeWidth={TeleDriveIcons.strokeWidth}
          />
        ),
        keywords: ['backup', 'restore', 'recovery', 'tdbackup', 'نسخ', 'احتياطي', 'استعادة'],
      },
      {
        key: 'network',
        section: 'preferences',
        label: isArabic ? 'الشبكة والبروكسي' : 'Network & Proxy',
        route: '/settings/proxy',
        icon: (
          <Globe
            size={19}
            color={theme.accent}
            strokeWidth={TeleDriveIcons.strokeWidth}
          />
        ),
        keywords: ['proxy', 'socks5', 'http', 'mtproto', 'network', 'بروكسي', 'شبكة'],
      },
      {
        key: 'appearance',
        section: 'preferences',
        label: t.profile.appearanceAndLanguage,
        route: '/settings/appearance',
        icon: (
          <Palette
            size={19}
            color={theme.accent}
            strokeWidth={TeleDriveIcons.strokeWidth}
          />
        ),
        keywords: ['theme', 'dark', 'light', 'language', 'arabic', 'english', 'مظهر', 'لغة', 'داكن', 'فاتح'],
      },
      {
        key: 'about',
        section: 'app',
        label: isArabic ? 'حول التطبيق' : 'About App',
        route: '/settings/about',
        icon: (
          <Info
            size={19}
            color={theme.accent}
            strokeWidth={TeleDriveIcons.strokeWidth}
          />
        ),
        keywords: ['about', 'version', 'github', 'developer', 'حول', 'الإصدار'],
      },
    ],
    [isArabic, t.profile.appearanceAndLanguage, t.profile.backupAndRestore, theme.accent],
  );

  const sectionTitles: Record<SettingsSectionKey, string> = useMemo(
    () => ({
      storage: isArabic ? 'الحساب والتخزين' : 'Account & Storage',
      preferences: isArabic ? 'التفضيلات والشبكة' : 'Preferences & Network',
      app: isArabic ? 'التطبيق' : 'Application',
    }),
    [isArabic],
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

  const sections: { key: SettingsSectionKey; items: SettingsEntry[] }[] = useMemo(
    () =>
      (['storage', 'preferences', 'app'] as SettingsSectionKey[])
        .map((key) => ({
          key,
          items: visibleEntries.filter((e) => e.section === key),
        }))
        .filter((group) => group.items.length > 0),
    [visibleEntries],
  );

  const displayName = account?.displayName?.trim() || null;
  const usernameLabel = account?.username ? `@${account.username.replace(/^@/, '')}` : null;
  const avatarInitial = displayName?.[0]?.toUpperCase() ?? null;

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
                  112,
              },
            ]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.responsiveColumn}>
              <SettingsPageTitle title={t.profile.title} />

              {/* Material 3 Profile Identity Header */}
              {!isSearching && account ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={displayName ?? t.profile.title}
                  onPress={() => navigateTo('/settings/telegram')}
                  style={({ pressed }) => [
                    styles.identityCard,
                    {
                      backgroundColor: theme.surface,
                      borderColor: theme.borderSubtle,
                      flexDirection: rtl ? 'row-reverse' : 'row',
                    },
                    pressed && { backgroundColor: theme.surfaceElevated },
                  ]}
                >
                  <View style={[styles.identityAvatar, { backgroundColor: theme.accentTint }]}>
                    {avatarInitial ? (
                      <Text style={[styles.identityAvatarText, { color: theme.accent }]}>
                        {avatarInitial}
                      </Text>
                    ) : (
                      <User size={22} color={theme.accent} strokeWidth={TeleDriveIcons.strokeWidth} />
                    )}
                  </View>
                  <View style={styles.identityMeta}>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.identityName,
                        { color: theme.textPrimary, textAlign: rtl ? 'right' : 'left' },
                      ]}
                    >
                      {displayName ?? (isArabic ? 'حساب تيليجرام' : 'Telegram Account')}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.identitySubtitle,
                        { color: theme.textMuted, textAlign: rtl ? 'right' : 'left' },
                      ]}
                    >
                      {account.connected
                        ? usernameLabel ?? (isArabic ? 'متصل' : 'Connected')
                        : isArabic
                          ? 'غير متصل'
                          : 'Not connected'}
                    </Text>
                  </View>
                </Pressable>
              ) : null}

              {/* Material 3 Pill Search Bar */}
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
                  size={18}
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

              {/* Material 3 Grouped Sections */}
              {sections.length > 0 ? (
                sections.map((section) => (
                  <SettingsGroup
                    key={section.key}
                    title={isSearching ? undefined : sectionTitles[section.key]}
                  >
                    {section.items.map((entry, idx) => (
                      <React.Fragment key={entry.key}>
                        {idx > 0 ? <SettingsDivider insetWithIcon /> : null}
                        <SettingsNavigationRow
                          icon={entry.icon}
                          label={entry.label}
                          onPress={makeNavigateHandler(entry.route)}
                        />
                      </React.Fragment>
                    ))}
                  </SettingsGroup>
                ))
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
    gap: TeleDriveSpacing.md,
  },
  identityCard: {
    marginHorizontal: 16,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    alignItems: 'center',
    gap: 14,
  },
  identityAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  identityAvatarText: {
    fontSize: 20,
    fontWeight: '700',
  },
  identityMeta: {
    flex: 1,
    gap: 2,
  },
  identityName: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '600',
  },
  identitySubtitle: {
    ...TeleDriveTypography.caption,
  },
  searchBox: {
    marginHorizontal: 16,
    height: 46,
    borderRadius: TeleDriveRadii.pill,
    paddingHorizontal: 16,
    alignItems: 'center',
    gap: 10,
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
