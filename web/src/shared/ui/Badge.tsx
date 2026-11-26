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
  neutral:
    'border-[var(--color-border-subtle)] bg-[var(--color-bg-elevated)] text-[var(--color-text-secondary)]',
  accent:
    'border-[var(--color-accent-text)]/30 bg-[var(--color-accent-soft)] text-[var(--color-accent-text)]',
  success:
    'border-[var(--color-success)]/30 bg-[var(--color-success-soft)] text-[var(--color-success)]',
  warning:
    'border-[var(--color-warning)]/30 bg-[var(--color-warning-soft)] text-[var(--color-warning)]',
  danger:
    'border-[var(--color-danger)]/30 bg-[var(--color-danger-soft)] text-[var(--color-danger)]',
  info: 'border-[var(--color-info)]/30 bg-[var(--color-info-soft)] text-[var(--color-info)]',
  accommodation:
    'border-[var(--color-category-accommodation)]/30 bg-[var(--color-category-accommodation-soft)] text-[var(--color-category-accommodation)]',
  transportation:
    'border-[var(--color-category-transportation)]/30 bg-[var(--color-category-transportation-soft)] text-[var(--color-category-transportation)]',
  food: 'border-[var(--color-category-food)]/30 bg-[var(--color-category-food-soft)] text-[var(--color-category-food)]',
  leisure:
    'border-[var(--color-category-leisure)]/30 bg-[var(--color-category-leisure-soft)] text-[var(--color-category-leisure)]',
  other:
    'border-[var(--color-category-other)]/30 bg-[var(--color-category-other-soft)] text-[var(--color-category-other)]',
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
