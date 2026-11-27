import { AlertTriangle } from 'lucide-react';
import { cn } from '@/shared/ui';
import type { ItineraryDayDto } from '../api/activities-api';
import { formatItineraryDayHeading } from '../model/itinerary-formatters';

export interface DayJumpNavProps {
  days: readonly ItineraryDayDto[];
}

export function DayJumpNav({ days }: DayJumpNavProps) {
  if (days.length === 0) {
    return null;
  }

  function handleJumpToDay(date: string) {
    const target = document.getElementById(`day-${date}`);
    if (!target) {
      return;
    }
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
      block: 'start',
    });
  }

  return (
    <nav aria-label="Dias do roteiro" className="w-full max-w-full overflow-x-auto pb-1">
      <div className="flex w-max items-center gap-2">
        {days.map((day) => {
          const { shortLabel } = formatItineraryDayHeading(day.date);
          const itemCount = day.banners.length + day.untimedItems.length + day.timedItems.length;

          return (
            <button
              key={day.date}
              type="button"
              onClick={() => handleJumpToDay(day.date)}
              className={cn(
                'inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-medium',
                'transition-colors duration-150 motion-reduce:transition-none',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text focus-visible:ring-offset-2 focus-visible:ring-offset-bg-canvas',
                day.hasTimeConflicts
                  ? 'border-warning/45 bg-warning-soft text-warning hover:border-warning/70'
                  : 'border-border-subtle bg-bg-surface text-text-secondary hover:border-border-strong hover:text-text-primary',
              )}
            >
              <span className="font-semibold text-text-primary">Dia {day.dayNumber}</span>
              <span aria-hidden="true">·</span>
              <span>{shortLabel}</span>
              {day.hasTimeConflicts ? (
                <>
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-warning" aria-hidden="true" />
                  <span className="sr-only">(com conflito de horário)</span>
                </>
              ) : itemCount > 0 ? (
                <span className="rounded-full bg-bg-elevated px-1.5 py-0.5 text-[11px] leading-none text-text-secondary">
                  {itemCount}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
