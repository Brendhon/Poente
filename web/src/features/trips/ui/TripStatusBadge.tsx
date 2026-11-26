import { CalendarClock, CheckCircle2, Compass } from 'lucide-react';
import { Badge, type BadgeSize } from '@/shared/ui';
import type { TripStatus } from '../api/trips-api';
import { TRIP_STATUS_META } from '../model/trip-filters';

export interface TripStatusBadgeProps {
  status: TripStatus;
  size?: BadgeSize;
}

const STATUS_ICONS = {
  active: Compass,
  future: CalendarClock,
  past: CheckCircle2,
} as const;

export function TripStatusBadge({ status, size = 'sm' }: TripStatusBadgeProps) {
  const meta = TRIP_STATUS_META[status];
  const Icon = STATUS_ICONS[status];

  return (
    <Badge variant={meta.variant} size={size}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
    </Badge>
  );
}
