import Constants from 'expo-constants';
import * as Linking from 'expo-linking';
import { Bug, ExternalLink, Tag, User } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useAppI18n } from '@/core/i18n';
import {
  SettingsBanner,
  SettingsDivider,
  SettingsGroup,
  SettingsRow,
  SettingsSubmenuLayout,
} from '@/features/profile/components/SettingsPrimitives';
import {
  TeleDriveIcons,
  TeleDriveRadii,
  TeleDriveSpacing,
  TeleDriveTypography,
  useTeleDriveTheme,
} from '@/ui/tokens';
import { APP_GITHUB_REPO } from '@/updates/GitHubReleaseService';
import { InstallationHandler } from '@/updates/InstallationHandler';
import { UpdateRepository } from '@/updates/UpdateRepository';
import { InstalledAppInfo } from '@/updates/types';

const TELEDRIVE_ICON = require('../../../assets/images/icon.png');

function GitHubMark({ color, size = 20 }: { color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
      <Path d="M12 0.5C5.37 0.5 0 5.87 0 12.5c0 5.3 3.438 9.8 8.205 11.387.6.113.82-.26.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61-.546-1.387-1.333-1.756-1.333-1.756-1.09-.744.083-.729.083-.729 1.205.085 1.84 1.237 1.84 1.237 1.07 1.834 2.807 1.304 3.492.997.108-.775.418-1.305.762-1.605-2.665-.304-5.466-1.332-5.466-5.93 0-1.31.468-2.382 1.236-3.222-.124-.303-.536-1.524.117-3.176 0 0 1.008-.322 3.3 1.23a11.52 11.52 0 0 1 3.003-.404c1.02.005 2.047.138 3.006.404 2.29-1.552 3.297-1.23 3.297-1.23.655 1.652.243 2.873.119 3.176.77.84 1.235 1.912 1.235 3.222 0 4.61-2.805 5.624-5.475 5.922.43.372.823 1.102.823 2.222 0 1.606-.014 2.9-.014 3.293 0 .32.216.694.825.576C20.565 22.295 24 17.8 24 12.5 24 5.87 18.627.5 12 .5Z" />
    </Svg>
  );
}

/**
 * BitChord-inspired About TeleDrive screen.
 * Displays verified app metadata, maintainer/developer info, and GitHub links
 * strictly within a single screen (no Updates section or promotional text).
 */
