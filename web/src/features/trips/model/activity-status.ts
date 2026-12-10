import { trips as source } from '@/shared/i18n/catalogs/pt-BR/trips';
import { getActiveLocale, i18next } from '@/shared/i18n/i18n';
import type { AppLocale } from '@/shared/i18n/locales';
import type { ActivityStatus } from '../api/activities-api';

export const ACTIVITY_STATUS_LABELS: Record<ActivityStatus, string> = { ...source.activityStatus };

export function getActivityStatusLabel(
  status: ActivityStatus,
  locale: AppLocale = getActiveLocale(),
): string {
  return i18next.getFixedT(locale, 'trips')(`activityStatus.${status}`);
}
