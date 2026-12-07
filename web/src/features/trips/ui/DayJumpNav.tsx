import { useActiveLocale } from '@/shared/i18n';
import { buttonVariants, ChoiceMenu } from '@/shared/ui';
import type { ItineraryDayDto } from '../api/activities-api';
import { formatItineraryDayHeading } from '../model/itinerary-formatters';

interface Props {
  presentation: 'sidebar' | 'menu';
  days: readonly ItineraryDayDto[];
  selected: string;
  onSelect: (date: string) => void;
}

export function DayJumpNav({ presentation, days, selected, onSelect }: Props) {
  const locale = useActiveLocale();
  if (presentation === 'sidebar') {
    return (
      <nav
        aria-label="Dias da agenda"
        className="sticky top-[calc(var(--itinerary-sticky-top,4rem)+4rem)] hidden max-h-[calc(100dvh-var(--itinerary-sticky-top,4rem)-5rem)] space-y-1 overflow-y-auto rounded-xl border border-border-subtle bg-bg-surface p-2 @3xl:block"
      >
        {days.map((day) => (
          <button
            key={day.date}
            type="button"
            aria-current={selected === day.date ? 'date' : undefined}
            onClick={() => onSelect(day.date)}
            className={buttonVariants({
              variant: 'ghost',
              className:
                'w-full justify-start gap-2 px-2 text-left aria-[current=date]:bg-accent-soft aria-[current=date]:text-accent-text',
            })}
          >
            Dia {day.dayNumber}
            <span className="ml-auto text-xs text-text-secondary">
              {formatItineraryDayHeading(day.date, locale).shortLabel}
            </span>
            {day.hasTimeConflicts && <span className="sr-only">Conflito de horário</span>}
          </button>
        ))}
      </nav>
    );
  }

  return (
    <nav aria-label="Dias do roteiro" className="w-full min-w-0 @3xl:hidden">
      <ChoiceMenu
        label="Selecionar dia"
        value={selected}
        onChange={onSelect}
        options={days.map((day) => ({
          value: day.date,
          label: `Dia ${day.dayNumber} · ${formatItineraryDayHeading(day.date, locale).fullLabel}${day.hasTimeConflicts ? ' · Conflito' : ''}`,
        }))}
      />
    </nav>
  );
}
