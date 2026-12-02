import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ROUTES } from '@/shared/routes/routes';
import {
  Button,
  Card,
  CardContent,
  ConfirmDialog,
  Skeleton,
  StateFeedback,
  buttonVariants,
} from '@/shared/ui';
import { removeSavedTraveler, type SavedTraveler } from '../api/saved-travelers-api';
import { savedTravelerKeys, useSavedTravelers } from '../hooks/useSavedTravelers';
import { travelerPreferencesText } from './TravelerPreferenceFields';

export function SavedTravelersSection() {
  const [page, setPage] = useState(0);
  const [removing, setRemoving] = useState<SavedTraveler | null>(null);
  const query = useSavedTravelers(page);
  const cache = useQueryClient();
  const removeTrigger = useRef<HTMLButtonElement>(null);
  const addLink = useRef<HTMLAnchorElement>(null);
  const mutation = useMutation({
    mutationFn: removeSavedTraveler,
    onSuccess: async () => {
      if (page > 0 && query.data?.items.length === 1) setPage(page - 1);
      setRemoving(null);
      await cache.invalidateQueries({ queryKey: savedTravelerKeys.all });
      addLink.current?.focus();
    },
  });

  return (
    <Card id="saved-travelers" className="scroll-mt-24">
      <CardContent className="space-y-4 pt-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold">Viajantes salvos</h2>
          <Link
            ref={addLink}
            className={buttonVariants({ variant: 'secondary' })}
            to={ROUTES.savedTravelerNew}
          >
            Cadastrar pessoa
          </Link>
        </div>
        {query.isLoading ? (
          <div role="status" aria-label="Carregando viajantes salvos">
            <Skeleton className="h-24 w-full" />
          </div>
        ) : query.isError ? (
          <StateFeedback
            variant="error"
            title="Não foi possível carregar os viajantes salvos"
            actionLabel="Tentar novamente"
            onAction={() => void query.refetch()}
          />
        ) : (
          <>
            {query.data?.self && (
              <div className="rounded-lg border border-border-subtle p-3 text-sm">
                <p className="font-medium">Eu</p>
                <p className="wrap-anywhere text-text-secondary">
                  Usa o nome e as preferências do seu perfil.
                </p>
              </div>
            )}
            {query.data?.items.length ? (
              <ul className="divide-y divide-border-subtle">
                {query.data.items.map((person) => (
                  <li
                    key={person.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2"
                  >
                    <div className="min-w-0 flex-1 basis-32 wrap-anywhere">
                      <p className="text-sm font-medium">{person.details.name}</p>
                      <p className="text-xs text-text-secondary">
                        {travelerPreferencesText(person.details)}
                      </p>
                    </div>
                    <Link
                      aria-label={`Editar ${person.details.name}`}
                      className={buttonVariants({ variant: 'ghost' })}
                      to={ROUTES.savedTravelerEdit(person.id)}
                    >
                      Editar
                    </Link>
                    <Button
                      variant="ghost"
                      aria-label={`Remover ${person.details.name}`}
                      onClick={(event) => {
                        removeTrigger.current = event.currentTarget;
                        mutation.reset();
                        setRemoving(person);
                      }}
                    >
                      Remover
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-text-secondary">
                Cadastre acompanhantes para reaproveitar suas preferências nas próximas viagens.
              </p>
            )}
            {query.data && (page > 0 || query.data.total > query.data.size) && (
              <div className="flex gap-2">
                <Button variant="secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>
                  Anterior
                </Button>
                <Button
                  variant="secondary"
                  disabled={(page + 1) * query.data.size >= query.data.total}
                  onClick={() => setPage(page + 1)}
                >
                  Próxima
                </Button>
              </div>
            )}
          </>
        )}
        {removing && (
          <ConfirmDialog
            open
            onOpenChange={(open) => {
              if (!open) {
                setRemoving(null);
                requestAnimationFrame(() => removeTrigger.current?.focus());
              }
            }}
            title="Remover dos viajantes salvos?"
            description={`${removing.details.name} continuará nas viagens em que já foi adicionado.`}
            confirmLabel="Remover dos salvos"
            isConfirming={mutation.isPending}
            onConfirm={() => mutation.mutate(removing.id)}
          >
            {mutation.isError && (
              <p role="alert" className="mt-3 text-sm text-danger">
                Não foi possível remover. Tente novamente.
              </p>
            )}
          </ConfirmDialog>
        )}
      </CardContent>
    </Card>
  );
}
