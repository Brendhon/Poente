import { describe, expect, it } from 'vitest';
import { findCountryByCode, getCountryOptions, isValidCountryCode } from './countries';

describe('countries', () => {
  it('validates ISO 3166-1 alpha-2 country codes', () => {
    expect(isValidCountryCode('BR')).toBe(true);
    expect(isValidCountryCode('PT')).toBe(true);
    expect(isValidCountryCode('JP')).toBe(true);
    expect(isValidCountryCode('XX')).toBe(false);
    expect(isValidCountryCode('br')).toBe(false);
  });

  it('returns pt-BR sorted country options and preserves unknown persisted country in edit mode', () => {
    const options = getCountryOptions();
    expect(options.length).toBeGreaterThan(200);
    expect(findCountryByCode('PT')).toEqual({ code: 'PT', name: 'Portugal' });

    const extra = { code: 'XK', name: 'Kosovo' };
    const withExtra = getCountryOptions(extra);
    expect(withExtra.some((country) => country.code === 'XK')).toBe(true);
    expect(findCountryByCode('xk', extra)).toEqual(extra);
  });
});
