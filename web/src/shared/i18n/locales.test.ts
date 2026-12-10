import { describe, expect, it } from 'vitest';
import { isAppLocale, resolveBrowserLocale } from './locales';

describe('resolveBrowserLocale', () => {
  it.each([
    [['en-GB', 'pt-BR'], 'en'],
    [['EN'], 'en'],
    [['pt-PT', 'en-US'], 'pt-BR'],
    [['fr-FR', 'en-US'], 'en'],
    [['fr-FR', 'de'], 'pt-BR'],
    [[], 'pt-BR'],
  ])('resolves %j to %s', (languages, expected) => {
    expect(resolveBrowserLocale(languages)).toBe(expected);
  });

  it('does not treat lookalike tags as English', () => {
    expect(resolveBrowserLocale(['eng'])).toBe('pt-BR');
  });
});

describe('isAppLocale', () => {
  it('accepts only supported codes', () => {
    expect(isAppLocale('pt-BR')).toBe(true);
    expect(isAppLocale('en')).toBe(true);
    expect(isAppLocale('en-US')).toBe(false);
    expect(isAppLocale(null)).toBe(false);
  });
});
