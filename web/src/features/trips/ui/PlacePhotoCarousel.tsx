import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight, ImageOff } from 'lucide-react';
import { useState, type KeyboardEvent } from 'react';
import { Button, Skeleton, cn } from '@/shared/ui';
import type { AppLocale } from '@/shared/i18n/locales';
import { usePlacePhotosQuery } from '../hooks/usePlaceQueries';
import { toSafeExternalHref } from '../model/itinerary-formatters';

export interface PlacePhotoCarouselProps {
  placeId: string;
  placeName: string;
  className?: string;
  locale?: AppLocale;
}

/**
 * Google photos of a place with their required author credit; hidden when none load, or a short
 * notice when the monthly photo budget is used up.
 */
export function PlacePhotoCarousel({
  placeId,
  placeName,
  className,
  locale,
}: PlacePhotoCarouselProps) {
  const { t } = useTranslation('trips', { lng: locale });
  const photosQuery = usePlacePhotosQuery(placeId);
  const [index, setIndex] = useState(0);
  const [brokenUris, setBrokenUris] = useState<string[]>([]);

  if (photosQuery.isLoading) {
    return (
      <div role="status" aria-label={t('photo.loading', { name: placeName })} className={className}>
        <Skeleton className="aspect-video w-full rounded-lg" />
      </div>
    );
  }

  // A photo whose short-lived URL fails is dropped; the others stay.
  const photos = (photosQuery.data?.photos ?? []).filter((item) => !brokenUris.includes(item.uri));
  const total = photos.length;
  const current = Math.min(index, total - 1);
  const photo = photos[current];
  if (!photo) {
    if (photosQuery.data?.budgetExhausted) {
      return (
        <p className={cn('flex items-center gap-1.5 text-xs text-text-secondary', className)}>
          <ImageOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {t('photo.unavailable')}
        </p>
      );
    }
    return null;
  }
  const author = photo.authors[0] ?? null;
  const authorHref = toSafeExternalHref(author?.uri);

  // Arrow keys move between photos here instead of reaching an enclosing card deck.
  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    const target =
      event.key === 'ArrowLeft' ? current - 1 : event.key === 'ArrowRight' ? current + 1 : -1;
    // At either end the key falls through, so the card deck can still move.
    if (target < 0 || target >= total) return;
    event.stopPropagation();
    setIndex(target);
  }

  return (
    <div
      lang={locale}
      role="group"
      aria-roledescription={t('photo.carousel')}
      aria-label={t('photo.photosOf', { name: placeName })}
      onKeyDown={handleKey}
      className={cn('space-y-1.5', className)}
    >
      <div className="relative overflow-hidden rounded-lg bg-bg-elevated">
        <img
          key={photo.uri}
          src={photo.uri}
          alt={t('photo.photoOf', { index: current + 1, total, name: placeName })}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setBrokenUris((uris) => [...uris, photo.uri])}
          className="aspect-video w-full object-cover"
        />
        {total > 1 ? (
          <>
            <Button
              variant="secondary"
              size="icon"
              aria-label={t('photo.previous')}
              disabled={current === 0}
              onClick={() => setIndex(current - 1)}
              className="absolute left-2 top-1/2 -translate-y-1/2 bg-bg-surface/85 backdrop-blur-sm"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button
              variant="secondary"
              size="icon"
              aria-label={t('photo.next')}
              disabled={current === total - 1}
              onClick={() => setIndex(current + 1)}
              className="absolute right-2 top-1/2 -translate-y-1/2 bg-bg-surface/85 backdrop-blur-sm"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Button>
            <span
              aria-live="polite"
              className="absolute bottom-2 right-2 rounded-md bg-bg-surface/85 px-1.5 py-0.5 text-xs font-medium text-text-primary backdrop-blur-sm"
            >
              {t('photo.position', { index: current + 1, total })}
            </span>
          </>
        ) : null}
      </div>
      <p className="text-xs text-text-secondary">
        {t('photo.credit')}
        {author ? (
          <>
            {': '}
            {authorHref ? (
              <a
                href={authorHref}
                target="_blank"
                rel="noopener noreferrer"
                className="text-accent-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text"
              >
                {author.displayName}
                <span className="sr-only">{t('action.newTabHint')}</span>
              </a>
            ) : (
              author.displayName
            )}
          </>
        ) : null}
        {' · Google Maps'}
      </p>
    </div>
  );
}
