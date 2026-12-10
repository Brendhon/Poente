import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import { resolveInitialLocale } from './locale-preference';
import { DEFAULT_LOCALE, isAppLocale, SUPPORTED_LOCALES, type AppLocale } from './locales';
import { DEFAULT_NAMESPACE, resources } from './resources';

function syncDocumentLanguage(language: string): void {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = language;
  }
}

i18next.on('languageChanged', syncDocumentLanguage);

void i18next.use(initReactI18next).init({
  resources,
  lng: resolveInitialLocale(),
  fallbackLng: DEFAULT_LOCALE,
  supportedLngs: SUPPORTED_LOCALES,
  defaultNS: DEFAULT_NAMESPACE,
  ns: Object.keys(resources[DEFAULT_LOCALE]),
  interpolation: { escapeValue: false },
  initAsync: false,
});

export function getActiveLocale(): AppLocale {
  return isAppLocale(i18next.language) ? i18next.language : DEFAULT_LOCALE;
}

/** Switches the interface language in place; routes and currency are untouched. */
export function applyLocale(locale: AppLocale): void {
  if (i18next.language !== locale) {
    void i18next.changeLanguage(locale);
  }
}

export { i18next };
