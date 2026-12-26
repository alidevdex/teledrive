import { router } from 'expo-router';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Globe,
  KeyRound,
  Phone,
  Search,
  Send,
  Shield,
  ShieldCheck,
} from 'lucide-react-native';
import React, { useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTeleDriveState } from '@/core/AppStateProvider';
import { useAppI18n } from '@/core/i18n';
import { SettingsRepository } from '@/data/SettingsRepository';
import {
  CountryOption,
  findCountryByDialDigits,
  formatE164Phone,
  TELEGRAM_COUNTRIES,
} from '@/features/auth/countries';
import { SettingsBanner } from '@/features/profile/components/SettingsPrimitives';
import { StorageChannelManager } from '@/telegram/StorageChannelManager';
import { TelegramClient } from '@/telegram/TelegramClient';
import { GlassModalSheet, LiquidGlassSurface } from '@/ui/components';
import {
  TeleDriveIcons,
  TeleDriveRadii,
  TeleDriveSpacing,
  TeleDriveTypography,
  useTeleDriveTheme,
} from '@/ui/tokens';

type AuthStage = 'phone' | 'code' | 'password';

function formatUserAuthError(error: unknown, isArabic: boolean): string {
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : '';
  const lower = raw.toLowerCase();
  if (
    lower.includes('libtdjson') ||
    lower.includes('not packaged in this android build') ||
    lower.includes('bindings') ||
    lower.includes('tdlib_unavailable') ||
    lower.includes('native android module')
  ) {
    return isArabic
      ? 'خدمة تسجيل الدخول إلى تيليجرام غير مفعّلة في هذا الإصدار بعد.'
      : 'Telegram sign-in is not available in this build yet.';
  }
  if (lower.includes('phone_number_invalid')) {
    return isArabic
      ? 'رقم الهاتف غير صالح. تأكد من رمز الدولة والرقم.'
      : 'Invalid phone number. Check your country code and number.';
  }
  if (lower.includes('phone_code_invalid')) {
    return isArabic
      ? 'رمز التحقق غير صحيح.'
      : 'Invalid verification code.';
  }
  if (lower.includes('phone_code_expired')) {
    return isArabic
      ? 'انتهت صلاحية رمز التحقق. أعد طلب الرمز.'
      : 'Verification code expired. Request a new code.';
  }
  if (lower.includes('password_hash_invalid')) {
    return isArabic
      ? 'كلمة مرور التحقق بخطوتين غير صحيحة.'
      : 'Incorrect two-step verification password.';
  }
  if (lower.includes('flood_wait')) {
    return isArabic
      ? 'تم إرسال طلبات كثيرة. انتظر قليلاً ثم أعد المحاولة.'
      : 'Too many attempts. Please wait a moment and try again.';
  }
  return (
    raw ||
    (isArabic
      ? 'تعذر بدء تسجيل الدخول عبر تيليجرام.'
      : 'Unable to start Telegram sign-in.')
  );
}

/**
 * Telegram-style Authentication screen:
 * 1. Searchable Country Picker + Split (+Code | Local Number) phone input
 * 2. Verification Code entry
 * 3. Two-Step Verification Password (when required)
 * 4. Automatic Private Storage Channel provisioning on sign-in
 */
