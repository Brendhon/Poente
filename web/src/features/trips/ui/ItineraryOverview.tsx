import { Link } from 'react-router-dom';
import { formatBudgetAmount } from '@/shared/format/budget-amount';
import { useActiveLocale } from '@/shared/i18n';
import { ROUTES } from '@/shared/routes/routes';
import type { ItineraryDayDto } from '../api/activities-api';
import { dayActivities } from '../model/day-activities';
import { ActivityStatusBadge } from './ActivityStatus';
import { formatDurationMinutes, formatItineraryDayHeading } from '../model/itinerary-formatters';

interface Props {
  tripId: string;
  days: readonly ItineraryDayDto[];
  currency: string;
  openDay: (date: string) => void;
}

export function ItineraryOverview({ tripId, days, currency, openDay }: Props) {
  const locale = useActiveLocale();
  return (
    <div className="grid grid-cols-1 gap-4 @xl:grid-cols-2 @4xl:grid-cols-3">
      {days.map((day) => {
        const items = dayActivities(day, ['timed', 'untimed', 'banners']);
        return (
          <article
            key={day.date}
            className="relative min-w-0 rounded-xl border border-border-subtle bg-bg-surface p-5 hover:border-border-strong"
          >
            <h2 className="font-display text-xl">
              <button
                id={`overview-${day.date}`}
                type="button"
                className="text-left after:absolute after:inset-0 after:rounded-xl"
                onClick={() => openDay(day.date)}
              >
                Dia {day.dayNumber}{' '}
                <span className="block font-sans text-sm capitalize text-text-secondary">
                  {formatItineraryDayHeading(day.date, locale).fullLabel}
                </span>
              </button>
            </h2>
            <div className="my-3 flex flex-wrap gap-2 text-xs">
              {day.dailyDurationMinutes > 0 && (
                <span>{formatDurationMinutes(day.dailyDurationMinutes)} planejadas</span>
              )}
              {day.hasTimeConflicts && (
                <strong className="text-warning">Conflito de horário</strong>
              )}
            </div>
            {items.length ? (
              <ul className="space-y-2 border-t border-border-subtle pt-3 text-sm">
                {items.slice(0, 2).map((item) => (
                  <li key={item.id} className="flex min-w-0 items-center gap-2">
                    <span className="min-w-0 flex-1 truncate">
                      {item.startTime && item.startDate === day.date && (
                        <span className="mr-2 tabular-nums text-text-secondary">
                          {item.startTime}
                        </span>
                      )}
                      {item.title}
                    </span>
                    {item.costAmount !== null ? (
                      <span className="shrink-0 whitespace-nowrap text-xs font-medium tabular-nums text-text-secondary">
                        ≈ {formatBudgetAmount(item.costAmount, currency, locale)}
                      </span>
                    ) : null}
                    <ActivityStatusBadge status={item.status} />
                  </li>
                ))}
                {items.length > 2 && (
                  <li className="text-xs text-text-secondary">
                    Mais {items.length - 2} no roteiro
                  </li>
                )}
              </ul>
            ) : (
              <>
                <p className="text-sm text-text-secondary">Dia livre</p>
                <Link
                  className="relative inline-flex min-h-11 items-center text-sm text-accent-text"
                  to={ROUTES.activityNew(tripId, { date: day.date })}
                  state={{ view: 'overview', day: day.date }}
                >
                  Adicionar atividade
                </Link>
              </>
            )}
          </article>
        );
      })}
    </div>
  );
}
