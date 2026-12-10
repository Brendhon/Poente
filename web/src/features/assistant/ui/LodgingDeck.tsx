import { ExternalLink, Star } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getIntlLocale, i18next, useActiveLocale } from '@/shared/i18n';
import { Button } from '@/shared/ui';
import type { AtlasDraft } from '../hooks/useAtlasSend';
import type { LodgingBlock, LodgingOffer } from '../model/atlas-types';
import { REFRESH_LODGING_ID } from '../model/deck';
import { SwipeDeck } from './SwipeDeck';

interface LodgingDeckProps {
  block: LodgingBlock;
  turnId: number;
  current: boolean;
  readOnly: boolean;
  busy?: boolean;
  onAnswer: (draft: AtlasDraft) => void;
}

function OfferPhoto({ url, alt }: { url: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <img
      src={url}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      draggable={false}
      onError={() => setFailed(true)}
      className="aspect-[3/2] w-full rounded-lg bg-bg-surface object-cover"
    />
  );
}

/** Stays quoted on trivago; the current quote is a swipe deck, older quotes a static list. */
export function LodgingDeck({
  block,
  turnId,
  current,
  readOnly,
  busy = false,
  onAnswer,
}: LodgingDeckProps) {
  const { t } = useTranslation('common');
  const locale = getIntlLocale(useActiveLocale());
  const observed = new Intl.DateTimeFormat(locale, {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(block.queriedAt));
  const period = new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).formatRange(new Date(block.arrival), new Date(block.departure));
  const occupancy = [
    t('lodging.adults', { count: block.adults }),
    block.children > 0 ? t('lodging.children', { count: block.children }) : null,
    t('lodging.rooms', { count: block.rooms }),
  ]
    .filter(Boolean)
    .join(' · ');
  const decimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const whole = new Intl.NumberFormat(locale);
  const choose = (id: string, label: string) =>
    onAnswer({ choice: { turnId, ids: [id], labels: [label] } });
  const interactive = current && !readOnly;

  function details(offer: LodgingOffer) {
    const rating =
      typeof offer.reviewRating === 'number'
        ? t('lodging.rating', {
            rating: decimal.format(offer.reviewRating),
            count: offer.reviewCount ?? 0,
            formattedCount: whole.format(offer.reviewCount ?? 0),
          })
        : null;
    return (
      <>
        <div className="space-y-1">
          <h3 className="break-words text-base font-medium text-text-primary">{offer.name}</h3>
          {typeof offer.stars === 'number' || rating ? (
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-secondary">
              {typeof offer.stars === 'number' ? (
                <span className="inline-flex items-center gap-1">
                  <Star
                    className="h-3.5 w-3.5 shrink-0 fill-current text-accent-text"
                    aria-hidden="true"
                  />
                  {t('lodging.stars', { count: offer.stars })}
                </span>
              ) : null}
              {rating ? <span>{rating}</span> : null}
            </p>
          ) : null}
          {offer.location ? (
            <p className="break-words text-xs text-text-secondary">{offer.location}</p>
          ) : null}
          {typeof offer.distanceKm === 'number' ? (
            <p className="break-words text-xs text-text-secondary">
              {t('lodging.distance', { distance: decimal.format(offer.distanceKm) })}
            </p>
          ) : null}
          {offer.amenities && offer.amenities.length > 0 ? (
            <p className="break-words text-xs text-text-secondary">{offer.amenities.join(' · ')}</p>
          ) : null}
        </div>
        <div className="space-y-0.5">
          {offer.perStay ? (
            <p className="text-base font-semibold text-text-primary">
              {t('lodging.stay', { amount: offer.perStay })}
            </p>
          ) : null}
          {offer.perNight ? (
            <p
              className={
                offer.perStay
                  ? 'text-xs text-text-secondary'
                  : 'text-base font-semibold text-text-primary'
              }
            >
              {t('lodging.night', { amount: offer.perNight })}
            </p>
          ) : null}
          <p className="break-words text-xs text-text-secondary">{offer.advertiser}</p>
        </div>
        {offer.conditions.length > 0 ? (
          <p className="break-words text-xs text-text-secondary">{offer.conditions.join(' · ')}</p>
        ) : null}
        <a
          href={offer.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-medium text-accent-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text"
        >
          {t('lodging.open')}
          <ExternalLink aria-hidden="true" className="size-3.5 shrink-0" />
          <span className="sr-only">{t('lodging.newTab')}</span>
        </a>
      </>
    );
  }

  return (
    <section aria-label={t('lodging.region')} className="space-y-3">
      <div className="space-y-1 text-xs text-text-secondary">
        <p className="font-semibold text-text-primary">{t('lodging.source')}</p>
        <p className="break-words">
          {block.area} · {period}
        </p>
        <p>{occupancy}</p>
        <p>{t(current ? 'lodging.current' : 'lodging.previous', { time: observed })}</p>
      </div>
      {interactive ? (
        <SwipeDeck
          items={block.options}
          idOf={(offer) => offer.id}
          labelOf={(offer) => offer.name}
          single
          onSend={(picks) => choose(picks[0].id, picks[0].name)}
          renderCard={(offer) => (
            <>
              {offer.imageUrl ? (
                <OfferPhoto url={offer.imageUrl} alt={t('lodging.photo', { name: offer.name })} />
              ) : null}
              {details(offer)}
            </>
          )}
        />
      ) : (
        // A past quote is a reference, so each stay takes one compact row.
        <ul className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-bg-elevated">
          {block.options.map((offer) => (
            <li
              key={offer.id}
              className="flex flex-wrap items-baseline justify-between gap-x-3 px-3 py-1.5 text-sm"
            >
              <a
                href={offer.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 min-w-0 items-center gap-1.5 break-words text-text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text sm:min-h-0"
              >
                {offer.name}
                <ExternalLink aria-hidden="true" className="size-3 shrink-0 text-accent-text" />
                <span className="sr-only">{t('lodging.newTab')}</span>
              </a>
              <span className="text-xs text-text-secondary">
                {offer.perStay
                  ? t('lodging.stay', { amount: offer.perStay })
                  : offer.perNight
                    ? t('lodging.night', { amount: offer.perNight })
                    : null}
              </span>
            </li>
          ))}
        </ul>
      )}
      {!readOnly && (
        <Button
          size="sm"
          variant="secondary"
          className="min-h-11"
          disabled={busy}
          onClick={() => {
            // The API stores the refresh choice in the original quote's language.
            const quoteLocale = block.portuguese === false ? 'en' : 'pt-BR';
            const storedLabel = i18next.getFixedT(quoteLocale, 'common')('lodging.refresh');
            choose(REFRESH_LODGING_ID, storedLabel);
          }}
        >
          {t('lodging.refresh')}
        </Button>
      )}
    </section>
  );
}
