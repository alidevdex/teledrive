import {
  StorageChannelManager,
  TELEDRIVE_CHANNEL_DESCRIPTION,
  TELEDRIVE_CHANNEL_TITLE,
} from '@/telegram/StorageChannelManager';
import { TelegramClient } from '@/telegram/TelegramClient';

const mockSecureStore = new Map<string, string>();

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (key: string) => mockSecureStore.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, val: string) => {
    mockSecureStore.set(key, val);
  }),
  deleteItemAsync: jest.fn(async (key: string) => {
    mockSecureStore.delete(key);
  }),
}));

describe('StorageChannelManager Lifecycle (Mocked TDLib Boundary)', () => {
  beforeEach(() => {
    mockSecureStore.clear();
    jest.restoreAllMocks();
  });

  test('fails cleanly when TDLib native binary is unavailable', async () => {
    await expect(StorageChannelManager.ensureReadyChannel()).rejects.toThrow(
      'Telegram TDLib is unavailable in this build.',
    );
    expect(mockSecureStore.size).toBe(0);
  });

  test('creates exactly one private channel on first login and reuses it on restart', async () => {
    jest.spyOn(TelegramClient, 'isNativeAvailable').mockReturnValue(true);
    jest.spyOn(TelegramClient, 'getAccountState').mockResolvedValue({
      connected: true,
      displayName: 'Test User',
      userId: '1001',
      storageChannelId: null,
    });
    const findSpy = jest
      .spyOn(TelegramClient, 'findExistingStorageChannel')
      .mockResolvedValue(null);
    const createSpy = jest
      .spyOn(TelegramClient, 'createPrivateStorageChannel')
      .mockResolvedValue({
        channelId: '-100999888777',
        title: TELEDRIVE_CHANNEL_TITLE,
        isPrivate: true,
        hasPublicUsername: false,
        accessible: true,
      });
    const verifySpy = jest
      .spyOn(TelegramClient, 'verifyPrivateChannel')
      .mockResolvedValue({
        channelId: '-100999888777',
        title: TELEDRIVE_CHANNEL_TITLE,
        isPrivate: true,
        hasPublicUsername: false,
        accessible: true,
      });

    // Concurrent calls should deduplicate into a single creation request
    const [ch1, ch2] = await Promise.all([
      StorageChannelManager.ensureReadyChannel(),
      StorageChannelManager.ensureReadyChannel(),
    ]);

    expect(ch1.channelId).toBe('-100999888777');
    expect(ch2.channelId).toBe('-100999888777');
    expect(ch1.isPrivate).toBe(true);
    expect(ch1.hasPublicUsername).toBe(false);
    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(createSpy).toHaveBeenCalledWith(
      TELEDRIVE_CHANNEL_TITLE,
      TELEDRIVE_CHANNEL_DESCRIPTION,
    );

    // Subsequent restart reuses saved channel ID without calling find/create
    const ch3 = await StorageChannelManager.ensureReadyChannel();
    expect(ch3.channelId).toBe('-100999888777');
    expect(findSpy).toHaveBeenCalledTimes(1);
    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(verifySpy).toHaveBeenCalledTimes(2);
  });

  test('detects deleted channel and refuses silent replacement without confirmation', async () => {
    mockSecureStore.set('teledrive_private_channel_id_v1', '-100111222333');
    jest.spyOn(TelegramClient, 'isNativeAvailable').mockReturnValue(true);
    jest.spyOn(TelegramClient, 'getAccountState').mockResolvedValue({
      connected: true,
      displayName: 'Test User',
      userId: '1001',
      storageChannelId: '-100111222333',
    });
    jest.spyOn(TelegramClient, 'verifyPrivateChannel').mockResolvedValue(null);

    await expect(StorageChannelManager.ensureReadyChannel()).rejects.toThrow(
      'Previous TeleDrive Storage channel is missing or inaccessible.',
    );
  });
});
