import { ROUTES } from '@/shared/routes/routes';
import { BackLink } from '@/shared/ui';
import type { ItineraryDayDto } from '../api/activities-api';
import type { ItineraryView } from '../model/trip-workspace';
import { DayJumpNav } from './DayJumpNav';

interface TripWorkspaceHeaderProps {
  tripName: string;
  view: ItineraryView;
  days: readonly ItineraryDayDto[] | undefined;
  dayDate: string | undefined;
  onViewChange: (view: ItineraryView) => void;
  onDaySelect: (date: string) => void;
}

export function TripWorkspaceHeader({
  tripName,
  view,
  days,
  dayDate,
  onViewChange,
  onDaySelect,
}: TripWorkspaceHeaderProps) {
  return (
    <div className="sticky top-[var(--itinerary-sticky-top,calc(4rem+1px))] z-[5] flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 border-b border-border-subtle bg-bg-canvas py-1.5">
      <BackLink to={ROUTES.home} label="Voltar às minhas viagens" className="-ml-2" />
      <h1
        title={tripName}
        className="line-clamp-2 min-w-0 flex-1 wrap-anywhere font-display text-lg leading-tight font-semibold sm:text-2xl"
      >
        {tripName}
      </h1>
      {days && (
        <div role="group" aria-label="Visualização do roteiro" className="flex shrink-0 gap-0.5">
          {(['overview', 'agenda'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              aria-pressed={view === mode}
              onClick={() => onViewChange(mode)}
              className="min-h-11 rounded-lg px-2 text-sm font-medium text-text-secondary aria-pressed:bg-accent-soft aria-pressed:text-accent-text sm:px-3"
            >
              {mode === 'agenda' ? 'Agenda' : 'Visão geral'}
            </button>
          ))}
        </div>
      )}
      {view === 'agenda' && days && dayDate !== undefined && (
        <DayJumpNav presentation="menu" days={days} selected={dayDate} onSelect={onDaySelect} />
      )}
    </div>
  );
}
