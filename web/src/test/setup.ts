import { beforeEach } from 'vitest';
import { applyLocale } from '@/shared/i18n/i18n';
import { DEFAULT_LOCALE } from '@/shared/i18n/locales';

applyLocale(DEFAULT_LOCALE);

beforeEach(() => {
  applyLocale(DEFAULT_LOCALE);
});
