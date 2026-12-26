import { resolveAppLocale } from '@/core/i18n';

export interface OnboardingStrings {
  skip: string;
  next: string;
  previous: string;
  getStarted: string;
  done: string;
  back: string;
  slides: {
    welcome: { title: string; body: string };
    upload: { title: string; body: string };
    organize: { title: string; body: string };
  };
  tour: {
    home: { title: string; body: string };
    fab: { title: string; body: string };
    uploadMenu: { title: string; body: string };
    uploadFiles: { title: string; body: string };
    uploadFolder: { title: string; body: string };
    newFolder: { title: string; body: string };
    files: { title: string; body: string };
    recent: { title: string; body: string };
    profile: { title: string; body: string };
  };
}

const EN: OnboardingStrings = {
  skip: 'Skip',
  next: 'Next',
  previous: 'Previous',
  getStarted: 'Get Started',
  done: 'Done',
  back: 'Back',
  slides: {
    welcome: {
      title: 'TeleDrive',
      body: 'All your files organized in one place.',
    },
    upload: {
      title: 'Upload anytime',
      body: 'Use the floating + button to upload files, upload folders, or create new folders.',
    },
    organize: {
      title: 'Stay organized',
      body: 'Browse folders, search, and sort your library from the Files screen.',
    },
  },
  tour: {
    home: {
      title: 'Home',
      body: 'Quickly search files, filter by type, and see recent activity.',
    },
    fab: {
      title: 'Add button',
      body: 'Tap the + button to open upload and folder options.',
    },
    uploadMenu: {
      title: 'Add menu',
      body: 'All upload and folder actions appear here.',
    },
    uploadFiles: {
      title: 'Upload files',
      body: 'Select one or more files from your device to upload.',
    },
    uploadFolder: {
      title: 'Upload folder',
      body: 'Pick a folder from your device while keeping its structure.',
    },
    newFolder: {
      title: 'New folder',
      body: 'Create a new folder in your current directory.',
    },
    files: {
      title: 'Files',
      body: 'Browse your folder hierarchy, switch List or Grid view, and sort items.',
    },
    recent: {
      title: 'Recent',
      body: 'Reopen files you accessed recently, grouped chronologically.',
    },
    profile: {
      title: 'Profile',
      body: 'Manage your Telegram account, storage, connection, and preferences.',
    },
  },
};

const AR: OnboardingStrings = {
  skip: 'تخطي',
  next: 'التالي',
  previous: 'السابق',
  getStarted: 'ابدأ الآن',
  done: 'إنهاء',
  back: 'رجوع',
  slides: {
    welcome: {
      title: 'كل ملفاتك بمكان واحد',
      body: 'احفظ ملفاتك ونظّمها في مكان واحد.',
    },
    upload: {
      title: 'ارفع في أي وقت',
      body: 'استخدم زر + العائم لرفع الملفات أو المجلدات أو إنشاء مجلد جديد.',
    },
    organize: {
      title: 'تنظيم واضح',
      body: 'تصفح المجلدات وابحث ورتّب ملفاتك بسهولة من شاشة الملفات.',
    },
  },
  tour: {
    home: {
      title: 'الرئيسية',
      body: 'ابحث بسرعة، صفِّ حسب نوع الملف، وتابع نشاطك الأخير.',
    },
    fab: {
      title: 'زر الإضافة',
      body: 'اضغط على زر + لفتح خيارات الرفع وإنشاء المجلدات.',
    },
    uploadMenu: {
      title: 'قائمة الإضافة',
      body: 'تظهر هنا جميع خيارات الرفع وإنشاء المجلدات.',
    },
    uploadFiles: {
      title: 'رفع ملفات',
      body: 'اختر ملفاً أو أكثر من جهازك لرفعه.',
    },
    uploadFolder: {
      title: 'رفع مجلد',
      body: 'اختر مجلداً من جهازك مع الحفاظ على هيكله.',
    },
    newFolder: {
      title: 'مجلد جديد',
      body: 'أنشئ مجلداً جديداً في المجلد الحالي.',
    },
    files: {
      title: 'الملفات',
      body: 'تصفح المجلدات، بدّل بين العرض الشبكي والقائمة، ورتّب العناصر.',
    },
    recent: {
      title: 'الأخيرة',
      body: 'ارجع سريعاً إلى الملفات التي فتحتها مؤخراً مرتبةً زمنياً.',
    },
    profile: {
      title: 'الملف الشخصي',
      body: 'أدر حساب تيليجرام، التخزين، الاتصال، وتفضيلات التطبيق.',
    },
  },
};

export function resolveOnboardingLocale(
  languagePref: 'system' | 'en' | 'ar',
): 'ar' | 'en' {
  return resolveAppLocale(languagePref);
}

export function getOnboardingStrings(
  languagePref: 'system' | 'en' | 'ar' = 'system',
): OnboardingStrings {
  return resolveOnboardingLocale(languagePref) === 'ar' ? AR : EN;
}
