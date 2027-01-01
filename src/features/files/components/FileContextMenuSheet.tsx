import { router } from 'expo-router';
import {
  ArrowDownToLine,
  FolderInput,
  FolderOpen,
  Info,
  Pencil,
  Share2,
  Trash2,
} from 'lucide-react-native';
import React, { useCallback, useMemo, useState } from 'react';
import { Alert } from 'react-native';

import { useTeleDriveState } from '@/core/AppStateProvider';
import { formatFileSize, formatShortDate } from '@/core/format';
import { useAppI18n } from '@/core/i18n';
import { GlassContextMenu, GlassModalSheet, type ContextMenuItem } from '@/ui/components';
import { TeleDriveIcons, useTeleDriveTheme } from '@/ui/tokens';
import {
  countFolderContents,
  getFileActionDescriptors,
  hasRemoteRef,
  type FileActionKey,
} from '../fileActions';
import { DeleteConfirmationDialog } from './DeleteConfirmationDialog';
import type { FileActionMode, FileActionTarget } from './FileActionSheets';

/**
 * Shared open/download/share behaviour with honest state handling:
 * a file that is not on Telegram yet cannot be opened/downloaded/shared,
 * and a disconnected account is offered sign-in instead of a raw error.
 */
export function useStoredFileActions() {
  const { account, files, openFile, downloadFile, shareFile } = useTeleDriveState();
  const { t } = useAppI18n();

  const promptSignIn = useCallback(() => {
    Alert.alert(t.files.downloadUnavailableTitle, t.files.downloadUnavailableBody, [
      { text: t.actions.cancel, style: 'cancel' },
      { text: t.uploadMenu.signIn, onPress: () => router.push('/auth') },
    ]);
  }, [t]);

  const guard = useCallback(
    (id: string): boolean => {
      const record = files.find((f) => f.id === id);
      if (record && !hasRemoteRef(record)) {
        Alert.alert(t.actions.notUploadedYet);
        return false;
      }
      if (!account.connected) {
        promptSignIn();
        return false;
      }
      return true;
    },
    [account.connected, files, promptSignIn, t],
  );

  const open = useCallback(
    (id: string) => {
      if (!guard(id)) return;
      void openFile(id).catch((error: unknown) => {
        Alert.alert(
          t.actions.openFailedTitle,
          error instanceof Error ? error.message : t.actions.openFailedTitle,
        );
      });
    },
    [guard, openFile, t],
  );

  const download = useCallback(
    (id: string) => {
      if (!guard(id)) return;
      void downloadFile(id).catch((error: unknown) => {
        Alert.alert(
          t.files.downloadFailedTitle,
          error instanceof Error ? error.message : t.files.downloadFailedTitle,
        );
      });
    },
    [downloadFile, guard, t],
  );

  const share = useCallback(
    (id: string) => {
      if (!guard(id)) return;
      void shareFile(id).catch((error: unknown) => {
        Alert.alert(
          t.actions.shareFailedTitle,
          error instanceof Error ? error.message : t.actions.shareFailedTitle,
        );
      });
    },
    [guard, shareFile, t],
  );

  return { open, download, share, promptSignIn };
}

export interface FileContextMenuSheetProps {
  target: FileActionTarget | null;
  onClose: () => void;
  /** Folder "Open" is navigation owned by the host screen. */
  onOpenFolder?: (folderId: string) => void;
  /** Rename / move / details are rendered by FileActionSheets. */
  onRequestSheetAction: (mode: Exclude<FileActionMode, null>, target: FileActionTarget) => void;
  /** Called after a confirmed delete succeeds (e.g. to clear selection). */
  onDeleted?: (target: FileActionTarget) => void;
}

interface PendingDelete {
  target: FileActionTarget;
  title: string;
  body: string;
}

/**
 * The one file/folder context menu used by Home, Files, and Recent.
 * Actions come from getFileActionDescriptors, so a folder never shows
 * download/share and a not-yet-uploaded file shows them disabled with
 * the reason. Delete always goes through the confirmation dialog.
 */
