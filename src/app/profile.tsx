import { Href, router, useFocusEffect } from 'expo-router';
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  FolderArchive,
  Globe,
  Info,
  Palette,
  Search,
  Send,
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

import { useTeleDriveState } from '@/core/AppStateProvider';
import { formatShortDate } from '@/core/format';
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

interface SearchableSettingEntry {
  key: string;
  label: string;
  subtitle?: string;
  value?: string;
  badge?: string;
  route: Href;
  icon: React.ReactNode;
  keywords: string[];
}

/**
 * TeleDrive Settings & Profile Screen (BitChord-inspired grouped cards,
 * live Settings Search, Account Card, and Cream Glass palette).
 */
export default function TeleDriveProfileScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTeleDriveTheme();
  const { rtl, t } = useAppI18n();
  const { account, settings } = useTeleDriveState();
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

  const Chevron = rtl ? ChevronLeft : ChevronRight;
  const themeLabel =
    settings.themeMode === 'light'
      ? t.profile.lightLabel
      : settings.themeMode === 'system'
        ? t.profile.systemLabel
        : t.profile.darkLabel;
  const langLabel =
    settings.language === 'ar'
      ? t.profile.langAr
      : settings.language === 'en'
        ? t.profile.langEn
        : t.profile.langSystem;

  const searchableEntries: SearchableSettingEntry[] = useMemo(
    () => [
      {
        key: 'telegram',
        label: t.profile.accountSettings,
        value: account.connected ? t.profile.connected : t.profile.notSignedIn,
        route: '/settings/telegram',
        icon: (
          <Send
            size={20}
            color={theme.accent}
            strokeWidth={TeleDriveIcons.strokeWidth}
          />
        ),
        keywords: ['telegram', 'account', 'channel', 'session', 'تيليجرام', 'حساب', 'قناة'],
      },
      {
        key: 'transfers',
        label: t.profile.uploadAndDownload,
        value: t.profile.transfersSummary(
          settings.wifiOnlyUploads,
          settings.wifiOnlyDownloads,
        ),
        route: '/settings/transfers',
        icon: (
          <ArrowUpDown
            size={20}
            color={theme.accent}
            strokeWidth={TeleDriveIcons.strokeWidth}
          />
        ),
        keywords: ['wifi', 'upload', 'download', 'retry', 'background', 'notification', 'نقل', 'رفع', 'تنزيل', 'واي فاي', 'إشعارات'],
      },
      {
        key: 'backup',
        label: t.profile.backupAndRestore,
        value: settings.lastBackupAt
          ? formatShortDate(settings.lastBackupAt)
          : t.profile.backupSummaryNever,
        route: '/settings/backup',
        icon: (
          <FolderArchive
            size={20}
            color={theme.accent}
            strokeWidth={TeleDriveIcons.strokeWidth}
          />
        ),
        keywords: ['backup', 'restore', 'recovery', 'tdbackup', 'export', 'نسخ', 'احتياطي', 'استعادة', 'استرداد'],
      },
      {
        key: 'proxy',
        label: t.profile.proxyAndNetwork,
        value: settings.proxyEnabled
          ? t.profile.proxySummary(settings.proxyType)
          : t.profile.directSummary,
        route: '/settings/proxy',
        icon: (
          <Globe
            size={20}
            color={theme.accent}
            strokeWidth={TeleDriveIcons.strokeWidth}
          />
        ),
        keywords: ['proxy', 'socks5', 'http', 'mtproto', 'network', 'host', 'port', 'بروكسي', 'شبكة'],
      },
      {
        key: 'appearance',
        label: t.profile.appearanceAndLanguage,
        value: `${themeLabel} · ${langLabel}`,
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
        label: t.profile.aboutTeleDrive,
        route: '/settings/about',
        icon: (
          <Info
            size={20}
            color={theme.accent}
            strokeWidth={TeleDriveIcons.strokeWidth}
          />
        ),
        keywords: ['about', 'version', 'license', 'tour', 'onboarding', 'حول', 'ترخيص', 'جولة'],
      },
    ],
    [
      account.connected,
      langLabel,
      settings.lastBackupAt,
      settings.proxyEnabled,
      settings.proxyType,
      settings.wifiOnlyDownloads,
      settings.wifiOnlyUploads,
      t,
      theme.accent,
      themeLabel,
    ],
  );

  const trimmedQuery = searchQuery.trim().toLowerCase();
  const isSearching = trimmedQuery.length > 0;
  const searchMatches = useMemo(() => {
    if (!isSearching) return [];
    return searchableEntries.filter(
      (entry) =>
        entry.label.toLowerCase().includes(trimmedQuery) ||
        (entry.value?.toLowerCase().includes(trimmedQuery) ?? false) ||
        entry.keywords.some((kw) => kw.toLowerCase().includes(trimmedQuery)),
    );
  }, [isSearching, searchableEntries, trimmedQuery]);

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

              {/* BitChord-style in-settings search field */}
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

              {isSearching ? (
                searchMatches.length > 0 ? (
                  <SettingsGroup>
                    {searchMatches.map((entry, idx) => (
                      <React.Fragment key={entry.key}>
                        {idx > 0 ? <SettingsDivider insetWithIcon /> : null}
                        <SettingsNavigationRow
                          icon={entry.icon}
                          label={entry.label}
                          value={entry.value}
                          badge={entry.badge}
                          onPress={() => navigateTo(entry.route)}
                        />
                      </React.Fragment>
                    ))}
                  </SettingsGroup>
                ) : (
                  <SettingsGroup>
                    <SettingsRow label={t.profile.noMatchingSettings} />
                  </SettingsGroup>
                )
              ) : (
                <>
                  {/* Compact Account Card */}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t.profile.telegramAccount}
                    onPress={() =>
                      navigateTo(account.connected ? '/settings/telegram' : '/auth')
                    }
                    style={({ pressed }) => [
                      styles.accountHeader,
                      {
                        flexDirection: rtl ? 'row-reverse' : 'row',
                        backgroundColor: pressed ? theme.surfaceElevated : theme.surface,
                        borderColor: theme.isDark ? 'transparent' : theme.borderSubtle,
                        borderWidth: theme.isDark ? 0 : StyleSheet.hairlineWidth,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.avatar,
                        {
                          backgroundColor: theme.accentTint,
                          borderColor: theme.borderAccent,
                        },
                      ]}
                    >
                      <User
                        size={20}
                        color={theme.accent}
                        strokeWidth={TeleDriveIcons.strokeWidth}
                      />
                    </View>
                    <View style={styles.accountTextWrap}>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.accountLabel,
                          { color: theme.textPrimary, textAlign: rtl ? 'right' : 'left' },
                        ]}
                      >
                        {account.connected
                          ? account.displayName ?? t.profile.telegramAccount
                          : t.profile.telegramAccount}
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.accountStatus,
                          { color: theme.textMuted, textAlign: rtl ? 'right' : 'left' },
                        ]}
                      >
                        {account.connected ? t.profile.connected : t.profile.notSignedIn}
                      </Text>
                    </View>
                    <Chevron
                      size={17}
                      color={theme.textMuted}
                      strokeWidth={TeleDriveIcons.strokeWidth}
                    />
                  </Pressable>

                  <SettingsGroup title={t.profile.sectionAccount}>
                    <SettingsNavigationRow
                      icon={
                        <Send
                          size={20}
                          color={theme.accent}
                          strokeWidth={TeleDriveIcons.strokeWidth}
                        />
                      }
                      label={t.profile.accountSettings}
                      value={account.connected ? t.profile.connected : t.profile.notSignedIn}
                      onPress={() => navigateTo('/settings/telegram')}
                    />
                  </SettingsGroup>

                  <SettingsGroup title={t.profile.sectionDataStorage}>
                    <SettingsNavigationRow
                      icon={
                        <ArrowUpDown
                          size={20}
                          color={theme.accent}
                          strokeWidth={TeleDriveIcons.strokeWidth}
                        />
                      }
                      label={t.profile.uploadAndDownload}
                      value={t.profile.transfersSummary(
                        settings.wifiOnlyUploads,
                        settings.wifiOnlyDownloads,
                      )}
                      onPress={() => navigateTo('/settings/transfers')}
                    />
                    <SettingsDivider insetWithIcon />
                    <SettingsNavigationRow
                      icon={
                        <FolderArchive
                          size={20}
                          color={theme.accent}
                          strokeWidth={TeleDriveIcons.strokeWidth}
                        />
                      }
                      label={t.profile.backupAndRestore}
                      value={
                        settings.lastBackupAt
                          ? formatShortDate(settings.lastBackupAt)
                          : t.profile.backupSummaryNever
                      }
                      onPress={() => navigateTo('/settings/backup')}
                    />
                    <SettingsDivider insetWithIcon />
                    <SettingsNavigationRow
                      icon={
                        <Globe
                          size={20}
                          color={theme.accent}
                          strokeWidth={TeleDriveIcons.strokeWidth}
                        />
                      }
                      label={t.profile.proxyAndNetwork}
                      value={
                        settings.proxyEnabled
                          ? t.profile.proxySummary(settings.proxyType)
                          : t.profile.directSummary
                      }
                      onPress={() => navigateTo('/settings/proxy')}
                    />
                  </SettingsGroup>

                  <SettingsGroup title={t.profile.sectionPreferences}>
                    <SettingsNavigationRow
                      icon={
                        <Palette
                          size={20}
                          color={theme.accent}
                          strokeWidth={TeleDriveIcons.strokeWidth}
                        />
                      }
                      label={t.profile.appearanceAndLanguage}
                      value={`${themeLabel} · ${langLabel}`}
                      onPress={() => navigateTo('/settings/appearance')}
                    />
                  </SettingsGroup>

                  <SettingsGroup title={t.profile.sectionApplication}>
                    <SettingsNavigationRow
                      icon={
                        <Info
                          size={20}
                          color={theme.accent}
                          strokeWidth={TeleDriveIcons.strokeWidth}
                        />
                      }
                      label={t.profile.aboutTeleDrive}
                      onPress={() => navigateTo('/settings/about')}
                    />
                  </SettingsGroup>
                </>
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
  flex: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: TeleDriveSpacing.md,
  },
  responsiveColumn: {
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
    gap: TeleDriveSpacing.md,
  },
  searchBox: {
    height: 44,
    borderRadius: 12,
    paddingHorizontal: 14,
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
  accountHeader: {
    alignItems: 'center',
    gap: TeleDriveSpacing.sm,
    paddingHorizontal: TeleDriveSpacing.md,
    paddingVertical: 12,
    borderRadius: 14,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: TeleDriveRadii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accountTextWrap: {
    flex: 1,
    gap: 2,
  },
  accountLabel: {
    ...TeleDriveTypography.headline,
    writingDirection: 'auto',
  },
  accountStatus: {
    ...TeleDriveTypography.caption,
    writingDirection: 'auto',
  },
});
