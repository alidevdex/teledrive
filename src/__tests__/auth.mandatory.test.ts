import {
  PUBLIC_UNAUTHENTICATED_ROUTES,
  resolveAuthRedirect,
} from '@/core/authGuard';

describe('Mandatory Authentication Route Guard', () => {
  test('does not redirect before app state is ready', () => {
    expect(
      resolveAuthRedirect({
        ready: false,
        onboardingCompleted: false,
        connected: false,
        pathname: '/',
      }),
    ).toBeNull();
  });

  test('fresh install redirects to /onboarding until onboarding is completed', () => {
    expect(
      resolveAuthRedirect({
        ready: true,
        onboardingCompleted: false,
        connected: false,
        pathname: '/',
      }),
    ).toBe('/onboarding');

    expect(
      resolveAuthRedirect({
        ready: true,
        onboardingCompleted: false,
        connected: false,
        pathname: '/onboarding',
      }),
    ).toBeNull();
  });

  test('blocks all protected screens and deep links when unauthenticated', () => {
    const protectedRoutes = [
      '/',
      '/files',
      '/recent',
      '/profile',
      '/settings/telegram',
      '/settings/storage-channel',
      '/settings/transfers',
      '/settings/backup',
      '/settings/backup/create',
      '/settings/appearance',
      '/settings/about',
    ];

    for (const pathname of protectedRoutes) {
      expect(
        resolveAuthRedirect({
          ready: true,
          onboardingCompleted: true,
          connected: false,
          pathname,
        }),
      ).toBe('/auth');
    }
  });

  test('allows /auth, /onboarding, and /settings/proxy before sign-in', () => {
    for (const pathname of Array.from(PUBLIC_UNAUTHENTICATED_ROUTES)) {
      expect(
        resolveAuthRedirect({
          ready: true,
          onboardingCompleted: true,
          connected: false,
          pathname,
        }),
      ).toBeNull();
    }
  });

  test('allows all protected screens once authenticated', () => {
    for (const pathname of ['/', '/files', '/recent', '/profile', '/settings/transfers']) {
      expect(
        resolveAuthRedirect({
          ready: true,
          onboardingCompleted: true,
          connected: true,
          pathname,
        }),
      ).toBeNull();
    }
  });
});
