import { Calendar, MapPin, UsersRound } from 'lucide-react';
import { type ReactNode, useMemo } from 'react';
import { Link, useOutletContext, useParams } from 'react-router-dom';
import { ROUTES } from '@/shared/routes/routes';
import { Badge, buttonVariants, Skeleton, StateFeedback } from '@/shared/ui';
import { useTripItineraryQuery } from '../hooks/useActivitiesQueries';
import { useItineraryView } from '../hooks/useItineraryView';
import { useTripQuery, useTripTravelersQuery } from '../hooks/useTripsQueries';
import { formatTripDateRange, formatTripDuration, getTripDurationDays } from '../model/trip-dates';
import {
  getItineraryLoadErrorMessage,
  getTripsLoadErrorMessage,
  isTripMissingOrInvalidIdError,
} from '../model/trip-errors';
import { itineraryHasCosts, rosterSummary, selectedActivityContext } from '../model/trip-workspace';
import { ActivityDetailSheet } from '../ui/ActivityDetailSheet';
import { ItineraryOverview } from '../ui/ItineraryOverview';
import { DayJumpNav } from '../ui/DayJumpNav';
import { ItineraryDaySection } from '../ui/ItineraryDaySection';
import { TripExpensesDialog } from '../ui/TripExpensesDialog';
import { TripStatusBadge } from '../ui/TripStatusBadge';
import { TripWorkspaceActions } from '../ui/TripWorkspaceActions';
import { TripWorkspaceHeader } from '../ui/TripWorkspaceHeader';

