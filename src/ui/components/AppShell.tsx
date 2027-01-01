import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { StyleSheet, View } from 'react-native';

import type { FloatingNavItem } from './FloatingNavBar';
import { TeleDriveBottomNav } from './TeleDriveBottomNav';
import { TeleDriveUploadAction } from './TeleDriveUploadAction';

/**
 * Persistent app shell chrome.
 *
 * The bottom navigation and the upload action are mounted exactly once by
 * the root layout and survive main-destination switches, so they never
 * remount, re-sample their glass backdrop, or flash during a transition.
 * Individual screens only publish small overrides (current folder for
 * uploads, hiding chrome while a selection bar replaces it); they must
 * not render their own copies of the navigation or upload action.
 */
export interface ShellChromeOverrides {
  /** Folder uploads should land in (Files screen); null = root. */
  uploadFolderId: string | null;
  /** Hide both the navigation and the upload action (selection mode). */
  chromeHidden: boolean;
}

const DEFAULT_OVERRIDES: ShellChromeOverrides = {
  uploadFolderId: null,
  chromeHidden: false,
};

interface ShellChromeContextValue {
  overrides: ShellChromeOverrides;
  setOverrides: (next: ShellChromeOverrides) => void;
}

const ShellChromeContext = createContext<ShellChromeContextValue>({
  overrides: DEFAULT_OVERRIDES,
  setOverrides: () => {},
});

export function ShellChromeProvider({ children }: { children: React.ReactNode }) {
  const [overrides, setOverridesState] =
    useState<ShellChromeOverrides>(DEFAULT_OVERRIDES);

  const setOverrides = useCallback((next: ShellChromeOverrides) => {
    setOverridesState((prev) =>
      prev.uploadFolderId === next.uploadFolderId &&
      prev.chromeHidden === next.chromeHidden
        ? prev
        : next,
    );
  }, []);

  const value = useMemo(
    () => ({ overrides, setOverrides }),
    [overrides, setOverrides],
  );

  return (
    <ShellChromeContext.Provider value={value}>{children}</ShellChromeContext.Provider>
  );
}

/**
 * Publish shell overrides for as long as the calling screen is mounted.
 * Overrides reset to defaults on unmount so a stale folder/selection
 * state can never leak into another destination.
 */
export function useShellChromeOverrides(next: ShellChromeOverrides) {
  const { setOverrides } = useContext(ShellChromeContext);
  const { uploadFolderId, chromeHidden } = next;

  useEffect(() => {
    setOverrides({ uploadFolderId, chromeHidden });
    return () => setOverrides(DEFAULT_OVERRIDES);
  }, [setOverrides, uploadFolderId, chromeHidden]);
}

export const MAIN_DESTINATION_KEYS: Record<string, FloatingNavItem['key']> = {
  '/': 'home',
  '/files': 'files',
  '/recent': 'recent',
  '/profile': 'profile',
};

/**
 * The single, persistent bottom navigation + upload action instance.
 * Rendered by the root layout only; `activeKey` follows the pathname.
 */
export const AppShellChrome = React.memo(function AppShellChrome({
  activeKey,
  visible,
}: {
  activeKey: FloatingNavItem['key'];
  /** False on pushed/auth routes: chrome stays mounted, just hidden,
   *  so returning to a main destination never remounts it. */
  visible: boolean;
}) {
  const { overrides } = useContext(ShellChromeContext);
  const shown = visible && !overrides.chromeHidden;
  return (
    <View
      pointerEvents={shown ? 'box-none' : 'none'}
      style={[StyleSheet.absoluteFill, !shown && styles.hidden]}
    >
      <TeleDriveUploadAction currentFolderId={overrides.uploadFolderId} />
      <TeleDriveBottomNav activeKey={activeKey} />
    </View>
  );
});

const styles = StyleSheet.create({
  hidden: {
    display: 'none',
  },
});
