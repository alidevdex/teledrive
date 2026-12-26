import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { router } from 'expo-router';
import { FolderPlus, FolderUp, Plus, Upload, X } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import {
  Alert,
  BackHandler,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTeleDriveState } from '@/core/AppStateProvider';
import { useAppI18n } from '@/core/i18n';
import { VaultRepository } from '@/data/VaultRepository';
import { FileCategory } from '@/domain/models';
import { EncryptedTransferPipeline } from '@/storage/EncryptedTransferPipeline';
import {
  TeleDriveElevation,
  TeleDriveIcons,
  TeleDriveMotion,
  TeleDriveRadii,
  TeleDriveSpacing,
  TeleDriveTypography,
  useTeleDriveTheme,
} from '../tokens';
import { GlassFAB } from './GlassFAB';
import { LiquidGlassSurface } from './LiquidGlassSurface';

export interface TeleDriveUploadActionProps {
  currentFolderId?: string | null;
}

interface ExpandableActionItem {
  key: 'new-folder' | 'upload-folder' | 'upload-files';
  label: string;
  icon: React.ReactNode;
  staggerIndex: number;
  onPress: () => void;
}

function classifyCategory(ext: string): FileCategory {
  const e = ext.toLowerCase();
  if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'heic'].includes(e)) return 'images';
  if (['mp4', 'mov', 'mkv', 'webm', 'avi'].includes(e)) return 'videos';
  if (['mp3', 'wav', 'aac', 'ogg', 'flac', 'm4a'].includes(e)) return 'audio';
  if (['zip', 'rar', '7z', 'tar', 'gz'].includes(e)) return 'archives';
  return 'documents';
}

async function uploadDirectoryRecursive(
  dir: Directory,
  parentFolderId: string | null,
): Promise<number> {
  const rawName = dir.name?.trim() || `Folder_${Date.now()}`;
  let decodedName = rawName;
  try {
    decodedName = decodeURIComponent(rawName);
  } catch {}
  const createdFolder = await VaultRepository.createFolder(
    decodedName,
    parentFolderId,
  );
  const targetFolderId = createdFolder?.id ?? parentFolderId;

  let uploadedCount = 0;
  const entries = dir.list();
  for (const entry of entries) {
    if (entry instanceof Directory) {
      uploadedCount += await uploadDirectoryRecursive(entry, targetFolderId);
    } else if (entry instanceof File) {
      const fullName = entry.name || `file_${Date.now()}`;
      let decodedFileName = fullName;
      try {
        decodedFileName = decodeURIComponent(fullName);
      } catch {}
      const dotIdx = decodedFileName.lastIndexOf('.');
      const baseName = dotIdx > 0 ? decodedFileName.slice(0, dotIdx) : decodedFileName;
      const extension = dotIdx > 0 ? decodedFileName.slice(dotIdx + 1) : 'bin';

      // Stage content:// SAF files into cache so native crypto & TDLib can read them directly
      const isContentUri = entry.uri.startsWith('content://');
      const stagedPlain = isContentUri
        ? new File(
            Paths.cache,
            `td_src_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.${extension}`,
          )
        : null;
      const tempEnc = new File(
        Paths.cache,
        `td_enc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.tdenc`,
      );

      try {
        let sourceUri = entry.uri;
        if (stagedPlain) {
          entry.copy(stagedPlain);
          sourceUri = stagedPlain.uri;
        }
        await EncryptedTransferPipeline.uploadFile({
          localUri: sourceUri,
          encryptedTempUri: tempEnc.uri,
          folderId: targetFolderId,
          name: baseName,
          extension,
          category: classifyCategory(extension),
          sizeBytes: entry.size ?? 0,
        });
        uploadedCount += 1;
      } finally {
        try {
          if (tempEnc.exists) tempEnc.delete();
        } catch {}
        try {
          if (stagedPlain?.exists) stagedPlain.delete();
        } catch {}
      }
    }
  }
  return uploadedCount;
}

