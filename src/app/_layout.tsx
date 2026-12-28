import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AppStateProvider, useTeleDriveState } from '@/core/AppStateProvider';
import { resolveAuthRedirect } from '@/core/authGuard';
import { ProductTourOverlay } from '@/features/onboarding/ProductTourOverlay';
import { UpdatePromptModal } from '@/features/updates/UpdatePromptModal';
import { TeleDriveCinematicSplash } from '@/ui/components';
import { useTeleDriveTheme } from '@/ui/tokens';
import {
  startUpdateManagerMonitors,
  UpdateManager,
} from '@/updates';

SplashScreen.preventAutoHideAsync();

function ThemedRoot() {
  const { ready, account, onboardingState } = useTeleDriveState();
  const pathname = usePathname();
  const theme = useTeleDriveTheme();
  const [showSplash, setShowSplash] = useState(true);
  const startupCheckedRef = useRef(false);
  const handleSplashFinish = useCallback(() => {
    setShowSplash(false);
  }, []);

  useEffect(() => {
    const redirectTarget = resolveAuthRedirect({
      ready,
      onboardingCompleted: onboardingState.onboardingCompleted,
      connected: account.connected,
      pathname,
    });
    if (redirectTarget) {
      router.replace(redirectTarget);
    }
  }, [ready, onboardingState.onboardingCompleted, account.connected, pathname]);

  useEffect(() => {
    const stopMonitors = startUpdateManagerMonitors();
    UpdateManager.initialize()
      .then(() => {
        if (ready && !startupCheckedRef.current) {
          startupCheckedRef.current = true;
          UpdateManager.checkForUpdates({
            silent: true,
            openDialogIfAvailable: true,
            respectCooldown: true,
          }).catch(() => {});
        }
      })
      .catch(() => {});
    return stopMonitors;
  }, [ready]);

  const navTheme = useMemo(() => {
    const base = theme.isDark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        background: theme.bg,
        card: theme.surface,
        text: theme.textPrimary,
        border: theme.borderSubtle,
        primary: theme.accent,
      },
    };
  }, [theme]);

  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.bg },
        }}
      >
        <Stack.Screen name="index" options={{ animation: 'fade' }} />
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="auth" />
        <Stack.Screen name="files" options={{ animation: 'fade' }} />
        <Stack.Screen name="recent" options={{ animation: 'fade' }} />
        <Stack.Screen name="profile" options={{ animation: 'fade' }} />
        <Stack.Screen name="settings/telegram" />
        <Stack.Screen name="settings/storage-channel" />
        <Stack.Screen name="settings/transfers" />
        <Stack.Screen name="settings/backup/index" />
        <Stack.Screen name="settings/backup/settings" />
        <Stack.Screen name="settings/backup/create" />
        <Stack.Screen name="settings/backup/recovery-key" />
        <Stack.Screen name="settings/backup/history" />
        <Stack.Screen name="settings/backup/details" />
        <Stack.Screen name="settings/backup/restore/discover" />
        <Stack.Screen name="settings/backup/restore/import" />
        <Stack.Screen name="settings/backup/restore/auth" />
        <Stack.Screen name="settings/backup/restore/preview" />
        <Stack.Screen name="settings/backup/restore/mode" />
        <Stack.Screen name="settings/backup/restore/progress" />
        <Stack.Screen name="settings/backup/restore/result" />
        <Stack.Screen name="settings/proxy" />
        <Stack.Screen name="settings/appearance" />
        <Stack.Screen name="settings/about" />
      </Stack>
      {account.connected ? <ProductTourOverlay /> : null}
      <UpdatePromptModal />
      <TeleDriveCinematicSplash
        visible={showSplash}
        appReady={ready}
        onFinish={handleSplashFinish}
      />
    </ThemeProvider>
  );
}

export default function RootLayout() {
  useEffect(() => {
    SplashScreen.hideAsync();
  }, []);

  return (
    <SafeAreaProvider>
      <AppStateProvider>
        <ThemedRoot />
      </AppStateProvider>
    </SafeAreaProvider>
  );
}
