import { BedDouble, Compass, Plane, Tag, Utensils } from 'lucide-react';
import type { ActivityType } from '../api/activities-api';

export interface ActivityCategoryIconProps {
  type: ActivityType;
  className?: string;
}

export function ActivityCategoryIcon({ type, className = 'h-4 w-4' }: ActivityCategoryIconProps) {
  switch (type) {
    case 'accommodation':
      return <BedDouble className={className} aria-hidden="true" />;
    case 'transportation':
      return <Plane className={className} aria-hidden="true" />;
    case 'food':
      return <Utensils className={className} aria-hidden="true" />;
    case 'leisure':
      return <Compass className={className} aria-hidden="true" />;
    case 'other':
      return <Tag className={className} aria-hidden="true" />;
  }
}
