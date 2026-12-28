import { Backdrop } from '@onlymoein/liquidglass-native';
import { Image } from 'expo-image';
import * as Linking from 'expo-linking';
import { ArrowDown } from 'lucide-react-native';
import React from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { formatFileSize } from '@/core/format';
import { useAppI18n } from '@/core/i18n';
import { LiquidGlassSurface } from '@/ui/components';
import {
  TeleDriveIcons,
  TeleDriveRadii,
  TeleDriveSpacing,
  TeleDriveTypography,
  useTeleDriveTheme,
} from '@/ui/tokens';
import { useUpdateManager } from '@/updates';

function formatSpeed(bytesPerSec: number): string {
  if (bytesPerSec <= 0) return '0 B/s';
  if (bytesPerSec < 1024) return `${bytesPerSec} B/s`;
  if (bytesPerSec < 1024 * 1024) return `${(bytesPerSec / 1024).toFixed(1)} KB/s`;
  return `${(bytesPerSec / (1024 * 1024)).toFixed(2)} MB/s`;
}

function AlertRule() {
  const theme = useTeleDriveTheme();
  return <View style={[styles.rule, { backgroundColor: theme.borderSubtle }]} />;
}

function AlertAction({
  label,
  emphasised = false,
  destructive = false,
  disabled = false,
  onPress,
}: {
  label: string;
  emphasised?: boolean;
  destructive?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const theme = useTeleDriveTheme();
  return (
    <Pressable
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.actionRow,
        pressed && !disabled && { backgroundColor: theme.surfaceElevated },
        disabled && { opacity: 0.45 },
      ]}
    >
      <Text
        style={[
          styles.actionLabel,
          {
            color: destructive
              ? theme.danger
              : emphasised
                ? theme.accent
                : theme.textSecondary,
            fontWeight: emphasised ? '600' : '400',
          },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * BitChord-inspired frosted alert dialog for Software Updates.
 * Stacks full-bleed hairline action rows cleanly under release notes and progress.
 */
export function UpdatePromptModal() {
  const theme = useTeleDriveTheme();
  const { rtl, t } = useAppI18n();
  const {
    state,
    startDownload,
    pauseDownload,
    resumeDownload,
    cancelDownload,
    installUpdate,
    openInstallPermissionSettings,
    retry,
    dismissLater,
    closeDialog,
  } = useUpdateManager();

  const release = state.latestRelease;
  const asset = state.selectedAsset;
  const visible = state.dialogVisible && release !== null;
  if (!visible || !release) return null;

  const canDismiss = !state.isMandatory;
  const pct = Math.round(Math.min(1, Math.max(0, state.progress)) * 100);
  const totalBytes = state.totalBytes || asset?.sizeBytes || 0;
  const showProgress =
    state.status === 'downloading' ||
    state.status === 'paused' ||
    state.status === 'verifying' ||
    state.status === 'ready_to_install';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {
        if (canDismiss) closeDialog();
      }}
    >
      <View style={styles.scrim}>
        {Platform.OS === 'web' ? (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: theme.glassScrim }]} />
        ) : (
          <Backdrop
            style={[StyleSheet.absoluteFill, { backgroundColor: theme.glassScrim }]}
          />
        )}
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => {
            if (canDismiss) closeDialog();
          }}
        />
        <LiquidGlassSurface
          variant="elevated"
          radius={TeleDriveRadii.xl}
          style={styles.card}
        >
          <View style={styles.body}>
            <View style={styles.iconBadgeWrap}>
              <Image
                source={require('../../../assets/images/icon.png')}
                style={styles.appIcon}
                contentFit="cover"
              />
              <View
                style={[
                  styles.updateIconBadge,
                  {
                    backgroundColor: theme.accent,
                    borderColor: theme.surface,
                  },
                ]}
              >
                <ArrowDown
                  size={12}
                  color={theme.onAccent}
                  strokeWidth={TeleDriveIcons.strokeWidth}
                />
              </View>
            </View>

            <Text style={[styles.heading, { color: theme.textPrimary }]}>
              TeleDrive · {t.updates.screenTitle}
            </Text>

            <Text style={[styles.versionMeta, { color: theme.textSecondary }]}>
              {`v${state.installedVersion} → ${release.tagName}`}
              {asset ? ` · ${formatFileSize(asset.sizeBytes)}` : ''}
            </Text>

            {release.summary ? (
              <Text style={[styles.summary, { color: theme.textPrimary }]}>
                {release.summary}
              </Text>
            ) : null}

            {/* Inline hairline progress bar */}
            {showProgress ? (
              <View style={styles.progressWrap}>
                <View
                  style={[styles.progressTrack, { backgroundColor: theme.surfaceMuted }]}
                >
                  <View
                    style={[
                      styles.progressFill,
                      { width: `${pct}%`, backgroundColor: theme.accent },
                    ]}
                  />
                </View>
                <View
                  style={[
                    styles.progressMetaRow,
                    { flexDirection: rtl ? 'row-reverse' : 'row' },
                  ]}
                >
                  <Text style={[styles.progressMeta, { color: theme.textSecondary }]}>
                    {pct}% · {formatFileSize(state.downloadedBytes)} / {formatFileSize(totalBytes)}
                  </Text>
                  {state.status === 'downloading' && state.speedBytesPerSec > 0 ? (
                    <Text style={[styles.progressMeta, { color: theme.accentSecondary }]}>
                      {formatSpeed(state.speedBytesPerSec)}
                    </Text>
                  ) : null}
                </View>
              </View>
            ) : null}

            {state.status === 'verifying' || state.status === 'installing' ? (
              <View style={[styles.statusLine, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
                <ActivityIndicator size="small" color={theme.accent} />
                <Text style={[styles.statusText, { color: theme.textSecondary }]}>
                  {t.updates.states[state.status]}
                </Text>
              </View>
            ) : null}

            {state.errorMessage || state.incompatibilityReason ? (
              <Text style={[styles.errorText, { color: theme.danger }]}>
                {state.incompatibilityReason ?? state.errorMessage}
              </Text>
            ) : null}

            {state.status === 'ready_to_install' && state.requiresInstallPermission ? (
              <Text style={[styles.hintText, { color: theme.accentSecondary }]}>
                {t.updates.permissionHint}
              </Text>
            ) : null}

            {release.changelog.length > 0 || !release.summary ? (
              <>
                <View style={[styles.innerRuleWrap]}>
                  <AlertRule />
                </View>
                <Text
                  style={[
                    styles.notesHeading,
                    { color: theme.textMuted, textAlign: rtl ? 'right' : 'left' },
                  ]}
                >
                  {t.updates.whatsNew}
                </Text>
                <ScrollView style={styles.notesScroll} nestedScrollEnabled>
                  <View style={styles.notesList}>
                    {release.changelog.length > 0 ? (
                      release.changelog.map((item, i) => (
                        <Text
                          key={`${i}-${item}`}
                          style={[
                            styles.noteItem,
                            { color: theme.textPrimary, textAlign: rtl ? 'right' : 'left' },
                          ]}
                        >
                          • {item}
                        </Text>
                      ))
                    ) : (
                      <Text
                        style={[
                          styles.noteItem,
                          { color: theme.textMuted, textAlign: rtl ? 'right' : 'left' },
                        ]}
                      >
                        {t.updates.noChangelog}
                      </Text>
                    )}
                  </View>
                </ScrollView>
              </>
            ) : null}
          </View>

          {/* Stacked BitChord-style full-width AlertActions */}
          <AlertRule />
          {state.status === 'downloading' ? (
            <>
              <AlertAction label={t.updates.pause} onPress={pauseDownload} />
              <AlertRule />
              <AlertAction label={t.updates.cancel} destructive onPress={cancelDownload} />
            </>
          ) : state.status === 'paused' ? (
            <>
              <AlertAction label={t.updates.resume} emphasised onPress={resumeDownload} />
              <AlertRule />
              <AlertAction label={t.updates.cancel} destructive onPress={cancelDownload} />
            </>
          ) : state.status === 'ready_to_install' ? (
            <>
              {state.isReferenceOnly ? (
                <AlertAction
                  label={t.updates.openReleasePage}
                  emphasised
                  onPress={() => Linking.openURL(release.htmlUrl)}
                />
              ) : state.requiresInstallPermission ? (
                <AlertAction
                  label={t.updates.grantPermission}
                  emphasised
                  onPress={openInstallPermissionSettings}
                />
              ) : (
                <AlertAction
                  label={t.updates.installNow}
                  emphasised
                  onPress={installUpdate}
                />
              )}
              {canDismiss ? (
                <>
                  <AlertRule />
                  <AlertAction label={t.updates.later} onPress={dismissLater} />
                </>
              ) : null}
            </>
          ) : state.status === 'failed' || state.status === 'network_error' ? (
            <>
              <AlertAction label={t.updates.retry} emphasised onPress={retry} />
              {release.htmlUrl ? (
                <>
                  <AlertRule />
                  <AlertAction
                    label={t.updates.openReleasePage}
                    onPress={() => Linking.openURL(release.htmlUrl)}
                  />
                </>
              ) : null}
              {canDismiss ? (
                <>
                  <AlertRule />
                  <AlertAction label={t.updates.later} onPress={dismissLater} />
                </>
              ) : null}
            </>
          ) : state.status === 'incompatible' ? (
            <>
              {release.htmlUrl ? (
                <AlertAction
                  label={t.updates.openReleasePage}
                  emphasised
                  onPress={() => Linking.openURL(release.htmlUrl)}
                />
              ) : null}
              <AlertRule />
              <AlertAction label={t.updates.later} onPress={dismissLater} />
            </>
          ) : (
            <>
              <AlertAction
                label={t.updates.updateNow}
                emphasised
                onPress={startDownload}
              />
              {canDismiss ? (
                <>
                  <AlertRule />
                  <AlertAction label={t.updates.later} onPress={dismissLater} />
                </>
              ) : null}
            </>
          )}
        </LiquidGlassSurface>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: TeleDriveSpacing.lg,
  },
  card: {
    width: '100%',
    maxWidth: 320,
    borderWidth: 1,
    overflow: 'hidden',
  },
  body: {
    paddingHorizontal: 18,
    paddingTop: 20,
    paddingBottom: 16,
    alignItems: 'center',
    gap: 6,
  },
  appIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
  },
  iconBadgeWrap: {
    position: 'relative',
    marginBottom: 4,
  },
  updateIconBadge: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heading: {
    ...TeleDriveTypography.titleMedium,
    fontSize: 17,
    fontWeight: '600',
    textAlign: 'center',
  },
  versionMeta: {
    ...TeleDriveTypography.caption,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  summary: {
    ...TeleDriveTypography.callout,
    textAlign: 'center',
    marginTop: 2,
    writingDirection: 'auto',
  },
  progressWrap: {
    width: '100%',
    gap: 6,
    marginTop: 8,
  },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
  },
  progressMetaRow: {
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  progressMeta: {
    ...TeleDriveTypography.micro,
    fontVariant: ['tabular-nums'],
  },
  statusLine: {
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
  },
  statusText: {
    ...TeleDriveTypography.caption,
  },
  errorText: {
    ...TeleDriveTypography.caption,
    textAlign: 'center',
    marginTop: 4,
  },
  hintText: {
    ...TeleDriveTypography.caption,
    textAlign: 'center',
    marginTop: 4,
  },
  innerRuleWrap: {
    width: '100%',
    marginTop: 8,
  },
  notesHeading: {
    ...TeleDriveTypography.micro,
    fontWeight: '600',
    width: '100%',
    marginTop: 4,
  },
  notesScroll: {
    maxHeight: 160,
    width: '100%',
  },
  notesList: {
    gap: 4,
  },
  noteItem: {
    ...TeleDriveTypography.caption,
    lineHeight: 18,
    writingDirection: 'auto',
  },
  rule: {
    width: '100%',
    height: StyleSheet.hairlineWidth,
  },
  actionRow: {
    width: '100%',
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  actionLabel: {
    ...TeleDriveTypography.body,
    fontSize: 16,
  },
});