export default function TelegramAuthScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTeleDriveTheme();
  const { refreshAll, dismissAuthPrompt, settings } = useTeleDriveState();
  const { isArabic, rtl, t } = useAppI18n();

  const [stage, setStage] = useState<AuthStage>('phone');
  const [selectedCountry, setSelectedCountry] = useState<CountryOption>(
    TELEGRAM_COUNTRIES[0],
  );
  const [dialDigits, setDialDigits] = useState(
    TELEGRAM_COUNTRIES[0].dialCode.replace('+', ''),
  );
  const [localNumber, setLocalNumber] = useState('');
  const [submittedPhone, setSubmittedPhone] = useState('');
  const [countryPickerOpen, setCountryPickerOpen] = useState(false);
  const [countryQuery, setCountryQuery] = useState('');

  const [authCode, setAuthCode] = useState('');
  const [password, setPassword] = useState('');
  const [hasCredentials, setHasCredentials] = useState(false);
  const [showApiInputs, setShowApiInputs] = useState(false);
  const [apiIdInput, setApiIdInput] = useState('');
  const [apiHashInput, setApiHashInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    message: string;
    tone: 'info' | 'error' | 'success';
  } | null>(null);

  useEffect(() => {
    SettingsRepository.loadTelegramApiCredentials()
      .then((creds) => {
        if (creds) {
          setHasCredentials(true);
          setApiIdInput(String(creds.apiId));
        } else {
          setShowApiInputs(true);
        }
      })
      .catch(() => setShowApiInputs(true));
  }, []);

  const filteredCountries = useMemo(() => {
    const q = countryQuery.trim().toLowerCase();
    if (!q) return TELEGRAM_COUNTRIES;
    return TELEGRAM_COUNTRIES.filter(
      (c) =>
        c.nameEn.toLowerCase().includes(q) ||
        c.nameAr.includes(q) ||
        c.dialCode.includes(q) ||
        c.iso.toLowerCase().includes(q),
    );
  }, [countryQuery]);

  const handleDialCodeChange = (text: string) => {
    const clean = text.replace(/\D/g, '').slice(0, 4);
    setDialDigits(clean);
    const matched = findCountryByDialDigits(clean);
    if (matched) {
      setSelectedCountry(matched);
    }
  };

  const handleSelectCountry = (country: CountryOption) => {
    setSelectedCountry(country);
    setDialDigits(country.dialCode.replace('+', ''));
    setCountryPickerOpen(false);
    setCountryQuery('');
  };

  const ensureCredentialsAndInit = async () => {
    let creds = await SettingsRepository.loadTelegramApiCredentials();
    if (!creds || (apiIdInput.trim() && apiHashInput.trim())) {
      const parsedId = Number(apiIdInput.trim());
      if (!Number.isInteger(parsedId) || parsedId <= 0) {
        throw new Error(
          isArabic
            ? 'أدخل رقم Telegram API ID صحيح.'
            : 'Enter a valid numeric Telegram API ID.',
        );
      }
      if (apiHashInput.trim().length < 16) {
        throw new Error(
          isArabic
            ? 'أدخل Telegram API Hash صحيح.'
            : 'Enter a valid Telegram API Hash.',
        );
      }
      await SettingsRepository.saveTelegramApiCredentials(
        parsedId,
        apiHashInput.trim(),
      );
      creds = { apiId: parsedId, apiHash: apiHashInput.trim() };
      setHasCredentials(true);
      setApiHashInput('');
    }
    await TelegramClient.initializeSession(creds.apiId, creds.apiHash);
  };

  const completeSignIn = async () => {
    await StorageChannelManager.ensureReadyChannel();
    await refreshAll();
    dismissAuthPrompt();
    router.replace('/');
  };

  const handleSendPhone = async () => {
    if (busy) return;
    const localDigits = localNumber.replace(/\D/g, '');
    if (!dialDigits || localDigits.length < 5) {
      setFeedback({
        message: isArabic
          ? 'اختر الدولة وأدخل رقم الهاتف بشكل صحيح.'
          : 'Select a country and enter a valid phone number.',
        tone: 'error',
      });
      return;
    }

    const fullPhone = formatE164Phone(dialDigits, localDigits);
    setBusy(true);
    setFeedback(null);
    try {
      await ensureCredentialsAndInit();
      await TelegramClient.sendPhoneNumber(fullPhone);
      setSubmittedPhone(fullPhone);
      setStage('code');
      setFeedback({
        message: isArabic
          ? `تم إرسال رمز التحقق إلى ${fullPhone}`
          : `Verification code sent to ${fullPhone}`,
        tone: 'info',
      });
    } catch (error: any) {
      setFeedback({
        message: formatUserAuthError(error, isArabic),
        tone: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitCode = async () => {
    if (busy) return;
    const cleaned = authCode.replace(/\D/g, '');
    if (cleaned.length < 4) {
      setFeedback({
        message: isArabic ? 'أدخل رمز التحقق.' : 'Enter the verification code.',
        tone: 'error',
      });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await TelegramClient.submitAuthCode(cleaned);
      const next = await TelegramClient.getAccountState();
      if (next.connected) {
        await completeSignIn();
      } else {
        setStage('password');
        setFeedback({
          message: isArabic
            ? 'أدخل كلمة مرور التحقق بخطوتين لإكمال التسجيل.'
            : 'Enter your two-step verification password to finish.',
          tone: 'info',
        });
      }
    } catch (error: any) {
      const msg = String(error?.message ?? '');
      if (msg.toLowerCase().includes('password')) {
        setStage('password');
        setFeedback({
          message: isArabic
            ? 'الحساب محمي بكلمة مرور التحقق بخطوتين.'
            : 'Two-step verification password required.',
          tone: 'info',
        });
      } else {
        setFeedback({
          message: formatUserAuthError(error, isArabic),
          tone: 'error',
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitPassword = async () => {
    if (busy) return;
    if (!password) {
      setFeedback({
        message: isArabic ? 'أدخل كلمة المرور.' : 'Enter your password.',
        tone: 'error',
      });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await TelegramClient.submitPassword(password);
      await completeSignIn();
    } catch (error: any) {
      setFeedback({
        message: formatUserAuthError(error, isArabic),
        tone: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleContinueOffline = () => {
    dismissAuthPrompt();
    router.replace('/');
  };

  const countryDisplayName = isArabic
    ? selectedCountry.nameAr
    : selectedCountry.nameEn;
  const matchedByCode = findCountryByDialDigits(dialDigits);
  const ChevronDir = rtl ? ChevronLeft : ChevronRight;

  return (
    <KeyboardAvoidingView
      style={[styles.screenRoot, { backgroundColor: theme.bg }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View
        style={[
          styles.topBar,
          {
            paddingTop: insets.top + TeleDriveSpacing.sm,
            paddingHorizontal: TeleDriveSpacing.lg,
            justifyContent: rtl ? 'flex-start' : 'flex-end',
          },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.settings.proxyTitle}
          hitSlop={8}
          onPress={() => router.push('/settings/proxy')}
          style={({ pressed }) => [
            styles.proxyShieldBtn,
            {
              backgroundColor: settings.proxyEnabled
                ? theme.accentTint
                : theme.surface,
              borderColor: settings.proxyEnabled
                ? theme.borderAccent
                : theme.borderSubtle,
            },
            pressed && styles.pressed,
          ]}
        >
          {settings.proxyEnabled ? (
            <ShieldCheck
              size={20}
              color={theme.accent}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
          ) : (
            <Shield
              size={20}
              color={theme.textSecondary}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
          )}
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={[
          styles.root,
          {
            backgroundColor: theme.bg,
            paddingTop: TeleDriveSpacing.md,
            paddingBottom: Math.max(insets.bottom, TeleDriveSpacing.lg),
          },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.heroBlock}>
          <View
            style={[
              styles.iconCircle,
              { backgroundColor: theme.accentTint, borderColor: theme.borderAccent },
            ]}
          >
            <Send
              size={26}
              color={theme.accent}
              strokeWidth={TeleDriveIcons.strokeWidth}
            />
          </View>
          <Text style={[styles.title, { color: theme.textPrimary }]}>
            {stage === 'phone'
              ? isArabic
                ? 'رقم هاتفك'
                : 'Your phone number'
              : stage === 'code'
                ? submittedPhone || (isArabic ? 'أدخل الرمز' : 'Enter code')
                : isArabic
                  ? 'التحقق بخطوتين'
                  : 'Two-Step Verification'}
          </Text>
          <Text style={[styles.subtitle, { color: theme.textMuted }]}>
            {stage === 'phone'
              ? isArabic
                ? 'تأكد من رمز الدولة وأدخل رقم هاتفك في تيليجرام.'
                : 'Please confirm your country code and enter your phone number.'
              : stage === 'code'
                ? isArabic
                  ? 'أرسلنا رمز التحقق إلى تطبيق تيليجرام على جهازك.'
                  : 'We sent a code to your Telegram app.'
                : isArabic
                  ? 'حسابك محمي بكلمة مرور إضافية.'
                  : 'Your account is protected with an additional password.'}
          </Text>
        </View>

        {feedback ? (
          <SettingsBanner message={feedback.message} tone={feedback.tone} />
        ) : null}

        <LiquidGlassSurface
          variant="regular"
          radius={TeleDriveRadii.lg}
          style={[styles.card, { backgroundColor: theme.surface }]}
        >
          {stage === 'phone' ? (
            <View style={styles.formStack}>
              {/* Country Picker Trigger (Telegram Style) */}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={isArabic ? 'اختر الدولة' : 'Country'}
                onPress={() => setCountryPickerOpen(true)}
                style={({ pressed }) => [
                  styles.countrySelector,
                  {
                    flexDirection: rtl ? 'row-reverse' : 'row',
                    backgroundColor: theme.surfaceElevated,
                    borderColor: theme.borderSubtle,
                  },
                  pressed && styles.pressed,
                ]}
              >
                <Globe
                  size={18}
                  color={theme.accent}
                  strokeWidth={TeleDriveIcons.strokeWidth}
                />
                <View style={styles.countryTextWrap}>
                  <Text style={[styles.countryFieldCaption, { color: theme.textMuted, textAlign: rtl ? 'right' : 'left' }]}>
                    {isArabic ? 'الدولة' : 'Country'}
                  </Text>
                  <Text numberOfLines={1} style={[styles.countryValue, { color: theme.textPrimary, textAlign: rtl ? 'right' : 'left' }]}>
                    {matchedByCode
                      ? isArabic
                        ? matchedByCode.nameAr
                        : matchedByCode.nameEn
                      : countryDisplayName}
                  </Text>
                </View>
                <ChevronDown
                  size={18}
                  color={theme.textMuted}
                  strokeWidth={TeleDriveIcons.strokeWidth}
                />
              </Pressable>

              {/* Split Telegram Phone Input (+Code | Local Number) — always LTR numeric */}
              <View
                style={[
                  styles.phoneSplitRow,
                  {
                    backgroundColor: theme.surfaceElevated,
                    borderColor: theme.borderStrong,
                  },
                ]}
              >
                <View style={styles.codeBox}>
                  <Text style={[styles.plusPrefix, { color: theme.accentSecondary }]}>+</Text>
                  <TextInput
                    value={dialDigits}
                    onChangeText={handleDialCodeChange}
                    keyboardType="number-pad"
                    maxLength={4}
                    placeholder="964"
                    placeholderTextColor={theme.textMuted}
                    style={[styles.codeInput, { color: theme.textPrimary }]}
                  />
                </View>

                <View style={[styles.phoneDivider, { backgroundColor: theme.borderSubtle }]} />

                <TextInput
                  value={localNumber}
                  onChangeText={setLocalNumber}
                  keyboardType="phone-pad"
                  placeholder={selectedCountry.placeholder}
                  placeholderTextColor={theme.textMuted}
                  style={[styles.localNumberInput, { color: theme.textPrimary }]}
                />
              </View>

              {showApiInputs ? (
                <>
                  <View style={styles.inputGroup}>
                    <Text style={[styles.label, { color: theme.accentSecondary, textAlign: rtl ? 'right' : 'left' }]}>
                      Telegram API ID
                    </Text>
                    <TextInput
                      value={apiIdInput}
                      onChangeText={setApiIdInput}
                      placeholder="1234567"
                      placeholderTextColor={theme.textMuted}
                      keyboardType="number-pad"
                      style={[
                        styles.input,
                        {
                          backgroundColor: theme.surfaceElevated,
                          borderColor: theme.borderSubtle,
                          color: theme.textPrimary,
                        },
                      ]}
                    />
                  </View>
                  <View style={styles.inputGroup}>
                    <Text style={[styles.label, { color: theme.accentSecondary, textAlign: rtl ? 'right' : 'left' }]}>
                      {hasCredentials
                        ? isArabic
                          ? 'Telegram API Hash (محفوظ)'
                          : 'Telegram API Hash (configured)'
                        : 'Telegram API Hash'}
                    </Text>
                    <TextInput
                      value={apiHashInput}
                      onChangeText={setApiHashInput}
                      placeholder={
                        hasCredentials
                          ? isArabic
                            ? 'اتركه فارغاً للإبقاء على الحالي'
                            : 'Leave empty to keep existing'
                          : 'API Hash'
                      }
                      placeholderTextColor={theme.textMuted}
                      secureTextEntry
                      autoCapitalize="none"
                      autoCorrect={false}
                      style={[
                        styles.input,
                        {
                          backgroundColor: theme.surfaceElevated,
                          borderColor: theme.borderSubtle,
                          color: theme.textPrimary,
                        },
                      ]}
                    />
                  </View>
                </>
              ) : null}

              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={handleSendPhone}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  {
                    flexDirection: rtl ? 'row-reverse' : 'row',
                    backgroundColor: theme.accent,
                  },
                  pressed && styles.pressed,
                  busy && styles.disabled,
                ]}
              >
                <Phone
                  size={17}
                  color={theme.onAccent}
                  strokeWidth={TeleDriveIcons.strokeWidth}
                />
                <Text style={[styles.primaryText, { color: theme.onAccent }]}>
                  {busy
                    ? isArabic
                      ? 'جاري المتابعة...'
                      : 'Continuing...'
                    : isArabic
                      ? 'التالي'
                      : 'Continue'}
                </Text>
                <ChevronDir
                  size={17}
                  color={theme.onAccent}
                  strokeWidth={TeleDriveIcons.strokeWidth}
                />
              </Pressable>

            </View>
          ) : null}

          {stage === 'code' ? (
            <View style={styles.formStack}>
              <View style={styles.inputGroup}>
                <Text style={[styles.label, { color: theme.accentSecondary, textAlign: rtl ? 'right' : 'left' }]}>
                  {isArabic ? 'رمز التحقق' : 'Verification code'}
                </Text>
                <TextInput
                  value={authCode}
                  onChangeText={setAuthCode}
                  placeholder="• • • • •"
                  placeholderTextColor={theme.textMuted}
                  keyboardType="number-pad"
                  maxLength={6}
                  style={[
                    styles.input,
                    styles.codeEntryInput,
                    {
                      backgroundColor: theme.surfaceElevated,
                      borderColor: theme.borderSubtle,
                      color: theme.textPrimary,
                    },
                  ]}
                />
              </View>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={handleSubmitCode}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  {
                    flexDirection: rtl ? 'row-reverse' : 'row',
                    backgroundColor: theme.accent,
                  },
                  pressed && styles.pressed,
                  busy && styles.disabled,
                ]}
              >
                <KeyRound
                  size={17}
                  color={theme.onAccent}
                  strokeWidth={TeleDriveIcons.strokeWidth}
                />
                <Text style={[styles.primaryText, { color: theme.onAccent }]}>
                  {busy
                    ? isArabic
                      ? 'جاري التحقق...'
                      : 'Verifying...'
                    : isArabic
                      ? 'تأكيد الرمز'
                      : 'Verify code'}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setStage('phone');
                  setFeedback(null);
                }}
                style={styles.metaBtn}
              >
                <Text style={[styles.metaText, { color: theme.textMuted }]}>
                  {isArabic ? 'تعديل رقم الهاتف' : 'Edit phone number'}
                </Text>
              </Pressable>
            </View>
          ) : null}

          {stage === 'password' ? (
            <View style={styles.formStack}>
              <View style={styles.inputGroup}>
                <Text style={[styles.label, { color: theme.accentSecondary, textAlign: rtl ? 'right' : 'left' }]}>
                  {isArabic ? 'كلمة مرور التحقق بخطوتين' : 'Two-step verification password'}
                </Text>
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder={isArabic ? 'كلمة المرور' : 'Password'}
                  placeholderTextColor={theme.textMuted}
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={[
                    styles.input,
                    {
                      backgroundColor: theme.surfaceElevated,
                      borderColor: theme.borderSubtle,
                      color: theme.textPrimary,
                    },
                  ]}
                />
              </View>
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={handleSubmitPassword}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  {
                    flexDirection: rtl ? 'row-reverse' : 'row',
                    backgroundColor: theme.accent,
                  },
                  pressed && styles.pressed,
                  busy && styles.disabled,
                ]}
              >
                <ShieldCheck
                  size={17}
                  color={theme.onAccent}
                  strokeWidth={TeleDriveIcons.strokeWidth}
                />
                <Text style={[styles.primaryText, { color: theme.onAccent }]}>
                  {busy
                    ? isArabic
                      ? 'جاري التسجيل...'
                      : 'Signing in...'
                    : isArabic
                      ? 'إكمال الدخول'
                      : 'Complete sign-in'}
                </Text>
              </Pressable>
            </View>
          ) : null}
        </LiquidGlassSurface>

        <Pressable
          accessibilityRole="button"
          onPress={handleContinueOffline}
          style={({ pressed }) => [styles.skipBtn, pressed && styles.pressed]}
        >
          <Text style={[styles.skipText, { color: theme.textMuted }]}>
            {isArabic ? 'المتابعة لاحقاً' : 'Continue without signing in'}
          </Text>
        </Pressable>
      </ScrollView>

      {/* Searchable Telegram Country Picker Modal */}
      <GlassModalSheet
        visible={countryPickerOpen}
        title={isArabic ? 'اختر الدولة' : 'Choose a country'}
        onClose={() => {
          setCountryPickerOpen(false);
          setCountryQuery('');
        }}
      >
        <View
          style={[
            styles.pickerSearchWrap,
            {
              flexDirection: rtl ? 'row-reverse' : 'row',
              backgroundColor: theme.surfaceElevated,
              borderColor: theme.borderSubtle,
            },
          ]}
        >
          <Search
            size={16}
            color={theme.textMuted}
            strokeWidth={TeleDriveIcons.strokeWidth}
          />
          <TextInput
            value={countryQuery}
            onChangeText={setCountryQuery}
            placeholder={isArabic ? 'ابحث عن الدولة أو الرمز' : 'Search country or code'}
            placeholderTextColor={theme.textMuted}
            autoFocus
            style={[
              styles.pickerSearchInput,
              { color: theme.textPrimary, textAlign: rtl ? 'right' : 'left' },
            ]}
          />
        </View>

        <FlatList
          data={filteredCountries}
          keyExtractor={(item) => `${item.iso}-${item.dialCode}`}
          style={styles.countryList}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => {
            const active =
              item.iso === selectedCountry.iso &&
              item.dialCode === selectedCountry.dialCode;
            return (
              <Pressable
                accessibilityRole="button"
                onPress={() => handleSelectCountry(item)}
                style={({ pressed }) => [
                  styles.countryItem,
                  { flexDirection: rtl ? 'row-reverse' : 'row' },
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.isoBadge, { color: theme.accentSecondary }]}>{item.iso}</Text>
                <Text
                  numberOfLines={1}
                  style={[styles.countryItemName, { color: theme.textPrimary, textAlign: rtl ? 'right' : 'left' }]}
                >
                  {isArabic ? item.nameAr : item.nameEn}
                </Text>
                <Text style={[styles.countryItemCode, { color: theme.textMuted }]}>
                  {item.dialCode}
                </Text>
                {active ? (
                  <Check
                    size={16}
                    color={theme.accent}
                    strokeWidth={TeleDriveIcons.strokeWidth}
                  />
                ) : null}
              </Pressable>
            );
          }}
        />
      </GlassModalSheet>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screenRoot: {
    flex: 1,
  },
  root: {
    flexGrow: 1,
    paddingHorizontal: TeleDriveSpacing.lg,
    justifyContent: 'center',
    gap: TeleDriveSpacing.lg,
  },
  topBar: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
  },
  proxyShieldBtn: {
    width: 42,
    height: 42,
    borderRadius: TeleDriveRadii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroBlock: {
    alignItems: 'center',
    gap: TeleDriveSpacing.xs,
  },
  iconCircle: {
    width: 60,
    height: 60,
    borderRadius: TeleDriveRadii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: TeleDriveSpacing.xs,
  },
  title: {
    ...TeleDriveTypography.titleLarge,
    textAlign: 'center',
    writingDirection: 'auto',
  },
  subtitle: {
    ...TeleDriveTypography.callout,
    textAlign: 'center',
    maxWidth: 320,
    writingDirection: 'auto',
  },
  card: {
    padding: TeleDriveSpacing.md,
  },
  formStack: {
    gap: TeleDriveSpacing.md,
  },
  countrySelector: {
    minHeight: 52,
    borderRadius: TeleDriveRadii.sm,
    borderWidth: 1,
    paddingHorizontal: TeleDriveSpacing.sm,
    alignItems: 'center',
    gap: TeleDriveSpacing.sm,
  },
  countryTextWrap: {
    flex: 1,
    gap: 1,
  },
  countryFieldCaption: {
    ...TeleDriveTypography.micro,
    writingDirection: 'auto',
  },
  countryValue: {
    ...TeleDriveTypography.callout,
    fontWeight: '600',
    writingDirection: 'auto',
  },
  phoneSplitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 50,
    borderRadius: TeleDriveRadii.sm,
    borderWidth: 1,
    paddingHorizontal: TeleDriveSpacing.sm,
  },
  codeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 68,
    paddingRight: TeleDriveSpacing.xs,
  },
  plusPrefix: {
    ...TeleDriveTypography.body,
    fontWeight: '600',
    marginRight: 2,
  },
  codeInput: {
    ...TeleDriveTypography.body,
    fontWeight: '600',
    minWidth: 46,
    paddingVertical: 4,
  },
  phoneDivider: {
    width: 1,
    height: 24,
    marginRight: TeleDriveSpacing.sm,
  },
  localNumberInput: {
    flex: 1,
    ...TeleDriveTypography.body,
    paddingVertical: 4,
  },
  inputGroup: {
    gap: 6,
  },
  label: {
    ...TeleDriveTypography.caption,
    writingDirection: 'auto',
  },
  input: {
    height: 46,
    borderRadius: TeleDriveRadii.sm,
    borderWidth: 1,
    paddingHorizontal: TeleDriveSpacing.sm,
    ...TeleDriveTypography.body,
  },
  codeEntryInput: {
    textAlign: 'center',
    letterSpacing: 6,
    fontWeight: '600',
  },
  primaryBtn: {
    height: 48,
    borderRadius: TeleDriveRadii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryText: {
    ...TeleDriveTypography.callout,
    fontWeight: '600',
  },
  metaBtn: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  metaText: {
    ...TeleDriveTypography.caption,
  },
  skipBtn: {
    alignSelf: 'center',
    paddingVertical: TeleDriveSpacing.xs,
    paddingHorizontal: TeleDriveSpacing.md,
  },
  skipText: {
    ...TeleDriveTypography.callout,
  },
  disabled: {
    opacity: 0.6,
  },
  pressed: {
    opacity: 0.8,
  },
  pickerSearchWrap: {
    alignItems: 'center',
    gap: TeleDriveSpacing.xs,
    height: 42,
    borderRadius: TeleDriveRadii.sm,
    borderWidth: 1,
    paddingHorizontal: TeleDriveSpacing.sm,
    marginBottom: TeleDriveSpacing.sm,
  },
  pickerSearchInput: {
    flex: 1,
    ...TeleDriveTypography.callout,
  },
  countryList: {
    maxHeight: 320,
  },
  countryItem: {
    minHeight: 44,
    alignItems: 'center',
    gap: TeleDriveSpacing.sm,
    paddingHorizontal: TeleDriveSpacing.xs,
  },
  isoBadge: {
    ...TeleDriveTypography.micro,
    width: 28,
    textAlign: 'center',
  },
  countryItemName: {
    ...TeleDriveTypography.callout,
    flex: 1,
    writingDirection: 'auto',
  },
  countryItemCode: {
    ...TeleDriveTypography.caption,
    fontVariant: ['tabular-nums'],
  },
});
