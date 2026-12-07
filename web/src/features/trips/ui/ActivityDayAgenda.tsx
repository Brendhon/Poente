import { useActiveLocale } from '@/shared/i18n';
import { useTripItineraryQuery } from '../hooks/useActivitiesQueries';
import { dayActivities } from '../model/day-activities';
import {
  formatItineraryDayHeading,
  getBannerDayRoleLabel,
  formatActivityTimeRange,
} from '../model/itinerary-formatters';

interface Props {
  tripId: string;
  date: string;
  activityId?: string;
}

export function ActivityDayAgenda({ tripId, date, activityId }: Props) {
  const locale = useActiveLocale();
  const query = useTripItineraryQuery(tripId);
  const day = query.data?.days.find((item) => item.date === date);
  const items = day ? dayActivities(day, ['timed', 'banners', 'untimed']) : [];
  const content = (
    <div className="space-y-3 text-sm">
      {date && (
        <p className="capitalize text-text-secondary">
          {formatItineraryDayHeading(date, locale).fullLabel}
        </p>
      )}
      {query.isError ? (
        <button type="button" className="text-accent-text" onClick={() => void query.refetch()}>
          Recarregar agenda
        </button>
      ) : query.isLoading ? (
        <p>Carregando agenda…</p>
      ) : !day ? (
        <p>Selecione uma data da viagem.</p>
      ) : items.length ? (
        <ul className="divide-y divide-border-subtle">
          {items.map((item) => (
            <li key={item.id} className="space-y-1 py-2">
              <p className="text-xs tabular-nums text-text-secondary">
                {item.startDate !== item.endDate
                  ? getBannerDayRoleLabel(item, date)
                  : formatActivityTimeRange(item.startTime, item.endTime)}
                {item.startDate !== item.endDate &&
                  date === item.startDate &&
                  item.startTime &&
                  ` · ${item.startTime}`}
                {item.startDate !== item.endDate &&
                  date === item.endDate &&
                  item.endTime &&
                  ` · ${item.endTime}`}
              </p>
              <p className="wrap-anywhere">{item.title}</p>
              {item.id === activityId && (
                <span className="text-xs text-accent-text">Em edição</span>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p>Nenhuma atividade neste dia.</p>
      )}
    </div>
  );
  return (
    <aside
      aria-label="Agenda da data escolhida"
      className="min-w-0 rounded-xl border border-border-subtle bg-bg-elevated/50 p-4 lg:sticky lg:top-20 lg:max-h-[75dvh] lg:overflow-auto"
    >
      <details className="lg:hidden">
        <summary className="cursor-pointer py-2 text-sm font-medium">Ver agenda deste dia</summary>
        {content}
      </details>
      <div className="hidden space-y-2 lg:block">
        <h2 className="font-display text-lg">Agenda do dia</h2>
        {content}
      </div>
    </aside>
  );
}
