import { useRef } from 'react';
import { travelerPreferencesText } from '@/features/profile';
import { Button } from '@/shared/ui';
import { TravelerRoster, type TravelerRosterProps } from './TravelerRoster';

interface Props extends TravelerRosterProps<void> {
  onRemove: (id: string) => void;
}

export function DraftTravelerRoster({ onRemove, ...roster }: Props) {
  const addButton = useRef<HTMLButtonElement>(null);

  return (
    <TravelerRoster
      {...roster}
      addButton={addButton}
      addLabel="Adicionar pessoa"
      addVariant="secondary"
      summaryClassName="text-sm leading-relaxed text-text-secondary"
      preferencesText={travelerPreferencesText}
      renderRowActions={(traveler) => (
        <Button
          type="button"
          variant="ghost"
          disabled={roster.disabled}
          aria-label={`Remover ${traveler.name}`}
          onClick={() => {
            onRemove(traveler.id);
            requestAnimationFrame(() => addButton.current?.focus());
          }}
        >
          Remover
        </Button>
      )}
      renderUnnamed={(unnamed, identifyTraveler) =>
        unnamed > 0 && (
          <div className="">
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                disabled={roster.disabled}
                onClick={identifyTraveler}
              >
                Identificar quem já está no grupo
              </Button>
            </div>
          </div>
        )
      }
    />
  );
}
