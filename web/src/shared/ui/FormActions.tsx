import type { HTMLAttributes } from 'react';
import { cn } from './cn';

export interface FormActionsProps extends HTMLAttributes<HTMLDivElement> {
  /** Draws the top separator used below long forms; dialogs with short content can omit it. */
  divided?: boolean;
}

/**
 * Form action row. Render the secondary action first and the primary last: the primary sits on
 * the right on wide screens and on top when the row stacks on mobile.
 */
export function FormActions({ divided = true, className, ...props }: FormActionsProps) {
  return (
    <div
      className={cn(
        'flex flex-col-reverse gap-3 sm:flex-row sm:justify-end',
        divided && 'border-t border-border-subtle pt-4',
        className,
      )}
      {...props}
    />
  );
}
