import type { ItineraryDayDto } from '../api/activities-api';
import { formatItineraryDayHeading } from '../model/itinerary-formatters';

interface Props {
  days: readonly ItineraryDayDto[];
  selected: string;
  onSelect: (date: string) => void;
}

export function DayJumpNav({ days, selected, onSelect }: Props) {
  return (
    <nav aria-label="Dias do roteiro" className="min-w-0 @4xl:sticky @4xl:top-20">
      <select
        aria-label="Selecionar dia"
        value={selected}
        onChange={(event) => onSelect(event.target.value)}
        className="min-h-11 w-full rounded-xl border border-border-subtle bg-bg-surface px-3 @4xl:hidden"
      >
        {days.map((day) => (
          <option key={day.date} value={day.date}>
            Dia {day.dayNumber} · {formatItineraryDayHeading(day.date).fullLabel}
            {day.hasTimeConflicts ? ' · Conflito' : ''}
          </option>
        ))}
      </select>
      <div className="hidden max-h-[75dvh] space-y-1 overflow-y-auto rounded-xl border border-border-subtle bg-bg-surface p-2 @4xl:block">
        {days.map((day) => (
          <button
            key={day.date}
            type="button"
            aria-current={selected === day.date ? 'date' : undefined}
            onClick={() => onSelect(day.date)}
            className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-3 text-left text-sm hover:bg-bg-elevated aria-[current=date]:bg-accent-soft aria-[current=date]:text-accent-text"
          >
            <span className="min-w-0 truncate">
              Dia {day.dayNumber} · {formatItineraryDayHeading(day.date).shortLabel}
            </span>
            {day.hasTimeConflicts && (
              <span className="shrink-0 text-xs text-warning">Conflito</span>
            )}
          </button>
        ))}
      </div>
    </nav>
  );
}
