import type { ReactNode } from 'react';
import { AlertTriangle, Compass, SearchX } from 'lucide-react';
import { Button } from './Button';
import { cn } from './cn';

export type StateFeedbackVariant = 'error' | 'empty' | 'no-matches';

export interface StateFeedbackProps {
  variant: StateFeedbackVariant;
  title?: string;
  description?: string;
  icon?: ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  action?: ReactNode;
  className?: string;
}

interface VariantDefaults {
  title: string;
  description: string;
  actionLabel?: string;
  role: 'alert' | 'status';
  iconContainerClass: string;
  defaultIcon: ReactNode;
}

const VARIANT_DEFAULTS: Record<StateFeedbackVariant, VariantDefaults> = {
  error: {
    title: 'Não foi possível carregar os dados',
    description: 'Verifique sua conexão e tente novamente.',
    actionLabel: 'Tentar novamente',
    role: 'alert',
    iconContainerClass: 'bg-[var(--color-danger-soft)] text-[var(--color-danger)]',
    defaultIcon: <AlertTriangle className="h-6 w-6" aria-hidden="true" />,
  },
  empty: {
    title: 'Nenhum item por aqui ainda',
    description: 'Comece adicionando o primeiro registro para organizar sua viagem.',
    role: 'status',
    iconContainerClass: 'bg-[var(--color-accent-soft)] text-[var(--color-accent-text)]',
    defaultIcon: <Compass className="h-6 w-6" aria-hidden="true" />,
  },
  'no-matches': {
    title: 'Nenhum resultado encontrado',
    description: 'Nenhum item corresponde aos filtros ativos no momento.',
    actionLabel: 'Limpar filtros',
    role: 'status',
    iconContainerClass: 'bg-[var(--color-bg-elevated)] text-[var(--color-text-secondary)]',
    defaultIcon: <SearchX className="h-6 w-6" aria-hidden="true" />,
  },
};

export function StateFeedback({
  variant,
  title,
  description,
  icon,
  actionLabel,
  onAction,
  action,
  className,
}: StateFeedbackProps) {
  const defaults = VARIANT_DEFAULTS[variant];
  const resolvedTitle = title ?? defaults.title;
  const resolvedDescription = description ?? defaults.description;
  const resolvedActionLabel = actionLabel ?? defaults.actionLabel;

  return (
    <div
      role={defaults.role}
      className={cn(
        'flex flex-col items-center justify-center rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)]/70 px-6 py-10 text-center',
        className,
      )}
    >
      <div
        className={cn(
          'mb-4 flex h-12 w-12 items-center justify-center rounded-full',
          defaults.iconContainerClass,
        )}
      >
        {icon ?? defaults.defaultIcon}
      </div>

      <h2 className="font-display text-lg font-semibold text-[var(--color-text-primary)]">
        {resolvedTitle}
      </h2>

      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-[var(--color-text-secondary)]">
        {resolvedDescription}
      </p>

      {action ? (
        <div className="mt-5">{action}</div>
      ) : onAction && resolvedActionLabel ? (
        <div className="mt-5">
          <Button variant={variant === 'empty' ? 'primary' : 'secondary'} onClick={onAction}>
            {resolvedActionLabel}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
