import { zodResolver } from '@hookform/resolvers/zod';
import { Sparkles } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useUnsavedChangesGuard } from '@/shared/hooks/useUnsavedChangesGuard';
import { ROUTES } from '@/shared/routes/routes';
import { useAuth } from '@/shared/session';
import {
  Button,
  buttonVariants,
  Card,
  CardContent,
  FormValidationSummary,
  UnsavedChangesDialog,
  Skeleton,
  StateFeedback,
} from '@/shared/ui';
import { useUpdateUserProfileMutation, useUserProfileQuery } from '../hooks/useProfileQueries';
import { getProfileLoadErrorMessage, getProfileSaveErrorMessage } from '../model/profile-errors';
import {
  createProfileFormSchema,
  DEFAULT_PROFILE_FORM_VALUES,
  getTodayLocalIsoDate,
  toUpdateProfilePayload,
  type ProfileFormValues,
} from '../model/profile-form-schema';
import { needsOnboarding } from '../model/profile-options';
import {
  OnboardingActions,
  OnboardingProgress,
  OnboardingStepHeader,
} from '../ui/OnboardingStepControls';
import {
  BirthAndMobilityFields,
  TravelInterestsFields,
  TravelPaceFields,
} from '../ui/ProfilePreferencesFields';

type OnboardingStep = 1 | 2 | 3;

const STEP_FIELDS = {
  1: ['birthDate', 'mobilityAccessibility', 'mobilityAccessibilityNote'],
  2: ['travelInterests'],
  3: ['preferredPace'],
} as const satisfies Record<OnboardingStep, readonly (keyof ProfileFormValues)[]>;

const STEP_META: Record<OnboardingStep, { title: string; subtitle: string }> = {
  1: {
    title: 'Sobre você e sua mobilidade',
    subtitle: 'Conte se há alguma preferência de ritmo físico ou acessibilidade nos passeios.',
  },
  2: {
    title: 'O que você mais gosta nas viagens',
    subtitle: 'Seus interesses ajudam a destacar lugares e roteiros que fazem sentido para você.',
  },
  3: {
    title: 'Qual ritmo combina com seu dia',
    subtitle: 'Você poderá ajustar qualquer preferência depois no seu perfil.',
  },
};

function sanitizeReturnTo(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.startsWith('/') || raw.startsWith('//')) {
    return ROUTES.home;
  }
  if (raw === ROUTES.onboarding || raw.startsWith(`${ROUTES.onboarding}?`)) {
    return ROUTES.home;
  }
  return raw;
}

