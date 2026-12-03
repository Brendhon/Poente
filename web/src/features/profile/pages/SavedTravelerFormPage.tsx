import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type FormEvent } from 'react';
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
import { customTravelerInterests, parseTravelerInterests } from '../model/traveler-preferences';
import {
  TravelerPreferenceFields,
  type TravelerPreferenceSection,
} from '../ui/TravelerPreferenceFields';

const emptyDetails: TravelerDetails = { name: '', ageGroup: null, notes: null };
const back = `${ROUTES.profile}#saved-travelers`;

function SavedTravelerForm({ id, initial }: { id?: string; initial: TravelerDetails }) {
  const [details, setDetails] = useState(initial);
  const [section, setSection] = useState<TravelerPreferenceSection>('basics');
  const [interestText, setInterestText] = useState(
    customTravelerInterests(initial.travelInterests),
  );
  const [error, setError] = useState<string>();
  const [nameError, setNameError] = useState<string>();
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
      setNameError('Informe um nome ou apelido.');
      setSection('basics');
      requestAnimationFrame(() => name.current?.focus());
      return;
    }
    if (!interests) {
      setSection('preferences');
      setError('Use até 20 interesses, com no máximo 50 caracteres cada.');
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
    } catch {
      setError('Não foi possível salvar a pessoa. Tente novamente.');
    }
  }

  return (
    <>
      <form noValidate className="space-y-6" onSubmit={(event) => void submit(event)}>
        {error && (
          <p ref={errorRef} tabIndex={-1} role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <TravelerPreferenceFields
          value={details}
          onChange={(value) => {
            setDetails(value);
            if (value.name.trim()) setNameError(undefined);
          }}
          interestText={interestText}
          onInterestChange={setInterestText}
          disabled={mutation.isPending}
          nameError={nameError}
          nameInput={name}
          autoFocus={!id}
          section={section}
          onSectionChange={setSection}
          framed
        />
        <FormActions>
          <Link className={buttonVariants({ variant: 'secondary' })} to={back}>
            Cancelar
          </Link>
          <Button type="submit" isLoading={mutation.isPending}>
            Salvar pessoa
          </Button>
        </FormActions>
      </form>
      <UnsavedChangesDialog guard={guard} />
    </>
  );
}

export function SavedTravelerFormPage() {
  const { travelerId = '' } = useParams();
  const query = useQuery({
    queryKey: savedTravelerKeys.item(travelerId),
    queryFn: ({ signal }) => getSavedTraveler(travelerId, signal),
    enabled: Boolean(travelerId),
  });
  return (
    <section className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6">
      <title>{travelerId ? 'Editar viajante · Poente' : 'Novo viajante · Poente'}</title>
      <PageHeader
        title={travelerId ? 'Editar pessoa salva' : 'Cadastrar pessoa'}
        back={{ to: back, label: 'Voltar aos viajantes salvos' }}
      />
      {!travelerId ? (
        <SavedTravelerForm initial={emptyDetails} />
      ) : query.isLoading ? (
        <div role="status" aria-label="Carregando pessoa salva">
          <Skeleton className="h-48 w-full rounded-xl" />
        </div>
      ) : query.data ? (
        <SavedTravelerForm key={travelerId} id={travelerId} initial={query.data.details} />
      ) : (
        <StateFeedback
          variant="error"
          title="Não foi possível carregar a pessoa salva"
          actionLabel="Tentar novamente"
          onAction={() => void query.refetch()}
        />
      )}
    </section>
  );
}
