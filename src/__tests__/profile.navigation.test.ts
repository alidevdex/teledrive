let mockFocusCleanup: (() => void) | undefined;

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
  },
  usePathname: jest.fn(() => '/profile'),
  useFocusEffect: jest.fn((cb: () => (() => void) | void) => {
    const cleanup = cb();
    if (typeof cleanup === 'function') {
      mockFocusCleanup = cleanup;
    }
  }),
}));

jest.mock('react', () => {
  const actual = jest.requireActual('react');
  return {
    ...actual,
    useRef: (init: unknown) => ({ current: init }),
    useCallback: (fn: unknown) => fn,
    useEffect: jest.fn(),
    useMemo: (fn: () => unknown) => fn(),
    useState: (init: unknown) => [
      typeof init === 'function' ? (init as () => unknown)() : init,
      jest.fn(),
    ],
  };
});

jest.mock('react-native', () => ({
  ActivityIndicator: 'ActivityIndicator',
  Animated: {
    Value: jest.fn(() => ({
      interpolate: jest.fn(() => 0),
    })),
    View: 'Animated.View',
    spring: jest.fn(() => ({ start: jest.fn() })),
  },
  I18nManager: { isRTL: false },
  Image: 'Image',
  KeyboardAvoidingView: 'KeyboardAvoidingView',
  Linking: { openSettings: jest.fn(async () => {}) },
  Modal: 'Modal',
  PanResponder: {
    create: jest.fn(() => ({ panHandlers: {} })),
  },
  PermissionsAndroid: {
    PERMISSIONS: { POST_NOTIFICATIONS: 'android.permission.POST_NOTIFICATIONS' },
    RESULTS: { GRANTED: 'granted', DENIED: 'denied' },
    check: jest.fn(async () => true),
    request: jest.fn(async () => 'granted'),
  },
  Platform: {
    OS: 'android',
    Version: 34,
    select: (obj: Record<string, unknown>) => obj.android ?? obj.default,
  },
  Pressable: 'Pressable',
  ScrollView: 'ScrollView',
  StyleSheet: {
    create: <T,>(styles: T) => styles,
    hairlineWidth: 0.5,
    absoluteFill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  },
  Switch: 'Switch',
  Text: 'Text',
  TextInput: 'TextInput',
  View: 'View',
  useColorScheme: jest.fn(() => 'dark'),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: jest.fn(() => ({ top: 0, right: 0, bottom: 0, left: 0 })),
}));

jest.mock('lucide-react-native', () => ({
  ArrowUpDown: 'ArrowUpDown',
  Bell: 'Bell',
  Bug: 'Bug',
  CalendarClock: 'CalendarClock',
  Camera: 'Camera',
  Check: 'Check',
  ChevronLeft: 'ChevronLeft',
  ChevronRight: 'ChevronRight',
  Copy: 'Copy',
  Download: 'Download',
  DownloadCloud: 'DownloadCloud',
  ExternalLink: 'ExternalLink',
  FileUp: 'FileUp',
  FolderArchive: 'FolderArchive',
  FolderLock: 'FolderLock',
  Globe: 'Globe',
  HardDrive: 'HardDrive',
  History: 'History',
  Info: 'Info',
  KeyRound: 'KeyRound',
  Languages: 'Languages',
  Lock: 'Lock',
  LogIn: 'LogIn',
  Palette: 'Palette',
  Pencil: 'Pencil',
  Phone: 'Phone',
  RefreshCw: 'RefreshCw',
  Search: 'Search',
  Send: 'Send',
  Settings: 'Settings',
  ShieldCheck: 'ShieldCheck',
  Smartphone: 'Smartphone',
  Tag: 'Tag',
  Trash2: 'Trash2',
  Unlink: 'Unlink',
  UploadCloud: 'UploadCloud',
  User: 'User',
  Wifi: 'Wifi',
  X: 'X',
}));

jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn(async () => ({
    execAsync: jest.fn(async () => {}),
    getFirstAsync: jest.fn(async () => null),
    getAllAsync: jest.fn(async () => []),
    runAsync: jest.fn(async () => {}),
  })),
}));

