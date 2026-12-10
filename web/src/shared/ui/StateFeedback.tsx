import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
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
  actionKey?: 'actions.retry' | 'actions.clearFilters';
  role: 'alert' | 'status';
  iconContainerClass: string;
  defaultIcon: ReactNode;
}

const VARIANT_DEFAULTS: Record<StateFeedbackVariant, VariantDefaults> = {
  error: {
    actionKey: 'actions.retry',
    role: 'alert',
    iconContainerClass: 'bg-danger-soft text-danger',
    defaultIcon: <AlertTriangle className="h-6 w-6" aria-hidden="true" />,
  },
  empty: {
    role: 'status',
    iconContainerClass: 'bg-accent-soft text-accent-text',
    defaultIcon: <Compass className="h-6 w-6" aria-hidden="true" />,
  },
  'no-matches': {
    actionKey: 'actions.clearFilters',
    role: 'status',
    iconContainerClass: 'bg-bg-elevated text-text-secondary',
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
  const { t } = useTranslation();
  const defaults = VARIANT_DEFAULTS[variant];
  const resolvedTitle = title ?? t(`feedback.${variant}.title`);
  const resolvedDescription = description ?? t(`feedback.${variant}.description`);
  const resolvedActionLabel = actionLabel ?? (defaults.actionKey && t(defaults.actionKey));

  return (
    <div
      role={defaults.role}
      className={cn(
        'flex flex-col items-center justify-center rounded-xl border border-border-subtle bg-bg-surface/70 px-6 py-10 text-center',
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

      <h2 className="font-display text-lg font-semibold text-text-primary">{resolvedTitle}</h2>

      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-text-secondary">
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
