import { getIntlLocale } from '@/shared/i18n/formatting';
import { getActiveLocale } from '@/shared/i18n/i18n';
import type { AppLocale } from '@/shared/i18n/locales';
import { MAX_TRAVEL_INTERESTS } from './profile-form-schema';
import { TRAVEL_INTEREST_OPTIONS } from './profile-options';

export const MAX_TRAVEL_INTEREST_LENGTH = 50;

export function travelerInterestOption(interest: string, locale: AppLocale = getActiveLocale()) {
  const intlLocale = getIntlLocale(locale);
  return TRAVEL_INTEREST_OPTIONS.find(
    ({ id, label }) =>
      interest === id || interest.localeCompare(label, intlLocale, { sensitivity: 'base' }) === 0,
  );
}

export function customTravelerInterests(interests: readonly string[] = []) {
  return interests.filter((interest) => !travelerInterestOption(interest)).join('\n');
}

export function parseTravelerInterests(text: string, previous: readonly string[] = []) {
  const choices = previous.filter((interest) => travelerInterestOption(interest));
  const custom =
    text === customTravelerInterests(previous)
      ? previous.filter((interest) => !travelerInterestOption(interest))
      : text
          .split('\n')
          .map((item) => item.trim())
          .filter(Boolean);
  const interests = [...choices, ...custom];
  return interests.length <= MAX_TRAVEL_INTERESTS &&
    interests.every((item) => item.length <= MAX_TRAVEL_INTEREST_LENGTH)
    ? interests
    : null;
}