jest.mock('expo-network', () => ({
  NetworkStateType: { WIFI: 'WIFI', ETHERNET: 'ETHERNET', CELLULAR: 'CELLULAR' },
  getNetworkStateAsync: jest.fn(async () => ({ isConnected: true, type: 'WIFI' })),
  addNetworkStateListener: jest.fn(() => ({ remove: jest.fn() })),
}));

jest.mock('@/ui/components', () => ({
  GlassModalSheet: 'GlassModalSheet',
  LiquidGlassBackdrop: 'LiquidGlassBackdrop',
  LiquidGlassSurface: 'LiquidGlassSurface',
  PillSegmentedControl: 'PillSegmentedControl',
  ScreenHeader: 'ScreenHeader',
  TeleDriveBottomNav: 'TeleDriveBottomNav',
  TeleDriveUploadAction: 'TeleDriveUploadAction',
}));

jest.mock('react-native-svg', () => ({
  __esModule: true,
  default: 'Svg',
  Path: 'Path',
}));

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    expoConfig: {
      name: 'TeleDrive',
      version: '1.0.0',
      android: { package: 'com.teledrive.app', versionCode: 1 },
    },
  },
}));

jest.mock('expo', () => ({
  requireOptionalNativeModule: jest.fn(() => null),
}));

jest.mock('expo-device', () => ({
  supportedCpuArchitectures: ['arm64-v8a'],
  platformApiLevel: 34,
}));

jest.mock('expo-file-system', () => ({
  Paths: { cache: { size: 0, list: () => [] } },
}));

jest.mock('expo-file-system/legacy', () => ({
  getContentUriAsync: jest.fn(async (uri: string) => uri),
}));

jest.mock('expo-linking', () => ({
  canOpenURL: jest.fn(async () => true),
  openURL: jest.fn(async () => true),
}));

jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn(async () => ({ canceled: true, assets: [] })),
}));

const mockTeleDriveState = {
  account: {
    connected: false,
    connectionStatus: 'disconnected' as
      | 'connected'
      | 'disconnected'
      | 'reconnecting'
      | 'session_expired'
      | 'connection_error',
    displayName: null as string | null,
    firstName: null as string | null,
    lastName: null as string | null,
    username: null as string | null,
    phoneNumber: null as string | null,
    profilePhotoUri: null as string | null,
    userId: null as string | null,
    storageChannelId: null as string | null,
    storageChannelTitle: null as string | null,
    lastConnectedAt: null as number | null,
    sessionAvailable: false,
  },
  files: [],
  folders: [],
  settings: {
    wifiOnlyUploads: false,
    autoRetryUploads: true,
    backgroundUploads: true,
    uploadNotifications: true,
    wifiOnlyDownloads: false,
    autoRetryDownloads: true,
    backgroundDownloads: true,
    downloadNotifications: true,
    autoBackupEnabled: false,
    backupFrequency: 'weekly' as const,
    wifiOnlyBackup: true,
    backupDestination: 'telegram' as const,
    backupNotifications: true,
    backupPasswordConfigured: false,
    recoveryKeyConfigured: false,
    lastBackupAt: null,
    lastAutoBackupCheckAt: null,
    proxyEnabled: false,
    proxyType: 'SOCKS5' as const,
    proxyHost: '',
    proxyPort: null,
    themeMode: 'dark' as const,
    language: 'system' as 'system' | 'en' | 'ar',
  },
  updateSettings: jest.fn(async () => {}),
  refreshAll: jest.fn(async () => {}),
  restartProductTour: jest.fn(async () => {}),
  restartWelcomeOnboarding: jest.fn(async () => {}),
  resetAuthPrompt: jest.fn(),
  dismissAuthPrompt: jest.fn(),
};

jest.mock('@/core/AppStateProvider', () => ({
  useTeleDriveState: jest.fn(() => mockTeleDriveState),
  useOptionalTeleDriveState: jest.fn(() => mockTeleDriveState),
}));