export function FileContextMenuSheet({
  target,
  onClose,
  onOpenFolder,
  onRequestSheetAction,
  onDeleted,
}: FileContextMenuSheetProps) {
  const theme = useTeleDriveTheme();
  const { t } = useAppI18n();
  const { files, folders, deleteFile, deleteFolder } = useTeleDriveState();
  const fileActions = useStoredFileActions();

  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const fileRecord = useMemo(
    () => (target?.kind === 'file' ? files.find((f) => f.id === target.id) ?? null : null),
    [target, files],
  );
  const folderRecord = useMemo(
    () =>
      target?.kind === 'folder' ? folders.find((f) => f.id === target.id) ?? null : null,
    [target, folders],
  );

  const displayName = fileRecord
    ? fileRecord.extension
      ? `${fileRecord.name}.${fileRecord.extension}`
      : fileRecord.name
    : folderRecord?.name ?? '';

  const headerSupporting = fileRecord
    ? `${formatFileSize(fileRecord.sizeBytes)} · ${formatShortDate(fileRecord.modifiedAt)}`
    : folderRecord
      ? t.home.itemsCount(
          files.filter((f) => f.folderId === folderRecord.id).length +
            folders.filter((f) => f.parentId === folderRecord.id).length,
        )
      : undefined;

  const confirmDelete = async () => {
    if (!pendingDelete || deleteBusy) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      if (pendingDelete.target.kind === 'folder') {
        await deleteFolder(pendingDelete.target.id);
      } else {
        await deleteFile(pendingDelete.target.id);
      }
      const deleted = pendingDelete.target;
      setPendingDelete(null);
      onDeleted?.(deleted);
    } catch (error) {
      setDeleteError(
        error instanceof Error ? error.message : t.actions.deleteFailedTitle,
      );
    } finally {
      setDeleteBusy(false);
    }
  };

  const buildItems = (): ContextMenuItem[] => {
    if (!target || (!fileRecord && !folderRecord)) return [];
    const downloadable = fileRecord ? hasRemoteRef(fileRecord) : undefined;
    const descriptors = getFileActionDescriptors({ kind: target.kind, downloadable });

    const iconProps = {
      size: TeleDriveIcons.size.md,
      strokeWidth: TeleDriveIcons.strokeWidth,
    };
    const meta: Record<
      FileActionKey,
      { label: string; icon: React.ReactNode; run: () => void }
    > = {
      open: {
        label: t.actions.open,
        icon: <FolderOpen {...iconProps} color={theme.accent} />,
        run: () => {
          onClose();
          if (target.kind === 'folder') onOpenFolder?.(target.id);
          else fileActions.open(target.id);
        },
      },
      download: {
        label: t.actions.download,
        icon: <ArrowDownToLine {...iconProps} color={theme.accent} />,
        run: () => {
          onClose();
          fileActions.download(target.id);
        },
      },
      share: {
        label: t.actions.share,
        icon: <Share2 {...iconProps} color={theme.accentSecondary} />,
        run: () => {
          onClose();
          fileActions.share(target.id);
        },
      },
      rename: {
        label: t.actions.rename,
        icon: <Pencil {...iconProps} color={theme.accentSecondary} />,
        run: () => {
          onClose();
          onRequestSheetAction('rename', target);
        },
      },
      move: {
        label: t.actions.move,
        icon: <FolderInput {...iconProps} color={theme.accentSecondary} />,
        run: () => {
          onClose();
          onRequestSheetAction('move', target);
        },
      },
      details: {
        label: t.actions.details,
        icon: <Info {...iconProps} color={theme.accentSecondary} />,
        run: () => {
          onClose();
          onRequestSheetAction('details', target);
        },
      },
      delete: {
        label: t.actions.delete,
        icon: <Trash2 {...iconProps} color={theme.danger} />,
        run: () => {
          const contents =
            target.kind === 'folder'
              ? countFolderContents(target.id, files, folders)
              : null;
          setDeleteError(null);
          setPendingDelete({
            target,
            title: t.actions.deleteItemTitle(displayName),
            body:
              target.kind === 'folder'
                ? t.actions.deleteFolderBody(
                    (contents?.fileCount ?? 0) + (contents?.folderCount ?? 0),
                  )
                : t.actions.deleteFileBody,
          });
          onClose();
        },
      },
    };

    return descriptors.map((descriptor) => ({
      key: descriptor.key,
      label: meta[descriptor.key].label,
      icon: meta[descriptor.key].icon,
      destructive: descriptor.destructive,
      disabled: descriptor.disabled,
      dividerBefore: descriptor.dividerBefore,
      supportingText:
        descriptor.disabled && target.kind === 'file'
          ? t.actions.notUploadedYet
          : undefined,
      onPress: meta[descriptor.key].run,
    }));
  };

  return (
    <>
      <GlassModalSheet
        visible={target !== null && (fileRecord !== null || folderRecord !== null)}
        onClose={onClose}
      >
        <GlassContextMenu
          headerTitle={displayName || undefined}
          headerSupportingText={headerSupporting}
          items={buildItems()}
        />
      </GlassModalSheet>

      <DeleteConfirmationDialog
        visible={pendingDelete !== null}
        title={pendingDelete?.title ?? ''}
        body={pendingDelete?.body ?? ''}
        busy={deleteBusy}
        errorMessage={deleteError}
        onCancel={() => {
          if (!deleteBusy) setPendingDelete(null);
        }}
        onConfirm={() => void confirmDelete()}
      />
    </>
  );
}
