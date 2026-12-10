import { getIntlLocale } from '@/shared/i18n/formatting';
import { getActiveLocale } from '@/shared/i18n/i18n';
import type { AppLocale } from '@/shared/i18n/locales';

export function formatBudgetAmount(
  amount: string,
  currency: string,
  locale: AppLocale = getActiveLocale(),
): string {
  const [whole, fraction = ''] = amount.split('.');
  return new Intl.NumberFormat(getIntlLocale(locale), {
    style: 'currency',
    currency,
    minimumFractionDigits: fraction.length,
    maximumFractionDigits: fraction.length,
  })
    .formatToParts(BigInt(whole))
    .map((part) =>
      part.type === 'fraction' ? fraction.padEnd(part.value.length, '0') : part.value,
    )
    .join('');
}
