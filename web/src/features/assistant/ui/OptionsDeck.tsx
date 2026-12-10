import { useTranslation } from 'react-i18next';
import { ExternalLink, MapPin, Search, Star } from 'lucide-react';
import {
  formatPlacePriceLevel,
  PlacePhotoCarousel,
  toSafeExternalHref,
  usePlaceDetailsQuery,
} from '@/features/trips';
import { getIntlLocale, useActiveLocale } from '@/shared/i18n';
import { Button } from '@/shared/ui';
import type { AtlasDraft } from '../hooks/useAtlasSend';
import { MORE_OPTIONS_ID, MORE_OPTIONS_LABEL } from '../model/deck';
import type { OptionsBlock, PlaceOption } from '../model/atlas-types';
import { SwipeDeck } from './SwipeDeck';

export interface OptionsDeckProps {
  block: OptionsBlock;
  turnId: number;
  interactive: boolean;
  onAnswer: (draft: AtlasDraft) => void;
}

function mapsHref(option: PlaceOption): string {
  const query = new URLSearchParams({
    api: '1',
    query: option.displayName,
    query_place_id: option.placeId,
  });
  return `https://www.google.com/maps/search/?${query}`;
}

const LINK_CLASS =
  'inline-flex min-h-11 items-center gap-1.5 rounded-lg text-xs font-medium text-accent-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text sm:min-h-0';

function ExternalTextLink({ href, label }: { href: string; label: string }) {
  const { t } = useTranslation('assistant');
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
      <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      {label}
      <span className="sr-only">{t('controls.newTab')}</span>
    </a>
  );
}

/** Photos, rating, price, and links of the option on screen, loaded only when it is shown. */
function OptionDetails({ option }: { option: PlaceOption }) {
  const { t } = useTranslation('assistant');
  const locale = useActiveLocale();
  const details = usePlaceDetailsQuery(option.placeId).data;
  const priceLabel = details
    ? formatPlacePriceLevel(details.priceLevel, details.priceRange, locale)
    : null;
  const websiteHref = toSafeExternalHref(details?.websiteUri);
  const mapsLink = toSafeExternalHref(details?.googleMapsUri) ?? mapsHref(option);

  return (
    <>
      <PlacePhotoCarousel placeId={option.placeId} placeName={option.displayName} locale={locale} />
      {details?.rating != null || priceLabel ? (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-secondary">
          {details?.rating != null ? (
            <span className="inline-flex items-center gap-1">
              <Star
                className="h-3.5 w-3.5 shrink-0 fill-current text-accent-text"
                aria-hidden="true"
              />
              <span className="text-text-primary">
                {details.rating.toLocaleString(getIntlLocale(locale), {
                  minimumFractionDigits: 1,
                  maximumFractionDigits: 1,
                })}
              </span>
              {details.userRatingCount != null ? (
                <span>
                  {t('options.reviews', {
                    count: details.userRatingCount,
                    reviews: details.userRatingCount.toLocaleString(getIntlLocale(locale)),
                  })}
                </span>
              ) : null}
            </span>
          ) : null}
          {priceLabel ? <span>{t('options.price', { price: priceLabel })}</span> : null}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-x-4">
        {websiteHref ? (
          <ExternalTextLink href={websiteHref} label={t('options.officialSite')} />
        ) : null}
        <ExternalTextLink href={mapsLink} label={t('options.maps')} />
      </div>
    </>
  );
}

/** Curated places, one card at a time; only the picked place IDs go back to the Atlas. */
export function OptionsDeck({ block, turnId, interactive, onAnswer }: OptionsDeckProps) {
  const { t } = useTranslation('assistant');
  if (!interactive) {
    return (
      <ul className="space-y-1.5" aria-label={t('options.suggested')}>
        {block.options.map((option) => (
          <li key={option.placeId} className="flex items-start gap-2 text-sm text-text-secondary">
            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="min-w-0 break-words">
              {option.displayName}
              {option.note ? ` — ${option.note}` : null}
            </span>
          </li>
        ))}
      </ul>
    );
  }

  function send(picks: PlaceOption[]) {
    onAnswer({
      choice: {
        turnId,
        ids: picks.map((item) => item.placeId),
        labels: picks.map((item) => item.displayName),
      },
    });
  }

  return (
    // The reply above already introduces the cards; the block title would repeat it.
    <SwipeDeck
      items={block.options}
      idOf={(option) => option.placeId}
      labelOf={(option) => option.displayName}
      single={block.mode === 'single'}
      onSend={send}
      endAction={
        <Button
          size="sm"
          leftIcon={<Search className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={() =>
            onAnswer({ choice: { turnId, ids: [MORE_OPTIONS_ID], labels: [MORE_OPTIONS_LABEL] } })
          }
        >
          {t('options.more')}
        </Button>
      }
      renderCard={(option) => (
        <>
          <div className="space-y-1">
            <h3 className="break-words text-base font-medium text-text-primary">
              {option.displayName}
            </h3>
            {option.note ? (
              <p className="break-words text-sm text-text-primary">{option.note}</p>
            ) : null}
            {option.formattedAddress ? (
              <p className="flex items-start gap-1.5 text-xs text-text-secondary">
                <MapPin
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-text"
                  aria-hidden="true"
                />
                <span className="min-w-0 break-words">{option.formattedAddress}</span>
              </p>
            ) : null}
          </div>
          <OptionDetails option={option} />
        </>
      )}
    />
  );
}
