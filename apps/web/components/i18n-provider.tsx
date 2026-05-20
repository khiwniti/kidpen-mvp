'use client';

/**
 * ================================================================
 * I18N PROVIDER — Internationalization (Thai/English)
 * ================================================================
 *
 * Provides next-intl translations to the React tree.
 * Loads locale-specific message JSON files from packages/i18n.
 *
 * Locale priority:
 * 1. User profile preference (from Supabase user_metadata)
 * 2. Cookie (explicit user preference)
 * 3. localStorage (explicit user preference)
 * 4. Browser/geo-detection (default when nothing set)
 * 5. Default locale (th)
 *
 * @see packages/i18n/th/*.json for Thai translations
 * @see packages/i18n/en/*.json for English translations
 */

import { NextIntlClientProvider } from 'next-intl';
import { useEffect, useState, useCallback, useRef } from 'react';
import type { ReactNode } from 'react';

// Locale types
export const locales = ['th', 'en'] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = 'th';

// Message namespaces available
const NAMESPACE_FILES = [
  'common',
  'auth',
  'student',
  'teacher',
  'parent',
  'admin',
  'marketing',
  'errors',
  'safety',
] as const;

/**
 * Dynamically import translations for a locale
 * Returns merged object with all namespaces
 */
async function getTranslations(locale: Locale) {
  const translations: Record<string, unknown> = {};

  // Import each namespace file
  const importPromises = NAMESPACE_FILES.map(async (namespace) => {
    try {
      const messages = await import(`@kidpen/i18n/${locale}/${namespace}.json`);
      translations[namespace] = messages.default;
    } catch {
      // Fallback to Thai if English namespace missing
      if (locale !== 'th') {
        try {
          const thMessages = await import(
            `@kidpen/i18n/th/${namespace}.json`
          );
          translations[namespace] = thMessages.default;
        } catch {
          translations[namespace] = {};
        }
      } else {
        translations[namespace] = {};
      }
    }
  });

  await Promise.all(importPromises);
  return translations;
}

/**
 * Get stored locale from user preferences
 * @see Suna I18nProvider for priority logic
 */
async function getStoredLocale(): Promise<Locale> {
  if (typeof window === 'undefined') return defaultLocale;

  // Priority 1: Check Supabase user metadata (if authenticated)
  // TODO: Implement when Supabase client is ready
  // const supabase = createClient();
  // const { data: { user } } = await supabase.auth.getUser();
  // if (user?.user_metadata?.locale && locales.includes(user.user_metadata.locale as Locale)) {
  //   return user.user_metadata.locale as Locale;
  // }

  // Priority 2: Check cookie
  const cookies = document.cookie.split(';');
  const localeCookie = cookies.find((c) => c.trim().startsWith('locale='));
  if (localeCookie) {
    const value = localeCookie.split('=')[1].trim();
    if (locales.includes(value as Locale)) {
      return value as Locale;
    }
  }

  // Priority 3: Check localStorage
  const stored = localStorage.getItem('locale');
  if (stored && locales.includes(stored as Locale)) {
    return stored as Locale;
  }

  // Priority 4: Browser language detection
  const browserLang = navigator.language.split('-')[0];
  if (locales.includes(browserLang as Locale)) {
    return browserLang as Locale;
  }

  return defaultLocale;
}

// Custom event name for locale changes
const LOCALE_CHANGE_EVENT = 'kidpen-locale-change';

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState<Locale>(defaultLocale);
  const [messages, setMessages] = useState<Record<string, unknown> | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const localeRef = useRef(locale);

  // Update ref when locale changes
  useEffect(() => {
    localeRef.current = locale;
  }, [locale]);

  // Load translations for a given locale
  const loadTranslations = useCallback(async (targetLocale: Locale) => {
    setIsLoading(true);
    try {
      const translations = await getTranslations(targetLocale);
      setMessages(translations);
      setLocale(targetLocale);
      localeRef.current = targetLocale;
    } catch (error) {
      console.error(`Failed to load translations for ${targetLocale}:`, error);
      // Fallback to default
      const fallback = await getTranslations(defaultLocale);
      setMessages(fallback);
      setLocale(defaultLocale);
      localeRef.current = defaultLocale;
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Initial load
  useEffect(() => {
    let mounted = true;

    async function initializeLocale() {
      const currentLocale = await getStoredLocale();
      if (mounted) {
        await loadTranslations(currentLocale);
      }
    }

    initializeLocale();

    return () => {
      mounted = false;
    };
  }, [loadTranslations]);

  // Listen for locale change events
  useEffect(() => {
    const handleLocaleChange = (e: CustomEvent<Locale>) => {
      const newLocale = e.detail;
      if (newLocale !== localeRef.current && locales.includes(newLocale)) {
        loadTranslations(newLocale);
      }
    };

    window.addEventListener(
      LOCALE_CHANGE_EVENT as any,
      handleLocaleChange as EventListener
    );

    return () => {
      window.removeEventListener(
        LOCALE_CHANGE_EVENT as any,
        handleLocaleChange as EventListener
      );
    };
  }, [loadTranslations]);

  // Listen for storage changes (other tabs)
  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'locale' && e.newValue && locales.includes(e.newValue as Locale)) {
        loadTranslations(e.newValue as Locale);
      }
    };

    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [loadTranslations]);

  // Show loading state while translations load
  if (isLoading || !messages) {
    return (
      <NextIntlClientProvider locale={defaultLocale} messages={{}}>
        <div className="min-h-screen flex items-center justify-center bg-bg-primary">
          <div className="flex flex-col items-center gap-4">
            <div className="w-8 h-8 border-2 border-brand-gold border-t-transparent rounded-full animate-spin" />
            <span className="text-text-muted font-body text-sm">
              กำลังโหลด...
            </span>
          </div>
        </div>
      </NextIntlClientProvider>
    );
  }

  return (
    <NextIntlClientProvider locale={locale} messages={messages} key={locale}>
      {children}
    </NextIntlClientProvider>
  );
}