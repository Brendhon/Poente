import { enUS, ptBR } from 'date-fns/locale';
import { afterEach, describe, expect, it } from 'vitest';
import { getDateFnsLocale, getIntlLocale } from './formatting';
import { applyLocale } from './i18n';
import { DEFAULT_LOCALE } from './locales';

afterEach(() => {
  applyLocale(DEFAULT_LOCALE);
});

describe('formatting locales', () => {
  it('maps each supported locale to its Intl and date-fns locale', () => {
    expect(getIntlLocale('pt-BR')).toBe('pt-BR');
    expect(getIntlLocale('en')).toBe('en-US');

    expect(getDateFnsLocale('pt-BR')).toBe(ptBR);
    expect(getDateFnsLocale('en')).toBe(enUS);
  });

  it('tracks the active i18next locale when no argument is passed', () => {
    applyLocale('pt-BR');
    expect(getIntlLocale()).toBe('pt-BR');
    expect(getDateFnsLocale()).toBe(ptBR);

    applyLocale('en');
    expect(getIntlLocale()).toBe('en-US');
    expect(getDateFnsLocale()).toBe(enUS);
  });
});
