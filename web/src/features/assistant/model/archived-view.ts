import type { TFunction } from 'i18next';
import { getIntlLocale } from '@/shared/i18n/formatting';
import { getActiveLocale } from '@/shared/i18n/i18n';
import type { AppLocale } from '@/shared/i18n/locales';
import type { ArchivedConversation } from './atlas-types';

const formatters = new Map<AppLocale, Intl.DateTimeFormat>();

function getFormatter(locale: AppLocale): Intl.DateTimeFormat {
  let formatter = formatters.get(locale);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(getIntlLocale(locale), {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    formatters.set(locale, formatter);
  }
  return formatter;
}

/** When the conversation last changed, e.g. "12 de nov. de 2026, 14:30" or "Nov 12, 2026, 02:30 PM". */
export function formatArchivedAt(updatedAt: string, locale: AppLocale = getActiveLocale()): string {
  return getFormatter(locale).format(new Date(updatedAt));
}

export function archivedMeta(
  conversation: ArchivedConversation,
  t: TFunction<'assistant'>,
  locale: AppLocale = getActiveLocale(),
): string {
  const count = conversation.messageCount;
  return t('archive.metadata', {
    date: formatArchivedAt(conversation.updatedAt, locale),
    count,
    messages: count.toLocaleString(getIntlLocale(locale)),
  });
}
