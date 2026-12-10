import { useTranslation } from 'react-i18next';
import { cn } from '@/shared/ui';
import type { TripFilter } from '../api/trips-api';
import { TRIP_FILTER_OPTIONS } from '../model/trip-filters';

export interface TripFilterTabsProps {
  activeFilter: TripFilter;
  onChange: (filter: TripFilter) => void;
}

export function TripFilterTabs({ activeFilter, onChange }: TripFilterTabsProps) {
  const { t } = useTranslation('trips');
  return (
    <div
      role="group"
      aria-label={t('trip.filterByStatus')}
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
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text focus-visible:ring-offset-2 focus-visible:ring-offset-bg-canvas',
              isActive
                ? 'border-accent-text/45 bg-accent-soft text-accent-text'
                : 'border-border-subtle bg-bg-surface text-text-secondary hover:border-border-strong hover:text-text-primary',
            )}
          >
            {t(`tripFilter.${option.value}`)}
          </button>
        );
      })}
    </div>
  );
}