jest.mock('@/data/SettingsRepository', () => ({
  SettingsRepository: {
    hasProxySecret: jest.fn(async () => false),
    loadProxySecret: jest.fn(async () => ''),
    saveProxySecret: jest.fn(async () => {}),
    loadTelegramApiCredentials: jest.fn(async () => null),
    saveTelegramApiCredentials: jest.fn(async () => {}),
  },
}));

jest.mock('@/telegram/TelegramClient', () => ({
  TelegramClient: {
    isNativeAvailable: jest.fn(() => false),
    initializeSession: jest.fn(async () => ({ initialized: false, dbPath: '' })),
    sendPhoneNumber: jest.fn(async () => {}),
    submitAuthCode: jest.fn(async () => {}),
    submitPassword: jest.fn(async () => {}),
    getAccountState: jest.fn(async () => mockTeleDriveState.account),
    reconnect: jest.fn(async () => mockTeleDriveState.account),
    copyToClipboard: jest.fn(async () => true),
    updateChannelTitle: jest.fn(async (id: string, title: string) => ({
      channelId: id,
      title,
      isPrivate: true,
      hasPublicUsername: false,
      accessible: true,
    })),
    updateChannelPhoto: jest.fn(async (id: string) => ({
      channelId: id,
      title: 'TeleDrive Storage',
      isPrivate: true,
      hasPublicUsername: false,
      accessible: true,
      photoUri: 'file:///cache/photo.jpg',
    })),
    deleteStorageChannel: jest.fn(async () => true),
    configureProxy: jest.fn(async () => ({ applied: false, enabled: false })),
    pingProxy: jest.fn(async () => 42),
    logout: jest.fn(async () => {}),
    checkTransferNotificationPermission: jest.fn(async () => true),
    showTransferNotification: jest.fn(async () => true),
    cancelTransferNotification: jest.fn(async () => true),
    cancelTransfer: jest.fn(async () => true),
    setBackgroundTransferService: jest.fn(async () => true),
    subscribeTransferProgress: jest.fn(() => () => {}),
    subscribeTransferNotificationActions: jest.fn(() => () => {}),
  },
}));

jest.mock('@/telegram/StorageChannelManager', () => ({
  StorageChannelManager: {
    ensureReadyChannel: jest.fn(async () => ({
      channelId: '-1001',
      title: 'TeleDrive Storage',
      isPrivate: true,
      hasPublicUsername: false,
      accessible: true,
    })),
    getLinkedChannelInfo: jest.fn(async () => null),
    clearChannelBinding: jest.fn(async () => {}),
  },
}));

jest.mock('@/updates', () => {
  const actual = jest.requireActual('@/updates/UpdateManager');
  return {
    hasCompatibleAvailableUpdate: actual.hasCompatibleAvailableUpdate,
    useUpdateManager: jest.fn(() => ({
      state: {
        status: 'no_update',
        sourceMode: 'app',
        appRepo: 'alidevdex/teledrive',
        referenceRepo: 'Mahmud0808/TeleDrive',
        activeRepo: 'alidevdex/teledrive',
        installedVersion: '1.0.0',
        installedBuildNumber: 1,
        deviceAbis: ['arm64-v8a'],
        latestRelease: null,
        selectedAsset: null,
        previousReleases: [],
        isUpdateAvailable: false,
        isMandatory: false,
        isReferenceOnly: false,
        progress: 0,
        downloadedBytes: 0,
        totalBytes: 0,
        speedBytesPerSec: 0,
        localFileUri: null,
        checksumStatus: null,
        verifiedSha256: null,
        requiresInstallPermission: false,
        lastCheckedAt: null,
        errorMessage: null,
        incompatibilityReason: null,
        dismissedTag: null,
        dialogVisible: false,
      },
      openDialog: jest.fn(),
    })),
  };
});

