import { getIntlLocale } from '@/shared/i18n/formatting';
import { getActiveLocale } from '@/shared/i18n/i18n';
import type { AppLocale } from '@/shared/i18n/locales';
import type { TripCountryDto } from '../api/trips-api';

const ISO_COUNTRY_CODES = [
  'AF',
  'AX',
  'AL',
  'DZ',
  'AS',
  'AD',
  'AO',
  'AI',
  'AQ',
  'AG',
  'AR',
  'AM',
  'AW',
  'AU',
  'AT',
  'AZ',
  'BS',
  'BH',
  'BD',
  'BB',
  'BY',
  'BE',
  'BZ',
  'BJ',
  'BM',
  'BT',
  'BO',
  'BQ',
  'BA',
  'BW',
  'BV',
  'BR',
  'IO',
  'BN',
  'BG',
  'BF',
  'BI',
  'CV',
  'KH',
  'CM',
  'CA',
  'KY',
  'CF',
  'TD',
  'CL',
  'CN',
  'CX',
  'CC',
  'CO',
  'KM',
  'CG',
  'CD',
  'CK',
  'CR',
  'CI',
  'HR',
  'CU',
  'CW',
  'CY',
  'CZ',
  'DK',
  'DJ',
  'DM',
  'DO',
  'EC',
  'EG',
  'SV',
  'GQ',
  'ER',
  'EE',
  'SZ',
  'ET',
  'FK',
  'FO',
  'FJ',
  'FI',
  'FR',
  'GF',
  'PF',
  'TF',
  'GA',
  'GM',
  'GE',
  'DE',
  'GH',
  'GI',
  'GR',
  'GL',
  'GD',
  'GP',
  'GU',
  'GT',
  'GG',
  'GN',
  'GW',
  'GY',
  'HT',
  'HM',
  'VA',
  'HN',
  'HK',
  'HU',
  'IS',
  'IN',
  'ID',
  'IR',
  'IQ',
  'IE',
  'IM',
  'IL',
  'IT',
  'JM',
  'JP',
  'JE',
  'JO',
  'KZ',
  'KE',
  'KI',
  'KP',
  'KR',
  'KW',
  'KG',
  'LA',
  'LV',
  'LB',
  'LS',
  'LR',
  'LY',
  'LI',
  'LT',
  'LU',
  'MO',
  'MG',
  'MW',
  'MY',
  'MV',
  'ML',
  'MT',
  'MH',
  'MQ',
  'MR',
  'MU',
  'YT',
  'MX',
  'FM',
  'MD',
  'MC',
  'MN',
  'ME',
  'MS',
  'MA',
  'MZ',
  'MM',
  'NA',
  'NR',
  'NP',
  'NL',
  'NC',
  'NZ',
  'NI',
  'NE',
  'NG',
  'NU',
  'NF',
  'MK',
  'MP',
  'NO',
  'OM',
  'PK',
  'PW',
  'PS',
  'PA',
  'PG',
  'PY',
  'PE',
  'PH',
  'PN',
  'PL',
  'PT',
  'PR',
  'QA',
  'RE',
  'RO',
  'RU',
  'RW',
  'BL',
  'SH',
  'KN',
  'LC',
  'MF',
  'PM',
  'VC',
  'WS',
  'SM',
  'ST',
  'SA',
  'SN',
  'RS',
  'SC',
  'SL',
  'SG',
  'SX',
  'SK',
  'SI',
  'SB',
  'SO',
  'ZA',
  'GS',
  'SS',
  'ES',
  'LK',
  'SD',
  'SR',
  'SJ',
  'SE',
  'CH',
  'SY',
  'TW',
  'TJ',
  'TZ',
  'TH',
  'TL',
  'TG',
  'TK',
  'TO',
  'TT',
  'TN',
  'TR',
  'TM',
  'TC',
  'TV',
  'UG',
  'UA',
  'AE',
  'GB',
  'US',
  'UM',
  'UY',
  'UZ',
  'VU',
  'VE',
  'VN',
  'VG',
  'VI',
  'WF',
  'EH',
  'YE',
  'ZM',
  'ZW',
] as const;

const ISO_COUNTRY_SET = new Set<string>(ISO_COUNTRY_CODES);

interface CountryCatalogEntry {
  readonly catalog: readonly TripCountryDto[];
  readonly byCode: ReadonlyMap<string, TripCountryDto>;
}

const countryCatalogCache = new Map<AppLocale, CountryCatalogEntry>();

function buildCountryCatalog(locale: AppLocale): CountryCatalogEntry {
  const cached = countryCatalogCache.get(locale);
  if (cached) {
    return cached;
  }

  const intlLocale = getIntlLocale(locale);
  const displayNames =
    typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function'
      ? new Intl.DisplayNames([intlLocale], { type: 'region' })
      : null;

  const catalog = ISO_COUNTRY_CODES.map((code) => ({
    code,
    name: displayNames?.of(code)?.trim() || code,
  })).sort((a, b) => a.name.localeCompare(b.name, intlLocale));

  const entry: CountryCatalogEntry = {
    catalog,
    byCode: new Map(catalog.map((country) => [country.code, country])),
  };
  countryCatalogCache.set(locale, entry);
  return entry;
}

export function isValidCountryCode(code: string): boolean {
  return ISO_COUNTRY_SET.has(code);
}

export function getCountryOptions(
  extra?: TripCountryDto | null,
  locale: AppLocale = getActiveLocale(),
): readonly TripCountryDto[] {
  const { catalog, byCode } = buildCountryCatalog(locale);
  if (!extra || byCode.has(extra.code.trim().toUpperCase())) {
    return catalog;
  }
  return [...catalog, extra].sort((a, b) => a.name.localeCompare(b.name, getIntlLocale(locale)));
}

export function findCountryByCode(
  code: string,
  extra?: TripCountryDto | null,
  locale: AppLocale = getActiveLocale(),
): TripCountryDto | undefined {
  const normalized = code.trim().toUpperCase();
  const { byCode } = buildCountryCatalog(locale);
  const known = byCode.get(normalized);
  if (known) {
    return known;
  }
  if (extra && extra.code.toUpperCase() === normalized) {
    return extra;
  }
  return undefined;
}

export function countryDisplayName(country: TripCountryDto, locale: AppLocale): string {
  const localized = findCountryByCode(country.code, undefined, locale)?.name;
  return localized && localized !== country.code ? localized : country.name;
}
