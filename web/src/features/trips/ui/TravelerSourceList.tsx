import { format } from 'date-fns';
import { useTranslation } from 'react-i18next';
import { getDateFnsLocale, useActiveLocale } from '@/shared/i18n';
import { parseIsoDate } from '../model/trip-dates';
import { useQuery } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { Button, Field, Input, Skeleton, StateFeedback } from '@/shared/ui';
import { listTravelerSources, type TravelerSource } from '../api/trips-api';
import { tripKeys } from '../hooks/trip-query-keys';

export function TravelerSourceList({
  tripId,
  visible,
  onChoose,
}: {
  tripId?: string;
  visible: boolean;
  onChoose: (trip: TravelerSource) => void;
}) {
  const { t } = useTranslation('trips');
  const locale = useActiveLocale();
  function formatDate(iso: string) {
    const date = parseIsoDate(iso);
    return date ? format(date, 'P', { locale: getDateFnsLocale(locale) }) : iso;
  }
  const searchId = useId();
  const [sourcePage, setSourcePage] = useState(0);
  const [queryText, setQueryText] = useState('');
  const [query, setQuery] = useState('');
  const sources = useQuery({
    queryKey: tripKeys.travelerSources(query, sourcePage),
    queryFn: ({ signal }) => listTravelerSources(query, sourcePage, signal),
    enabled: visible,
  });
  const eligible = sources.data?.items.filter((trip) => trip.id !== tripId) ?? [];

  return (
    <div hidden={!visible} className="space-y-3">
      <form
        className="flex items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setSourcePage(0);
          setQuery(queryText.trim());
        }}
      >
        <Field htmlFor={searchId} label={t('traveler.searchTrip')} className="min-w-0 flex-1">
          <Input
            maxLength={100}
            value={queryText}
            onChange={(event) => setQueryText(event.target.value)}
          />
        </Field>
        <Button type="submit" variant="secondary">
          {t('action.search')}
        </Button>
      </form>
      {sources.isLoading ? (
        <Skeleton className="h-24 w-full" />
      ) : sources.isError ? (
        <StateFeedback
          variant="error"
          title={t('traveler.sourceLoadError')}
          onAction={() => void sources.refetch()}
        />
      ) : (
        sources.data && (
          <>
            <ul className="divide-y divide-border-subtle">
              {eligible.map((trip) => (
                <li key={trip.id}>
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-auto w-full justify-start px-2 py-2 text-left normal-case whitespace-normal"
                    onClick={() => {
                      onChoose(trip);
                    }}
                  >
                    <span className="min-w-0 wrap-anywhere">
                      <span className="block">{trip.name}</span>
                      <span className="block text-xs text-text-secondary">
                        {t('traveler.sourceDates', {
                          start: formatDate(trip.startDate),
                          end: formatDate(trip.endDate),
                        })}
                      </span>
                    </span>
                  </Button>
                </li>
              ))}
            </ul>
            {!eligible.length && (
              <StateFeedback
                variant={query ? 'no-matches' : 'empty'}
                title={query ? t('traveler.noTrip') : t('traveler.noPastTrips')}
                description={query ? t('traveler.tryAnotherName') : t('traveler.pastTripsHint')}
                onAction={
                  query
                    ? () => {
                        setQuery('');
                        setQueryText('');
                        setSourcePage(0);
                      }
                    : undefined
                }
              />
            )}
            {(sourcePage > 0 || sources.data.total > sources.data.size) && (
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={sourcePage === 0}
                  onClick={() => setSourcePage(sourcePage - 1)}
                >
                  {t('action.previous')}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={(sourcePage + 1) * sources.data.size >= sources.data.total}
                  onClick={() => setSourcePage(sourcePage + 1)}
                >
                  {t('action.next')}
                </Button>
              </div>
            )}
          </>
        )
      )}
    </div>
  );
}
