export const SUPPORTED_LOCALES = ['pt-BR', 'en'] as const;

export type AppLocale = (typeof SUPPORTED_LOCALES)[number];

export const DEFAULT_LOCALE: AppLocale = 'pt-BR';

/** Each language is named in itself, so the selector stays readable whatever the active language. */
export const LOCALE_NAMES: Record<AppLocale, string> = {
  'pt-BR': 'Português (Brasil)',
  en: 'English',
};

export function isAppLocale(value: unknown): value is AppLocale {
  return typeof value === 'string' && (SUPPORTED_LOCALES as readonly string[]).includes(value);
}

/** Any `en*` browser tag resolves to `en`; everything else falls back to `pt-BR`. */
export function resolveBrowserLocale(languages: readonly string[]): AppLocale {
  for (const tag of languages) {
    const normalized = tag.toLowerCase();
    if (normalized === 'en' || normalized.startsWith('en-')) return 'en';
    if (normalized === 'pt' || normalized.startsWith('pt-')) return 'pt-BR';
  }
  return DEFAULT_LOCALE;
}
