import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useUnsavedChangesGuard } from '@/shared/hooks/useUnsavedChangesGuard';
import { ROUTES } from '@/shared/routes/routes';
import {
  Button,
  FormActions,
  PageHeader,
  Skeleton,
  StateFeedback,
  UnsavedChangesDialog,
  buttonVariants,
} from '@/shared/ui';
import { getSavedTraveler, saveTraveler, type TravelerDetails } from '../api/saved-travelers-api';
import { savedTravelerKeys } from '../hooks/useSavedTravelers';
import { MAX_TRAVEL_INTERESTS } from '../model/profile-form-schema';
import { getSavedTravelerErrorKey } from '../model/profile-errors';
import {
  MAX_TRAVEL_INTEREST_LENGTH,
  customTravelerInterests,
  parseTravelerInterests,
} from '../model/traveler-preferences';
import {
  TravelerPreferenceFields,
  type TravelerPreferenceSection,
} from '../ui/TravelerPreferenceFields';

const emptyDetails: TravelerDetails = { name: '', ageGroup: null, notes: null };
const back = `${ROUTES.profile}#saved-travelers`;

function SavedTravelerForm({ id, initial }: { id?: string; initial: TravelerDetails }) {
  const { t } = useTranslation(['profile', 'common']);
  const [details, setDetails] = useState(initial);
  const [section, setSection] = useState<TravelerPreferenceSection>('basics');
  const [interestText, setInterestText] = useState(
    customTravelerInterests(initial.travelInterests),
  );
  const [error, setError] = useState<
    'savedTravelers.interestLimit' | ReturnType<typeof getSavedTravelerErrorKey>
  >();
  const [nameMissing, setNameMissing] = useState(false);
  const name = useRef<HTMLInputElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const navigate = useNavigate();
  const cache = useQueryClient();
  const guard = useUnsavedChangesGuard({
    isDirty:
      details !== initial || interestText !== customTravelerInterests(initial.travelInterests),
  });
  const mutation = useMutation({ mutationFn: (value: TravelerDetails) => saveTraveler(value, id) });

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(undefined);
    const interests = parseTravelerInterests(interestText, details.travelInterests);
    if (!details.name.trim()) {
      setNameMissing(true);
      setSection('basics');
      requestAnimationFrame(() => name.current?.focus());
      return;
    }
    if (!interests) {
      setSection('preferences');
      setError('savedTravelers.interestLimit');
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    try {
      await mutation.mutateAsync({
        ...details,
        name: details.name.trim(),
        travelInterests: interests,
      });
      await cache.invalidateQueries({ queryKey: savedTravelerKeys.all });
      guard.allowNextNavigation();
      void navigate(back);
    } catch (cause) {
      setError(getSavedTravelerErrorKey(cause, 'saveError'));
    }
  }

  return (
    <>
      <form noValidate className="space-y-6" onSubmit={(event) => void submit(event)}>
        {error && (
          <p ref={errorRef} tabIndex={-1} role="alert" className="text-sm text-danger">
            {error === 'savedTravelers.interestLimit'
              ? t(error, {
                  maxInterests: MAX_TRAVEL_INTERESTS,
                  maxLength: MAX_TRAVEL_INTEREST_LENGTH,
                })
              : t(error)}
          </p>
        )}
        <TravelerPreferenceFields
          value={details}
          onChange={(value) => {
            setDetails(value);
            if (value.name.trim()) setNameMissing(false);
          }}
          interestText={interestText}
          onInterestChange={setInterestText}
          disabled={mutation.isPending}
          nameError={nameMissing ? t('savedTravelers.nameRequired') : undefined}
          nameInput={name}
          autoFocus={!id}
          section={section}
          onSectionChange={setSection}
          framed
        />
        <FormActions>
          <Link className={buttonVariants({ variant: 'secondary' })} to={back}>
            {t('common:actions.cancel')}
          </Link>
          <Button type="submit" isLoading={mutation.isPending}>
            {t('savedTravelers.save')}
          </Button>
        </FormActions>
      </form>
      <UnsavedChangesDialog guard={guard} />
    </>
  );
}

export function SavedTravelerFormPage() {
  const { t } = useTranslation(['profile', 'common']);
  const { travelerId = '' } = useParams();
  const query = useQuery({
    queryKey: savedTravelerKeys.item(travelerId),
    queryFn: ({ signal }) => getSavedTraveler(travelerId, signal),
    enabled: Boolean(travelerId),
  });
  return (
    <section className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6">
      <title>
        {t(travelerId ? 'savedTravelers.editDocumentTitle' : 'savedTravelers.createDocumentTitle')}
      </title>
      <PageHeader
        title={t(travelerId ? 'savedTravelers.edit' : 'savedTravelers.add')}
        back={{ to: back, label: t('savedTravelers.back') }}
      />
      {!travelerId ? (
        <SavedTravelerForm initial={emptyDetails} />
      ) : query.isLoading ? (
        <div role="status" aria-label={t('savedTravelers.loadingOne')}>
          <Skeleton className="h-48 w-full rounded-xl" />
        </div>
      ) : query.data ? (
        <SavedTravelerForm key={travelerId} id={travelerId} initial={query.data.details} />
      ) : (
        <StateFeedback
          variant="error"
          title={t('savedTravelers.loadOneError')}
          actionLabel={t('common:actions.retry')}
          description={t(getSavedTravelerErrorKey(query.error, 'loadDescription'))}
          onAction={() => void query.refetch()}
        />
      )}
    </section>
  );
}