function AnimatedActionPill({
  item,
  visible,
  rtl,
}: {
  item: ExpandableActionItem;
  visible: boolean;
  rtl: boolean;
}) {
  const theme = useTeleDriveTheme();
  const { getTourTargetRefCallback } = useTeleDriveState();
  const opacity = useSharedValue(0);
  const translateY = useSharedValue(18);
  const scale = useSharedValue(0.92);

  useEffect(() => {
    if (visible) {
      const delay = item.staggerIndex * 45;
      opacity.value = withDelay(delay, withTiming(1, { duration: 180 }));
      translateY.value = withDelay(delay, withSpring(0, TeleDriveMotion.spring));
      scale.value = withDelay(delay, withSpring(1, TeleDriveMotion.spring));
    } else {
      opacity.value = 0;
      translateY.value = 18;
      scale.value = 0.92;
    }
  }, [visible, item.staggerIndex, opacity, translateY, scale]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }, { scale: scale.value }],
  }));

  return (
    <Animated.View collapsable={false} style={animStyle}>
      <Pressable
        ref={getTourTargetRefCallback(`action-${item.key}`)}
        collapsable={false}
        accessibilityRole="button"
        accessibilityLabel={item.label}
        onPress={item.onPress}
        style={({ pressed }) => [pressed && styles.pillPressed]}
      >
        <LiquidGlassSurface
          variant="elevated"
          radius={TeleDriveRadii.pill}
          interactive
          style={[
            styles.actionPill,
            TeleDriveElevation.floating,
            {
              backgroundColor: theme.surfaceElevated,
              borderColor: theme.borderStrong,
            },
          ]}
        >
          <View
            style={[
              styles.pillInner,
              { flexDirection: rtl ? 'row-reverse' : 'row' },
            ]}
          >
            {item.icon}
            <Text
              numberOfLines={1}
              style={[styles.pillLabel, { color: theme.textPrimary }]}
            >
              {item.label}
            </Text>
          </View>
        </LiquidGlassSurface>
      </Pressable>
    </Animated.View>
  );
}

/**
 * Google Drive-inspired expandable vertical floating action menu.
 *
 * Collapsed: Primary circular "+" button.
 * Expanded: Full-screen translucent overlay, sequential pill stack
 * (New folder, Upload folder, Upload files) aligned above the "X" close button.
 */
