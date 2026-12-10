import { useTranslation } from 'react-i18next';
import { ArrowRight, Calendar, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useActiveLocale } from '@/shared/i18n';
import { ROUTES } from '@/shared/routes/routes';
import { Badge, Card, CardContent, CardFooter, CardHeader } from '@/shared/ui';
import type { TripDto } from '../api/trips-api';
import { countryDisplayName } from '../model/countries';
import { formatTripDateRange, formatTripDuration, getTripDurationDays } from '../model/trip-dates';
import { TripStatusBadge } from './TripStatusBadge';

export interface TripCardProps {
  trip: TripDto;
}

const MAX_VISIBLE_DESTINATIONS = 3;

export function TripCard({ trip }: TripCardProps) {
  const { t } = useTranslation('trips');
  const locale = useActiveLocale();
  const durationDays = getTripDurationDays(trip.startDate, trip.endDate);
  const dateRangeLabel = formatTripDateRange(trip.startDate, trip.endDate, locale);
  const visibleDestinations = trip.destinations.slice(0, MAX_VISIBLE_DESTINATIONS);
  const remainingCount = trip.destinations.length - visibleDestinations.length;

  return (
    <Link
      to={ROUTES.tripDetails(trip.id)}
      className="group block min-w-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text focus-visible:ring-offset-2 focus-visible:ring-offset-bg-canvas"
    >
      <Card variant="interactive" className="flex h-full min-w-0 flex-col">
        <CardHeader className="min-w-0 gap-3">
          <div className="flex items-start justify-between gap-2">
            <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-medium text-text-secondary">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-accent-text" aria-hidden="true" />
              <span className="wrap-anywhere">{countryDisplayName(trip.country, locale)}</span>
            </span>
            <TripStatusBadge status={trip.status} />
          </div>

          <h2 className="wrap-anywhere font-display text-lg font-semibold leading-snug text-text-primary group-hover:text-accent-text">
            {trip.name}
          </h2>
        </CardHeader>

        <CardContent className="flex min-w-0 flex-1 flex-col gap-3 pt-3">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-text-secondary">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{dateRangeLabel}</span>
            </span>
            <span aria-hidden="true">·</span>
            <span>{formatTripDuration(durationDays, locale)}</span>
          </div>

          {trip.description ? (
            <p className="line-clamp-2 wrap-anywhere text-sm leading-relaxed text-text-secondary">
              {trip.description}
            </p>
          ) : null}

          {visibleDestinations.length > 0 ? (
            <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
              {visibleDestinations.map((destination) => (
                <Badge key={destination} variant="neutral" size="sm" className="min-w-0 max-w-full">
                  <span className="truncate leading-normal">{destination}</span>
                </Badge>
              ))}
              {remainingCount > 0 ? (
                <Badge variant="neutral" size="sm">
                  +{remainingCount}
                </Badge>
              ) : null}
            </div>
          ) : null}
        </CardContent>

        <CardFooter className="justify-between text-xs font-medium text-text-secondary group-hover:text-text-primary">
          <span>{t('trip.openItinerary')}</span>
          <ArrowRight
            className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none"
            aria-hidden="true"
          />
        </CardFooter>
      </Card>
    </Link>
  );
}
