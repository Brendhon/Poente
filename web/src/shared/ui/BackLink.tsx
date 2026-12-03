import { ArrowLeft } from 'lucide-react';
import { Link, type To } from 'react-router-dom';
import { buttonVariants } from './Button';
import { cn } from './cn';

export interface BackLinkProps {
  to: To;
  /** Accessible name naming the destination, e.g. "Voltar ao roteiro". */
  label: string;
  className?: string;
}

/** Arrow-only back link; the destination shows as a hint on hover and keyboard focus. */
export function BackLink({ to, label, className }: BackLinkProps) {
  return (
    <Link
      to={to}
      aria-label={label}
      className={buttonVariants({
        variant: 'ghost',
        size: 'icon',
        className: cn('group relative text-text-secondary hover:text-text-primary', className),
      })}
    >
      <ArrowLeft className="h-5 w-5" aria-hidden="true" />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-full left-0 z-20 mt-1 rounded-md border border-border-subtle bg-bg-elevated px-2 py-1 text-xs font-medium whitespace-nowrap text-text-primary opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none"
      >
        {label}
      </span>
    </Link>
  );
}
