import { getIntlLocale } from '@/shared/i18n/formatting';
import { getActiveLocale, i18next } from '@/shared/i18n/i18n';
import type { AppLocale } from '@/shared/i18n/locales';
import { formatActivityTime } from './itinerary-formatters';

export interface TimeZoneOption {
  id: string;
  city: string;
  regionName: string;
  offsetLabel: string;
  offsetMinutes: number;
  displayLabel: string;
  searchText: string;
}

type LocaleWithTimeZones = Intl.Locale & { getTimeZones?: () => string[] };

const optionsCache = new Map<string, TimeZoneOption[]>();

function normalizeSearch(value: string): string {
  return value.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

function parseIsoDateParts(
  referenceIsoDate?: string,
): { year: number; month: number; day: number } | null {
  if (!referenceIsoDate) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(referenceIsoDate.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  return { year, month, day };
}

function parseReferenceDate(referenceIsoDate?: string): Date {
  const parts = parseIsoDateParts(referenceIsoDate);
  if (!parts) return new Date();
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day, 12, 0, 0));
}

function getZonedDateTimeParts(
  zone: string,
  date: Date,
): { year: number; month: number; day: number; hour: number; minute: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);

  const read = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? '0');

  return {
    year: read('year'),
    month: read('month'),
    day: read('day'),
    hour: read('hour'),
    minute: read('minute'),
  };
}

function getOffsetMinutes(zone: string, date: Date): number {
  const zoned = getZonedDateTimeParts(zone, date);
  const zonedUtcMs = Date.UTC(zoned.year, zoned.month - 1, zoned.day, zoned.hour, zoned.minute);
  const actualUtcMs = Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth(),
    date.getUTCDate(),
    date.getUTCHours(),
    date.getUTCMinutes(),
  );
  return Math.round((zonedUtcMs - actualUtcMs) / 60_000);
}

function formatOffsetLabel(offsetMinutes: number): string {
  if (offsetMinutes === 0) return 'UTC+0';
  const sign = offsetMinutes > 0 ? '+' : '-';
  const abs = Math.abs(offsetMinutes);
  const hours = Math.floor(abs / 60);
  const minutes = abs % 60;
  return minutes === 0
    ? `UTC${sign}${hours}`
    : `UTC${sign}${hours}:${String(minutes).padStart(2, '0')}`;
}

function formatCityFromId(id: string): string {
  if (id === 'UTC') return 'UTC';
  const segments = id.split('/');
  const rawCity = segments[segments.length - 1] ?? id;
  return rawCity.replaceAll('_', ' ');
}

function getRegionName(id: string, refDate: Date, locale: AppLocale): string {
  if (id === 'UTC') {
    return i18next.getFixedT(locale, 'trips')('calendar.utc');
  }
  try {
    const part = new Intl.DateTimeFormat(getIntlLocale(locale), {
      timeZone: id,
      timeZoneName: 'longGeneric',
    })
      .formatToParts(refDate)
      .find((item) => item.type === 'timeZoneName')?.value;
    if (part && !part.startsWith('GMT')) {
      return part;
    }
  } catch {
    // Fallback to raw identifier if Intl cannot format longGeneric for this zone.
  }
  return id;
}

/**
 * Builds and caches sorted localized time zone options for the given reference date (`YYYY-MM-DD`).
 */
export function getTimeZoneOptions(
  referenceIsoDate?: string,
  locale: AppLocale = getActiveLocale(),
): TimeZoneOption[] {
  const cacheKey = `${locale}:${referenceIsoDate?.trim() || 'today'}`;
  const cached = optionsCache.get(cacheKey);
  if (cached) return cached;

  const intlLocale = getIntlLocale(locale);
  const refDate = parseReferenceDate(referenceIsoDate);
  const supported =
    typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [];
  const uniqueIds = Array.from(new Set(['UTC', ...supported]));

  const options: TimeZoneOption[] = [];
  for (const id of uniqueIds) {
    try {
      const offsetMinutes = getOffsetMinutes(id, refDate);
      const offsetLabel = formatOffsetLabel(offsetMinutes);
      const city = formatCityFromId(id);
      const regionName = getRegionName(id, refDate, locale);
      const displayLabel =
        id === 'UTC' ? `UTC · ${regionName} (UTC+0)` : `${city} — ${regionName} (${offsetLabel})`;
      const searchText = normalizeSearch(
        `${city} ${regionName} ${offsetLabel} ${offsetLabel.replace('UTC', '')} ${id} ${id.replaceAll('_', ' ')}`,
      );
      options.push({
        id,
        city,
        regionName,
        offsetLabel,
        offsetMinutes,
        displayLabel,
        searchText,
      });
    } catch {
      // Skip any zone rejected by the current runtime Intl implementation.
    }
  }

  options.sort((a, b) => {
    if (a.offsetMinutes !== b.offsetMinutes) {
      return a.offsetMinutes - b.offsetMinutes;
    }
    return a.city.localeCompare(b.city, intlLocale);
  });

  optionsCache.set(cacheKey, options);
  return options;
}

