export const PUBLIC_UNAUTHENTICATED_ROUTES = new Set([
  '/auth',
  '/onboarding',
  '/settings/proxy',
]);

/**
 * Pure mandatory authentication route guard.
 * Returns the redirect target when unauthenticated navigation attempts
 * to reach any protected route (including deep links), or null if allowed.
 */
export function resolveAuthRedirect(params: {
  ready: boolean;
  onboardingCompleted: boolean;
  connected: boolean;
  pathname: string;
}): '/onboarding' | '/auth' | null {
  if (!params.ready) return null;
  if (!params.onboardingCompleted) {
    return params.pathname !== '/onboarding' ? '/onboarding' : null;
  }
  if (!params.connected && !PUBLIC_UNAUTHENTICATED_ROUTES.has(params.pathname)) {
    return '/auth';
  }
  return null;
}