jest.mock('@onlymoein/liquidglass-native', () => ({
  Backdrop: 'Backdrop',
  Button: 'Button',
  Glass: 'Glass',
  GlassGroup: 'GlassGroup',
  SegmentedControl: 'SegmentedControl',
  Slider: 'Slider',
  Switch: 'Switch',
  TabBar: 'TabBar',
  isLiquidGlassAvailable: () => false,
}));

jest.mock('@/storage/AutoUploadManager', () => ({
  AutoUploadManager: {
    subscribeFolders: jest.fn(() => () => {}),
    refreshPermissionStates: jest.fn(async () => []),
    syncSchedule: jest.fn(async () => true),
    syncNow: jest.fn(async () => ({
      scannedFolders: 0,
      uploadedCount: 0,
      deduplicatedCount: 0,
      failedCount: 0,
      revokedFolders: [],
    })),
    pickAndAddFolder: jest.fn(async () => null),
    removeFolder: jest.fn(async () => {}),
  },
}));

import { router } from 'expo-router';
import TeleDriveProfileScreen from '@/app/profile';
import AboutApplicationSettingsScreen from '@/app/settings/about';
import AppearanceSettingsScreen from '@/app/settings/appearance';
import BackupOverviewScreen from '@/app/settings/backup/index';
import BackupSettingsScreen from '@/app/settings/backup/settings';
import ProxySettingsScreen from '@/app/settings/proxy';
import StorageChannelSettingsScreen from '@/app/settings/storage-channel';
import TelegramConnectionSettingsScreen, {
  maskPhoneNumber,
} from '@/app/settings/telegram';
import UploadDownloadSettingsScreen from '@/app/settings/transfers';
import {
  SettingsActionButton,
  SettingsDialog,
  SettingsNavigationRow,
  SettingsRow,
  SettingsSegmentedControl,
  SettingsSelection,
  SettingsSubmenuLayout,
  SettingsSwitchRow,
} from '@/features/profile/components/SettingsPrimitives';
import { TelegramClient } from '@/telegram/TelegramClient';

type ReactNodeLike = {
  type?: unknown;
  props?: {
    accessibilityLabel?: string;
    label?: string;
    value?: string;
    title?: string;
    message?: string;
    source?: { uri?: string };
    actions?: Array<{ label: string; role?: string; onPress: () => void }>;
    options?: Array<{ key: string; label: string }>;
    onSelect?: (key: string) => void;
    onPress?: () => void;
    onValueChange?: (next: boolean) => void;
    children?: ReactNodeLike | ReactNodeLike[];
  };
};

function collectElements(node: unknown, out: ReactNodeLike[] = []): ReactNodeLike[] {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) {
    for (const item of node) collectElements(item, out);
    return out;
  }
  const el = node as ReactNodeLike;
  out.push(el);
  if (el.props?.children) {
    collectElements(el.props.children, out);
  }
  return out;
}

