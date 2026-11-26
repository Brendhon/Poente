import type { HTMLAttributes } from 'react';
import { cn } from './cn';

export type CardVariant = 'default' | 'elevated' | 'interactive';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
}

const VARIANT_CLASSES: Record<CardVariant, string> = {
  default: 'border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)]',
  elevated: 'border-[var(--color-border-strong)] bg-[var(--color-bg-elevated)]',
  interactive:
    'border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] transition-colors duration-150 motion-reduce:transition-none hover:border-[var(--color-border-strong)] hover:bg-[var(--color-bg-elevated)]',
};

export function Card({ variant = 'default', className, ...props }: CardProps) {
  return (
    <div className={cn('rounded-xl border', VARIANT_CLASSES[variant], className)} {...props} />
  );
}

export function CardHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex flex-col gap-1.5 p-5 pb-0', className)} {...props} />;
}

export interface CardTitleProps extends HTMLAttributes<HTMLHeadingElement> {
  as?: 'h2' | 'h3' | 'h4';
}

export function CardTitle({ as: Heading = 'h3', className, ...props }: CardTitleProps) {
  return (
    <Heading
      className={cn('text-base font-medium text-[var(--color-text-primary)]', className)}
      {...props}
    />
  );
}

export function CardDescription({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      className={cn('text-sm leading-relaxed text-[var(--color-text-secondary)]', className)}
      {...props}
    />
  );
}

export function CardContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('p-5', className)} {...props} />;
}

export function CardFooter({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex items-center justify-end gap-2 border-t border-[var(--color-border-subtle)] px-5 py-3.5',
        className,
      )}
      {...props}
    />
  );
}
