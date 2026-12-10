import { afterEach, describe, expect, it } from 'vitest';
import { applyLocale, DEFAULT_LOCALE } from '@/shared/i18n';
import { formatBudgetAmount } from './budget-amount';

afterEach(() => {
  applyLocale(DEFAULT_LOCALE);
});

describe('formatBudgetAmount', () => {
  it('formats currency separators and symbols in pt-BR and en without changing currency', () => {
    expect(formatBudgetAmount('1250.50', 'BRL', 'pt-BR')).toBe('R$\u00a01.250,50');
    expect(formatBudgetAmount('1250.50', 'BRL', 'en')).toBe('R$1,250.50');

    expect(formatBudgetAmount('1250.50', 'USD', 'pt-BR')).toBe('US$\u00a01.250,50');
    expect(formatBudgetAmount('1250.50', 'USD', 'en')).toBe('$1,250.50');
  });

  it('preserves decimal scale beyond currency defaults in both locales', () => {
    expect(formatBudgetAmount('10.123', 'IQD', 'pt-BR')).toMatch(/10,123/);
    expect(formatBudgetAmount('10.123', 'IQD', 'en')).toMatch(/10\.123/);
  });

  it('uses the active locale when none is passed explicitly', () => {
    applyLocale('en');
    expect(formatBudgetAmount('90.00', 'USD')).toBe('$90.00');
  });
});
