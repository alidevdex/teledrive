import { getAppStrings } from '@/core/i18n';
import { DEFAULT_ONBOARDING_STATE, OnboardingRepository } from '@/data/OnboardingRepository';
import { getOnboardingStrings, resolveOnboardingLocale } from '@/features/onboarding/strings';

const mockSettings = new Map<string, string>();

jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: jest.fn(async () => ({
    execAsync: jest.fn(async () => {}),
    getFirstAsync: jest.fn(async (_sql: string, params: any[]) => {
      const val = mockSettings.get(params[0]);
      return val ? { value: val } : null;
    }),
    runAsync: jest.fn(async (_sql: string, params: any[]) => {
      mockSettings.set(params[0], params[1]);
    }),
  })),
}));

describe('TeleDrive Onboarding & Product Tour Persistence', () => {
  beforeEach(() => {
    mockSettings.clear();
  });

  test('returns default first-launch state on initial app launch', async () => {
    const state = await OnboardingRepository.load();
    expect(state).toEqual(DEFAULT_ONBOARDING_STATE);
    expect(state.onboardingCompleted).toBe(false);
    expect(state.tourCompleted).toBe(false);
    expect(state.tourSkipped).toBe(false);
  });

  test('persists onboarding completion and tour completion across restarts', async () => {
    await OnboardingRepository.save({
      onboardingCompleted: true,
      tourCompleted: false,
      tourSkipped: false,
    });
    const afterOnboarding = await OnboardingRepository.load();
    expect(afterOnboarding.onboardingCompleted).toBe(true);
    expect(afterOnboarding.tourCompleted).toBe(false);

    await OnboardingRepository.save({
      onboardingCompleted: true,
      tourCompleted: true,
      tourSkipped: false,
    });
    const afterTour = await OnboardingRepository.load();
    expect(afterTour.tourCompleted).toBe(true);
  });

  test('persists skipped tour state so it does not auto-launch again', async () => {
    await OnboardingRepository.save({
      onboardingCompleted: true,
      tourCompleted: false,
      tourSkipped: true,
    });
    const state = await OnboardingRepository.load();
    expect(state.onboardingCompleted).toBe(true);
    expect(state.tourSkipped).toBe(true);
  });

  test('provides complete Arabic and English onboarding and tour localizations', () => {
    expect(resolveOnboardingLocale('ar')).toBe('ar');
    expect(resolveOnboardingLocale('en')).toBe('en');

    const en = getOnboardingStrings('en');
    const ar = getOnboardingStrings('ar');

    expect(en.slides.welcome.title).toBe('TeleDrive');
    expect(en.getStarted).toBe('Get Started');
    expect(ar.getStarted).toBe('ابدأ الآن');
    expect(ar.skip).toBe('تخطي');
    expect(ar.tour.fab.title).toBe('زر الإضافة');
    expect(en.tour.uploadMenu.title).toBe('Add menu');
    expect(en.tour.uploadFiles.title).toBe('Upload files');
    expect(en.tour.uploadFolder.title).toBe('Upload folder');
    expect(en.tour.newFolder.title).toBe('New folder');
    expect(ar.tour.uploadFiles.title).toBe('رفع ملفات');
    expect(ar.tour.uploadFolder.title).toBe('رفع مجلد');
    expect(ar.tour.newFolder.title).toBe('مجلد جديد');

    const appEn = getAppStrings('en');
    const appAr = getAppStrings('ar');
    expect(appEn.nav.home).toBe('Home');
    expect(appAr.nav.home).toBe('الرئيسية');
    expect(appAr.settings.themeLight).toBe('فاتح');
  });
});