describe('TeleDrive Profile -> Settings Navigation', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    (router.push as any).mockReset();
    (router.replace as any).mockReset();
    (router.back as any).mockReset();
    mockFocusCleanup = undefined;
  });

  test('connects every Profile settings row to its matching Settings route and prevents duplicate taps', () => {
    const tree = TeleDriveProfileScreen();
    const elements = collectElements(tree);
    const navRows = elements.filter((el) => el.type === SettingsNavigationRow);

    const expectedMapping: Array<[string, string, unknown]> = [
      ['Account', '/settings/telegram', TelegramConnectionSettingsScreen],
      ['Upload', '/settings/transfers', UploadDownloadSettingsScreen],
      ['Backup & Restore', '/settings/backup', BackupOverviewScreen],
      ['Network & Proxy', '/settings/proxy', ProxySettingsScreen],
      ['Appearance & language', '/settings/appearance', AppearanceSettingsScreen],
      ['About App', '/settings/about', AboutApplicationSettingsScreen],
    ];

    expect(navRows.map((r) => r.props?.label)).toEqual(
      expectedMapping.map(([label]) => label),
    );
    expect(navRows.every((r) => r.props?.value === undefined)).toBe(true);

    for (const [label, expectedRoute, targetComponent] of expectedMapping) {
      expect(typeof targetComponent).toBe('function');
      const row = navRows.find((r) => r.props?.label === label);
      expect(row?.props?.onPress).toBeDefined();

      const expanded = SettingsNavigationRow(row!.props as any);
      const renderedRow = SettingsRow(expanded.props as any);
      expect(renderedRow.type).toBe('Pressable');
      expect(renderedRow.props?.onPress).toBe(row!.props?.onPress);

      row!.props!.onPress!();
      expect(router.push).toHaveBeenLastCalledWith(expectedRoute);

      row!.props!.onPress!();
      expect(router.push).toHaveBeenCalledTimes(1);

      (router.push as any).mockClear();
      jest.advanceTimersByTime(600);
    }

    if (mockFocusCleanup) mockFocusCleanup();
    jest.useRealTimers();
  });

  test('SettingsSubmenuLayout back control triggers router.back() to return to Profile', () => {
    const submenuTree = SettingsSubmenuLayout({
      title: 'Telegram account',
      children: null,
    });
    const elements = collectElements(submenuTree);
    const backBtn = elements.find(
      (el) => el.type === 'Pressable' && el.props?.accessibilityLabel === 'Back',
    );
    expect(backBtn?.props?.onPress).toBeDefined();
    backBtn!.props!.onPress!();
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  test('AppearanceSettingsScreen exposes only Language and Theme and applies selection immediately', async () => {
    (mockTeleDriveState.updateSettings as any).mockClear();
    const screen = AppearanceSettingsScreen();
    const elements = collectElements(screen);

    const navRows = elements.filter((el) => el.type === SettingsNavigationRow);
    expect(navRows.map((r) => r.props?.label)).toEqual(['Language', 'Theme']);

    const selections = elements.filter((el) => el.type === SettingsSelection);
    expect(selections).toHaveLength(2);

    const langSelection = selections[0];
    expect(langSelection.props?.options?.map((o) => o.key)).toEqual([
      'system',
      'en',
      'ar',
    ]);
    await langSelection.props?.onSelect?.('ar');
    expect(mockTeleDriveState.updateSettings).toHaveBeenCalledWith({ language: 'ar' });

    const themeSelection = selections[1];
    expect(themeSelection.props?.options?.map((o) => o.key)).toEqual([
      'system',
      'light',
      'dark',
    ]);
    await themeSelection.props?.onSelect?.('light');
    expect(mockTeleDriveState.updateSettings).toHaveBeenCalledWith({ themeMode: 'light' });
  });

  test('UploadDownloadSettingsScreen exposes combined Upload and Download switches cleanly', () => {
    const screen = UploadDownloadSettingsScreen();
    const elements = collectElements(screen);
    const switches = elements.filter((el) => el.type === SettingsSwitchRow);
    expect(switches.map((s) => s.props?.label)).toEqual([
      'Automatic Upload',
      'Wi-Fi Only',
      'Automatic Retry',
      'Background Upload',
      'Upload Notifications',
      'Wi-Fi Only',
      'Automatic Retry',
      'Background Downloads',
      'Download Notifications',
    ]);
  });

  test('Account Settings renders real Telegram details, masked phone, copyable ID, Storage Channel nav, and Sign Out dialog', async () => {
    mockTeleDriveState.account = {
      connected: true,
      connectionStatus: 'connected',
      displayName: 'Ali Dexter',
      firstName: 'Ali',
      lastName: 'Dexter',
      username: 'alidexter',
      phoneNumber: '+573127323095',
      profilePhotoUri: 'file:///cache/avatar.jpg',
      userId: '77889900',
      storageChannelId: '-100555666',
      storageChannelTitle: 'TeleDrive Storage',
      lastConnectedAt: 1735200000000,
      sessionAvailable: true,
    };

    try {
      const screen = TelegramConnectionSettingsScreen();
      const elements = collectElements(screen);

      // Profile photo rendered from real local path
      const avatar = elements.find((el) => el.type === 'Image');
      expect(avatar?.props?.source?.uri).toBe('file:///cache/avatar.jpg');

      // Masked phone number hides middle digits
      expect(maskPhoneNumber('+573127323095')).toBe('+57 •••••• 3095');

      // Account detail rows & copy User ID (without Connection status section/row)
      const rows = elements.filter((el) => el.type === SettingsRow);
      expect(rows.find((r) => r.props?.label === 'Connection status')).toBeUndefined();
      expect(rows.find((r) => r.props?.label === 'First name')?.props?.value).toBe('Ali');
      expect(rows.find((r) => r.props?.label === 'Last name')?.props?.value).toBe('Dexter');
      expect(rows.find((r) => r.props?.label === 'Username')?.props?.value).toBe('@alidexter');
      expect(rows.find((r) => r.props?.label === 'Phone number')?.props?.value).toBe('+57 •••••• 3095');

      const idRow = rows.find((r) => r.props?.label === 'Telegram User ID');
      expect(idRow?.props?.value).toBe('77889900');
      await idRow?.props?.onPress?.();
      expect(TelegramClient.copyToClipboard).toHaveBeenCalledWith('77889900');

      // Storage Channel Settings navigation entry opens /settings/storage-channel
      const navRows = elements.filter((el) => el.type === SettingsNavigationRow);
      const channelNav = navRows.find((r) => r.props?.label === 'Storage Channel Settings');
      expect(channelNav).toBeDefined();
      channelNav?.props?.onPress?.();
      expect(router.push).toHaveBeenCalledWith('/settings/storage-channel');

      // Sign out confirmation dialog preserves cloud files & storage channel (never deletes chat)
      const signOutDialog = elements.find((el) => el.type === SettingsDialog);
      expect(signOutDialog?.props?.title).toBe('Sign out of Telegram?');
      expect(signOutDialog?.props?.message).toBe(
        'Your Telegram session will be disconnected from TeleDrive. Your cloud files and storage channel will not be deleted.',
      );
      const signOutConfirm = signOutDialog?.props?.actions?.find(
        (a) => a.role === 'destructive',
      );
      await signOutConfirm?.onPress();
      expect(TelegramClient.logout).toHaveBeenCalledTimes(1);
      expect(TelegramClient.deleteStorageChannel).not.toHaveBeenCalled();

      // Dedicated Storage Channel Settings screen shows Channel Name, ID, Rename, Photo, Delete
      const channelScreen = StorageChannelSettingsScreen();
      const channelEls = collectElements(channelScreen);
      const channelNavRows = channelEls.filter((el) => el.type === SettingsNavigationRow);
      expect(channelNavRows.map((r) => r.props?.label)).toEqual([
        'Change Channel Name',
        'Change Channel Photo',
      ]);
      const deleteBtn = channelEls.find((el) => el.type === SettingsActionButton && el.props?.label === 'Delete Channel');
      expect(deleteBtn).toBeDefined();
    } finally {
      mockTeleDriveState.account = {
        connected: false,
        connectionStatus: 'disconnected',
        displayName: null,
        firstName: null,
        lastName: null,
        username: null,
        phoneNumber: null,
        profilePhotoUri: null,
        userId: null,
        storageChannelId: null,
        storageChannelTitle: null,
        lastConnectedAt: null,
        sessionAvailable: false,
      };
    }
  });

  test('BackupSettingsScreen exposes only supported backup controls and persists updates', async () => {
    (mockTeleDriveState.updateSettings as any).mockClear();
    const screen = BackupSettingsScreen();
    const elements = collectElements(screen);
    const switches = elements.filter((el) => el.type === SettingsSwitchRow);
    const navRows = elements.filter((el) => el.type === SettingsNavigationRow);
    const selections = elements.filter((el) => el.type === SettingsSelection);
    expect(switches.map((s) => s.props?.label)).toEqual([
      'Automatic Backup',
      'Wi-Fi Only',
      'Backup Notifications',
    ]);
    expect(navRows.map((n) => n.props?.label)).toEqual([
      'Backup Frequency',
      'Backup Destination',
    ]);
    await selections[0].props?.onSelect?.('daily');
    expect(mockTeleDriveState.updateSettings).toHaveBeenCalledWith({
      backupFrequency: 'daily',
    });
  });

  test('TeleDriveProfileScreen renders Arabic labels when language is ar', () => {
    mockTeleDriveState.settings.language = 'ar';
    try {
      const tree = TeleDriveProfileScreen();
      const elements = collectElements(tree);
      const navRows = elements.filter((el) => el.type === SettingsNavigationRow);
      expect(navRows.map((r) => r.props?.label)).toEqual([
        'الحساب',
        'الرفع',
        'النسخ الاحتياطي والاستعادة',
        'الشبكة والبروكسي',
        'المظهر واللغة',
        'حول التطبيق',
      ]);
    } finally {
      mockTeleDriveState.settings.language = 'system';
    }
  });

  test('AboutApplicationSettingsScreen renders identity, developer, GitHub links without Package or Updates controls', async () => {
    const screen = AboutApplicationSettingsScreen();
    const elements = collectElements(screen);
    const rows = elements.filter((el) => el.type === SettingsRow);

    expect(rows.find((r) => r.props?.label === 'Software update')).toBeUndefined();
    expect(rows.find((r) => r.props?.label === 'Package')).toBeUndefined();
    expect(rows.find((r) => r.props?.label === 'Version')?.props?.value).toBe('1.0.0');
    expect(rows.find((r) => r.props?.label === 'alidevdex')).toBeDefined();

    const repoRow = rows.find((r) => r.props?.label === 'GitHub Repository');
    const releasesRow = rows.find((r) => r.props?.label === 'GitHub Releases');
    const issueRow = rows.find((r) => r.props?.label === 'Report an Issue');
    const devRow = rows.find((r) => r.props?.label === 'GitHub Profile');

    expect(repoRow).toBeDefined();
    expect(releasesRow).toBeDefined();
    expect(issueRow).toBeDefined();
    expect(devRow).toBeDefined();

    const Linking = jest.requireMock('expo-linking');
    await repoRow!.props!.onPress!();
    await releasesRow!.props!.onPress!();
    await issueRow!.props!.onPress!();
    await devRow!.props!.onPress!();

    expect(Linking.openURL).toHaveBeenCalledWith('https://github.com/alidevdex/teledrive');
    expect(Linking.openURL).toHaveBeenCalledWith('https://github.com/alidevdex/teledrive/releases');
    expect(Linking.openURL).toHaveBeenCalledWith('https://github.com/alidevdex/teledrive/issues');
    expect(Linking.openURL).toHaveBeenCalledWith('https://github.com/alidevdex');
  });

  test('hasCompatibleAvailableUpdate shows Home update arrow ONLY for verified compatible releases', () => {
    const { hasCompatibleAvailableUpdate } = require('@/updates');
    const baseState = jest.requireMock('@/updates').useUpdateManager().state;

    // Hidden when checking
    expect(hasCompatibleAvailableUpdate({ ...baseState, status: 'checking', isUpdateAvailable: true })).toBe(false);
    // Hidden when up-to-date
    expect(hasCompatibleAvailableUpdate({ ...baseState, status: 'no_update', isUpdateAvailable: false })).toBe(false);
    // Hidden when incompatible
    expect(
      hasCompatibleAvailableUpdate({
        ...baseState,
        status: 'incompatible',
        isUpdateAvailable: false,
        incompatibilityReason: 'No arm64-v8a APK',
      }),
    ).toBe(false);
    // Visible only when compatible update + asset confirmed
    expect(
      hasCompatibleAvailableUpdate({
        ...baseState,
        status: 'update_available',
        isUpdateAvailable: true,
        latestRelease: { tagName: 'v2.0.0' },
        selectedAsset: { name: 'TeleDrive.apk', sizeBytes: 1234 },
      }),
    ).toBe(true);
  });
});
