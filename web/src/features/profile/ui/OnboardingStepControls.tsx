import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Button, CardDescription, CardHeader } from '@/shared/ui';

export function OnboardingProgress({ step, total }: { step: number; total: number }) {
  return (
    <div className="space-y-2">
      <p aria-live="polite" aria-atomic="true" className="text-xs font-medium text-text-secondary">
        Passo {step} de {total}
      </p>
      <div aria-hidden="true" className="h-1.5 w-full overflow-hidden rounded-full bg-bg-elevated">
        <div
          className="h-full rounded-full bg-accent-solid"
          style={{ width: `${(step / total) * 100}%` }}
        />
      </div>
    </div>
  );
}

export function OnboardingStepHeader({ title, subtitle }: { title: string; subtitle: string }) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const previousTitle = useRef(title);

  useEffect(() => {
    if (previousTitle.current !== title) {
      previousTitle.current = title;
      titleRef.current?.focus();
    }
  }, [title]);

  return (
    <CardHeader>
      <h2
        ref={titleRef}
        tabIndex={-1}
        className="font-display text-xl font-semibold text-text-primary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent-text"
      >
        {title}
      </h2>
      <CardDescription>{subtitle}</CardDescription>
    </CardHeader>
  );
}

interface OnboardingActionsProps {
  isLastStep: boolean;
  isSaving: boolean;
  onBack?: () => void;
  isCompleting: boolean;
}

export function OnboardingActions({
  isLastStep,
  isSaving,
  isCompleting,
  onBack,
}: OnboardingActionsProps) {
  return (
    <div className="flex flex-col gap-2 border-t border-border-subtle pt-5 sm:flex-row sm:items-center">
      {onBack ? (
        <Button
          type="button"
          variant="secondary"
          disabled={isSaving}
          leftIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
          onClick={onBack}
          className="sm:mr-auto"
        >
          Voltar
        </Button>
      ) : null}
      <Button
        type="submit"
        variant="primary"
        disabled={isSaving}
        isLoading={isCompleting}
        className="sm:ml-auto"
        leftIcon={isLastStep ? <Check className="h-4 w-4" aria-hidden="true" /> : undefined}
        rightIcon={isLastStep ? undefined : <ArrowRight className="h-4 w-4" aria-hidden="true" />}
      >
        {isLastStep ? 'Concluir perfil' : 'Próximo'}
      </Button>
    </div>
  );
}
