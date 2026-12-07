import { useTranslation } from 'react-i18next';
import { DEFAULT_LOCALE, isAppLocale, type AppLocale } from './locales';

/** Subscribes a React component to the active interface language. */
export function useActiveLocale(): AppLocale {
  const { i18n } = useTranslation();
  return isAppLocale(i18n.language) ? i18n.language : DEFAULT_LOCALE;
}
