import { I18nManager } from 'react-native';

import { useOptionalTeleDriveState } from '@/core/AppStateProvider';
import { TeleDriveSettings } from '@/domain/models';

export type AppLocale = 'en' | 'ar';

export interface AppStrings {
  nav: {
    home: string;
    files: string;
    recent: string;
    profile: string;
  };
  categories: {
    all: string;
    documents: string;
    images: string;
    videos: string;
    audio: string;
    archives: string;
  };
  home: {
    searchPlaceholder: string;
    foldersTitle: string;
    recentTitle: string;
    noFoldersTitle: string;
    noFoldersSubtitle: string;
    noFilesTitle: string;
    noFilesBody: string;
    noResultsTitle: string;
    noResultsBody: (q: string) => string;
    addFiles: string;
    itemsCount: (count: number) => string;
    myDrive: string;
  };
  files: {
    title: string;
    searchPlaceholder: string;
    sortBy: (dir: string) => string;
    sortName: string;
    sortModified: string;
    sortOpened: string;
    sortSize: string;
    emptyTitle: string;
    emptyBody: string;
    selected: string;
    selectAll: string;
    downloadUnavailableTitle: string;
    downloadUnavailableBody: string;
    downloadCompleteTitle: string;
    downloadCompleteBody: (fileName: string) => string;
    downloadCount: (count: number) => string;
    downloadFailedTitle: string;
    clearSelection: string;
    bulkPartialTitle: string;
    bulkPartialBody: (succeeded: number, failed: number) => string;
    bulkFailedTitle: string;
  };
  recent: {
    title: string;
    searchPlaceholder: string;
    sortTitle: string;
    newest: string;
    oldest: string;
    fileName: string;
    fileType: string;
    emptyTitle: string;
    emptyBody: string;
    today: string;
    yesterday: string;
    previous7Days: string;
    earlier: string;
  };
  actions: {
    open: string;
    download: string;
    rename: string;
    move: string;
    details: string;
    fileInfo: string;
    delete: string;
    cancel: string;
    save: string;
    create: string;
    namePlaceholder: string;
    renameFile: string;
    renameFolder: string;
    moveTo: string;
    myDriveRoot: string;
    type: string;
    folder: string;
    size: string;
    location: string;
    modified: string;
    lastOpened: string;
    notOpenedYet: string;
    items: string;
    created: string;
    share: string;
    notUploadedYet: string;
    encryption: string;
    encrypted: string;
    notEncrypted: string;
    totalSize: string;
    deleteItemTitle: (name: string) => string;
    deleteItemsTitle: (count: number) => string;
    deleteFileBody: string;
    deleteFolderBody: (itemCount: number) => string;
    deleteItemsBody: (count: number) => string;
    deleteFailedTitle: string;
    moveFailedTitle: string;
    renameFailedTitle: string;
    openFailedTitle: string;
    shareFailedTitle: string;
  };
  uploadMenu: {
    newFolder: string;
    uploadFolder: string;
    uploadFiles: string;
    folderNamePlaceholder: string;
    telegramNotConnectedTitle: string;
    signInToUploadFiles: string;
    signInToUploadFolders: string;
    signIn: string;
    uploadCompleteTitle: string;
    uploadedCount: (count: number) => string;
    uploadFailedTitle: string;
    folderPickerWebTitle: string;
    folderPickerWebBody: string;
  };
  profile: {
    title: string;
    telegramAccount: string;
    connected: string;
    notSignedIn: string;
    sectionAccount: string;
    accountSettings: string;
    sectionDataStorage: string;
    uploadAndDownload: string;
    transfersSummary: (wifiUp: boolean, wifiDown: boolean) => string;
    backupAndRestore: string;
    backupSummaryNever: string;
    proxyAndNetwork: string;
    sectionPreferences: string;
    appearanceAndLanguage: string;
    sectionApplication: string;
    aboutTeleDrive: string;
    wifiOnlySummary: string;
    allNetworksSummary: string;
    directSummary: string;
    proxySummary: (type: string) => string;
    darkLabel: string;
    lightLabel: string;
    systemLabel: string;
    langSystem: string;
    langEn: string;
    langAr: string;
    searchPlaceholder: string;
    noMatchingSettings: string;
  };
  settings: {
    telegramTitle: string;
    groupAccount: string;
    groupAccountDetails: string;
    groupConnectionInfo: string;
    groupStorageSection: string;
    groupAccountActions: string;
    status: string;
    firstName: string;
    lastName: string;
    name: string;
    username: string;
    phoneNumber: string;
    accountId: string;
    tapToCopy: string;
    userIdCopied: string;
    channelIdCopied: string;
    sessionAvailability: string;
    sessionAvailable: string;
    sessionUnavailable: string;
    lastConnected: string;
    statusConnected: string;
    statusDisconnected: string;
    statusReconnecting: string;
    statusSessionExpired: string;
    statusConnectionError: string;
    reconnectTelegram: string;
    refreshAccountInfo: string;
    storageChannelSettings: string;
    storageChannelSubtitle: string;
    storageChannelTitle: string;
    channelName: string;
    channelId: string;
    changeChannelName: string;
    changeChannelPhoto: string;
    deleteChannel: string;
    deleteChannelConfirmTitle: string;
    deleteChannelConfirmMessage: string;
    channelUpdated: string;
    channelPhotoUpdated: string;
    channelDeleted: string;
    initializeChannel: string;
    groupChannel: string;
    channel: string;
    channelLinked: string;
    channelNotLinked: string;
    privacy: string;
    privateChannel: string;
    verifyChannel: string;
    groupSession: string;
    signInWithTelegram: string;
    refreshStatus: string;
    signOut: string;
    confirmSignOutTitle: string;
    confirmSignOutMessage: string;
    statusUpdated: string;
    channelVerified: string;
    uploadSettingsTitle: string;
    downloadSettingsTitle: string;
    transfersTitle: string;
    groupUploadSettings: string;
    groupDownloadSettings: string;
    groupNetworkPolicy: string;
    wifiOnly: string;
    wifiOnlyUploadSubtitle: string;
    wifiOnlyDownloadSubtitle: string;
    autoRetry: string;
    autoRetryUploadSubtitle: string;
    autoRetryDownloadSubtitle: string;
    backgroundUpload: string;
    backgroundDownload: string;
    backgroundTransferSubtitle: string;
    groupTransferNotifications: string;
    uploadNotifications: string;
    uploadNotificationsSubtitle: string;
    downloadNotifications: string;
    downloadNotificationsSubtitle: string;
    notificationPermissionDenied: string;
    openSystemSettings: string;
    proxyTitle: string;
    connectionMode: string;
    directMode: string;
    proxyMode: (type: string) => string;
    useProxy: string;
    proxyDisabled: string;
    proxyTypeTitle: string;
    serverTitle: string;
    host: string;
    port: string;
    secretStored: string;
    secretLabel: string;
    keepExisting: string;
    optional: string;
    saving: string;
    saveProxy: string;
    proxySaved: string;
    proxyFooter: string;
    testProxy: string;
    testingProxy: string;
    proxyReachable: (ms: number) => string;
    proxyTestUnavailable: string;
    appearanceTitle: string;
    themeGroup: string;
    themeDark: string;
    themeLight: string;
    themeSystem: string;
    themeSaved: string;
    themeFooter: string;
    languageGroup: string;
    languageSaved: string;
    aboutTitle: string;
    appDescription: string;
    version: string;
    buildNumber: string;
    sectionDeveloper: string;
    developerNameLabel: string;
    developerGithub: string;
    sectionProjectLinks: string;
    githubRepository: string;
    githubReleases: string;
    reportIssue: string;
    cannotOpenLink: string;
    back: string;
  };
  updates: {
    screenTitle: string;
    whatsNew: string;
    updateNow: string;
    later: string;
    pause: string;
    resume: string;
    cancel: string;
    installNow: string;
    grantPermission: string;
    retry: string;
    openReleasePage: string;
    permissionHint: string;
    noChangelog: string;
    states: {
      idle: string;
      checking: string;
      no_update: string;
      update_available: string;
      downloading: string;
      paused: string;
      verifying: string;
      ready_to_install: string;
      installing: string;
      completed: string;
      failed: string;
      network_error: string;
      incompatible: string;
    };
  };
  backup: {
    mainTitle: string;
    settingsTitle: string;
    createTitle: string;
    recoveryKeyTitle: string;
    historyTitle: string;
    detailsTitle: string;
    discoverTitle: string;
    importTitle: string;
    authTitle: string;
    previewTitle: string;
    modeTitle: string;
    progressTitle: string;
    resultTitle: string;
    sectionOverview: string;
    sectionRestoreOverview: string;
    sectionSecurityOverview: string;
    lastBackup: string;
    never: string;
    status: string;
    backupSize: string;
    destination: string;
    formatVersion: string;
    createNow: string;
    backupSettings: string;
    backupHistory: string;
    findTelegramBackups: string;
    importLocalBackup: string;
    availableBackups: string;
    restoreAction: string;
    passwordStatus: string;
    recoveryKeyStatus: string;
    configured: string;
    notConfigured: string;
    setupRecoveryKey: string;
    recoveryInstructions: string;
    autoBackup: string;
    autoBackupSubtitle: string;
    backupFrequency: string;
    freqDaily: string;
    freqWeekly: string;
    freqMonthly: string;
    wifiOnly: string;
    wifiOnlySubtitle: string;
    backupDestinationLabel: string;
    destTelegram: string;
    destLocal: string;
    destBoth: string;
    backupNotifications: string;
    backupNotificationsSubtitle: string;
    backgroundLimitationFooter: string;
    prepTitle: string;
    prepBody: string;
    startSetup: string;
    passwordLabel: string;
    confirmPasswordLabel: string;
    passwordPlaceholder: string;
    confirmPasswordPlaceholder: string;
    passwordRequirementHint: string;
    passwordMismatch: string;
    recoveryWarning: string;
    copyKey: string;
    keyCopied: string;
    confirmSavedKey: string;
    generateKeyPrompt: string;
    recoveryPostSetupNote: string;
    verifyAndFinish: string;
    creatingBackup: string;
    verifyingBackup: string;
    backupSuccessTitle: string;
    backupSuccessBody: string;
    nextStep: string;
    done: string;
    viewDetails: string;
    verifyBackup: string;
    restoreBackup: string;
    exportBackup: string;
    deleteBackup: string;
    confirmDeleteTitle: string;
    confirmDeleteBody: string;
    verifiedLabel: string;
    unverifiedLabel: string;
    failedLabel: string;
    corruptedLabel: string;
    identifier: string;
    creationDate: string;
    encryptionAlgorithm: string;
    verificationStatus: string;
    noBackupsTitle: string;
    noBackupsBody: string;
    refreshList: string;
    pickLocalFile: string;
    localFileHint: string;
    authWithPassword: string;
    authWithRecoveryKey: string;
    unlockBackup: string;
    enterPasswordOrKey: string;
    previewSummarySection: string;
    filesCount: string;
    foldersCount: string;
    totalIndexedSize: string;
    availableRefs: string;
    missingFiles: string;
    duplicateRecords: string;
    continueRestore: string;
    modeMerge: string;
    modeMergeBody: string;
    modeReplace: string;
    modeReplaceBody: string;
    confirmReplaceTitle: string;
    confirmReplaceBody: string;
    startRestore: string;
    stageDownloading: string;
    stageAuthenticating: string;
    stageDecrypting: string;
    stageValidating: string;
    stageCheckingRefs: string;
    stageRebuilding: string;
    stageVerifying: string;
    stageCompleted: string;
    stagePartial: string;
    stageFailed: string;
    restoredFilesCount: string;
    restoredFoldersCount: string;
    missingTelegramFilesCount: string;
    unavailableRefsCount: string;
    duplicatesSkippedCount: string;
    failedRecordsCount: string;
    finalStatus: string;
    missingFilesNotice: string;
    returnToLibrary: string;
    exportSuccess: string;
  };
}

