import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { Ellipsis, UsersRound } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { travelerPreferencesText } from '@/features/profile';
import { Button, ConfirmDialog } from '@/shared/ui';
import type { DraftTraveler } from '../api/trips-api';
import { getTravelerSaveErrorMessage } from '../model/trip-errors';
import { TravelerRoster, type TravelerRosterProps } from './TravelerRoster';

interface Props extends TravelerRosterProps<Promise<void>> {
  tripId: string;
  countSettings?: ReactNode;
  onRemove: (id: string) => Promise<void>;
}

export function PersistedTravelerRoster({ countSettings, onRemove, ...roster }: Props) {
  const [removing, setRemoving] = useState<DraftTraveler | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [removePending, setRemovePending] = useState(false);
  const addButton = useRef<HTMLButtonElement>(null);
  const removeButton = useRef<HTMLButtonElement>(null);
  const total = roster.travelers.length + (roster.manualCount ?? 0);

  async function handleRemove() {
    if (!removing || removePending) return;
    setRemovePending(true);
    setRemoveError(null);
    try {
      await onRemove(removing.id);
      setRemoving(null);
      requestAnimationFrame(() => addButton.current?.focus());
    } catch (error) {
      setRemoveError(getTravelerSaveErrorMessage(error));
    } finally {
      setRemovePending(false);
    }
  }

  return (
    <TravelerRoster
      {...roster}
      addButton={addButton}
      addLabel="Adicionar viajantes"
      addVariant="primary"
      summaryClassName="text-base font-semibold"
      disableRowActions={removePending}
      preferencesText={(traveler) =>
        travelerPreferencesText({
          name: traveler.name,
          ageGroup: traveler.ageGroup,
          preferredPace: traveler.preferredPace,
          mobilityAccessibility: traveler.mobilityAccessibility,
          notes: null,
        })
      }
      renderRowActions={(traveler) => (
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={roster.disabled || removePending}
              aria-label={`Mais ações para ${traveler.name}`}
              onFocus={(event) => {
                removeButton.current = event.currentTarget;
              }}
            >
              <Ellipsis aria-hidden="true" />
            </Button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              align="end"
              sideOffset={6}
              className="z-20 rounded-lg border border-border-strong bg-bg-surface p-1 shadow-lg"
            >
              <DropdownMenu.Item
                className="flex min-h-11 cursor-pointer items-center rounded px-3 text-sm text-danger outline-none data-highlighted:bg-bg-elevated"
                onSelect={() => {
                  setRemoveError(null);
                  setRemoving(traveler);
                }}
              >
                Remover {traveler.name}
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      )}
      renderUnnamed={(unnamed, identifyTraveler) =>
        (unnamed > 0 || countSettings) && (
          <div className="rounded-xl border border-border-subtle bg-bg-elevated/50 p-3">
            <p className="flex items-center gap-2 text-sm font-medium">
              <UsersRound size={16} aria-hidden="true" className="text-accent-text" />
              {unnamed
                ? `${unnamed} ${unnamed === 1 ? 'pessoa sem nome' : 'pessoas sem nome'}`
                : 'Pessoas sem nome'}
            </p>
            <div className="flex flex-wrap gap-2">
              {unnamed > 0 && (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={roster.disabled}
                  onClick={identifyTraveler}
                >
                  Dar nome a uma pessoa
                </Button>
              )}
              {countSettings}
            </div>
          </div>
        )
      }
    >
      <ConfirmDialog
        open={Boolean(removing)}
        onOpenChange={(open) => {
          if (!open) {
            setRemoving(null);
            requestAnimationFrame(() => removeButton.current?.focus());
          }
        }}
        title="Remover viajante?"
        description={`Você quer retirar ${removing?.name ?? 'esta pessoa'} da viagem? O grupo ficará com ${total - 1} ${total === 2 ? 'viajante' : 'viajantes'}.`}
        confirmLabel="Remover viajante"
        isConfirming={removePending}
        onConfirm={() => void handleRemove()}
      >
        {removeError && (
          <p role="alert" className="mt-3 text-sm text-danger">
            {removeError}
          </p>
        )}
      </ConfirmDialog>
    </TravelerRoster>
  );
}
