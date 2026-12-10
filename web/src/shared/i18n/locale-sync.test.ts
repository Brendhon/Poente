import { describe, expect, it } from 'vitest';
import { resolveSignedInLocale } from './locale-sync';

describe('resolveSignedInLocale', () => {
  it('applies a set account language and saves nothing', () => {
    expect(resolveSignedInLocale('en', 'pt-BR')).toEqual({ apply: 'en', persist: null });
    expect(resolveSignedInLocale('pt-BR', 'pt-BR')).toEqual({ apply: 'pt-BR', persist: null });
  });

  it('fills an account without a language with the active one', () => {
    expect(resolveSignedInLocale(null, 'en')).toEqual({ apply: 'en', persist: 'en' });
    expect(resolveSignedInLocale(null, 'pt-BR')).toEqual({ apply: 'pt-BR', persist: 'pt-BR' });
  });
});