const EN: AppStrings = {
  nav: {
    home: 'Home',
    files: 'Files',
    recent: 'Recent',
    profile: 'Profile',
  },
  categories: {
    all: 'All',
    documents: 'Documents',
    images: 'Images',
    videos: 'Videos',
    audio: 'Audio',
    archives: 'Archives',
  },
  home: {
    searchPlaceholder: 'Search files and folders',
    foldersTitle: 'Folders',
    recentTitle: 'Recent',
    noFoldersTitle: 'No folders yet',
    noFoldersSubtitle: 'Your folders will appear here.',
    noFilesTitle: 'No files yet',
    noFilesBody: 'Files will appear here.',
    noResultsTitle: 'No results',
    noResultsBody: (q) => `No files match "${q}".`,
    addFiles: 'Add files',
    itemsCount: (count) => (count === 1 ? '1 item' : `${count} items`),
    myDrive: 'My Drive',
  },
  files: {
    title: 'Files',
    searchPlaceholder: 'Search files and folders',
    sortBy: (dir) => `Sort by (${dir})`,
    sortName: 'Name',
    sortModified: 'Last modified',
    sortOpened: 'Last opened',
    sortSize: 'File size',
    emptyTitle: 'Empty folder',
    emptyBody: 'No folders or files in this location yet.',
    selected: 'selected',
    selectAll: 'Select all',
    downloadUnavailableTitle: 'Telegram not connected',
    downloadUnavailableBody: 'Sign in to Telegram to download files.',
    downloadCompleteTitle: 'Download complete',
    downloadCompleteBody: (fileName) => `Saved "${fileName}" to Downloads/TeleDrive.`,
    downloadCount: (count) =>
      `${count} encrypted ${count === 1 ? 'file' : 'files'} saved to Downloads/TeleDrive.`,
    downloadFailedTitle: 'Download failed',
    clearSelection: 'Clear selection',
    bulkPartialTitle: 'Some items could not be processed',
    bulkPartialBody: (succeeded, failed) =>
      `${succeeded} succeeded and ${failed} failed. The failed items stay selected.`,
    bulkFailedTitle: 'Action failed',
  },
  recent: {
    title: 'Recent',
    searchPlaceholder: 'Search recent files',
    sortTitle: 'Sort recent files',
    newest: 'Most recent',
    oldest: 'Oldest first',
    fileName: 'File name',
    fileType: 'File type',
    emptyTitle: 'No recent files',
    emptyBody: 'Files you open will appear here.',
    today: 'Today',
    yesterday: 'Yesterday',
    previous7Days: 'Previous 7 days',
    earlier: 'Earlier',
  },
  actions: {
    open: 'Open',
    download: 'Download',
    rename: 'Rename',
    move: 'Move',
    details: 'Details',
    fileInfo: 'File information',
    delete: 'Delete',
    cancel: 'Cancel',
    save: 'Save',
    create: 'Create',
    namePlaceholder: 'Name',
    renameFile: 'Rename file',
    renameFolder: 'Rename folder',
    moveTo: 'Move to',
    myDriveRoot: 'My Drive (Root)',
    type: 'Type',
    folder: 'Folder',
    size: 'Size',
    location: 'Location',
    modified: 'Modified',
    lastOpened: 'Last opened',
    notOpenedYet: 'Not opened yet',
    items: 'Items',
    created: 'Created',
    share: 'Share',
    notUploadedYet: 'Not uploaded to Telegram yet',
    encryption: 'Encryption',
    encrypted: 'Encrypted',
    notEncrypted: 'Not encrypted',
    totalSize: 'Total size',
    deleteItemTitle: (name) => `Delete “${name}”?`,
    deleteItemsTitle: (count) => `Delete ${count} items?`,
    deleteFileBody: 'This file will be permanently deleted. This cannot be undone.',
    deleteFolderBody: (itemCount) =>
      itemCount > 0
        ? `This folder and the ${itemCount} item(s) inside it will be permanently deleted. This cannot be undone.`
        : 'This folder will be permanently deleted. This cannot be undone.',
    deleteItemsBody: (count) =>
      `${count} item(s) will be permanently deleted, including anything inside selected folders. This cannot be undone.`,
    deleteFailedTitle: 'Delete failed',
    moveFailedTitle: 'Move failed',
    renameFailedTitle: 'Rename failed',
    openFailedTitle: 'Could not open file',
    shareFailedTitle: 'Share failed',
  },
  uploadMenu: {
    newFolder: 'New folder',
    uploadFolder: 'Upload folder',
    uploadFiles: 'Upload files',
    folderNamePlaceholder: 'Folder name',
    telegramNotConnectedTitle: 'Telegram not connected',
    signInToUploadFiles: 'Sign in to Telegram to upload files.',
    signInToUploadFolders: 'Sign in to Telegram to upload folders.',
    signIn: 'Sign in',
    uploadCompleteTitle: 'Upload complete',
    uploadedCount: (count) => `Uploaded ${count} file(s).`,
    uploadFailedTitle: 'Upload failed',
    folderPickerWebTitle: 'Folder picker unavailable on web',
    folderPickerWebBody: 'Folder selection requires Android storage access.',
  },
  profile: {
    title: 'Settings',
    telegramAccount: 'Telegram account',
    connected: 'Connected',
    notSignedIn: 'Not signed in',
    sectionAccount: 'Account',
    accountSettings: 'Telegram account',
    sectionDataStorage: 'Network',
    uploadAndDownload: 'Upload & Download',
    transfersSummary: (wifiUp, wifiDown) =>
      wifiUp && wifiDown ? 'Wi-Fi only' : wifiUp || wifiDown ? 'Mixed' : 'All networks',
    backupAndRestore: 'Backup & Restore',
    backupSummaryNever: 'No backups yet',
    proxyAndNetwork: 'Proxy & network',
    sectionPreferences: 'Preferences',
    appearanceAndLanguage: 'Appearance & Language',
    sectionApplication: 'Application',
    aboutTeleDrive: 'About TeleDrive',
    wifiOnlySummary: 'Wi-Fi only',
    allNetworksSummary: 'All networks',
    directSummary: 'Direct',
    proxySummary: (type) => `${type} proxy`,
    darkLabel: 'Dark',
    lightLabel: 'Light',
    systemLabel: 'System',
    langSystem: 'System',
    langEn: 'English',
    langAr: 'العربية',
    searchPlaceholder: 'Search settings',
    noMatchingSettings: 'No matching settings found.',
  },
  settings: {
    telegramTitle: 'Telegram account',
    groupAccount: 'Telegram Account',
    groupAccountDetails: 'Account Details',
    groupConnectionInfo: 'Connection',
    groupStorageSection: 'Storage',
    groupAccountActions: 'Account Actions',
    status: 'Connection status',
    firstName: 'First name',
    lastName: 'Last name',
    name: 'Name',
    username: 'Username',
    phoneNumber: 'Phone number',
    accountId: 'Telegram User ID',
    tapToCopy: 'Tap to copy',
    userIdCopied: 'Telegram User ID copied.',
    channelIdCopied: 'Channel ID copied.',
    sessionAvailability: 'Session',
    sessionAvailable: 'Available',
    sessionUnavailable: 'Unavailable',
    lastConnected: 'Last connected',
    statusConnected: 'Connected',
    statusDisconnected: 'Disconnected',
    statusReconnecting: 'Reconnecting...',
    statusSessionExpired: 'Session Expired',
    statusConnectionError: 'Connection Error',
    reconnectTelegram: 'Reconnect Telegram',
    refreshAccountInfo: 'Refresh Account Information',
    storageChannelSettings: 'Storage Channel Settings',
    storageChannelSubtitle: 'Manage your private Telegram storage channel.',
    storageChannelTitle: 'Storage Channel',
    channelName: 'Channel Name',
    channelId: 'Channel ID',
    changeChannelName: 'Change Channel Name',
    changeChannelPhoto: 'Change Channel Photo',
    deleteChannel: 'Delete Channel',
    deleteChannelConfirmTitle: 'Delete storage channel?',
    deleteChannelConfirmMessage: 'This permanently deletes your private Telegram storage channel and removes all cloud files stored in it.',
    channelUpdated: 'Channel name updated.',
    channelPhotoUpdated: 'Channel photo updated.',
    channelDeleted: 'Storage channel deleted.',
    initializeChannel: 'Initialize storage channel',
    groupChannel: 'Storage Channel',
    channel: 'Channel',
    channelLinked: 'TeleDrive Storage',
    channelNotLinked: 'Not linked',
    privacy: 'Privacy',
    privateChannel: 'Private channel',
    verifyChannel: 'Verify storage channel',
    groupSession: 'Session',
    signInWithTelegram: 'Sign in with Telegram',
    refreshStatus: 'Refresh status',
    signOut: 'Sign Out',
    confirmSignOutTitle: 'Sign out of Telegram?',
    confirmSignOutMessage: 'Your Telegram session will be disconnected from TeleDrive. Your cloud files and storage channel will not be deleted.',
    statusUpdated: 'Account information updated.',
    channelVerified: 'Private storage channel verified.',
    uploadSettingsTitle: 'Upload settings',
    downloadSettingsTitle: 'Download settings',
    transfersTitle: 'Upload & Download',
    groupUploadSettings: 'Upload Settings',
    groupDownloadSettings: 'Download Settings',
    groupNetworkPolicy: 'Transfer Policy',
    wifiOnly: 'Wi-Fi Only',
    wifiOnlyUploadSubtitle: 'Pause uploads on mobile data and resume automatically on Wi-Fi.',
    wifiOnlyDownloadSubtitle: 'Pause downloads on mobile data and resume automatically on Wi-Fi.',
    autoRetry: 'Automatic Retry',
    autoRetryUploadSubtitle: 'Automatically retry temporary upload failures with controlled backoff.',
    autoRetryDownloadSubtitle: 'Automatically retry temporary download failures with controlled backoff.',
    backgroundUpload: 'Background Upload',
    backgroundDownload: 'Background Downloads',
    backgroundTransferSubtitle: 'Keep transfers running in the background while Android allows.',
    groupTransferNotifications: 'Notifications',
    uploadNotifications: 'Upload Notifications',
    uploadNotificationsSubtitle: 'Show started, progress, completed, failed, and cancelled upload notifications.',
    downloadNotifications: 'Download Notifications',
    downloadNotificationsSubtitle: 'Show started, progress, completed, failed, and cancelled download notifications.',
    notificationPermissionDenied: 'Android notification permission is disabled. Enable notifications in system settings to receive transfer progress.',
    openSystemSettings: 'Open system settings',
    proxyTitle: 'Proxy & network',
    connectionMode: 'Connection mode',
    directMode: 'Direct',
    proxyMode: (type) => `${type} proxy`,
    useProxy: 'Use proxy',
    proxyDisabled: 'Proxy disabled.',
    proxyTypeTitle: 'Proxy Type',
    serverTitle: 'Server',
    host: 'Host',
    port: 'Port',
    secretStored: 'Secret / Password (stored)',
    secretLabel: 'Secret / Password',
    keepExisting: 'Leave empty to keep existing',
    optional: 'Optional',
    saving: 'Saving...',
    saveProxy: 'Save & apply proxy',
    proxySaved: 'Proxy settings saved.',
    proxyFooter: 'Proxy credentials are stored securely in Android Keystore and applied to TDLib.',
    testProxy: 'Test proxy connection',
    testingProxy: 'Testing connection...',
    proxyReachable: (ms) => `Proxy reachable (${ms} ms).`,
    proxyTestUnavailable: 'Connection test requires TDLib on Android.',
    appearanceTitle: 'Appearance & language',
    themeGroup: 'Theme',
    themeDark: 'Dark',
    themeLight: 'Light',
    themeSystem: 'System default',
    themeSaved: 'Theme updated.',
    themeFooter: 'System follows your device dark or light appearance automatically.',
    languageGroup: 'Language',
    languageSaved: 'Language preference saved.',
    aboutTitle: 'About',
    appDescription: 'Encrypted Telegram-backed cloud storage',
    version: 'Version',
    buildNumber: 'Build',
    sectionDeveloper: 'Developer',
    developerNameLabel: 'Maintainer',
    developerGithub: 'GitHub Profile',
    sectionProjectLinks: 'Project & Open Source',
    githubRepository: 'GitHub Repository',
    githubReleases: 'GitHub Releases',
    reportIssue: 'Report an Issue',
    cannotOpenLink: 'Unable to open link on this device.',
    back: 'Back',
  },
  updates: {
    screenTitle: 'Software update',
    whatsNew: "What's new",
    updateNow: 'Update Now',
    later: 'Dismiss',
    pause: 'Pause',
    resume: 'Resume',
    cancel: 'Cancel',
    installNow: 'Install Now',
    grantPermission: 'Allow app installs',
    retry: 'Retry',
    openReleasePage: 'Open release page',
    permissionHint: 'Allow TeleDrive to install updates in Android settings, then tap Install Now.',
    noChangelog: 'No release notes provided.',
    states: {
      idle: 'Ready to check',
      checking: 'Checking for updates...',
      no_update: 'Up to date',
      update_available: 'Update available',
      downloading: 'Downloading...',
      paused: 'Download paused',
      verifying: 'Verifying integrity...',
      ready_to_install: 'Ready to install',
      installing: 'Installing...',
      completed: 'Update completed',
      failed: 'Update failed',
      network_error: 'Network error',
      incompatible: 'Incompatible architecture',
    },
  },
  backup: {
    mainTitle: 'Backup & Restore',
    settingsTitle: 'Backup Settings',
    createTitle: 'Create Backup',
    recoveryKeyTitle: 'Recovery Key',
    historyTitle: 'Backup History',
    detailsTitle: 'Backup Details',
    discoverTitle: 'Discover Backups',
    importTitle: 'Import Local Backup',
    authTitle: 'Authenticate Backup',
    previewTitle: 'Restore Preview',
    modeTitle: 'Restore Mode',
    progressTitle: 'Restore Progress',
    resultTitle: 'Restore Result',
    sectionOverview: 'Backup Overview',
    sectionRestoreOverview: 'Restore Overview',
    sectionSecurityOverview: 'Security Overview',
    lastBackup: 'Last successful backup',
    never: 'None yet',
    status: 'Backup status',
    backupSize: 'Backup size',
    destination: 'Backup destination',
    formatVersion: 'Format version',
    createNow: 'Create Backup Now',
    backupSettings: 'Backup Settings',
    backupHistory: 'Backup History',
    findTelegramBackups: 'Find Telegram Backups',
    importLocalBackup: 'Import Local Backup',
    availableBackups: 'Available Backups',
    restoreAction: 'Restore Backup',
    passwordStatus: 'Backup password',
    recoveryKeyStatus: 'Recovery Key',
    configured: 'Configured',
    notConfigured: 'Not configured',
    setupRecoveryKey: 'Manage Recovery Key',
    recoveryInstructions:
      'Set up a strong Backup Password and save your Recovery Key offline. Losing both makes encrypted backups permanently unrecoverable.',
    autoBackup: 'Automatic Backup',
    autoBackupSubtitle: 'Create encrypted backups automatically on schedule.',
    backupFrequency: 'Backup Frequency',
    freqDaily: 'Daily',
    freqWeekly: 'Weekly',
    freqMonthly: 'Monthly',
    wifiOnly: 'Wi-Fi Only',
    wifiOnlySubtitle: 'Run Telegram backup uploads only when connected to Wi-Fi.',
    backupDestinationLabel: 'Backup Destination',
    destTelegram: 'Telegram Storage',
    destLocal: 'Local Device',
    destBoth: 'Telegram + Local',
    backupNotifications: 'Backup Notifications',
    backupNotificationsSubtitle: 'Notify via the shared transfer notification channel.',
    backgroundLimitationFooter:
      'Automatic backups run when TeleDrive opens or resumes after the selected interval elapses. Android battery limits may defer background execution.',
    prepTitle: 'Backup Preparation',
    prepBody:
      'Your folder hierarchy and encrypted Telegram file index will be sealed using AES-256-GCM before upload or export.',
    startSetup: 'Continue to Password Setup',
    passwordLabel: 'Backup Password',
    confirmPasswordLabel: 'Confirm Password',
    passwordPlaceholder: 'Minimum 6 characters',
    confirmPasswordPlaceholder: 'Re-enter password',
    passwordRequirementHint: 'Password must be at least 6 characters and is never stored in plaintext.',
    passwordMismatch: 'Passwords do not match.',
    recoveryWarning:
      'Save this Recovery Key in a safe place. If you lose both your Backup Password and Recovery Key, this backup cannot be decrypted.',
    copyKey: 'Copy Recovery Key',
    keyCopied: 'Recovery Key copied.',
    confirmSavedKey: 'I have saved this Recovery Key securely',
    generateKeyPrompt: 'Generate a unique Recovery Key to protect access to this backup.',
    recoveryPostSetupNote:
      'Your Recovery Key is configured. For security, plaintext Recovery Keys are never stored or displayed again after initial setup.',
    verifyAndFinish: 'Create & Verify Backup',
    creatingBackup: 'Creating Encrypted Backup...',
    verifyingBackup: 'Verifying integrity and destination...',
    backupSuccessTitle: 'Backup Completed & Verified',
    backupSuccessBody: 'Your encrypted .tdbackup archive passed SHA-256 checksum and destination checks.',
    nextStep: 'Next',
    done: 'Done',
    viewDetails: 'View Details',
    verifyBackup: 'Verify Backup',
    restoreBackup: 'Restore Backup',
    exportBackup: 'Export Backup',
    deleteBackup: 'Delete Backup',
    confirmDeleteTitle: 'Delete backup?',
    confirmDeleteBody:
      'Removes this encrypted backup record and deletes its local/Telegram backup file.',
    verifiedLabel: 'Verified',
    unverifiedLabel: 'Unverified',
    failedLabel: 'Verification failed',
    corruptedLabel: 'Corrupted',
    identifier: 'Backup identifier',
    creationDate: 'Creation date',
    encryptionAlgorithm: 'Encryption algorithm',
    verificationStatus: 'Verification status',
    noBackupsTitle: 'No backups found',
    noBackupsBody: 'Create a backup or import a local .tdbackup file to restore.',
    refreshList: 'Refresh backups',
    pickLocalFile: 'Select .tdbackup File',
    localFileHint: 'Choose an encrypted .tdbackup archive exported from TeleDrive.',
    authWithPassword: 'Backup Password',
    authWithRecoveryKey: 'Recovery Key',
    unlockBackup: 'Authenticate & Inspect',
    enterPasswordOrKey: 'Enter Backup Password or Recovery Key to unlock backup metadata.',
    previewSummarySection: 'Authenticated Backup Contents',
    filesCount: 'Indexed files',
    foldersCount: 'Folders',
    totalIndexedSize: 'Total indexed size',
    availableRefs: 'Available Telegram references',
    missingFiles: 'Missing Telegram files',
    duplicateRecords: 'Duplicate records',
    continueRestore: 'Select Restore Mode',
    modeMerge: 'Merge',
    modeMergeBody: 'Keep existing library entries and add non-duplicate files and folders from the backup.',
    modeReplace: 'Replace',
    modeReplaceBody:
      'Replace your local library index with the backup after validation succeeds. Actual Telegram cloud files are never deleted.',
    confirmReplaceTitle: 'Replace local library index?',
    confirmReplaceBody:
      'This replaces your local folder and file index with this backup. Your encrypted files on Telegram will NOT be deleted.',
    startRestore: 'Start Restoration',
    stageDownloading: 'Downloading Backup',
    stageAuthenticating: 'Authenticating Backup',
    stageDecrypting: 'Decrypting Metadata',
    stageValidating: 'Validating Manifest',
    stageCheckingRefs: 'Checking Telegram References',
    stageRebuilding: 'Rebuilding Library',
    stageVerifying: 'Verifying Restoration',
    stageCompleted: 'Completed',
    stagePartial: 'Partially completed',
    stageFailed: 'Failed',
    restoredFilesCount: 'Restored files',
    restoredFoldersCount: 'Restored folders',
    missingTelegramFilesCount: 'Missing Telegram files',
    unavailableRefsCount: 'Unavailable references',
    duplicatesSkippedCount: 'Duplicates skipped',
    failedRecordsCount: 'Failed records',
    finalStatus: 'Final status',
    missingFilesNotice:
      'Files missing from Telegram were recorded separately and are not marked as restored.',
    returnToLibrary: 'Return to Library',
    exportSuccess: 'Encrypted .tdbackup exported and verified.',
  },
};

