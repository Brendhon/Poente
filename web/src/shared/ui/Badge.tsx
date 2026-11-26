import type { HTMLAttributes } from 'react';
import { cn } from './cn';

export type BadgeVariant =
  | 'neutral'
  | 'accent'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'accommodation'
  | 'transportation'
  | 'food'
  | 'leisure'
  | 'other';

export type BadgeSize = 'sm' | 'md';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  size?: BadgeSize;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  neutral: 'border-border-subtle bg-bg-elevated text-text-secondary',
  accent: 'border-accent-text/30 bg-accent-soft text-accent-text',
  success: 'border-success/30 bg-success-soft text-success',
  warning: 'border-warning/30 bg-warning-soft text-warning',
  danger: 'border-danger/30 bg-danger-soft text-danger',
  info: 'border-info/30 bg-info-soft text-info',
  accommodation:
    'border-category-accommodation/30 bg-category-accommodation-soft text-category-accommodation',
  transportation:
    'border-category-transportation/30 bg-category-transportation-soft text-category-transportation',
  food: 'border-category-food/30 bg-category-food-soft text-category-food',
  leisure: 'border-category-leisure/30 bg-category-leisure-soft text-category-leisure',
  other: 'border-category-other/30 bg-category-other-soft text-category-other',
};

const SIZE_CLASSES: Record<BadgeSize, string> = {
  sm: 'px-2.5 py-0.5 text-xs gap-1',
  md: 'px-3 py-1 text-xs gap-1.5',
};

export function Badge({ variant = 'neutral', size = 'md', className, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border font-medium leading-none',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      )}
      {...props}
    />
  );
}
