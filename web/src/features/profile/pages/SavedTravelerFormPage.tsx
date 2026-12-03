import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useUnsavedChangesGuard } from '@/shared/hooks/useUnsavedChangesGuard';
import { ROUTES } from '@/shared/routes/routes';
import {
  Button,
  Card,
  CardContent,
  Skeleton,
  StateFeedback,
  UnsavedChangesDialog,
  buttonVariants,
} from '@/shared/ui';
import { getSavedTraveler, saveTraveler, type TravelerDetails } from '../api/saved-travelers-api';
import { savedTravelerKeys } from '../hooks/useSavedTravelers';
import { parseTravelerInterests } from '../model/traveler-preferences';
import { TravelerPreferenceFields } from '../ui/TravelerPreferenceFields';

const emptyDetails: TravelerDetails = { name: '', ageGroup: null, notes: null };
const back = `${ROUTES.profile}#saved-travelers`;

function SavedTravelerForm({ id, initial }: { id?: string; initial: TravelerDetails }) {
  const [details, setDetails] = useState(initial);
  const [interestText, setInterestText] = useState(initial.travelInterests?.join(', ') ?? '');
  const [error, setError] = useState<string>();
  const [nameError, setNameError] = useState<string>();
  const name = useRef<HTMLInputElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const navigate = useNavigate();
  const cache = useQueryClient();
  const guard = useUnsavedChangesGuard({
    isDirty: details !== initial || interestText !== (initial.travelInterests?.join(', ') ?? ''),
  });
  const mutation = useMutation({ mutationFn: (value: TravelerDetails) => saveTraveler(value, id) });

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(undefined);
    const interests = parseTravelerInterests(interestText);
    if (!details.name.trim()) {
      setNameError('Informe um nome ou apelido.');
      name.current?.focus();
      return;
    }
    if (!interests) {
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
    <Card>
      <CardContent className="pt-5">
        <form noValidate className="space-y-4" onSubmit={(event) => void submit(event)}>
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
          />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" isLoading={mutation.isPending}>
              Salvar pessoa
            </Button>
            <Link className={buttonVariants({ variant: 'secondary' })} to={back}>
              Cancelar
            </Link>
          </div>
        </form>
        <UnsavedChangesDialog guard={guard} />
      </CardContent>
    </Card>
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
    <section className="mx-auto w-full max-w-2xl space-y-4">
      <title>{travelerId ? 'Editar viajante · Poente' : 'Novo viajante · Poente'}</title>
      <Link className={buttonVariants({ variant: 'ghost' })} to={back}>
        Voltar aos viajantes salvos
      </Link>
      <h1 className="font-display text-2xl font-semibold">
        {travelerId ? 'Editar pessoa salva' : 'Cadastrar pessoa'}
      </h1>
      {!travelerId ? (
        <SavedTravelerForm initial={emptyDetails} />
      ) : query.isLoading ? (
        <div role="status" aria-label="Carregando pessoa salva">
          <Skeleton className="h-48 w-full" />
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
