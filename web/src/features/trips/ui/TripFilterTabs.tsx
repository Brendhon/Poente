import { cn } from '@/shared/ui';
import type { TripFilter } from '../api/trips-api';
import { TRIP_FILTER_OPTIONS } from '../model/trip-filters';

export interface TripFilterTabsProps {
  activeFilter: TripFilter;
  onChange: (filter: TripFilter) => void;
}

export function TripFilterTabs({ activeFilter, onChange }: TripFilterTabsProps) {
  return (
    <div
      role="group"
      aria-label="Filtrar viagens por status"
      className="flex flex-wrap items-center gap-2"
    >
      {TRIP_FILTER_OPTIONS.map((option) => {
        const isActive = option.value === activeFilter;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={isActive}
            onClick={() => onChange(option.value)}
            className={cn(
              'inline-flex min-h-11 cursor-pointer items-center justify-center rounded-full border px-4 py-2 text-sm font-medium',
              'transition-colors duration-150 motion-reduce:transition-none',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent-text)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-bg-canvas)]',
              isActive
                ? 'border-[var(--color-accent-text)]/45 bg-[var(--color-accent-soft)] text-[var(--color-accent-text)]'
                : 'border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:border-[var(--color-border-strong)] hover:text-[var(--color-text-primary)]',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
