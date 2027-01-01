import { Check, Folder } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useTeleDriveState } from '@/core/AppStateProvider';
import { formatFileSize, formatShortDate } from '@/core/format';
import { useAppI18n } from '@/core/i18n';
import { GlassModalSheet, LiquidGlassSurface } from '@/ui/components';
import {
  countFolderContents,
  invalidMoveDestinationIds,
  runBulk,
  type BulkResult,
} from '../fileActions';
import {
  TeleDriveElevation,
  TeleDriveIcons,
  TeleDriveRadii,
  TeleDriveSpacing,
  TeleDriveTypography,
  useTeleDriveTheme,
} from '@/ui/tokens';

export type FileActionMode = 'rename' | 'move' | 'details' | null;

export interface FileActionTarget {
  kind: 'file' | 'folder';
  id: string;
}

export interface FileActionSheetsProps {
  target: FileActionTarget | null;
  mode: FileActionMode;
  onClose: () => void;
  /** When set with mode="move", every target is moved (bulk move). */
  bulkMoveTargets?: FileActionTarget[] | null;
  /** Bulk move finished (possibly partially); failed ids stay selected. */
  onBulkMoveComplete?: (result: BulkResult) => void;
}

/**
 * Shared Rename, Move, and Details sheets for Home, Files, and Recent.
 * Backed directly by VaultRepository actions in AppStateProvider.
 */