const AR: AppStrings = {
  nav: {
    home: 'الرئيسية',
    files: 'الملفات',
    recent: 'الأخيرة',
    profile: 'الحساب',
  },
  categories: {
    all: 'الكل',
    documents: 'مستندات',
    images: 'صور',
    videos: 'فيديو',
    audio: 'صوتيات',
    archives: 'أرشيف',
  },
  home: {
    searchPlaceholder: 'ابحث عن الملفات والمجلدات',
    foldersTitle: 'المجلدات',
    recentTitle: 'الملفات الأخيرة',
    noFoldersTitle: 'لا توجد مجلدات بعد',
    noFoldersSubtitle: 'ستظهر مجلداتك هنا.',
    noFilesTitle: 'لا توجد ملفات بعد',
    noFilesBody: 'ستظهر ملفاتك هنا.',
    noResultsTitle: 'لا توجد نتائج',
    noResultsBody: (q) => `لا توجد ملفات تطابق "${q}".`,
    addFiles: 'إضافة ملفات',
    itemsCount: (count) => `${count} عنصر`,
    myDrive: 'ملفاتي',
  },
  files: {
    title: 'الملفات',
    searchPlaceholder: 'ابحث عن الملفات والمجلدات',
    sortBy: (dir) => `ترتيب حسب (${dir})`,
    sortName: 'الاسم',
    sortModified: 'آخر تعديل',
    sortOpened: 'آخر فتح',
    sortSize: 'الحجم',
    emptyTitle: 'مجلد فارغ',
    emptyBody: 'لا توجد مجلدات أو ملفات في هذا الموقع بعد.',
    selected: 'محدد',
    selectAll: 'تحديد الكل',
    downloadUnavailableTitle: 'تيليجرام غير متصل',
    downloadUnavailableBody: 'سجّل الدخول إلى تيليجرام لتنزيل الملفات.',
    downloadCompleteTitle: 'اكتمل التنزيل',
    downloadCompleteBody: (fileName) => `تم حفظ "${fileName}" في Downloads/TeleDrive.`,
    downloadCount: (count) =>
      `تم حفظ ${count} ${count === 1 ? 'ملف مشفّر' : 'ملفات مشفّرة'} في Downloads/TeleDrive.`,
    downloadFailedTitle: 'فشل التنزيل',
    clearSelection: 'إلغاء التحديد',
    bulkPartialTitle: 'تعذّرت معالجة بعض العناصر',
    bulkPartialBody: (succeeded, failed) =>
      `نجح ${succeeded} وفشل ${failed}. تبقى العناصر الفاشلة محددة.`,
    bulkFailedTitle: 'فشل الإجراء',
  },
  recent: {
    title: 'الأخيرة',
    searchPlaceholder: 'ابحث في الملفات الأخيرة',
    sortTitle: 'ترتيب الملفات الأخيرة',
    newest: 'الأحدث أولاً',
    oldest: 'الأقدم أولاً',
    fileName: 'اسم الملف',
    fileType: 'نوع الملف',
    emptyTitle: 'لا توجد ملفات حديثة',
    emptyBody: 'ستظهر هنا الملفات التي تفتحها.',
    today: 'اليوم',
    yesterday: 'أمس',
    previous7Days: 'آخر 7 أيام',
    earlier: 'أقدم',
  },
  actions: {
    open: 'فتح',
    download: 'تنزيل',
    rename: 'إعادة تسمية',
    move: 'نقل',
    details: 'التفاصيل',
    fileInfo: 'معلومات الملف',
    delete: 'حذف',
    cancel: 'إلغاء',
    save: 'حفظ',
    create: 'إنشاء',
    namePlaceholder: 'الاسم',
    renameFile: 'إعادة تسمية الملف',
    renameFolder: 'إعادة تسمية المجلد',
    moveTo: 'نقل إلى',
    myDriveRoot: 'ملفاتي (الرئيسية)',
    type: 'النوع',
    folder: 'مجلد',
    size: 'الحجم',
    location: 'الموقع',
    modified: 'تاريخ التعديل',
    lastOpened: 'آخر فتح',
    notOpenedYet: 'لم يُفتح بعد',
    items: 'العناصر',
    created: 'تاريخ الإنشاء',
    share: 'مشاركة',
    notUploadedYet: 'لم يُرفع إلى تيليجرام بعد',
    encryption: 'التشفير',
    encrypted: 'مشفّر',
    notEncrypted: 'غير مشفّر',
    totalSize: 'الحجم الكلي',
    deleteItemTitle: (name) => `حذف «${name}»؟`,
    deleteItemsTitle: (count) => `حذف ${count} عنصر؟`,
    deleteFileBody: 'سيُحذف هذا الملف نهائياً ولا يمكن التراجع.',
    deleteFolderBody: (itemCount) =>
      itemCount > 0
        ? `سيُحذف هذا المجلد و${itemCount} عنصر بداخله نهائياً ولا يمكن التراجع.`
        : 'سيُحذف هذا المجلد نهائياً ولا يمكن التراجع.',
    deleteItemsBody: (count) =>
      `سيُحذف ${count} عنصر نهائياً، بما فيه محتويات المجلدات المحددة، ولا يمكن التراجع.`,
    deleteFailedTitle: 'فشل الحذف',
    moveFailedTitle: 'فشل النقل',
    renameFailedTitle: 'فشل إعادة التسمية',
    openFailedTitle: 'تعذّر فتح الملف',
    shareFailedTitle: 'فشلت المشاركة',
  },
  uploadMenu: {
    newFolder: 'مجلد جديد',
    uploadFolder: 'رفع مجلد',
    uploadFiles: 'رفع ملفات',
    folderNamePlaceholder: 'اسم المجلد',
    telegramNotConnectedTitle: 'تيليجرام غير متصل',
    signInToUploadFiles: 'سجّل الدخول إلى تيليجرام لرفع الملفات.',
    signInToUploadFolders: 'سجّل الدخول إلى تيليجرام لرفع المجلدات.',
    signIn: 'تسجيل الدخول',
    uploadCompleteTitle: 'اكتمل الرفع',
    uploadedCount: (count) => `تم رفع ${count} ملف(ات).`,
    uploadFailedTitle: 'تعذر الرفع',
    folderPickerWebTitle: 'اختيار المجلد غير متاح على الويب',
    folderPickerWebBody: 'يتطلب اختيار المجلد صلاحية الوصول إلى تخزين أندرويد.',
  },
  profile: {
    title: 'الإعدادات',
    telegramAccount: 'حساب تيليجرام',
    connected: 'متصل',
    notSignedIn: 'غير متصل',
    sectionAccount: 'الحساب',
    accountSettings: 'حساب تيليجرام',
    sectionDataStorage: 'النقل والشبكة',
    uploadAndDownload: 'الرفع والتنزيل',
    transfersSummary: (wifiUp, wifiDown) =>
      wifiUp && wifiDown ? 'عبر Wi-Fi فقط' : wifiUp || wifiDown ? 'مخصص' : 'كل الشبكات',
    backupAndRestore: 'النسخ الاحتياطي والاستعادة',
    backupSummaryNever: 'لا توجد نسخ بعد',
    proxyAndNetwork: 'الشبكة والبروكسي',
    sectionPreferences: 'التفضيلات',
    appearanceAndLanguage: 'المظهر واللغة',
    sectionApplication: 'التطبيق',
    aboutTeleDrive: 'حول التطبيق',
    wifiOnlySummary: 'عبر Wi-Fi فقط',
    allNetworksSummary: 'كل الشبكات',
    directSummary: 'اتصال مباشر',
    proxySummary: (type) => `بروكسي ${type}`,
    darkLabel: 'داكن',
    lightLabel: 'فاتح',
    systemLabel: 'النظام',
    langSystem: 'النظام',
    langEn: 'English',
    langAr: 'العربية',
    searchPlaceholder: 'ابحث في الإعدادات',
    noMatchingSettings: 'لا توجد إعدادات مطابقة لبحثك.',
  },
  settings: {
    telegramTitle: 'حساب تيليجرام',
    groupAccount: 'حساب تيليجرام',
    groupAccountDetails: 'تفاصيل الحساب',
    groupConnectionInfo: 'حالة الاتصال',
    groupStorageSection: 'التخزين',
    groupAccountActions: 'إجراءات الحساب',
    status: 'حالة الاتصال',
    firstName: 'الاسم الأول',
    lastName: 'الاسم الأخير',
    name: 'الاسم',
    username: 'اسم المستخدم',
    phoneNumber: 'رقم الهاتف',
    accountId: 'معرّف المستخدم (User ID)',
    tapToCopy: 'اضغط للنسخ',
    userIdCopied: 'تم نسخ معرّف تيليجرام.',
    channelIdCopied: 'تم نسخ معرّف القناة.',
    sessionAvailability: 'الجلسة',
    sessionAvailable: 'متاحة',
    sessionUnavailable: 'غير متاحة',
    lastConnected: 'آخر اتصال ناجح',
    statusConnected: 'متصل',
    statusDisconnected: 'غير متصل',
    statusReconnecting: 'جاري إعادة الاتصال...',
    statusSessionExpired: 'انتهت الجلسة',
    statusConnectionError: 'خطأ في الاتصال',
    reconnectTelegram: 'إعادة الاتصال بتيليجرام',
    refreshAccountInfo: 'تحديث معلومات الحساب',
    storageChannelSettings: 'إعدادات قناة التخزين',
    storageChannelSubtitle: 'إدارة قناة التخزين الخاصة بك في تيليجرام.',
    storageChannelTitle: 'قناة التخزين',
    channelName: 'اسم القناة',
    channelId: 'معرّف القناة',
    changeChannelName: 'تغيير اسم القناة',
    changeChannelPhoto: 'تغيير صورة القناة',
    deleteChannel: 'حذف القناة',
    deleteChannelConfirmTitle: 'حذف قناة التخزين؟',
    deleteChannelConfirmMessage: 'سيؤدي هذا إلى حذف قناة التخزين الخاصة نهائياً من تيليجرام مع جميع الملفات السحابية المخزنة فيها.',
    channelUpdated: 'تم تحديث اسم القناة.',
    channelPhotoUpdated: 'تم تحديث صورة القناة.',
    channelDeleted: 'تم حذف قناة التخزين.',
    initializeChannel: 'تهيئة قناة التخزين',
    groupChannel: 'قناة التخزين',
    channel: 'القناة',
    channelLinked: 'TeleDrive Storage',
    channelNotLinked: 'غير مربوطة',
    privacy: 'الخصوصية',
    privateChannel: 'قناة خاصة',
    verifyChannel: 'التحقق من قناة التخزين',
    groupSession: 'الجلسة',
    signInWithTelegram: 'تسجيل الدخول عبر تيليجرام',
    refreshStatus: 'تحديث الحالة',
    signOut: 'تسجيل الخروج',
    confirmSignOutTitle: 'تسجيل الخروج من تيليجرام؟',
    confirmSignOutMessage: 'سيتم فصل جلسة تيليجرام عن TeleDrive. لن يتم حذف ملفاتك السحابية أو قناة التخزين الخاصة بك.',
    statusUpdated: 'تم تحديث معلومات الحساب.',
    channelVerified: 'تم التحقق من قناة التخزين الخاصة.',
    uploadSettingsTitle: 'إعدادات الرفع',
    downloadSettingsTitle: 'إعدادات التنزيل',
    transfersTitle: 'الرفع والتنزيل',
    groupUploadSettings: 'إعدادات الرفع',
    groupDownloadSettings: 'إعدادات التنزيل',
    groupNetworkPolicy: 'سياسة النقل',
    wifiOnly: 'عبر Wi-Fi فقط',
    wifiOnlyUploadSubtitle: 'إيقاف الرفع مؤقتاً على بيانات الهاتف واستئنافه تلقائياً عند توفر Wi-Fi.',
    wifiOnlyDownloadSubtitle: 'إيقاف التنزيل مؤقتاً على بيانات الهاتف واستئنافه تلقائياً عند توفر Wi-Fi.',
    autoRetry: 'إعادة المحاولة تلقائياً',
    autoRetryUploadSubtitle: 'إعادة محاولة عمليات الرفع الفاشلة مؤقتاً بسبب الشبكة بفترات منظمة.',
    autoRetryDownloadSubtitle: 'إعادة محاولة عمليات التنزيل الفاشلة مؤقتاً بسبب الشبكة بفترات منظمة.',
    backgroundUpload: 'الرفع في الخلفية',
    backgroundDownload: 'التنزيل في الخلفية',
    backgroundTransferSubtitle: 'مواصلة النقل في الخلفية وفق القيود التي يسمح بها نظام أندرويد.',
    groupTransferNotifications: 'الإشعارات',
    uploadNotifications: 'إشعارات الرفع',
    uploadNotificationsSubtitle: 'عرض إشعارات البدء والتقدم والاكتمال والفشل والإلغاء لعمليات الرفع.',
    downloadNotifications: 'إشعارات التنزيل',
    downloadNotificationsSubtitle: 'عرض إشعارات البدء والتقدم والاكتمال والفشل والإلغاء لعمليات التنزيل.',
    notificationPermissionDenied: 'إذن إشعارات أندرويد معطل. فعّل الإشعارات من إعدادات النظام لعرض تقدم النقل.',
    openSystemSettings: 'فتح إعدادات النظام',
    proxyTitle: 'الشبكة والبروكسي',
    connectionMode: 'وضع الاتصال',
    directMode: 'اتصال مباشر',
    proxyMode: (type) => `بروكسي ${type}`,
    useProxy: 'استخدام بروكسي',
    proxyDisabled: 'تم إيقاف البروكسي.',
    proxyTypeTitle: 'نوع البروكسي',
    serverTitle: 'الخادم',
    host: 'العنوان (Host)',
    port: 'المنفذ (Port)',
    secretStored: 'كلمة السر / المفتاح (محفوظ)',
    secretLabel: 'كلمة السر / المفتاح',
    keepExisting: 'اتركه فارغاً للإبقاء على الحالي',
    optional: 'اختياري',
    saving: 'جاري الحفظ...',
    saveProxy: 'حفظ وتطبيق البروكسي',
    proxySaved: 'تم حفظ إعدادات البروكسي.',
    proxyFooter: 'يتم حفظ بيانات البروكسي بأمان في Android Keystore وتطبيقها مباشرة على TDLib.',
    testProxy: 'اختبار اتصال البروكسي',
    testingProxy: 'جاري اختبار الاتصال...',
    proxyReachable: (ms) => `البروكسي متاح (${ms} مللي ثانية).`,
    proxyTestUnavailable: 'يتطلب اختبار البروكسي تشغيل TDLib على أندرويد.',
    appearanceTitle: 'المظهر واللغة',
    themeGroup: 'المظهر',
    themeDark: 'داكن',
    themeLight: 'فاتح',
    themeSystem: 'افتراضي النظام',
    themeSaved: 'تم تحديث المظهر.',
    themeFooter: 'خيار النظام يتبع مظهر الجهاز الداكن أو الفاتح تلقائياً.',
    languageGroup: 'اللغة',
    languageSaved: 'تم حفظ تفضيل اللغة.',
    aboutTitle: 'حول التطبيق',
    appDescription: 'تخزين سحابي مشفر يعتمد على تيليجرام',
    version: 'الإصدار',
    buildNumber: 'رقم البناء',
    sectionDeveloper: 'المطوّر',
    developerNameLabel: 'المطوّر',
    developerGithub: 'حساب GitHub',
    sectionProjectLinks: 'المشروع والمصدر المفتوح',
    githubRepository: 'مستودع GitHub',
    githubReleases: 'الإصدارات (Releases)',
    reportIssue: 'الإبلاغ عن مشكلة',
    cannotOpenLink: 'تعذر فتح الرابط على هذا الجهاز.',
    back: 'رجوع',
  },
  updates: {
    screenTitle: 'تحديث التطبيق',
    whatsNew: 'ما الجديد',
    updateNow: 'تحديث الآن',
    later: 'تجاهل',
    pause: 'إيقاف مؤقت',
    resume: 'استئناف',
    cancel: 'إلغاء',
    installNow: 'تثبيت الآن',
    grantPermission: 'السماح بتثبيت التحديثات',
    retry: 'إعادة المحاولة',
    openReleasePage: 'فتح صفحة الإصدار',
    permissionHint: 'اسمح لـ TeleDrive بتثبيت التحديثات من إعدادات النظام، ثم اضغط تثبيت الآن.',
    noChangelog: 'لا توجد ملاحظات مرفقة لهذا الإصدار.',
    states: {
      idle: 'جاهز للفحص',
      checking: 'جاري البحث عن تحديثات...',
      no_update: 'التطبيق محدّث',
      update_available: 'يتوفر تحديث جديد',
      downloading: 'جاري التنزيل...',
      paused: 'التنزيل متوقف مؤقتاً',
      verifying: 'جاري التحقق من سلامة الملف...',
      ready_to_install: 'جاهز للتثبيت',
      installing: 'جاري التثبيت...',
      completed: 'اكتمل التحديث',
      failed: 'فشل التحديث',
      network_error: 'خطأ في الشبكة',
      incompatible: 'معمارية غير متوافقة',
    },
  },
  backup: {
    mainTitle: 'النسخ الاحتياطي والاستعادة',
    settingsTitle: 'إعدادات النسخ الاحتياطي',
    createTitle: 'إنشاء نسخة احتياطية',
    recoveryKeyTitle: 'مفتاح الاسترداد',
    historyTitle: 'سجل النسخ الاحتياطية',
    detailsTitle: 'تفاصيل النسخة الاحتياطية',
    discoverTitle: 'اكتشاف النسخ الاحتياطية',
    importTitle: 'استيراد نسخة محلية',
    authTitle: 'التحقق من النسخة الاحتياطية',
    previewTitle: 'معاينة الاستعادة',
    modeTitle: 'وضع الاستعادة',
    progressTitle: 'تقدم الاستعادة',
    resultTitle: 'نتائج الاستعادة',
    sectionOverview: 'نظرة عامة على النسخ',
    sectionRestoreOverview: 'نظرة عامة على الاستعادة',
    sectionSecurityOverview: 'الأمان والاسترداد',
    lastBackup: 'آخر نسخة احتياطية ناجحة',
    never: 'لا توجد بعد',
    status: 'حالة النسخة',
    backupSize: 'حجم النسخة',
    destination: 'وجهة الحفظ',
    formatVersion: 'إصدار التنسيق',
    createNow: 'إنشاء نسخة احتياطية الآن',
    backupSettings: 'إعدادات النسخ الاحتياطي',
    backupHistory: 'سجل النسخ الاحتياطية',
    findTelegramBackups: 'البحث في نسخ تيليجرام',
    importLocalBackup: 'استيراد نسخة محلية (.tdbackup)',
    availableBackups: 'النسخ المتاحة',
    restoreAction: 'استعادة نسخة',
    passwordStatus: 'كلمة مرور النسخ',
    recoveryKeyStatus: 'مفتاح الاسترداد',
    configured: 'مهيأ',
    notConfigured: 'غير مهيأ',
    setupRecoveryKey: 'إدارة مفتاح الاسترداد',
    recoveryInstructions:
      'قم بإعداد كلمة مرور قوية وحفظ مفتاح الاسترداد في مكان آمن. فقدان الاثنين معاً يجعل النسخ غير قابلة لفك التشفير نهائياً.',
    autoBackup: 'النسخ الاحتياطي التلقائي',
    autoBackupSubtitle: 'إنشاء نسخ مشفرة تلقائياً حسب الجدول المحدد.',
    backupFrequency: 'تكرار النسخ',
    freqDaily: 'يومياً',
    freqWeekly: 'أسبوعياً',
    freqMonthly: 'شهرياً',
    wifiOnly: 'عبر Wi-Fi فقط',
    wifiOnlySubtitle: 'رفع النسخ الاحتياطية إلى تيليجرام عبر شبكة Wi-Fi فقط.',
    backupDestinationLabel: 'وجهة النسخ الاحتياطي',
    destTelegram: 'تخزين تيليجرام',
    destLocal: 'الجهاز محلياً',
    destBoth: 'تيليجرام + الجهاز',
    backupNotifications: 'إشعارات النسخ الاحتياطي',
    backupNotificationsSubtitle: 'عرض الإشعارات عبر مدير إشعارات النقل الموحد.',
    backgroundLimitationFooter:
      'تعمل النسخ التلقائية عند فتح TeleDrive أو استئنافه بعد انتهاء الفاصل الزمني المحدد. قد تؤجل قيود البطارية في أندرويد التنفيذ في الخلفية.',
    prepTitle: 'تجهيز النسخة الاحتياطية',
    prepBody:
      'سيتم تشفير هيكل المجلدات وفهرس الملفات المشفرة بواسطة AES-256-GCM قبل الرفع أو التصدير.',
    startSetup: 'متابعة إعداد كلمة المرور',
    passwordLabel: 'كلمة مرور النسخ الاحتياطي',
    confirmPasswordLabel: 'تأكيد كلمة المرور',
    passwordPlaceholder: '6 أحرف على الأقل',
    confirmPasswordPlaceholder: 'أعد إدخال كلمة المرور',
    passwordRequirementHint: 'يجب أن تكون كلمة المرور 6 أحرف على الأقل ولا يتم حفظها كنص صريح أبداً.',
    passwordMismatch: 'كلمتا المرور غير متطابقتين.',
    recoveryWarning:
      'احفظ مفتاح الاسترداد هذا في مكان آمن. إذا فقدت كلمة المرور ومفتاح الاسترداد معاً فلن تتمكن من فك تشفير النسخة.',
    copyKey: 'نسخ مفتاح الاسترداد',
    keyCopied: 'تم نسخ مفتاح الاسترداد.',
    confirmSavedKey: 'قمت بحفظ مفتاح الاسترداد في مكان آمن',
    generateKeyPrompt: 'أنشئ مفتاح استرداد فريداً لحماية الوصول إلى النسخة الاحتياطية.',
    recoveryPostSetupNote:
      'مفتاح الاسترداد مهيأ بالفعل. لأسباب أمنية لا يتم حفظ أو عرض المفتاح مرة أخرى بعد الإعداد الأولي.',
    verifyAndFinish: 'إنشاء والتحقق من النسخة',
    creatingBackup: 'جاري إنشاء النسخة المشفرة...',
    verifyingBackup: 'جاري التحقق من السلامة والوجهة...',
    backupSuccessTitle: 'اكتمل النسخ الاحتياطي وتم التحقق',
    backupSuccessBody: 'اجتاز ملف .tdbackup المشفر فحص بصمة SHA-256 وتأكيد الوجهة بنجاح.',
    nextStep: 'التالي',
    done: 'تم',
    viewDetails: 'عرض التفاصيل',
    verifyBackup: 'التحقق من النسخة',
    restoreBackup: 'استعادة النسخة',
    exportBackup: 'تصدير النسخة',
    deleteBackup: 'حذف النسخة',
    confirmDeleteTitle: 'حذف النسخة الاحتياطية؟',
    confirmDeleteBody:
      'سيؤدي هذا إلى إزالة سجل النسخة وحذف ملفها المحلي ورسالتها في تيليجرام.',
    verifiedLabel: 'موثّقة',
    unverifiedLabel: 'غير متحقق منها',
    failedLabel: 'فشل التحقق',
    corruptedLabel: 'تالفة',
    identifier: 'معرّف النسخة',
    creationDate: 'تاريخ الإنشاء',
    encryptionAlgorithm: 'خوارزمية التشفير',
    verificationStatus: 'حالة التحقق',
    noBackupsTitle: 'لا توجد نسخ احتياطية',
    noBackupsBody: 'أنشئ نسخة احتياطية أو استورد ملف .tdbackup محلياً للاستعادة.',
    refreshList: 'تحديث القائمة',
    pickLocalFile: 'اختيار ملف .tdbackup',
    localFileHint: 'اختر ملف .tdbackup مشفراً تم تصديره من TeleDrive.',
    authWithPassword: 'كلمة المرور',
    authWithRecoveryKey: 'مفتاح الاسترداد',
    unlockBackup: 'تحقق وعرض المحتويات',
    enterPasswordOrKey: 'أدخل كلمة مرور النسخة أو مفتاح الاسترداد لفك تشفير الفهرس.',
    previewSummarySection: 'محتويات النسخة الموثّقة',
    filesCount: 'عدد الملفات المفهرسة',
    foldersCount: 'عدد المجلدات',
    totalIndexedSize: 'إجمالي الحجم المفهرس',
    availableRefs: 'مراجع تيليجرام المتاحة',
    missingFiles: 'ملفات مفقودة في تيليجرام',
    duplicateRecords: 'سجلات مكررة',
    continueRestore: 'اختيار وضع الاستعادة',
    modeMerge: 'دمج (Merge)',
    modeMergeBody: 'الاحتفاظ بالمكتبة الحالية وإضافة المجلدات والملفات غير المكررة من النسخة.',
    modeReplace: 'استبدال (Replace)',
    modeReplaceBody:
      'استبدال الفهرس المحلي بهذه النسخة بعد نجاح التحقق. لن يتم حذف الملفات السحابية من تيليجرام.',
    confirmReplaceTitle: 'استبدال فهرس المكتبة المحلي؟',
    confirmReplaceBody:
      'سيستبدل هذا فهرس الملفات والمجلدات المحلي بالنسخة المختارة. لن يتم حذف ملفاتك المشفرة في تيليجرام.',
    startRestore: 'بدء الاستعادة',
    stageDownloading: 'تنزيل النسخة',
    stageAuthenticating: 'مصادقة النسخة',
    stageDecrypting: 'فك تشفير البيانات',
    stageValidating: 'التحقق من البنية',
    stageCheckingRefs: 'فحص مراجع تيليجرام',
    stageRebuilding: 'إعادة بناء المكتبة',
    stageVerifying: 'التحقق من الاستعادة',
    stageCompleted: 'اكتملت',
    stagePartial: 'اكتملت جزئياً',
    stageFailed: 'فشلت',
    restoredFilesCount: 'الملفات المستعادة',
    restoredFoldersCount: 'المجلدات المستعادة',
    missingTelegramFilesCount: 'ملفات مفقودة على تيليجرام',
    unavailableRefsCount: 'مراجع غير متاحة',
    duplicatesSkippedCount: 'سجلات مكررة تم تخطيها',
    failedRecordsCount: 'سجلات فاشلة',
    finalStatus: 'الحالة النهائية',
    missingFilesNotice:
      'الملفات المفقودة من تيليجرام تم تسجيلها بشكل منفصل ولم تُحتسب كملفات مستعادة.',
    returnToLibrary: 'العودة إلى المكتبة',
    exportSuccess: 'تم تصدير ملف .tdbackup المشفر والتحقق منه.',
  },
};

function getDeviceIsArabic(): boolean {
  if (I18nManager.isRTL) return true;
  try {
    const deviceLocale = Intl.DateTimeFormat().resolvedOptions().locale ?? '';
    return deviceLocale.toLowerCase().startsWith('ar');
  } catch {
    return false;
  }
}

export function resolveAppLocale(
  languagePref: TeleDriveSettings['language'] = 'system',
): AppLocale {
  if (languagePref === 'ar') return 'ar';
  if (languagePref === 'en') return 'en';
  return getDeviceIsArabic() ? 'ar' : 'en';
}

export function getAppStrings(
  languagePref: TeleDriveSettings['language'] = 'system',
): AppStrings {
  return resolveAppLocale(languagePref) === 'ar' ? AR : EN;
}

export function useAppI18n(): {
  locale: AppLocale;
  rtl: boolean;
  isArabic: boolean;
  t: AppStrings;
} {
  const state = useOptionalTeleDriveState();
  const lang = state?.settings.language ?? 'system';
  const locale = resolveAppLocale(lang);
  const isArabic = locale === 'ar';
  const rtl = isArabic || I18nManager.isRTL;
  return {
    locale,
    rtl,
    isArabic,
    t: isArabic ? AR : EN,
  };
}
