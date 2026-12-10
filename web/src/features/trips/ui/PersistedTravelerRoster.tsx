import { useTranslation } from 'react-i18next';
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
  const { t } = useTranslation('trips');
  const [removing, setRemoving] = useState<DraftTraveler | null>(null);
  const [removeError, setRemoveError] = useState<{ cause: unknown } | null>(null);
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
      setRemoveError({ cause: error });
    } finally {
      setRemovePending(false);
    }
  }

  return (
    <TravelerRoster
      {...roster}
      addButton={addButton}
      addLabel={t('traveler.addTravelers')}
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
              aria-label={t('traveler.moreActions', { name: traveler.name })}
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
                {t('traveler.removePerson', { name: traveler.name })}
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
              {unnamed ? t('traveler.unnamedCount', { count: unnamed }) : t('traveler.unnamed')}
            </p>
            <div className="flex flex-wrap gap-2">
              {unnamed > 0 && (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={roster.disabled}
                  onClick={identifyTraveler}
                >
                  {t('traveler.namePerson')}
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
        title={t('traveler.confirmRemove')}
        description={t('traveler.removeDescription', {
          name: removing?.name ?? t('traveler.thisPerson'),
          count: total - 1,
        })}
        confirmLabel={t('traveler.remove')}
        isConfirming={removePending}
        onConfirm={() => void handleRemove()}
      >
        {removeError && (
          <p role="alert" className="mt-3 text-sm text-danger">
            {removeError ? getTravelerSaveErrorMessage(removeError.cause, t) : null}
          </p>
        )}
      </ConfirmDialog>
    </TravelerRoster>
  );
}
