import type { ReactNode } from 'react';
import type { To } from 'react-router-dom';
import { BackLink } from './BackLink';
import { cn } from './cn';

export interface PageHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  back?: { to: To; label: string };
  /** Page-level controls shown beside the title on wide screens and below it on mobile. */
  actions?: ReactNode;
  className?: string;
}

export function PageHeader({ title, description, back, actions, className }: PageHeaderProps) {
  return (
    <header className={cn('flex flex-wrap items-start gap-x-2 gap-y-3', className)}>
      {back ? <BackLink to={back.to} label={back.label} className="-ml-2 md:mt-0.5" /> : null}
      <div className="min-w-0 flex-1 basis-56 space-y-1 pt-1.5 md:pt-1">
        <h1 className="wrap-anywhere font-display text-2xl font-semibold tracking-tight text-text-primary md:text-3xl">
          {title}
        </h1>
        {description ? (
          <p className="wrap-anywhere text-sm leading-relaxed text-text-secondary">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}
