import { useTranslation } from 'react-i18next';
import { ExternalLink, MapPin, Phone, Star } from 'lucide-react';
import { getIntlLocale, useActiveLocale } from '@/shared/i18n';
import { Badge, buttonVariants } from '@/shared/ui';
import type { ActivityPlaceDto } from '../api/activities-api';
import {
  formatHistoricalHoursNote,
  formatPlacePriceLevel,
  toSafeExternalHref,
} from '../model/itinerary-formatters';
import { PlacePhotoCarousel } from './PlacePhotoCarousel';

function ExternalLinkButton({
  href,
  label,
  variant,
}: {
  href: string;
  label: string;
  variant: 'secondary' | 'ghost';
}) {
  const { t } = useTranslation('trips');
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={buttonVariants({ variant, size: 'sm' })}
    >
      <span>{label}</span>
      <span className="sr-only">{t('action.newTabHint')}</span>
      <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
    </a>
  );
}

/** The "Local vinculado" block: photos, rating, contact, opening hours, and external links. */
export function PlaceDetailsCard({ place }: { place: ActivityPlaceDto }) {
  const { t } = useTranslation('trips');
  const locale = useActiveLocale();
  const mapsHref = toSafeExternalHref(place.googleMapsUri);
  const websiteHref = toSafeExternalHref(place.websiteUri);
  const historicalHoursNote = formatHistoricalHoursNote(place.openingHoursAsOf, locale);
  const priceLabel = formatPlacePriceLevel(place.priceLevel, place.priceRange, locale);

  return (
    <div className="space-y-3 rounded-xl border border-border-subtle bg-bg-elevated/60 p-4">
      <PlacePhotoCarousel
        key={place.placeId}
        placeId={place.placeId}
        placeName={place.displayName}
      />
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
            {t('place.linked')}
          </p>
          <h3 className="wrap-anywhere text-base font-semibold text-text-primary">
            {place.displayName}
          </h3>
        </div>

        {place.rating !== null ? (
          <Badge variant="accent" size="sm">
            <Star className="h-3 w-3 shrink-0 fill-current" aria-hidden="true" />
            <span>
              {place.rating.toLocaleString(getIntlLocale(locale), {
                minimumFractionDigits: 1,
                maximumFractionDigits: 1,
              })}
              {place.userRatingCount !== null
                ? ` (${place.userRatingCount.toLocaleString(getIntlLocale(locale))})`
                : ''}
            </span>
          </Badge>
        ) : null}
      </div>

      {place.formattedAddress ? (
        <p className="flex min-w-0 items-start gap-2 text-sm text-text-secondary">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-accent-text" aria-hidden="true" />
          <span className="wrap-anywhere">{place.formattedAddress}</span>
        </p>
      ) : null}

      {priceLabel ? (
        <p className="text-xs text-text-secondary">
          {t('place.priceRange')}
          <span className="text-text-primary">{priceLabel}</span>
        </p>
      ) : null}

      {place.internationalPhoneNumber ? (
        <p className="flex items-center gap-2 text-xs text-text-secondary">
          <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{place.internationalPhoneNumber}</span>
        </p>
      ) : null}

      {place.weekdayDescriptions.length > 0 ? (
        <div className="space-y-1 border-t border-border-subtle pt-3">
          <p className="text-xs font-medium text-text-secondary">{t('place.openingHours')}</p>
          {historicalHoursNote ? (
            <p className="text-xs text-warning">{historicalHoursNote}</p>
          ) : null}
          <ul className="space-y-0.5 text-xs text-text-secondary">
            {place.weekdayDescriptions.map((line) => (
              <li key={line} className="wrap-anywhere">
                {line}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {mapsHref || websiteHref ? (
        <div className="flex flex-wrap gap-2 pt-1">
          {mapsHref ? (
            <ExternalLinkButton href={mapsHref} label={t('place.googleMaps')} variant="secondary" />
          ) : null}
          {websiteHref ? (
            <ExternalLinkButton
              href={websiteHref}
              label={t('place.officialSite')}
              variant="ghost"
            />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
