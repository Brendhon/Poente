import { useTranslation } from 'react-i18next';
import { useRef } from 'react';
import { travelerPreferencesText } from '@/features/profile';
import { Button } from '@/shared/ui';
import { TravelerRoster, type TravelerRosterProps } from './TravelerRoster';

interface Props extends TravelerRosterProps<void> {
  onRemove: (id: string) => void;
}

export function DraftTravelerRoster({ onRemove, ...roster }: Props) {
  const { t } = useTranslation('trips');
  const addButton = useRef<HTMLButtonElement>(null);

  return (
    <TravelerRoster
      {...roster}
      addButton={addButton}
      addLabel={t('traveler.addPerson')}
      addVariant="secondary"
      summaryClassName="text-sm leading-relaxed text-text-secondary"
      preferencesText={travelerPreferencesText}
      renderRowActions={(traveler) => (
        <Button
          type="button"
          variant="ghost"
          disabled={roster.disabled}
          aria-label={t('traveler.removePerson', { name: traveler.name })}
          onClick={() => {
            onRemove(traveler.id);
            requestAnimationFrame(() => addButton.current?.focus());
          }}
        >
          {t('action.remove')}
        </Button>
      )}
      renderUnnamed={(unnamed, identifyTraveler) =>
        unnamed > 0 && (
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={roster.disabled}
              onClick={identifyTraveler}
            >
              {t('traveler.nameExisting')}
            </Button>
          </div>
        )
      }
    />
  );
}
