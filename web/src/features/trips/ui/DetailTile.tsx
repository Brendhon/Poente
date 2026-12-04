import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/shared/ui';

export interface DetailTileProps {
  icon: LucideIcon;
  label: string;
  children: ReactNode;
  valueClassName?: string;
}

/** Icon, caption, and value tile of the activity detail summary. */
export function DetailTile({ icon: Icon, label, children, valueClassName }: DetailTileProps) {
  return (
    <div className="flex items-start gap-2.5">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-accent-text" aria-hidden="true" />
      <div className="min-w-0">
        <p className="text-xs font-medium text-text-secondary">{label}</p>
        <p className={cn('text-sm text-text-primary', valueClassName)}>{children}</p>
      </div>
    </div>
  );
}
