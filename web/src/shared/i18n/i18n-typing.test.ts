import { describe, expect, it } from 'vitest';
import { i18next } from './i18n';

// The `@ts-expect-error` lines are checked by `tsc --noEmit`: if catalog typing stops rejecting
// them, the directive itself becomes an error and the gate fails.
describe('catalog typing', () => {
  it('accepts known keys with their placeholders', () => {
    expect(i18next.t('language.saved', { language: 'English', lng: 'en' })).toBe(
      'Language changed to English.',
    );
  });

  it('rejects unknown keys and wrong placeholders at compile time', () => {
    // @ts-expect-error unknown key
    i18next.t('language.missing');
    // @ts-expect-error required placeholder not provided
    i18next.t('language.saved');
    // @ts-expect-error placeholder name does not exist in the catalog
    i18next.t('language.saved', { idioma: 'English' });
    expect(true).toBe(true);
  });
});
