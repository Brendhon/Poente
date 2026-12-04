import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { CalendarPlus, Ellipsis, Plus, Settings, Share2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ROUTES } from '@/shared/routes/routes';
import { Button, buttonVariants } from '@/shared/ui';
import type { ItineraryView } from '../model/trip-workspace';

const tripMenuItemClass =
  'flex min-h-11 cursor-pointer items-center gap-2 rounded-md px-3 text-sm text-text-primary outline-none data-highlighted:bg-bg-elevated data-highlighted:text-accent-text';

interface TripWorkspaceActionsProps {
  tripId: string;
  itinerarySearch: string;
  view: ItineraryView;
  dayDate: string | undefined;
}

export function TripWorkspaceActions({
  tripId,
  itinerarySearch,
  view,
  dayDate,
}: TripWorkspaceActionsProps) {
  return (
    <div className="flex flex-wrap items-center gap-2 @5xl:justify-end">
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <Button
            variant="secondary"
            className="px-3"
            aria-label="Mais ações da viagem"
            leftIcon={<Ellipsis className="h-4 w-4 shrink-0" aria-hidden="true" />}
          >
            Mais
          </Button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="end"
            sideOffset={8}
            collisionPadding={12}
            className="z-20 min-w-44 rounded-xl border border-border-strong bg-bg-surface p-1 shadow-xl"
          >
            <DropdownMenu.Item asChild className={tripMenuItemClass}>
              <Link to={{ pathname: ROUTES.tripCalendar(tripId), search: itinerarySearch }}>
                <CalendarPlus className="h-4 w-4 shrink-0" aria-hidden="true" />
                Adicionar à agenda
              </Link>
            </DropdownMenu.Item>
            <DropdownMenu.Item asChild className={tripMenuItemClass}>
              <Link to={{ pathname: ROUTES.tripEdit(tripId), search: itinerarySearch }}>
                <Settings className="h-4 w-4 shrink-0" aria-hidden="true" />
                Configurações
              </Link>
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
      <Link
        to={{ pathname: ROUTES.tripSharing(tripId), search: itinerarySearch }}
        className={buttonVariants({
          variant: 'secondary',
          className: 'min-h-11 px-3',
        })}
      >
        <Share2 className="h-4 w-4 shrink-0" aria-hidden="true" />
        Compartilhar
      </Link>
      <Link
        to={ROUTES.activityNew(tripId, { date: view === 'agenda' ? dayDate : undefined })}
        state={{ view, day: dayDate }}
        className={buttonVariants({
          variant: 'primary',
          className: 'w-full px-3 sm:w-auto',
        })}
      >
        <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Nova atividade</span>
      </Link>
    </div>
  );
}
