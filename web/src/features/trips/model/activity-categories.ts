import { trips as source } from '@/shared/i18n/catalogs/pt-BR/trips';
import { getActiveLocale, i18next } from '@/shared/i18n/i18n';
import { DEFAULT_LOCALE, type AppLocale } from '@/shared/i18n/locales';
import type { ActivityType } from '../api/activities-api';

export interface ActivitySubTypeOption {
  value: string;
  label: string;
}

export interface ActivityCategoryMeta {
  value: ActivityType;
  label: string;
  description: string;
  badgeVariant: ActivityType;
  subTypes: readonly ActivitySubTypeOption[];
}

export function getActivityCategories(locale: AppLocale): readonly ActivityCategoryMeta[] {
  return (Object.keys(source.activityCategory) as ActivityType[]).map((value) =>
    getCategoryMeta(value, locale),
  );
}

export const ACTIVITY_CATEGORIES = getActivityCategories(DEFAULT_LOCALE);

const ACCOMMODATION_PRIMARY_TYPES = [
  'hotel',
  'motel',
  'hostel',
  'guest_house',
  'bed_and_breakfast',
];

export function getCategoryMeta(
  type: ActivityType,
  locale: AppLocale = getActiveLocale(),
): ActivityCategoryMeta {
  const value = Object.hasOwn(source.activitySubType, type) ? type : 'other';
  const t = i18next.getFixedT(locale, 'trips');
  return {
    value,
    label: t(`activityCategory.${value}.label`),
    description: t(`activityCategory.${value}.description`),
    badgeVariant: value,
    subTypes: Object.entries(t(`activitySubType.${value}`, { returnObjects: true })).map(
      ([value, label]) => ({ value, label }),
    ),
  };
}

export function isValidActivitySubType(
  type: ActivityType,
  subType: string | null | undefined,
): boolean {
  if (!subType || subType.trim() === '') {
    return true;
  }
  const normalized = subType.trim();
  return Object.hasOwn(
    source.activitySubType[Object.hasOwn(source.activitySubType, type) ? type : 'other'],
    normalized,
  );
}

export function getSubTypeLabel(
  type: ActivityType,
  subType: string | null | undefined,
  locale: AppLocale = getActiveLocale(),
): string | null {
  if (!subType || subType.trim() === '') {
    return null;
  }
  const normalized = subType.trim();
  const match = getCategoryMeta(type, locale).subTypes.find((item) => item.value === normalized);
  return match ? match.label : normalized.replaceAll('_', ' ');
}

/**
 * Returns at most 5 primary types matching the backend's PlaceAutocompleteQuery.MAX_PRIMARY_TYPES limit.
 */
export function getAutocompletePrimaryTypes(
  type: ActivityType,
  subType: string | null | undefined,
): string[] | undefined {
  const trimmed = subType?.trim();
  if (trimmed && isValidActivitySubType(type, trimmed)) {
    return [trimmed];
  }
  if (type === 'accommodation') {
    return ACCOMMODATION_PRIMARY_TYPES;
  }
  return undefined;
}
