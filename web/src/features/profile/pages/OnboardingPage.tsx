import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, ArrowRight, Check, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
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
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmDialog,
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
  BirthAndMobilityFields,
  TravelInterestsFields,
  TravelPaceFields,
} from '../ui/ProfilePreferencesFields';

type OnboardingStep = 1 | 2 | 3;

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
  });

  const noteValue = useWatch({ control, name: 'mobilityAccessibilityNote' }) ?? '';

  const { isPromptOpen, confirmLeave, cancelLeave, allowNextNavigation } = useUnsavedChangesGuard({
    isDirty,
  });

  if (profileQuery.isLoading) {
    return (
      <section
        role="status"
        aria-label="Carregando onboarding"
        className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6"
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
    setSubmitError(null);
    if (step === 1) {
      const valid = await trigger([
        'birthDate',
        'mobilityAccessibility',
        'mobilityAccessibilityNote',
      ]);
      if (!valid) {
        return;
      }
      setStep(2);
      return;
    }
    if (step === 2) {
      setStep(3);
    }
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
      allowNextNavigation();
      navigate(returnTo, { replace: true });
    } catch (error) {
      setSubmitError(getProfileSaveErrorMessage(error));
    }
  }

  async function handleComplete(values: ProfileFormValues) {
    setSubmitError(null);
    try {
      await updateMutation.mutateAsync(toUpdateProfilePayload(values, 'complete'));
      allowNextNavigation();
      navigate(returnTo, { replace: true });
    } catch (error) {
      setSubmitError(getProfileSaveErrorMessage(error));
    }
  }

  const meta = STEP_META[step];
  const progressPercent = step === 1 ? '33%' : step === 2 ? '66%' : '100%';

  return (
    <section className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6">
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
          onClick={() => {
            void handleSkip();
          }}
        >
          Pular por agora
        </Button>
      </div>

      <div className="space-y-2" aria-label={`Passo ${step} de 3`}>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-text-secondary">
          <span>Passo {step} de 3</span>
          <span>{meta.title}</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-bg-elevated">
          <div
            className="h-full rounded-full bg-accent-solid transition-all duration-200 motion-reduce:transition-none"
            style={{ width: progressPercent }}
          />
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle as="h2" className="font-display text-xl font-semibold">
            {meta.title}
          </CardTitle>
          <CardDescription>{meta.subtitle}</CardDescription>
        </CardHeader>

        <CardContent>
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              if (step < 3) {
                void handleNextStep();
                return;
              }
              void handleSubmit(handleComplete)(event);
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

            {step === 1 ? (
              <BirthAndMobilityFields
                register={register}
                control={control}
                errors={errors}
                noteValue={noteValue}
                todayIso={todayIso}
                disabled={updateMutation.isPending}
              />
            ) : null}

            {step === 2 ? (
              <TravelInterestsFields
                control={control}
                errors={errors}
                disabled={updateMutation.isPending}
              />
            ) : null}

            {step === 3 ? (
              <TravelPaceFields
                control={control}
                errors={errors}
                disabled={updateMutation.isPending}
              />
            ) : null}

            <div className="flex flex-col-reverse gap-3 border-t border-border-subtle pt-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                {step > 1 ? (
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={updateMutation.isPending}
                    leftIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => {
                      setSubmitError(null);
                      setStep((current) => (current === 3 ? 2 : 1));
                    }}
                  >
                    Voltar
                  </Button>
                ) : null}
              </div>

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
                <Button
                  type="button"
                  variant="ghost"
                  disabled={updateMutation.isPending}
                  onClick={() => {
                    void handleSkip();
                  }}
                >
                  Pular por agora
                </Button>

                {step < 3 ? (
                  <Button
                    key="onboarding-next"
                    type="button"
                    variant="primary"
                    disabled={updateMutation.isPending}
                    rightIcon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => {
                      void handleNextStep();
                    }}
                  >
                    Próximo
                  </Button>
                ) : (
                  <Button
                    key="onboarding-submit"
                    type="submit"
                    variant="primary"
                    isLoading={updateMutation.isPending}
                    leftIcon={<Check className="h-4 w-4" aria-hidden="true" />}
                  >
                    Concluir perfil
                  </Button>
                )}
              </div>
            </div>
          </form>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={isPromptOpen}
        onOpenChange={(open) => {
          if (!open) {
            cancelLeave();
          }
        }}
        title="Sair do onboarding?"
        description="Você já preencheu algumas preferências. Se sair agora sem concluir ou pular, essas escolhas não serão salvas."
        confirmLabel="Sair sem salvar"
        cancelLabel="Continuar"
        variant="danger"
        onConfirm={confirmLeave}
      />
    </section>
  );
}
