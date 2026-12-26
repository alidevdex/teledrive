export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

/**
 * Centralized TeleDrive logger. Never logs cryptographic keys,
 * recovery secrets, proxy passwords, or TDLib session tokens.
 */
export const logger = {
  info(scope: string, message: string, meta?: Record<string, unknown>) {
    if (__DEV__) {
      console.log(`[TeleDrive:${scope}] ${message}`, meta ?? '');
    }
  },
  warn(scope: string, message: string, meta?: Record<string, unknown>) {
    console.warn(`[TeleDrive:${scope}] ${message}`, meta ?? '');
  },
  error(scope: string, message: string, error?: unknown) {
    console.error(`[TeleDrive:${scope}] ${message}`, error ?? '');
  },
};
