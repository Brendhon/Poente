import { afterEach, describe, expect, it } from 'vitest';
import { applyLocale, DEFAULT_LOCALE } from '@/shared/i18n';
import {
  customTravelerInterests,
  parseTravelerInterests,
  travelerInterestOption,
} from './traveler-preferences';

afterEach(() => {
  applyLocale(DEFAULT_LOCALE);
});

describe('traveler-preferences', () => {
  it('matches canonical interest ids and case/accent-insensitive labels in pt-BR and en', () => {
    expect(travelerInterestOption('nature', 'pt-BR')?.id).toBe('nature');
    expect(travelerInterestOption('nature', 'en')?.id).toBe('nature');

    expect(travelerInterestOption('gastronomia', 'pt-BR')?.id).toBe('gastronomy');
    expect(travelerInterestOption('gastronomia', 'en')?.id).toBe('gastronomy');
    expect(travelerInterestOption('CULTURA E MUSEUS', 'pt-BR')?.id).toBe('culture');
    expect(travelerInterestOption('HISTORIA', 'pt-BR')?.id).toBe('history');

    applyLocale('en');
    expect(travelerInterestOption('CULTURA E MUSEUS')?.id).toBe('culture');
    expect(travelerInterestOption('HISTORIA')?.id).toBe('history');
    expect(travelerInterestOption('Mercados locais')).toBeUndefined();
  });

  it('extracts and parses custom traveler interests while preserving matched choices', () => {
    const previous = ['nature', 'Mercados locais'];
    expect(customTravelerInterests(previous)).toBe('Mercados locais');
    expect(parseTravelerInterests('Cafés especiais\nTrilhas', previous)).toEqual([
      'nature',
      'Cafés especiais',
      'Trilhas',
    ]);
  });
});
