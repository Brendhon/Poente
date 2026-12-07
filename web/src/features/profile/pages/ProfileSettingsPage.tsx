import { zodResolver } from '@hookform/resolvers/zod';
import { Check } from 'lucide-react';
import { useId, useMemo, useRef, useState, type RefObject } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { useUnsavedChangesGuard } from '@/shared/hooks/useUnsavedChangesGuard';
import { ROUTES } from '@/shared/routes/routes';
import { useAuth } from '@/shared/session';
import {
  Button,
  ChoiceMenu,
  Card,
  CardContent,
  ConfirmDialog,
  FormActions,
  FormValidationSummary,
  PageHeader,
  SectionNav,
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
import { SavedTravelersSection } from '../ui/SavedTravelersSection';
import { AccountSettings } from '../ui/AccountSettings';
import { LanguageSettings } from '../ui/LanguageSettings';
import {
  getProfileValidationIssues,
  ProfilePreferenceSections,
} from '../ui/ProfilePreferenceSections';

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

const PROFILE_SECTION_VALUES = [
  'mobility',
  'preferences',
  'saved-travelers',
  'language',
  'account',
] as const;

type ProfileSection = (typeof PROFILE_SECTION_VALUES)[number];

const PROFILE_SECTION_LABELS: Record<Exclude<ProfileSection, 'language'>, string> = {
  mobility: 'Dados e mobilidade',
  preferences: 'Interesses e ritmo',
  'saved-travelers': 'Viajantes salvos',
  account: 'Conta',
};

interface ProfileSettingsFormProps {
  initialProfile: UserProfile;
  activeSection: 'mobility' | 'preferences' | null;
  onSelectSection: (section: string) => void;
  resetNavigationGuard: RefObject<boolean>;
}

function ProfileSettingsForm({
  initialProfile,
  activeSection,
  onSelectSection,
  resetNavigationGuard,
}: ProfileSettingsFormProps) {
  const updateMutation = useUpdateUserProfileMutation();
  const idPrefix = useId();
  const [invalidAttempt, setInvalidAttempt] = useState(0);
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
    shouldFocusError: false,
    mode: 'onBlur',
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

  function revealIssue(id: string) {
    const field = id.slice(idPrefix.length + 1);
    const section =
      field === 'birthDate' || field.startsWith('mobility') ? 'mobility' : 'preferences';
    if (section !== activeSection) onSelectSection(section);
  }

  return (
    <>
      <form
        hidden={!activeSection}
        noValidate
        onSubmit={(event) => {
          void handleSubmit(onSubmit, (validationErrors) => {
            const [firstIssue, ...remaining] = getProfileValidationIssues(
              validationErrors,
              idPrefix,
            );
            if (firstIssue && remaining.length === 0) revealIssue(firstIssue.id);
            setInvalidAttempt((value) => value + 1);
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

        {submitSuccessMessage ? (
          <div
            role="status"
            aria-live="polite"
            className="rounded-lg border border-success/35 bg-success-soft px-4 py-3 text-sm text-success"
          >
            {submitSuccessMessage}
          </div>
        ) : null}

        <FormValidationSummary
          attempt={invalidAttempt}
          issues={getProfileValidationIssues(errors, idPrefix)}
          onRevealIssue={revealIssue}
        />
        <ProfilePreferenceSections
          activeSection={activeSection}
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
        </FormActions>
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
  const { t } = useTranslation();
  const profileQuery = useUserProfileQuery(Boolean(user));
  const profileSections = PROFILE_SECTION_VALUES.map((value) => ({
    value,
    label: value === 'language' ? t('language.label') : PROFILE_SECTION_LABELS[value],
  }));
  const section: ProfileSection =
    PROFILE_SECTION_VALUES.find((value) => hash === `#${value}`) ?? 'preferences';
  const preferenceSection = section === 'mobility' || section === 'preferences' ? section : null;

  function selectSection(value: string) {
    void navigate({ hash: `#${value}` }, { flushSync: true, preventScrollReset: true });
  }
  const [failedPictureUrl, setFailedPictureUrl] = useState<string | null>(null);
  const resetNavigationGuard = useRef(false);

  const showAvatarImage = Boolean(user?.pictureUrl) && failedPictureUrl !== user?.pictureUrl;

  function handleAccountDeleted() {
    resetNavigationGuard.current = true;
    signOut();
    void navigate(ROUTES.login, { replace: true, flushSync: true });
  }

  return (
    <section className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6">
      <title>Meu perfil · Poente</title>
      <PageHeader
        title="Configurações"
        description="Gerencie suas preferências de viagem e sua conta."
        back={{ to: ROUTES.home, label: 'Voltar às minhas viagens' }}
      />

      <nav
        aria-label="Seção do perfil"
        className="sticky top-[calc(4rem+1px)] z-[5] bg-bg-canvas py-1 lg:hidden"
      >
        <ChoiceMenu
          label="Seção do perfil"
          options={profileSections}
          value={section}
          onChange={selectSection}
        />
      </nav>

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

          <SectionNav
            label="Seções de configurações"
            options={profileSections}
            value={section}
            onChange={selectSection}
            className="hidden lg:block"
          />
        </aside>
        <div className="min-w-0 space-y-6">
          {profileQuery.data ? (
            <ProfileSettingsForm
              initialProfile={profileQuery.data}
              activeSection={preferenceSection}
              onSelectSection={selectSection}
              resetNavigationGuard={resetNavigationGuard}
            />
          ) : (
            preferenceSection &&
            (profileQuery.isLoading ? (
              <div role="status" aria-label="Carregando perfil">
                <Skeleton className="h-64 w-full rounded-xl" />
              </div>
            ) : (
              <StateFeedback
                variant="error"
                title="Não foi possível carregar seu perfil"
                description={getProfileLoadErrorMessage(profileQuery.error)}
                actionLabel="Tentar novamente"
                onAction={() => void profileQuery.refetch()}
              />
            ))
          )}
          {user && section === 'saved-travelers' ? <SavedTravelersSection /> : null}
          {user && section === 'language' ? <LanguageSettings /> : null}
          {user && section === 'account' ? (
            <AccountSettings key={user.id} user={user} onDeleted={handleAccountDeleted} />
          ) : null}
        </div>
      </div>
    </section>
  );
}