export function TeleDriveUploadAction({
  currentFolderId = null,
}: TeleDriveUploadActionProps) {
  const insets = useSafeAreaInsets();
  const { rtl, t } = useAppI18n();
  const theme = useTeleDriveTheme();
  const {
    account,
    settings,
    createFolder,
    refreshAll,
    tourActive,
    tourStep,
    setTourStep,
    tourUploadMenuDismissSignal,
    tourUploadMenuOpenSignal,
    getTourTargetRefCallback,
  } = useTeleDriveState();

  const [menuOpen, setMenuOpen] = useState(false);
  const [prevDismissSignal, setPrevDismissSignal] = useState(tourUploadMenuDismissSignal);
  const [prevOpenSignal, setPrevOpenSignal] = useState(tourUploadMenuOpenSignal);
  const [folderDialogOpen, setFolderDialogOpen] = useState(false);
  const [folderName, setFolderName] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  if (tourUploadMenuDismissSignal !== prevDismissSignal) {
    setPrevDismissSignal(tourUploadMenuDismissSignal);
    if (tourUploadMenuDismissSignal > 0) {
      setMenuOpen(false);
    }
  }

  if (tourUploadMenuOpenSignal !== prevOpenSignal) {
    setPrevOpenSignal(tourUploadMenuOpenSignal);
    if (tourUploadMenuOpenSignal > 0) {
      setMenuOpen(true);
    }
  }

  useEffect(() => {
    if (!menuOpen || Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setMenuOpen(false);
      return true;
    });
    return () => sub.remove();
  }, [menuOpen]);

  const bottomOffset =
    Math.max(insets.bottom, TeleDriveSpacing.sm) + TeleDriveSpacing.floatingNavInset;
  const sidePosition = rtl ? { left: TeleDriveSpacing.md } : { right: TeleDriveSpacing.md };

  const runGuarded = async (fn: () => Promise<void> | void) => {
    if (actionBusy) return;
    setActionBusy(true);
    setMenuOpen(false);
    try {
      await fn();
    } finally {
      setTimeout(() => {
        setActionBusy(false);
      }, 250);
    }
  };

  const handleUploadFiles = () =>
    runGuarded(async () => {
      try {
        const result = await DocumentPicker.getDocumentAsync({
          multiple: true,
          copyToCacheDirectory: true,
        });
        if (result.canceled || !result.assets || result.assets.length === 0) return;
        if (!account.connected) {
          Alert.alert(
            t.uploadMenu.telegramNotConnectedTitle,
            t.uploadMenu.signInToUploadFiles,
            [
              { text: t.actions.cancel, style: 'cancel' },
              {
                text: t.uploadMenu.signIn,
                onPress: () => router.push('/auth'),
              },
            ],
          );
          return;
        }
        let uploadedCount = 0;
        for (const asset of result.assets) {
          const fullName = asset.name ?? `file_${Date.now()}`;
          const dotIdx = fullName.lastIndexOf('.');
          const baseName = dotIdx > 0 ? fullName.slice(0, dotIdx) : fullName;
          const extension = dotIdx > 0 ? fullName.slice(dotIdx + 1) : 'bin';
          const tempFile = new File(Paths.cache, `td_enc_${Date.now()}.tdenc`);
          try {
            await EncryptedTransferPipeline.uploadFile({
              localUri: asset.uri,
              encryptedTempUri: tempFile.uri,
              folderId: currentFolderId,
              name: baseName,
              extension,
              category: classifyCategory(extension),
              sizeBytes: asset.size ?? 0,
            });
            uploadedCount += 1;
          } finally {
            try {
              if (tempFile.exists) tempFile.delete();
            } catch {}
          }
        }
        await refreshAll();
        if (settings.uploadNotifications) {
          Alert.alert(
            t.uploadMenu.uploadCompleteTitle,
            t.uploadMenu.uploadedCount(uploadedCount),
          );
        }
      } catch (error) {
        Alert.alert(
          t.uploadMenu.uploadFailedTitle,
          error instanceof Error ? error.message : t.uploadMenu.uploadFailedTitle,
        );
      }
    });

  const handleUploadFolder = () =>
    runGuarded(async () => {
      if (Platform.OS === 'web') {
        Alert.alert(
          t.uploadMenu.folderPickerWebTitle,
          t.uploadMenu.folderPickerWebBody,
        );
        return;
      }
      try {
        const picked = await Directory.pickDirectoryAsync();
        if (!picked) return;
        if (!account.connected) {
          Alert.alert(
            t.uploadMenu.telegramNotConnectedTitle,
            t.uploadMenu.signInToUploadFolders,
            [
              { text: t.actions.cancel, style: 'cancel' },
              {
                text: t.uploadMenu.signIn,
                onPress: () => router.push('/auth'),
              },
            ],
          );
          return;
        }
        const uploadedCount = await uploadDirectoryRecursive(
          picked,
          currentFolderId,
        );
        await refreshAll();
        if (settings.uploadNotifications && uploadedCount > 0) {
          Alert.alert(
            t.uploadMenu.uploadCompleteTitle,
            t.uploadMenu.uploadedCount(uploadedCount),
          );
        }
      } catch (error) {
        Alert.alert(
          t.uploadMenu.uploadFailedTitle,
          error instanceof Error ? error.message : t.uploadMenu.uploadFailedTitle,
        );
      }
    });

  const handleOpenNewFolder = () =>
    runGuarded(() => {
      setFolderName('');
      setFolderDialogOpen(true);
    });

  const handleCreateFolder = async () => {
    const trimmed = folderName.trim();
    if (!trimmed) return;
    await createFolder(trimmed, currentFolderId);
    setFolderDialogOpen(false);
    setFolderName('');
  };

  // Ordered top-to-bottom visually; staggerIndex animates bottom-to-top
  const actions: ExpandableActionItem[] = [
    {
      key: 'new-folder',
      label: t.uploadMenu.newFolder,
      staggerIndex: 2,
      icon: (
        <FolderPlus
          size={19}
          color={theme.accent}
          strokeWidth={TeleDriveIcons.strokeWidth}
        />
      ),
      onPress: handleOpenNewFolder,
    },
    {
      key: 'upload-folder',
      label: t.uploadMenu.uploadFolder,
      staggerIndex: 1,
      icon: (
        <FolderUp
          size={19}
          color={theme.accent}
          strokeWidth={TeleDriveIcons.strokeWidth}
        />
      ),
      onPress: handleUploadFolder,
    },
    {
      key: 'upload-files',
      label: t.uploadMenu.uploadFiles,
      staggerIndex: 0,
      icon: (
        <Upload
          size={19}
          color={theme.accent}
          strokeWidth={TeleDriveIcons.strokeWidth}
        />
      ),
      onPress: handleUploadFiles,
    },
  ];

  return (
    <>
      {/* Collapsed Primary Circular "+" Button */}
      {!menuOpen ? (
        <View
          ref={getTourTargetRefCallback('upload-fab')}
          collapsable={false}
          style={[styles.fabWrap, sidePosition, { bottom: bottomOffset }]}
        >
          <GlassFAB
            accessibilityLabel={t.uploadMenu.uploadFiles}
            icon={
              <Plus
                size={22}
                color={theme.onAccent}
                strokeWidth={TeleDriveIcons.strokeWidth}
              />
            }
            onPress={() => {
              setMenuOpen(true);
              if (tourActive && tourStep === 1) {
                setTourStep(2);
              }
            }}
          />
        </View>
      ) : null}

      {/* Full-Screen Dimmed Overlay + Vertical Expandable Pill Stack */}
      {menuOpen ? (
        <View style={styles.menuPortal}>
          <Pressable
            style={[styles.overlay, { backgroundColor: theme.glassScrim }]}
            onPress={() => setMenuOpen(false)}
          >
            <View
              pointerEvents="box-none"
              style={[
                styles.stackContainer,
                sidePosition,
                {
                  bottom: bottomOffset,
                  alignItems: rtl ? 'flex-start' : 'flex-end',
                },
              ]}
            >
              <View
                ref={getTourTargetRefCallback('upload-menu')}
                collapsable={false}
                style={[
                  styles.pillsColumn,
                  { alignItems: rtl ? 'flex-start' : 'flex-end' },
                ]}
              >
                {actions.map((item) => (
                  <AnimatedActionPill
                    key={item.key}
                    item={item}
                    visible={menuOpen}
                    rtl={rtl}
                  />
                ))}
              </View>

              {/* Transformed Close ("X") Button */}
              <GlassFAB
                accessibilityLabel={t.actions.cancel}
                icon={
                  <X
                    size={22}
                    color={theme.onAccent}
                    strokeWidth={TeleDriveIcons.strokeWidth}
                  />
                }
                onPress={() => setMenuOpen(false)}
              />
            </View>
          </Pressable>
        </View>
      ) : null}

      {/* New Folder Dialog */}
      <Modal
        visible={folderDialogOpen}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setFolderDialogOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={[styles.dialogBackdrop, { backgroundColor: theme.glassScrim }]}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setFolderDialogOpen(false)}
          />
          <LiquidGlassSurface
            variant="elevated"
            radius={TeleDriveRadii.lg}
            style={[styles.dialogCard, TeleDriveElevation.sheet]}
          >
            <Text style={[styles.dialogTitle, { color: theme.textPrimary }]}>
              {t.uploadMenu.newFolder}
            </Text>
            <TextInput
              value={folderName}
              onChangeText={setFolderName}
              placeholder={t.uploadMenu.folderNamePlaceholder}
              placeholderTextColor={theme.textMuted}
              autoFocus
              returnKeyType="done"
              onSubmitEditing={handleCreateFolder}
              style={[
                styles.dialogInput,
                {
                  backgroundColor: theme.surfaceElevated,
                  borderColor: theme.borderSubtle,
                  color: theme.textPrimary,
                },
              ]}
            />
            <View
              style={[
                styles.dialogActions,
                { flexDirection: rtl ? 'row-reverse' : 'row' },
              ]}
            >
              <Pressable
                accessibilityRole="button"
                onPress={() => setFolderDialogOpen(false)}
                style={styles.cancelBtn}
              >
                <Text style={[styles.cancelText, { color: theme.textSecondary }]}>
                  {t.actions.cancel}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={handleCreateFolder}
                style={[
                  styles.createBtn,
                  { backgroundColor: theme.accent },
                  !folderName.trim() && styles.createBtnDisabled,
                ]}
              >
                <Text style={[styles.createText, { color: theme.onAccent }]}>
                  {t.actions.create}
                </Text>
              </Pressable>
            </View>
          </LiquidGlassSurface>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  fabWrap: {
    position: 'absolute',
  },
  menuPortal: {
    ...StyleSheet.absoluteFill,
    zIndex: 900,
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(17, 17, 16, 0.72)',
  },
  stackContainer: {
    position: 'absolute',
    gap: TeleDriveSpacing.sm,
  },
  pillsColumn: {
    gap: TeleDriveSpacing.sm,
  },
  actionPill: {
    borderWidth: 1,
    minHeight: 48,
    paddingHorizontal: TeleDriveSpacing.lg,
    justifyContent: 'center',
  },
  pillInner: {
    alignItems: 'center',
    gap: TeleDriveSpacing.sm,
  },
  pillLabel: {
    ...TeleDriveTypography.callout,
    fontWeight: '600',
    writingDirection: 'auto',
  },
  pillPressed: {
    opacity: 0.85,
  },
  dialogBackdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: TeleDriveSpacing.lg,
  },
  dialogCard: {
    width: '100%',
    maxWidth: 340,
    padding: TeleDriveSpacing.lg,
    gap: TeleDriveSpacing.md,
  },
  dialogTitle: {
    ...TeleDriveTypography.titleMedium,
    writingDirection: 'auto',
  },
  dialogInput: {
    height: 44,
    borderRadius: TeleDriveRadii.sm,
    borderWidth: 1,
    paddingHorizontal: TeleDriveSpacing.sm,
    ...TeleDriveTypography.body,
    writingDirection: 'auto',
  },
  dialogActions: {
    justifyContent: 'flex-end',
    gap: TeleDriveSpacing.xs,
  },
  cancelBtn: {
    height: 38,
    paddingHorizontal: TeleDriveSpacing.md,
    borderRadius: TeleDriveRadii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    ...TeleDriveTypography.callout,
  },
  createBtn: {
    height: 38,
    paddingHorizontal: TeleDriveSpacing.md,
    borderRadius: TeleDriveRadii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createBtnDisabled: {
    opacity: 0.45,
  },
  createText: {
    ...TeleDriveTypography.callout,
    fontWeight: '600',
  },
});
