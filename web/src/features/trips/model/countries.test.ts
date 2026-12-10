import { afterEach, describe, expect, it } from 'vitest';
import { applyLocale, DEFAULT_LOCALE } from '@/shared/i18n';
import {
  countryDisplayName,
  findCountryByCode,
  getCountryOptions,
  isValidCountryCode,
} from './countries';

afterEach(() => {
  applyLocale(DEFAULT_LOCALE);
});

describe('countries', () => {
  it('validates ISO 3166-1 alpha-2 country codes', () => {
    expect(isValidCountryCode('BR')).toBe(true);
    expect(isValidCountryCode('PT')).toBe(true);
    expect(isValidCountryCode('JP')).toBe(true);
    expect(isValidCountryCode('XX')).toBe(false);
    expect(isValidCountryCode('br')).toBe(false);
  });

  it('localizes a persisted country by code and keeps a legacy unknown name', () => {
    expect(countryDisplayName({ code: 'BR', name: 'Brasil' }, 'en')).toBe('Brazil');
    expect(countryDisplayName({ code: 'XX', name: 'Destino legado' }, 'en')).toBe('Destino legado');
  });

  it('returns localized sorted country options for pt-BR and en and preserves unknown persisted country in edit mode', () => {
    const ptOptions = getCountryOptions(undefined, 'pt-BR');
    expect(ptOptions.length).toBeGreaterThan(200);
    expect(findCountryByCode('BR', undefined, 'pt-BR')).toEqual({ code: 'BR', name: 'Brasil' });
    expect(findCountryByCode('US', undefined, 'pt-BR')).toEqual({
      code: 'US',
      name: 'Estados Unidos',
    });

    const enOptions = getCountryOptions(undefined, 'en');
    expect(enOptions.length).toBeGreaterThan(200);
    expect(findCountryByCode('BR', undefined, 'en')).toEqual({ code: 'BR', name: 'Brazil' });
    expect(findCountryByCode('US', undefined, 'en')).toEqual({
      code: 'US',
      name: 'United States',
    });

    const ptGermanyIdx = ptOptions.findIndex((c) => c.code === 'DE');
    const ptBrazilIdx = ptOptions.findIndex((c) => c.code === 'BR');
    expect(ptGermanyIdx).toBeLessThan(ptBrazilIdx); // Alemanha < Brasil

    const enGermanyIdx = enOptions.findIndex((c) => c.code === 'DE');
    const enBrazilIdx = enOptions.findIndex((c) => c.code === 'BR');
    expect(enBrazilIdx).toBeLessThan(enGermanyIdx); // Brazil < Germany

    applyLocale('en');
    expect(findCountryByCode('BR')).toEqual({ code: 'BR', name: 'Brazil' });

    const extra = { code: 'XK', name: 'Kosovo' };
    const withExtra = getCountryOptions(extra, 'en');
    expect(withExtra.some((country) => country.code === 'XK')).toBe(true);
    expect(findCountryByCode('xk', extra, 'en')).toEqual(extra);
  });
});