/**
 * Resolves canonical IANA time zone IDs associated with an ISO 3166-1 alpha-2 country code.
 */
export function getCountryTimeZoneIds(
  countryCode: string | undefined,
  supportedIds: ReadonlySet<string>,
): string[] {
  if (!countryCode || typeof Intl.Locale !== 'function') return [];
  try {
    const locale = new Intl.Locale(
      `und-${countryCode.trim().toUpperCase()}`,
    ) as LocaleWithTimeZones;
    const rawZones = locale.getTimeZones?.() ?? [];
    const seen = new Set<string>();
    const result: string[] = [];
    for (const raw of rawZones) {
      try {
        const canonical = new Intl.DateTimeFormat('en-US', { timeZone: raw }).resolvedOptions()
          .timeZone;
        if (supportedIds.has(canonical) && !seen.has(canonical)) {
          seen.add(canonical);
          result.push(canonical);
        }
      } catch {
        // Ignore unresolvable zone IDs from Intl.Locale.
      }
    }
    return result;
  } catch {
    return [];
  }
}

/**
 * Returns the device's current IANA time zone ID when available and supported.
 */
export function getDeviceTimeZone(supportedIds?: ReadonlySet<string>): string | null {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!zone) return null;
    if (supportedIds && !supportedIds.has(zone)) return null;
    return zone;
  } catch {
    return null;
  }
}

/**
 * Filters time zone options by normalized multi-token search and orders country matches first.
 */
export function filterTimeZoneOptions(
  options: readonly TimeZoneOption[],
  query: string,
  countryZoneIds?: readonly string[],
): TimeZoneOption[] {
  const normalized = normalizeSearch(query);
  const tokens = normalized ? normalized.split(/\s+/).filter(Boolean) : [];
  const filtered =
    tokens.length > 0
      ? options.filter((option) => tokens.every((token) => option.searchText.includes(token)))
      : [...options];

  if (!countryZoneIds || countryZoneIds.length === 0) {
    return filtered;
  }

  const countrySet = new Set(countryZoneIds);
  const inCountry: TimeZoneOption[] = [];
  const others: TimeZoneOption[] = [];
  for (const option of filtered) {
    if (countrySet.has(option.id)) {
      inCountry.push(option);
    } else {
      others.push(option);
    }
  }
  return [...inCountry, ...others];
}

/**
 * Formats a concrete 09:00 conversion example comparing the chosen destination zone to the device zone.
 */
export function formatTimeZoneConversionExample(
  selectedZone: string,
  deviceZone: string | null,
  referenceIsoDate?: string,
  locale: AppLocale = getActiveLocale(),
): string | null {
  const trimmedSelected = selectedZone.trim();
  if (!trimmedSelected) return null;

  try {
    new Intl.DateTimeFormat('en-US', { timeZone: trimmedSelected }).format(new Date());
  } catch {
    return null;
  }

  const t = i18next.getFixedT(locale, 'trips');
  const time = formatActivityTime('09:00', locale);
  if (!deviceZone) {
    return t('calendar.example', { time });
  }

  if (trimmedSelected === deviceZone) {
    return t('calendar.exampleSameZone', { time });
  }

  const dateParts =
    parseIsoDateParts(referenceIsoDate) ?? getZonedDateTimeParts(trimmedSelected, new Date());
  const guessMs = Date.UTC(dateParts.year, dateParts.month - 1, dateParts.day, 9, 0, 0);
  // Two-pass offset adjustment resolves exact UTC instant even across DST transitions.
  const offset1 = getOffsetMinutes(trimmedSelected, new Date(guessMs));
  const pass1 = guessMs - offset1 * 60_000;
  const offset2 = getOffsetMinutes(trimmedSelected, new Date(pass1));
  const instant = new Date(guessMs - offset2 * 60_000);

  const deviceParts = getZonedDateTimeParts(deviceZone, instant);
  const hh = String(deviceParts.hour).padStart(2, '0');
  const mm = String(deviceParts.minute).padStart(2, '0');
  const deviceTime = formatActivityTime(`${hh}:${mm}`, locale);

  const refDayMs = Date.UTC(dateParts.year, dateParts.month - 1, dateParts.day);
  const deviceDayMs = Date.UTC(deviceParts.year, deviceParts.month - 1, deviceParts.day);
  const dayDiff = Math.round((deviceDayMs - refDayMs) / 86_400_000);
  const deviceTimeWithDay =
    dayDiff === -1
      ? t('calendar.previousDay', { time: deviceTime })
      : dayDiff === 1
        ? t('calendar.nextDay', { time: deviceTime })
        : deviceTime;

  return t('calendar.exampleConverted', { time, deviceTime: deviceTimeWithDay });
}
