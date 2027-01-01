import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AppStateProvider, useTeleDriveState } from '@/core/AppStateProvider';
import { resolveAuthRedirect } from '@/core/authGuard';
import { isWebPreviewMode } from '@/core/webPreviewData';
import { ProductTourOverlay } from '@/features/onboarding/ProductTourOverlay';
import { UpdatePromptModal } from '@/features/updates/UpdatePromptModal';
import {
  AppShellChrome,
  LiquidGlassBackdrop,
  MAIN_DESTINATION_KEYS,
  ShellChromeProvider,
  TeleDriveCinematicSplash,
} from '@/ui/components';
import { useReducedMotion } from '@/ui/hooks/useReducedMotion';
import { useTeleDriveTheme } from '@/ui/tokens';
import {
  startUpdateManagerMonitors,
  UpdateManager,
} from '@/updates';

SplashScreen.preventAutoHideAsync().catch(() => {});

/**
 * خط ثمانية (Thmanyah Sans) is the intended app typeface; token styles
 * in src/ui/tokens/typography.ts name its weights. The font binaries
 * (assets/fonts/*.otf) are not in this branch yet — they must be
 * uploaded through the GitHub web UI, then loaded here with expo-font
 * useFonts. Until then the named families fall back to the system
 * font, and these defaults keep every Text/TextInput consistent.
 */
const defaultTextStyle = { fontFamily: 'ThmanyahSans-Regular' };
(Text as unknown as { defaultProps?: object }).defaultProps = { style: defaultTextStyle };
(TextInput as unknown as { defaultProps?: object }).defaultProps = { style: defaultTextStyle };

/**
 * Root error boundary: a startup render error must show an honest,
 * recoverable screen instead of crashing the app on open.
 */
export function ErrorBoundary({
  error,
  retry,
}: {
  error: Error;
  retry: () => Promise<void>;
}) {
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: '#111110',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        gap: 16,
      }}
    >
      <Text style={{ color: '#F2E8D5', fontSize: 20, fontWeight: '700', textAlign: 'center' }}>
        TeleDrive could not start
      </Text>
      <Text style={{ color: '#D8C7A9', fontSize: 14, textAlign: 'center' }}>
        {error?.message ?? 'Unexpected startup error.'}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          void retry().catch(() => {});
        }}
        style={{
          backgroundColor: '#F2E8D5',
          borderRadius: 999,
          paddingHorizontal: 28,
          paddingVertical: 12,
        }}
      >
        <Text style={{ color: '#111110', fontSize: 15, fontWeight: '600' }}>Retry</Text>
      </Pressable>
    </View>
  );
}

function ThemedRoot() {
  const { ready, account, onboardingState } = useTeleDriveState();
  const pathname = usePathname();
  const theme = useTeleDriveTheme();
  const previewMode = isWebPreviewMode();
  const reducedMotion = useReducedMotion();
  const mainDestination = MAIN_DESTINATION_KEYS[pathname];
  const [showSplash, setShowSplash] = useState(!previewMode);
  const startupCheckedRef = useRef(false);
  const handleSplashFinish = useCallback(() => {
    setShowSplash(false);
  }, []);

  useEffect(() => {
    if (previewMode) return;
    const redirectTarget = resolveAuthRedirect({
      ready,
      onboardingCompleted: onboardingState.onboardingCompleted,
      connected: account.connected,
      pathname,
    });
    if (redirectTarget) {
      router.replace(redirectTarget);
    }
  }, [previewMode, ready, onboardingState.onboardingCompleted, account.connected, pathname]);

  useEffect(() => {
    if (previewMode) return;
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
  }, [previewMode, ready]);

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
      {previewMode ? (
        <View
          accessibilityRole="text"
          style={{
            backgroundColor: '#2B261C',
            borderBottomWidth: 1,
            borderBottomColor: 'rgba(242, 232, 213, 0.16)',
            paddingVertical: 5,
            paddingHorizontal: 12,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text
            style={{
              color: '#F2E8D5',
              fontSize: 11.5,
              fontWeight: '600',
              letterSpacing: 0.2,
            }}
          >
            Preview Mode — Mock Data Only (No Telegram Login Required)
          </Text>
        </View>
      ) : null}
      {/*
        Persistent shell: one glass backdrop wraps the navigator and the
        bottom navigation / upload action are mounted once here, outside
        the screens. Main destinations switch with no full-screen fade
        (the previous full-screen fade + per-screen nav/backdrop remount
        was the visible flash); pushed screens keep the short beta fade,
        and reduced motion disables every transition.
      */}
      <LiquidGlassBackdrop style={{ flex: 1 }}>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.bg },
          animation: reducedMotion ? 'none' : 'fade',
          animationDuration: 120,
        }}
      >
        <Stack.Screen name="index" options={{ animation: 'none' }} />
        <Stack.Screen
          name="onboarding"
          options={{ animation: reducedMotion ? 'none' : 'fade' }}
        />
        <Stack.Screen
          name="auth"
          options={{ animation: reducedMotion ? 'none' : 'fade' }}
        />
        <Stack.Screen name="files" options={{ animation: 'none' }} />
        <Stack.Screen name="recent" options={{ animation: 'none' }} />
        <Stack.Screen name="profile" options={{ animation: 'none' }} />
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
      <AppShellChrome activeKey={mainDestination ?? 'home'} visible={Boolean(mainDestination)} />
      </LiquidGlassBackdrop>
      {!previewMode && account.connected ? <ProductTourOverlay /> : null}
      {!previewMode ? <UpdatePromptModal /> : null}
      {!previewMode ? (
        <TeleDriveCinematicSplash
          visible={showSplash}
          appReady={ready}
          onFinish={handleSplashFinish}
        />
      ) : null}
    </ThemeProvider>
  );
}

export default function RootLayout() {
  // TODO(fonts): once assets/fonts/*.otf land in this branch, load them
  // with useFonts from expo-font and hold the splash until they resolve.
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  return (
    <SafeAreaProvider>
      <AppStateProvider>
        <ShellChromeProvider>
          <ThemedRoot />
        </ShellChromeProvider>
      </AppStateProvider>
    </SafeAreaProvider>
  );
}