export function TripWorkspacePage() {
  const { tripId = '' } = useParams();
  const atlasButton = useOutletContext<ReactNode>();
  const tripQuery = useTripQuery(tripId);
  const itineraryQuery = useTripItineraryQuery(tripId, Boolean(tripQuery.data));

  const rosterQuery = useTripTravelersQuery(tripId, Boolean(tripQuery.data));
  const roster = rosterQuery.data;
  const { travelerCount, travelerNames } = rosterSummary(roster);

  const itinerary = itineraryQuery.data;
  const {
    view,
    day,
    selectedActivityId,
    moveFeedback,
    showView,
    selectActivity,
    closeActivity,
    recordMove,
  } = useItineraryView({ tripId, itinerary });
  const hasCosts = itineraryHasCosts(itinerary);
  const selectedContext = useMemo(
    () => selectedActivityContext(itinerary, selectedActivityId),
    [itinerary, selectedActivityId],
  );

  if (tripQuery.isLoading || (tripQuery.data && itineraryQuery.isLoading)) {
    return (
      <section
        role="status"
        aria-label="Carregando roteiro da viagem"
        className="flex flex-1 flex-col gap-6"
      >
        <title>{tripQuery.data ? `${tripQuery.data.name} · Poente` : 'Viagem · Poente'}</title>
        <Skeleton className="h-6 w-36" />
        <div className="space-y-2">
          <Skeleton className="h-9 w-72" />
          <Skeleton className="h-4 w-56" />
        </div>
        <div className="flex gap-2 overflow-hidden">
          <Skeleton className="h-11 w-28 rounded-full" />
          <Skeleton className="h-11 w-28 rounded-full" />
          <Skeleton className="h-11 w-28 rounded-full" />
        </div>
        <Skeleton className="h-56 w-full rounded-xl" />
        <Skeleton className="h-56 w-full rounded-xl" />
      </section>
    );
  }

  if (tripQuery.isError || !tripQuery.data) {
    const isNotFound = isTripMissingOrInvalidIdError(tripQuery.error);

    return (
      <section className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center">
        <title>Viagem · Poente</title>
        {isNotFound ? (
          <StateFeedback
            variant="empty"
            title="Viagem não encontrada"
            description="Esta viagem não existe, foi removida ou não pertence à sua conta."
            action={
              <Link to={ROUTES.home} className={buttonVariants({ variant: 'primary' })}>
                Voltar às viagens
              </Link>
            }
          />
        ) : (
          <StateFeedback
            variant="error"
            title="Não foi possível carregar a viagem"
            description={getTripsLoadErrorMessage(tripQuery.error)}
            actionLabel="Tentar novamente"
            onAction={() => {
              void tripQuery.refetch();
            }}
          />
        )}
      </section>
    );
  }

  const trip = tripQuery.data;
  const durationDays = getTripDurationDays(trip.startDate, trip.endDate);
  const itineraryContext = new URLSearchParams({ view });
  if (day) itineraryContext.set('day', day.date);
  const itinerarySearch = `?${itineraryContext}`;

  return (
    <section className="@container flex min-w-0 flex-1 flex-col gap-5 pb-20">
      <title>{`${trip.name} · Poente`}</title>
      <TripWorkspaceHeader
        tripName={trip.name}
        view={view}
        days={itinerary?.days}
        dayDate={day?.date}
        onViewChange={(mode) => showView(mode, day?.date, true)}
        onDaySelect={(date) => showView('agenda', date)}
      />
      <div className="flex min-w-0 flex-col gap-3 @5xl:flex-row @5xl:items-end @5xl:justify-between">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <TripStatusBadge status={trip.status} size="md" />
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-accent-text" aria-hidden="true" />
              <span>{trip.country.name}</span>
            </span>
            <span aria-hidden="true" className="text-text-secondary">
              ·
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs text-text-secondary">
              <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                {formatTripDateRange(trip.startDate, trip.endDate)} (
                {formatTripDuration(durationDays)})
              </span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-3">
            <Link
              to={{ pathname: ROUTES.tripTravelers(trip.id), search: itinerarySearch }}
              className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-lg text-sm font-medium text-text-primary hover:text-accent-text"
            >
              <UsersRound className="size-4 shrink-0 text-accent-text" aria-hidden="true" />
              <span className="shrink-0">
                {travelerCount
                  ? `${travelerCount} ${travelerCount === 1 ? 'viajante' : 'viajantes'}`
                  : 'Viajantes'}
              </span>
              {travelerNames && (
                <span className="min-w-0 truncate font-normal text-text-secondary">
                  · {travelerNames}
                </span>
              )}
            </Link>

            {itinerary && (
              <TripExpensesDialog
                tripId={trip.id}
                currency={itinerary.budget.currency}
                total={hasCosts ? itinerary.budget.total : undefined}
                average={travelerCount > 0 ? itinerary.budget.averagePerTraveler : undefined}
                showTravelerLink={Boolean(roster) && travelerCount === 0}
                itinerarySearch={itinerarySearch}
                fractionDigits={trip.currencyFractionDigits ?? 2}
                expenses={itinerary.expenses ?? []}
              />
            )}
          </div>

          {(trip.description || trip.destinations.length > 0) && (
            <details className="min-w-0 max-w-full">
              <summary className="cursor-pointer text-sm text-text-secondary">
                Sobre a viagem
              </summary>
              {trip.description ? (
                <p className="mt-1.5 max-w-3xl whitespace-pre-line wrap-anywhere text-sm leading-relaxed text-text-secondary">
                  {trip.description}
                </p>
              ) : null}

              {trip.destinations.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 pt-1.5">
                  {trip.destinations.map((destination) => (
                    <Badge
                      key={destination}
                      variant="neutral"
                      size="sm"
                      className="min-w-0 max-w-full"
                    >
                      <span className="truncate leading-normal">{destination}</span>
                    </Badge>
                  ))}
                </div>
              ) : null}
            </details>
          )}
        </div>

        <TripWorkspaceActions
          tripId={trip.id}
          itinerarySearch={itinerarySearch}
          view={view}
          dayDate={day?.date}
        />
      </div>

      {!itinerary ? (
        <StateFeedback
          variant="error"
          title="Não foi possível carregar o roteiro"
          description={getItineraryLoadErrorMessage(itineraryQuery.error)}
          actionLabel="Tentar novamente"
          onAction={() => {
            void itineraryQuery.refetch();
          }}
        />
      ) : view === 'overview' ? (
        <ItineraryOverview
          tripId={trip.id}
          days={itinerary.days}
          currency={itinerary.budget.currency}
          openDay={(date) => showView('agenda', date)}
        />
      ) : (
        day && (
          <div className="grid min-w-0 items-start gap-4 @3xl:grid-cols-[12rem_minmax(0,1fr)] @3xl:[--itinerary-day-offset:4rem]">
            <DayJumpNav
              presentation="sidebar"
              days={itinerary.days}
              selected={day.date}
              onSelect={(date) => showView('agenda', date)}
            />
            <ItineraryDaySection
              tripId={trip.id}
              day={day}
              days={itinerary.days}
              currency={itinerary.budget.currency}
              movedActivities={
                moveFeedback?.date === day.date ? moveFeedback.activities : undefined
              }
              onMoved={recordMove}
              onSelectActivity={selectActivity}
            />
          </div>
        )
      )}

      {atlasButton}
      <ActivityDetailSheet
        key={selectedActivityId ?? 'closed'}
        tripId={trip.id}
        activityId={selectedActivityId}
        initialActivity={selectedContext.activity}
        currency={itinerary?.budget.currency}
        conflictWarning={selectedContext.conflictWarning}
        onClose={closeActivity}
      />
    </section>
  );
}
