import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Check } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useUnsavedChangesGuard } from '@/shared/hooks/useUnsavedChangesGuard';
import { ROUTES } from '@/shared/routes/routes';
import { useAuth } from '@/shared/session';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  Skeleton,
  StateFeedback,
} from '@/shared/ui';
import type { UserProfile } from '../api/profile-api';
import { useUpdateUserProfileMutation, useUserProfileQuery } from '../hooks/useProfileQueries';
import { getProfileLoadErrorMessage, getProfileSaveErrorMessage } from '../model/profile-errors';
import {
  createProfileFormSchema,
  getTodayLocalIsoDate,
  toProfileFormValues,
  toUpdateProfilePayload,
  type ProfileFormValues,
} from '../model/profile-form-schema';
import { AccountSettings } from '../ui/AccountSettings';
import {
  BirthAndMobilityFields,
  TravelInterestsFields,
  TravelPaceFields,
} from '../ui/ProfilePreferencesFields';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return '?';
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

interface ProfileSettingsFormProps {
  initialProfile: UserProfile;
  resetNavigationGuard: RefObject<boolean>;
}

function ProfileSettingsForm({ initialProfile, resetNavigationGuard }: ProfileSettingsFormProps) {
  const updateMutation = useUpdateUserProfileMutation();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccessMessage, setSubmitSuccessMessage] = useState<string | null>(null);

  const todayIso = useMemo(() => getTodayLocalIsoDate(), []);
  const schema = useMemo(() => createProfileFormSchema(todayIso), [todayIso]);

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(schema),
    defaultValues: toProfileFormValues(initialProfile),
  });

  const noteValue = useWatch({ control, name: 'mobilityAccessibilityNote' }) ?? '';

  const { isPromptOpen, confirmLeave, cancelLeave } = useUnsavedChangesGuard({
    isDirty,
    externalBypassRef: resetNavigationGuard,
    allowHashChanges: true,
  });

  async function onSubmit(values: ProfileFormValues) {
    setSubmitError(null);
    setSubmitSuccessMessage(null);
    try {
      const updated = await updateMutation.mutateAsync(toUpdateProfilePayload(values));
      reset(toProfileFormValues(updated));
      setSubmitSuccessMessage('Preferências de perfil salvas com sucesso.');
    } catch (error) {
      setSubmitError(getProfileSaveErrorMessage(error));
    }
  }

  return (
    <>
      <form
        noValidate
        onSubmit={(event) => {
          void handleSubmit(onSubmit)(event);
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

        {submitSuccessMessage ? (
          <div
            role="status"
            aria-live="polite"
            className="rounded-lg border border-success/35 bg-success-soft px-4 py-3 text-sm text-success"
          >
            {submitSuccessMessage}
          </div>
        ) : null}

        <Card id="mobility" className="scroll-mt-20">
          <CardHeader>
            <CardTitle as="h2" className="font-display text-lg font-semibold">
              Dados básicos e mobilidade
            </CardTitle>
            <CardDescription>
              Informações usadas para adaptar sugestões de ritmo e acessibilidade.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <BirthAndMobilityFields
              register={register}
              control={control}
              errors={errors}
              noteValue={noteValue}
              todayIso={todayIso}
              disabled={updateMutation.isPending}
            />
          </CardContent>
        </Card>

        <Card id="preferences" className="scroll-mt-20">
          <CardHeader>
            <CardTitle as="h2" className="font-display text-lg font-semibold">
              Interesses e ritmo de viagem
            </CardTitle>
            <CardDescription>
              Defina seus temas favoritos e a intensidade ideal dos seus dias.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <TravelInterestsFields
              control={control}
              errors={errors}
              disabled={updateMutation.isPending}
            />

            <div className="border-t border-border-subtle pt-6">
              <TravelPaceFields
                control={control}
                errors={errors}
                disabled={updateMutation.isPending}
              />
            </div>
          </CardContent>
        </Card>

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="secondary"
            disabled={!isDirty || updateMutation.isPending}
            onClick={() => {
              reset();
              setSubmitError(null);
              setSubmitSuccessMessage(null);
            }}
          >
            Descartar alterações
          </Button>
          <Button
            type="submit"
            variant="primary"
            isLoading={updateMutation.isPending}
            leftIcon={<Check className="h-4 w-4" aria-hidden="true" />}
          >
            Salvar preferências
          </Button>
        </div>
      </form>

      <ConfirmDialog
        open={isPromptOpen}
        onOpenChange={(open) => {
          if (!open) {
            cancelLeave();
          }
        }}
        title="Descartar alterações?"
        description="Você tem alterações não salvas no seu perfil. Se sair agora, essas mudanças serão perdidas."
        confirmLabel="Sair sem salvar"
        cancelLabel="Continuar editando"
        variant="danger"
        onConfirm={confirmLeave}
      />
    </>
  );
}

export function ProfileSettingsPage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const { hash } = useLocation();
  const profileQuery = useUserProfileQuery(Boolean(user));
  const [failedPictureUrl, setFailedPictureUrl] = useState<string | null>(null);
  const resetNavigationGuard = useRef(false);

  const showAvatarImage = Boolean(user?.pictureUrl) && failedPictureUrl !== user?.pictureUrl;

  useEffect(() => {
    if (hash) {
      document.getElementById(hash.slice(1))?.scrollIntoView?.();
    }
  }, [hash, profileQuery.isSuccess, user?.id]);

  function handleAccountDeleted() {
    resetNavigationGuard.current = true;
    signOut();
    void navigate(ROUTES.login, { replace: true, flushSync: true });
  }

  return (
    <section className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6">
      <div className="space-y-3">
        <Link
          to={ROUTES.home}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-medium text-text-secondary transition-colors hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text focus-visible:ring-offset-2 focus-visible:ring-offset-bg-canvas motion-reduce:transition-none"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Voltar às viagens</span>
        </Link>

        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-text-primary md:text-3xl">
            Configurações
          </h1>
          <p className="mt-1 text-sm text-text-secondary">
            Gerencie suas preferências de viagem e sua conta.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <aside className="space-y-4 lg:sticky lg:top-20">
          {user ? (
            <Card variant="elevated">
              <CardContent className="flex items-center gap-4">
                {showAvatarImage && user.pictureUrl ? (
                  <img
                    src={user.pictureUrl}
                    alt=""
                    referrerPolicy="no-referrer"
                    onError={() => setFailedPictureUrl(user.pictureUrl)}
                    className="h-12 w-12 shrink-0 rounded-full border border-border-strong object-cover"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-accent-soft text-sm font-semibold text-accent-text"
                  >
                    {getInitials(user.name)}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-base font-medium text-text-primary">{user.name}</p>
                  <p className="truncate text-sm text-text-secondary">{user.email}</p>
                </div>
              </CardContent>
            </Card>
          ) : null}

          <nav aria-label="Seções de configurações" className="flex flex-wrap gap-2 lg:flex-col">
            {[
              ...(profileQuery.isSuccess
                ? [
                    ['mobility', 'Dados e mobilidade'],
                    ['preferences', 'Interesses e ritmo'],
                  ]
                : []),
              ['account', 'Conta'],
            ].map(([id, label]) => (
              <Link
                key={id}
                to={{ hash: `#${id}` }}
                className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm text-accent-text hover:bg-accent-soft"
              >
                {label}
              </Link>
            ))}
          </nav>
        </aside>
        <div className="min-w-0 space-y-6">
          {profileQuery.isLoading ? (
            <div role="status" aria-label="Carregando perfil" className="space-y-6">
              <Skeleton className="h-24 w-full rounded-xl" />
              <Skeleton className="h-80 w-full rounded-xl" />
            </div>
          ) : profileQuery.isError || !profileQuery.data ? (
            <StateFeedback
              variant="error"
              title="Não foi possível carregar seu perfil"
              description={getProfileLoadErrorMessage(profileQuery.error)}
              actionLabel="Tentar novamente"
              onAction={() => void profileQuery.refetch()}
            />
          ) : (
            <ProfileSettingsForm
              initialProfile={profileQuery.data}
              resetNavigationGuard={resetNavigationGuard}
            />
          )}
          {user ? (
            <AccountSettings key={user.id} user={user} onDeleted={handleAccountDeleted} />
          ) : null}
        </div>
      </div>
    </section>
  );
}
