import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { TeleDriveError } from '@/core/errors';
import { logger } from '@/core/logger';
import { TelegramClient, TelegramStorageChannelInfo } from './TelegramClient';

export const TELEDRIVE_CHANNEL_TITLE = 'TeleDrive Storage';
export const TELEDRIVE_CHANNEL_DESCRIPTION =
  'Private storage channel managed by TeleDrive.';
const CHANNEL_ID_STORE_KEY = 'teledrive_private_channel_id_v1';

let inFlightSetup: Promise<TelegramStorageChannelInfo> | null = null;

async function readSavedChannelId(): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  return SecureStore.getItemAsync(CHANNEL_ID_STORE_KEY);
}

async function saveChannelId(channelId: string): Promise<void> {
  if (Platform.OS === 'web') return;
  await SecureStore.setItemAsync(CHANNEL_ID_STORE_KEY, channelId);
}

async function clearSavedChannelId(): Promise<void> {
  if (Platform.OS === 'web') return;
  await SecureStore.deleteItemAsync(CHANNEL_ID_STORE_KEY);
}

/**
 * Automatic private Telegram storage channel lifecycle manager.
 *
 * Guarantees:
 * - Single private channel ("TeleDrive Storage") per user, no public username.
 * - Prevents duplicate creation across restarts and concurrent calls.
 * - Never silently replaces a deleted channel without explicit confirmation.
 */
export const StorageChannelManager = {
  async ensureReadyChannel(options?: {
    confirmReplacement?: boolean;
  }): Promise<TelegramStorageChannelInfo> {
    if (inFlightSetup) {
      return inFlightSetup;
    }

    inFlightSetup = (async () => {
      if (!TelegramClient.isNativeAvailable()) {
        throw new TeleDriveError(
          'TDLIB_UNAVAILABLE',
          'Telegram TDLib is unavailable in this build.',
        );
      }

      const account = await TelegramClient.getAccountState();
      if (!account.connected) {
        throw new TeleDriveError(
          'TDLIB_NOT_CONNECTED',
          'Connect your Telegram account before initializing storage.',
        );
      }

      const savedId = await readSavedChannelId();
      if (savedId) {
        const verified = await TelegramClient.verifyPrivateChannel(savedId);
        if (verified && verified.accessible && verified.isPrivate && !verified.hasPublicUsername) {
          return verified;
        }
        if (!options?.confirmReplacement) {
          throw new TeleDriveError(
            'STORAGE_ERROR',
            'Previous TeleDrive Storage channel is missing or inaccessible. Confirm replacement to avoid losing recovery mapping.',
          );
        }
        await clearSavedChannelId();
      }

      const existing = await TelegramClient.findExistingStorageChannel(
        TELEDRIVE_CHANNEL_TITLE,
      );
      if (existing && existing.accessible && existing.isPrivate && !existing.hasPublicUsername) {
        await saveChannelId(existing.channelId);
        return existing;
      }

      const created = await TelegramClient.createPrivateStorageChannel(
        TELEDRIVE_CHANNEL_TITLE,
        TELEDRIVE_CHANNEL_DESCRIPTION,
      );
      const verifiedNew = await TelegramClient.verifyPrivateChannel(created.channelId);
      if (
        !verifiedNew ||
        !verifiedNew.accessible ||
        !verifiedNew.isPrivate ||
        verifiedNew.hasPublicUsername
      ) {
        throw new TeleDriveError(
          'STORAGE_ERROR',
          'Created channel failed privacy or accessibility verification.',
        );
      }

      await saveChannelId(verifiedNew.channelId);
      logger.info('StorageChannel', 'Private storage channel verified');
      return verifiedNew;
    })();

    try {
      return await inFlightSetup;
    } finally {
      inFlightSetup = null;
    }
  },

  async getLinkedChannelInfo(): Promise<TelegramStorageChannelInfo | null> {
    if (!TelegramClient.isNativeAvailable()) return null;
    const savedId = await readSavedChannelId();
    if (!savedId) return null;
    return TelegramClient.verifyPrivateChannel(savedId);
  },

  async clearChannelBinding(): Promise<void> {
    await clearSavedChannelId();
  },
};