export function FileActionSheets({
  target,
  mode,
  onClose,
  bulkMoveTargets,
  onBulkMoveComplete,
}: FileActionSheetsProps) {
  const theme = useTeleDriveTheme();
  const { rtl, t } = useAppI18n();
  const { files, folders, renameFile, renameFolder, moveFile, moveFolder } =
    useTeleDriveState();

  const fileRecord = useMemo(
    () => (target?.kind === 'file' ? files.find((f) => f.id === target.id) ?? null : null),
    [target, files],
  );
  const folderRecord = useMemo(
    () => (target?.kind === 'folder' ? folders.find((f) => f.id === target.id) ?? null : null),
    [target, folders],
  );

  const currentName = fileRecord?.name ?? folderRecord?.name ?? '';
  const currentParentId = fileRecord ? fileRecord.folderId : folderRecord?.parentId ?? null;

  const targetSyncKey = `${mode ?? ''}:${target?.id ?? ''}:${currentName}`;
  const [prevTargetSyncKey, setPrevTargetSyncKey] = useState(targetSyncKey);
  const [draftName, setDraftName] = useState(currentName);

  if (prevTargetSyncKey !== targetSyncKey) {
    setPrevTargetSyncKey(targetSyncKey);
    setDraftName(currentName);
  }

  const isBulkMove = mode === 'move' && (bulkMoveTargets?.length ?? 0) > 0;
  const moveTargets: FileActionTarget[] = isBulkMove
    ? (bulkMoveTargets as FileActionTarget[])
    : target
      ? [target]
      : [];

  // Exclude selected folders and their descendants as destinations
  // (moving a folder into itself or its child would create a cycle).
  const validMoveDestinations = useMemo(() => {
    if (mode !== 'move' || moveTargets.length === 0) return [];
    const excluded = invalidMoveDestinationIds(
      moveTargets.filter((item) => item.kind === 'folder').map((item) => item.id),
      folders,
    );
    return folders.filter((f) => !excluded.has(f.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, bulkMoveTargets, target, folders]);

  const [busy, setBusy] = useState(false);

  const handleRenameSubmit = async () => {
    const trimmed = draftName.trim();
    if (!trimmed || !target || busy) return;
    setBusy(true);
    try {
      if (target.kind === 'file') {
        await renameFile(target.id, trimmed);
      } else {
        await renameFolder(target.id, trimmed);
      }
      onClose();
    } catch (error) {
      Alert.alert(
        t.actions.renameFailedTitle,
        error instanceof Error ? error.message : t.actions.renameFailedTitle,
      );
    } finally {
      setBusy(false);
    }
  };

  const handleMoveSelect = async (destFolderId: string | null) => {
    if (moveTargets.length === 0 || busy) return;
    // Single target already in this location: nothing real to do.
    if (!isBulkMove && destFolderId === currentParentId) {
      onClose();
      return;
    }
    setBusy(true);
    try {
      const byId = new Map(moveTargets.map((item) => [item.id, item]));
      const result = await runBulk(
        moveTargets.map((item) => item.id),
        async (id) => {
          const item = byId.get(id);
          if (!item) return;
          if (item.kind === 'file') await moveFile(id, destFolderId);
          else await moveFolder(id, destFolderId);
        },
      );
      onClose();
      if (isBulkMove) {
        onBulkMoveComplete?.(result);
        if (result.failed.length > 0 && result.succeededIds.length > 0) {
          Alert.alert(
            t.files.bulkPartialTitle,
            t.files.bulkPartialBody(result.succeededIds.length, result.failed.length),
          );
        } else if (result.failed.length > 0) {
          const first = result.failed[0]?.error;
          Alert.alert(
            t.actions.moveFailedTitle,
            first instanceof Error ? first.message : t.actions.moveFailedTitle,
          );
        }
      } else if (result.failed.length > 0) {
        const first = result.failed[0]?.error;
        Alert.alert(
          t.actions.moveFailedTitle,
          first instanceof Error ? first.message : t.actions.moveFailedTitle,
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const locationName =
    folders.find((f) => f.id === currentParentId)?.name ?? t.home.myDrive;

  const detailsTitle = fileRecord
    ? `${fileRecord.name}.${fileRecord.extension}`
    : folderRecord?.name ?? t.actions.details;

  return (
    <>
      {/* Rename Modal */}
      <Modal
        visible={mode === 'rename' && (fileRecord !== null || folderRecord !== null)}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={onClose}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={[styles.dialogBackdrop, { backgroundColor: theme.glassScrim }]}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
          <LiquidGlassSurface
            variant="elevated"
            radius={TeleDriveRadii.lg}
            style={[styles.dialogCard, TeleDriveElevation.sheet]}
          >
            <Text style={[styles.dialogTitle, { color: theme.textPrimary, textAlign: rtl ? 'right' : 'left' }]}>
              {target?.kind === 'folder' ? t.actions.renameFolder : t.actions.renameFile}
            </Text>
            <TextInput
              value={draftName}
              onChangeText={setDraftName}
              placeholder={t.actions.namePlaceholder}
              placeholderTextColor={theme.textMuted}
              autoFocus
              returnKeyType="done"
              onSubmitEditing={handleRenameSubmit}
              style={[
                styles.dialogInput,
                {
                  backgroundColor: theme.surfaceElevated,
                  borderColor: theme.borderSubtle,
                  color: theme.textPrimary,
                  textAlign: rtl ? 'right' : 'left',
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
                onPress={onClose}
                style={styles.cancelBtn}
              >
                <Text style={[styles.cancelText, { color: theme.textSecondary }]}>
                  {t.actions.cancel}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: busy || !draftName.trim() }}
                disabled={busy || !draftName.trim()}
                onPress={handleRenameSubmit}
                style={[
                  styles.confirmBtn,
                  { backgroundColor: theme.accent },
                  (busy || !draftName.trim()) && styles.confirmBtnDisabled,
                ]}
              >
                <Text style={[styles.confirmText, { color: theme.onAccent }]}>
                  {t.actions.save}
                </Text>
              </Pressable>
            </View>
          </LiquidGlassSurface>
        </KeyboardAvoidingView>
      </Modal>

      {/* Move Destination Sheet */}
      <GlassModalSheet
        visible={
          mode === 'move' &&
          (isBulkMove || fileRecord !== null || folderRecord !== null)
        }
        title={
          isBulkMove
            ? `${t.actions.moveTo} · ${moveTargets.length} ${t.files.selected}`
            : t.actions.moveTo
        }
        onClose={onClose}
      >
        <ScrollView style={styles.moveList} showsVerticalScrollIndicator={false}>
          <Pressable
            accessibilityRole="button"
            onPress={() => handleMoveSelect(null)}
            style={({ pressed }) => [
              styles.moveRow,
              { flexDirection: rtl ? 'row-reverse' : 'row' },
              pressed && styles.pressed,
            ]}
          >
            <Folder
              size={18}
              color={theme.accent}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
            <Text style={[styles.moveLabel, { color: theme.textPrimary, textAlign: rtl ? 'right' : 'left' }]}>
              {t.actions.myDriveRoot}
            </Text>
            {!isBulkMove && currentParentId === null ? (
              <Check
                size={16}
                color={theme.accent}
                strokeWidth={TeleDriveIcons.strokeWidth}
              />
            ) : null}
          </Pressable>

          {validMoveDestinations.map((dest) => (
            <Pressable
              key={dest.id}
              accessibilityRole="button"
              onPress={() => handleMoveSelect(dest.id)}
              style={({ pressed }) => [
                styles.moveRow,
                { flexDirection: rtl ? 'row-reverse' : 'row' },
                pressed && styles.pressed,
              ]}
            >
              <Folder
                size={18}
                color={theme.accentSecondary}
                strokeWidth={TeleDriveIcons.strokeWidth}
              />
              <Text
                numberOfLines={1}
                style={[styles.moveLabel, { color: theme.textPrimary, textAlign: rtl ? 'right' : 'left' }]}
              >
                {dest.name}
              </Text>
              {!isBulkMove && currentParentId === dest.id ? (
                <Check
                  size={16}
                  color={theme.accent}
                  strokeWidth={TeleDriveIcons.strokeWidth}
                />
              ) : null}
            </Pressable>
          ))}
        </ScrollView>
      </GlassModalSheet>

      {/* Details Sheet */}
      <GlassModalSheet
        visible={mode === 'details' && (fileRecord !== null || folderRecord !== null)}
        title={detailsTitle}
        onClose={onClose}
      >
        {fileRecord ? (
          <View style={styles.detailsGrid}>
            <DetailRow label={t.actions.type} value={fileRecord.extension.toUpperCase()} rtl={rtl} />
            <DetailRow label={t.actions.size} value={formatFileSize(fileRecord.sizeBytes)} rtl={rtl} />
            <DetailRow label={t.actions.location} value={locationName} rtl={rtl} />
            <DetailRow
              label={t.actions.encryption}
              value={fileRecord.isEncrypted ? 'AES-256-GCM' : t.actions.notEncrypted}
              rtl={rtl}
            />
            <DetailRow label={t.actions.created} value={formatShortDate(fileRecord.createdAt)} rtl={rtl} />
            <DetailRow label={t.actions.modified} value={formatShortDate(fileRecord.modifiedAt)} rtl={rtl} />
            <DetailRow
              label={t.actions.lastOpened}
              value={
                fileRecord.lastOpenedAt
                  ? formatShortDate(fileRecord.lastOpenedAt)
                  : t.actions.notOpenedYet
              }
              rtl={rtl}
            />
          </View>
        ) : folderRecord ? (
          <View style={styles.detailsGrid}>
            <DetailRow label={t.actions.type} value={t.actions.folder} rtl={rtl} />
            <DetailRow label={t.actions.location} value={locationName} rtl={rtl} />
            {(() => {
              const contents = countFolderContents(folderRecord.id, files, folders);
              return (
                <>
                  <DetailRow
                    label={t.actions.items}
                    value={String(contents.fileCount + contents.folderCount)}
                    rtl={rtl}
                  />
                  <DetailRow
                    label={t.actions.totalSize}
                    value={formatFileSize(contents.totalSizeBytes)}
                    rtl={rtl}
                  />
                </>
              );
            })()}
            <DetailRow label={t.actions.created} value={formatShortDate(folderRecord.createdAt)} rtl={rtl} />
            <DetailRow label={t.actions.modified} value={formatShortDate(folderRecord.modifiedAt)} rtl={rtl} />
          </View>
        ) : null}
      </GlassModalSheet>
    </>
  );
}

function DetailRow({ label, value, rtl }: { label: string; value: string; rtl: boolean }) {
  const theme = useTeleDriveTheme();
  return (
    <View style={[styles.detailRow, { flexDirection: rtl ? 'row-reverse' : 'row' }]}>
      <Text style={[styles.detailLabel, { color: theme.textMuted }]}>{label}</Text>
      <Text numberOfLines={1} style={[styles.detailValue, { color: theme.textPrimary, textAlign: rtl ? 'left' : 'right' }]}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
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
  confirmBtn: {
    height: 38,
    paddingHorizontal: TeleDriveSpacing.md,
    borderRadius: TeleDriveRadii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtnDisabled: {
    opacity: 0.45,
  },
  confirmText: {
    ...TeleDriveTypography.callout,
    fontWeight: '600',
  },
  moveList: {
    maxHeight: 280,
  },
  moveRow: {
    minHeight: 44,
    alignItems: 'center',
    gap: TeleDriveSpacing.sm,
    paddingHorizontal: TeleDriveSpacing.xs,
    borderRadius: TeleDriveRadii.sm,
  },
  moveLabel: {
    ...TeleDriveTypography.callout,
    flex: 1,
    writingDirection: 'auto',
  },
  pressed: {
    opacity: 0.72,
  },
  detailsGrid: {
    gap: TeleDriveSpacing.xs,
    paddingBottom: TeleDriveSpacing.xs,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: TeleDriveSpacing.md,
    paddingVertical: 4,
  },
  detailLabel: {
    ...TeleDriveTypography.caption,
  },
  detailValue: {
    ...TeleDriveTypography.caption,
    flex: 1,
    textAlign: 'right',
  },
});
