import { ChevronLeft, ChevronRight, Plus, Sparkles } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { ROUTES } from '@/shared/routes/routes';
import { Button, buttonVariants, StateFeedback } from '@/shared/ui';
import type { TripFilter } from '../api/trips-api';
import { TRIPS_PAGE_SIZE, useTripsListQuery } from '../hooks/useTripsQueries';
import { getTripsLoadErrorMessage } from '../model/trip-errors';
import { parseTripFilter } from '../model/trip-filters';
import { TripCard } from '../ui/TripCard';
import { TripFilterTabs } from '../ui/TripFilterTabs';
import { TripListSkeleton } from '../ui/TripListSkeleton';

function parsePageParam(raw: string | null): number {
  if (!raw) {
    return 0;
  }
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 0) {
    return 0;
  }
  return parsed;
}

export function TripsDashboardPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const activeFilter = parseTripFilter(searchParams.get('filter'));
  const page = parsePageParam(searchParams.get('page'));
  const tripsQuery = useTripsListQuery(activeFilter, page);

  function updateQueryParams(nextFilter: TripFilter, nextPage: number) {
    const nextParams: Record<string, string> = {};
    if (nextFilter !== 'all') {
      nextParams.filter = nextFilter;
    }
    if (nextPage > 0) {
      nextParams.page = String(nextPage);
    }
    setSearchParams(nextParams);
  }

  function handleFilterChange(nextFilter: TripFilter) {
    updateQueryParams(nextFilter, 0);
  }

  function handlePageChange(nextPage: number) {
    updateQueryParams(activeFilter, Math.max(0, nextPage));
  }

  const items = tripsQuery.data?.items ?? [];
  const total = tripsQuery.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / TRIPS_PAGE_SIZE));
  const showPagination = !tripsQuery.isLoading && !tripsQuery.isError && total > TRIPS_PAGE_SIZE;

  return (
    <section className="flex flex-1 flex-col gap-6">
      <title>Minhas viagens · Poente</title>
      <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-[1fr_auto] lg:grid-cols-[auto_1fr_auto]">
        <div className="min-w-0 space-y-1.5">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-text-primary md:text-3xl">
            Minhas viagens
          </h1>
          <p className="text-sm leading-relaxed text-text-secondary">
            Organize viagens ativas, futuras e passadas em um só lugar.
          </p>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <Link
            to={ROUTES.assistant}
            className={buttonVariants({
              variant: 'secondary',
              className: 'w-full sm:w-auto',
            })}
          >
            <Sparkles className="h-4 w-4 shrink-0 text-accent-text" aria-hidden="true" />
            <span>Planejar com Atlas</span>
          </Link>
          <Link
            to={ROUTES.tripNew}
            className={buttonVariants({
              variant: 'primary',
              className: 'w-full sm:w-auto',
            })}
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Nova viagem</span>
          </Link>
        </div>
        <div className="sm:col-span-2 lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:justify-self-center">
          <TripFilterTabs activeFilter={activeFilter} onChange={handleFilterChange} />
        </div>
      </div>

      {tripsQuery.isLoading ? (
        <TripListSkeleton />
      ) : tripsQuery.isError ? (
        <StateFeedback
          variant="error"
          title="Não foi possível carregar suas viagens"
          description={getTripsLoadErrorMessage(tripsQuery.error)}
          actionLabel="Tentar novamente"
          onAction={() => {
            void tripsQuery.refetch();
          }}
        />
      ) : items.length === 0 && activeFilter === 'all' ? (
        <StateFeedback
          variant="empty"
          title="Você ainda não tem viagens"
          description="Crie sua primeira viagem para definir destino, datas e começar seu planejamento."
          action={
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <Link to={ROUTES.assistant} className={buttonVariants({ variant: 'secondary' })}>
                <Sparkles className="h-4 w-4 shrink-0 text-accent-text" aria-hidden="true" />
                <span>Planejar com Atlas</span>
              </Link>
              <Link to={ROUTES.tripNew} className={buttonVariants({ variant: 'primary' })}>
                <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Criar primeira viagem</span>
              </Link>
            </div>
          }
        />
      ) : items.length === 0 ? (
        <StateFeedback
          variant="no-matches"
          title="Nenhuma viagem encontrada neste filtro"
          description="Não há viagens correspondentes ao status selecionado no momento."
          actionLabel="Limpar filtros"
          onAction={() => handleFilterChange('all')}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {items.map((trip) => (
            <TripCard key={trip.id} trip={trip} />
          ))}
        </div>
      )}

      {showPagination ? (
        <nav
          aria-label="Paginação de viagens"
          className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-4"
        >
          <p className="text-xs text-text-secondary">
            Página {page + 1} de {totalPages}
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={page <= 0 || tripsQuery.isFetching}
              onClick={() => handlePageChange(page - 1)}
              leftIcon={<ChevronLeft className="h-4 w-4" aria-hidden="true" />}
            >
              Anterior
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={page + 1 >= totalPages || tripsQuery.isFetching}
              onClick={() => handlePageChange(page + 1)}
              rightIcon={<ChevronRight className="h-4 w-4" aria-hidden="true" />}
            >
              Próxima
            </Button>
          </div>
        </nav>
      ) : null}
    </section>
  );
}
