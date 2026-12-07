import type { Locale } from 'date-fns';
import { enUS, ptBR } from 'date-fns/locale';
import { getActiveLocale } from './i18n';
import type { AppLocale } from './locales';

const INTL_LOCALES: Record<AppLocale, string> = {
  'pt-BR': 'pt-BR',
  en: 'en-US',
};

const DATE_FNS_LOCALES: Record<AppLocale, Locale> = {
  'pt-BR': ptBR,
  en: enUS,
};

export function getIntlLocale(locale: AppLocale = getActiveLocale()): string {
  return INTL_LOCALES[locale];
}

export function getDateFnsLocale(locale: AppLocale = getActiveLocale()): Locale {
  return DATE_FNS_LOCALES[locale];
}
