import { Check, Folder } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import {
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
}

/**
 * Shared Rename, Move, and Details sheets for Home, Files, and Recent.
 * Backed directly by VaultRepository actions in AppStateProvider.
 */
export function FileActionSheets({ target, mode, onClose }: FileActionSheetsProps) {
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

  // Exclude self and descendants when moving a folder
  const validMoveDestinations = useMemo(() => {
    if (!target || mode !== 'move') return [];
    if (target.kind === 'file') return folders;

    const excluded = new Set<string>([target.id]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const f of folders) {
        if (f.parentId && excluded.has(f.parentId) && !excluded.has(f.id)) {
          excluded.add(f.id);
          changed = true;
        }
      }
    }
    return folders.filter((f) => !excluded.has(f.id));
  }, [target, mode, folders]);

  const handleRenameSubmit = async () => {
    const trimmed = draftName.trim();
    if (!trimmed || !target) return;
    if (target.kind === 'file') {
      await renameFile(target.id, trimmed);
    } else {
      await renameFolder(target.id, trimmed);
    }
    onClose();
  };

  const handleMoveSelect = async (destFolderId: string | null) => {
    if (!target) return;
    if (target.kind === 'file') {
      await moveFile(target.id, destFolderId);
    } else {
      await moveFolder(target.id, destFolderId);
    }
    onClose();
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
                onPress={handleRenameSubmit}
                style={[
                  styles.confirmBtn,
                  { backgroundColor: theme.accent },
                  !draftName.trim() && styles.confirmBtnDisabled,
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
        visible={mode === 'move' && (fileRecord !== null || folderRecord !== null)}
        title={t.actions.moveTo}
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
            {currentParentId === null ? (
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
              {currentParentId === dest.id ? (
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
              label={rtl ? 'التشفير' : 'Encryption'}
              value={fileRecord.isEncrypted ? 'AES-256-GCM' : rtl ? 'غير مشفر' : 'Not encrypted'}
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
            <DetailRow
              label={t.actions.items}
              value={String(
                files.filter((f) => f.folderId === folderRecord.id).length +
                  folders.filter((f) => f.parentId === folderRecord.id).length,
              )}
              rtl={rtl}
            />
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