export function OnboardingPage() {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const profileQuery = useUserProfileQuery(Boolean(user));
  const updateMutation = useUpdateUserProfileMutation();

  const idPrefix = useId();
  const [invalidAttempt, setInvalidAttempt] = useState(0);
  const [step, setStep] = useState<OnboardingStep>(1);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const todayIso = useMemo(() => getTodayLocalIsoDate(), []);
  const schema = useMemo(() => createProfileFormSchema(todayIso), [todayIso]);
  const returnTo = sanitizeReturnTo((location.state as { from?: unknown } | null)?.from);

  const {
    register,
    control,
    trigger,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(schema),
    defaultValues: DEFAULT_PROFILE_FORM_VALUES,
    shouldFocusError: false,
  });

  const noteValue = useWatch({ control, name: 'mobilityAccessibilityNote' }) ?? '';

  const guard = useUnsavedChangesGuard({
    isDirty,
  });

  if (profileQuery.isLoading) {
    return (
      <section
        role="status"
        aria-label="Carregando onboarding"
        className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6"
      >
        <div className="space-y-2">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-8 w-72" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <Skeleton className="h-96 w-full rounded-xl" />
      </section>
    );
  }

  if (profileQuery.isError) {
    return (
      <section className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center">
        <StateFeedback
          variant="error"
          title="Não foi possível carregar seu perfil"
          description={getProfileLoadErrorMessage(profileQuery.error)}
          action={
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Button
                variant="primary"
                onClick={() => {
                  void profileQuery.refetch();
                }}
              >
                Tentar novamente
              </Button>
              <Link to={returnTo} className={buttonVariants({ variant: 'secondary' })}>
                Ir para minhas viagens
              </Link>
            </div>
          }
        />
      </section>
    );
  }

  if (profileQuery.isSuccess && !needsOnboarding(profileQuery.data)) {
    return <Navigate to={returnTo} replace />;
  }

  async function handleNextStep() {
    if (step === 3 || updateMutation.isPending) return;
    setSubmitError(null);
    const valid = await trigger(STEP_FIELDS[step]);
    if (!valid) {
      setInvalidAttempt((count) => count + 1);
      return;
    }
    setStep(step === 1 ? 2 : 3);
  }

  async function handleSkip() {
    setSubmitError(null);
    try {
      await updateMutation.mutateAsync({
        birthDate: null,
        mobilityAccessibility: 'none',
        mobilityAccessibilityNote: null,
        travelInterests: [],
        preferredPace: null,
        onboardingAction: 'skip',
      });
      guard.allowNextNavigation();
      navigate(returnTo, { replace: true });
    } catch (error) {
      setSubmitError(getProfileSaveErrorMessage(error));
    }
  }

  async function handleComplete(values: ProfileFormValues) {
    setSubmitError(null);
    try {
      await updateMutation.mutateAsync(toUpdateProfilePayload(values, 'complete'));
      guard.allowNextNavigation();
      navigate(returnTo, { replace: true });
    } catch (error) {
      setSubmitError(getProfileSaveErrorMessage(error));
    }
  }

  const meta = STEP_META[step];
  const issues = STEP_FIELDS[step].flatMap((name) => {
    const message = errors[name]?.message;
    return message ? [{ id: `${idPrefix}-${name}`, message }] : [];
  });

  return (
    <section className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-xs font-medium text-accent-text">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Boas-vindas ao Poente</span>
          </div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-text-primary md:text-3xl">
            Personalize seu jeito de viajar
          </h1>
          <p className="text-sm text-text-secondary">
            Leva menos de um minuto e você pode pular ou editar tudo depois.
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          disabled={updateMutation.isPending}
          isLoading={
            updateMutation.isPending && updateMutation.variables?.onboardingAction === 'skip'
          }
          onClick={() => void handleSkip()}
        >
          Pular por agora
        </Button>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <div>
          <OnboardingProgress step={step} total={3} />
          <ol className="mt-4 hidden space-y-2 lg:block">
            {(['Mobilidade', 'Interesses', 'Ritmo'] as const).map((label, index) => (
              <li
                key={label}
                aria-current={step === index + 1 ? 'step' : undefined}
                className="rounded-lg px-3 py-2 text-sm text-text-secondary aria-[current=step]:bg-accent-soft aria-[current=step]:text-accent-text"
              >
                {index + 1}. {label}
              </li>
            ))}
          </ol>
        </div>

        <Card>
          <OnboardingStepHeader title={meta.title} subtitle={meta.subtitle} />

          <CardContent>
            <form
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                if (step < 3) {
                  void handleNextStep();
                  return;
                }
                if (updateMutation.isPending) return;
                void handleSubmit(handleComplete, (invalidFields) => {
                  const firstInvalidStep = ([1, 2, 3] as const).find((candidate) =>
                    STEP_FIELDS[candidate].some((name) => invalidFields[name]),
                  );
                  if (firstInvalidStep) setStep(firstInvalidStep);
                  setInvalidAttempt((count) => count + 1);
                })(event);
              }}
              className="space-y-6"
            >
              {submitError ? (
                <div
                  role="alert"
                  className="rounded-lg border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger"
                >
                  {submitError}
                </div>
              ) : null}

              <FormValidationSummary attempt={invalidAttempt} issues={issues} />

              {step === 1 ? (
                <BirthAndMobilityFields
                  register={register}
                  control={control}
                  errors={errors}
                  idPrefix={idPrefix}
                  noteValue={noteValue}
                  todayIso={todayIso}
                  disabled={updateMutation.isPending}
                />
              ) : null}

              {step === 2 ? (
                <TravelInterestsFields
                  control={control}
                  errors={errors}
                  idPrefix={idPrefix}
                  disabled={updateMutation.isPending}
                />
              ) : null}

              {step === 3 ? (
                <TravelPaceFields
                  control={control}
                  errors={errors}
                  idPrefix={idPrefix}
                  disabled={updateMutation.isPending}
                />
              ) : null}

              <OnboardingActions
                isLastStep={step === 3}
                isSaving={updateMutation.isPending}
                isCompleting={
                  updateMutation.isPending &&
                  updateMutation.variables?.onboardingAction === 'complete'
                }
                onBack={
                  step === 1
                    ? undefined
                    : () => {
                        setSubmitError(null);
                        setStep(step === 3 ? 2 : 1);
                      }
                }
              />
            </form>
          </CardContent>
        </Card>
      </div>
      <UnsavedChangesDialog
        guard={guard}
        title="Sair do onboarding?"
        description="Você já preencheu algumas preferências. Se sair agora sem concluir ou pular, essas escolhas não serão salvas."
        cancelLabel="Continuar"
      />
    </section>
  );
}