export default function AboutApplicationSettingsScreen() {
  const theme = useTeleDriveTheme();
  const { t } = useAppI18n();

  const [installedInfo, setInstalledInfo] = useState<InstalledAppInfo | null>(null);
  const [repoSlug, setRepoSlug] = useState(APP_GITHUB_REPO);
  const [loadingInfo, setLoadingInfo] = useState(true);
  const [openingUrl, setOpeningUrl] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [appInfo, configuredRepo] = await Promise.all([
          InstallationHandler.getInstalledAppInfo(),
          UpdateRepository.getAppRepo().catch(() => APP_GITHUB_REPO),
        ]);
        if (!active) return;
        setInstalledInfo(appInfo);
        if (configuredRepo) setRepoSlug(configuredRepo);
      } finally {
        if (active) setLoadingInfo(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const appName = Constants.expoConfig?.name ?? 'TeleDrive';
  const appVersion =
    installedInfo?.version ?? Constants.expoConfig?.version ?? '1.0.0';
  const buildNumber =
    installedInfo?.buildNumber ?? Constants.expoConfig?.android?.versionCode;

  const [owner] = repoSlug.split('/');
  const githubRepoUrl = `https://github.com/${repoSlug}`;
  const githubReleasesUrl = `https://github.com/${repoSlug}/releases`;
  const githubIssuesUrl = `https://github.com/${repoSlug}/issues`;
  const developerProfileUrl = `https://github.com/${owner}`;

  const openExternal = useCallback(
    async (url: string) => {
      if (openingUrl) return;
      setOpeningUrl(url);
      setErrorMessage(null);
      try {
        const supported = await Linking.canOpenURL(url);
        if (!supported) {
          setErrorMessage(t.settings.cannotOpenLink);
          return;
        }
        await Linking.openURL(url);
      } catch (error) {
        setErrorMessage(
          error instanceof Error ? error.message : t.settings.cannotOpenLink,
        );
      } finally {
        setOpeningUrl(null);
      }
    },
    [openingUrl, t.settings.cannotOpenLink],
  );

  return (
    <SettingsSubmenuLayout title={t.settings.aboutTitle}>
      {errorMessage ? <SettingsBanner message={errorMessage} tone="error" /> : null}

      {/* Prominent Application Identity Card */}
      <SettingsGroup>
        <View style={styles.identityCard}>
          <View
            style={[
              styles.iconWrap,
              {
                backgroundColor: theme.surfaceElevated,
                borderColor: theme.borderAccent,
              },
            ]}
          >
            <Image source={TELEDRIVE_ICON} style={styles.appIcon} />
          </View>
          <Text style={[styles.appName, { color: theme.textPrimary }]}>
            {appName}
          </Text>
          <Text style={[styles.appDesc, { color: theme.textSecondary }]}>
            {t.settings.appDescription}
          </Text>
          <View
            style={[
              styles.versionPill,
              {
                backgroundColor: theme.accentTint,
                borderColor: theme.borderAccent,
              },
            ]}
          >
            {loadingInfo ? (
              <ActivityIndicator size="small" color={theme.accent} />
            ) : (
              <Text style={[styles.versionPillText, { color: theme.accent }]}>
                {buildNumber
                  ? `v${appVersion} (${buildNumber})`
                  : `v${appVersion}`}
              </Text>
            )}
          </View>
        </View>
        <SettingsDivider />
        <SettingsRow label={t.settings.version} value={appVersion} />
        {buildNumber !== undefined ? (
          <>
            <SettingsDivider />
            <SettingsRow
              label={t.settings.buildNumber}
              value={String(buildNumber)}
            />
          </>
        ) : null}
      </SettingsGroup>

      {/* Developer Section */}
      <SettingsGroup title={t.settings.sectionDeveloper}>
        <SettingsRow
          icon={
            <User
              size={20}
              color={theme.accent}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
          }
          label={owner}
          subtitle={t.settings.developerNameLabel}
        />
        <SettingsDivider insetWithIcon />
        <SettingsRow
          icon={<GitHubMark color={theme.accent} size={20} />}
          label={t.settings.developerGithub}
          subtitle={`github.com/${owner}`}
          disabled={openingUrl === developerProfileUrl}
          trailing={
            <ExternalLink
              size={16}
              color={theme.textMuted}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
          }
          onPress={() => {
            void openExternal(developerProfileUrl);
          }}
        />
      </SettingsGroup>

      {/* Open Source / Project Links */}
      <SettingsGroup title={t.settings.sectionProjectLinks}>
        <SettingsRow
          icon={<GitHubMark color={theme.accent} size={20} />}
          label={t.settings.githubRepository}
          subtitle={repoSlug}
          disabled={openingUrl === githubRepoUrl}
          trailing={
            <ExternalLink
              size={16}
              color={theme.textMuted}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
          }
          onPress={() => {
            void openExternal(githubRepoUrl);
          }}
        />
        <SettingsDivider insetWithIcon />
        <SettingsRow
          icon={
            <Tag
              size={20}
              color={theme.accent}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
          }
          label={t.settings.githubReleases}
          subtitle={`${repoSlug}/releases`}
          disabled={openingUrl === githubReleasesUrl}
          trailing={
            <ExternalLink
              size={16}
              color={theme.textMuted}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
          }
          onPress={() => {
            void openExternal(githubReleasesUrl);
          }}
        />
        <SettingsDivider insetWithIcon />
        <SettingsRow
          icon={
            <Bug
              size={20}
              color={theme.accent}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
          }
          label={t.settings.reportIssue}
          subtitle={`${repoSlug}/issues`}
          disabled={openingUrl === githubIssuesUrl}
          trailing={
            <ExternalLink
              size={16}
              color={theme.textMuted}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
          }
          onPress={() => {
            void openExternal(githubIssuesUrl);
          }}
        />
      </SettingsGroup>
    </SettingsSubmenuLayout>
  );
}

const styles = StyleSheet.create({
  identityCard: {
    alignItems: 'center',
    paddingVertical: TeleDriveSpacing.lg,
    paddingHorizontal: TeleDriveSpacing.md,
    gap: TeleDriveSpacing.xs,
  },
  iconWrap: {
    width: 76,
    height: 76,
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  appIcon: {
    width: 76,
    height: 76,
  },
  appName: {
    ...TeleDriveTypography.titleLarge,
    textAlign: 'center',
  },
  appDesc: {
    ...TeleDriveTypography.caption,
    textAlign: 'center',
  },
  versionPill: {
    marginTop: 4,
    paddingHorizontal: TeleDriveSpacing.sm,
    paddingVertical: 4,
    borderRadius: TeleDriveRadii.pill,
    borderWidth: 1,
    minHeight: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  versionPillText: {
    ...TeleDriveTypography.caption,
    fontWeight: '600',
  },
});
