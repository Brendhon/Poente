import { zodResolver } from '@hookform/resolvers/zod';
import { useId, useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useUnsavedChangesGuard } from '@/shared/hooks/useUnsavedChangesGuard';
import { ROUTES } from '@/shared/routes/routes';
import { useAuth } from '@/shared/session';
import {
  Button,
  buttonVariants,
  FormActions,
  FormValidationSummary,
  PageHeader,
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
  getProfileValidationIssues,
  ProfilePreferenceSections,
} from '../ui/ProfilePreferenceSections';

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
  const [submitError, setSubmitError] = useState<string | null>(null);

  const todayIso = useMemo(() => getTodayLocalIsoDate(), []);
  const schema = useMemo(() => createProfileFormSchema(todayIso), [todayIso]);
  const returnTo = sanitizeReturnTo((location.state as { from?: unknown } | null)?.from);

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(schema),
    defaultValues: DEFAULT_PROFILE_FORM_VALUES,
    shouldFocusError: false,
    mode: 'onBlur',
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
        <title>Boas-vindas · Poente</title>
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
        <title>Boas-vindas · Poente</title>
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

  async function handleSkip() {
    if (updateMutation.isPending) return;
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
    if (updateMutation.isPending) return;
    setSubmitError(null);
    try {
      await updateMutation.mutateAsync(toUpdateProfilePayload(values, 'complete'));
      guard.allowNextNavigation();
      navigate(returnTo, { replace: true });
    } catch (error) {
      setSubmitError(getProfileSaveErrorMessage(error));
    }
  }

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6">
      <title>Boas-vindas · Poente</title>
      <PageHeader
        title="Personalize seu jeito de viajar"
        description="Preencha o que quiser. Você pode editar suas preferências depois em Meu perfil."
        actions={
          <Button
            type="button"
            variant="secondary"
            disabled={updateMutation.isPending}
            isLoading={
              updateMutation.isPending && updateMutation.variables?.onboardingAction === 'skip'
            }
            onClick={() => void handleSkip()}
          >
            Pular por agora
          </Button>
        }
      />
      <form
        noValidate
        onSubmit={(event) =>
          void handleSubmit(handleComplete, () => setInvalidAttempt((value) => value + 1))(event)
        }
        className="space-y-5"
      >
        {submitError && (
          <div
            role="alert"
            className="rounded-lg border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger"
          >
            {submitError}
          </div>
        )}
        <FormValidationSummary
          attempt={invalidAttempt}
          issues={getProfileValidationIssues(errors, idPrefix)}
        />
        <ProfilePreferenceSections
          register={register}
          control={control}
          errors={errors}
          idPrefix={idPrefix}
          noteValue={noteValue}
          todayIso={todayIso}
          disabled={updateMutation.isPending}
        />
        <FormActions>
          <Button
            type="submit"
            disabled={updateMutation.isPending}
            isLoading={
              updateMutation.isPending && updateMutation.variables?.onboardingAction === 'complete'
            }
          >
            Salvar preferências
          </Button>
        </FormActions>
      </form>
      <UnsavedChangesDialog
        guard={guard}
        title="Sair do onboarding?"
        description="Você já preencheu algumas preferências. Se sair agora sem concluir ou pular, essas escolhas não serão salvas."
        cancelLabel="Continuar"
      />
    </section>
  );
}
