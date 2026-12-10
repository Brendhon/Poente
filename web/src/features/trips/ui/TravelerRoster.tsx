import { useTranslation } from 'react-i18next';
import * as Dialog from '@radix-ui/react-dialog';
import { Plus } from 'lucide-react';
import {
  useRef,
  useState,
  type FormEvent,
  type MouseEventHandler,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  customTravelerInterests,
  MAX_TRAVEL_INTEREST_LENGTH,
  MAX_TRAVEL_INTERESTS,
  parseTravelerInterests,
  TravelerPreferenceFields,
  type TravelerCandidate,
  type TravelerPreferenceSection,
} from '@/features/profile';
import { Button, FormActions } from '@/shared/ui';
import type { DraftTraveler, TravelerPayload } from '../api/trips-api';
import { getTravelerSaveErrorMessage } from '../model/trip-errors';
import { TRIP_TRAVELER_COUNT_MAX } from '../model/trip-form-schema';
import { TravelerPicker } from './TravelerPicker';

export interface TravelerRosterProps<MutationResult> {
  travelers: readonly DraftTraveler[];
  onPick: (people: TravelerCandidate[], alreadyCounted: boolean) => MutationResult;
  manualCount?: number | null;
  onSave: (payload: TravelerPayload, id?: string, alreadyCounted?: boolean) => MutationResult;
  disabled?: boolean;
  onDraftChange?: (dirty: boolean) => void;
}

interface Props extends TravelerRosterProps<void | Promise<void>> {
  tripId?: string;
  addButton: RefObject<HTMLButtonElement | null>;
  addLabel: string;
  addVariant: 'primary' | 'secondary';
  summaryClassName: string;
  disableRowActions?: boolean;
  preferencesText: (traveler: DraftTraveler) => string;
  renderRowActions: (traveler: DraftTraveler) => ReactNode;
  renderUnnamed: (
    count: number,
    identifyTraveler: MouseEventHandler<HTMLButtonElement>,
  ) => ReactNode;
  children?: ReactNode;
}

export function TravelerRoster({
  travelers,
  tripId,
  onPick,
  manualCount,
  onSave,
  disabled,
  onDraftChange,
  addButton,
  addLabel,
  addVariant,
  summaryClassName,
  disableRowActions,
  preferencesText,
  renderRowActions,
  renderUnnamed,
  children,
}: Props) {
  const { t } = useTranslation('trips');
  const [editor, setEditor] = useState<{
    traveler?: DraftTraveler;
    alreadyCounted?: boolean;
  } | null>(null);
  const [picker, setPicker] = useState<{ alreadyCounted: boolean } | null>(null);
  const opener = useRef<HTMLButtonElement>(null);

  const unnamed = manualCount ?? 0;
  const total = travelers.length + unnamed;

  function openEditor(trigger: HTMLButtonElement, traveler: DraftTraveler) {
    opener.current = trigger;
    setEditor({ traveler, alreadyCounted: false });
  }

  function openPicker(trigger: HTMLButtonElement, alreadyCounted = false) {
    opener.current = trigger;
    setPicker({ alreadyCounted });
  }

  function restoreFocus() {
    (opener.current?.isConnected ? opener.current : addButton.current)?.focus();
  }

  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p aria-live="polite" className={summaryClassName}>
          {total
            ? [
                t('traveler.count', { count: total }),
                t('traveler.namedTotal', { count: travelers.length }),
                unnamed ? t('traveler.unnamedTotal', { count: unnamed }) : null,
              ]
                .filter(Boolean)
                .join(' · ')
            : t('traveler.noTravelers')}
        </p>
        <Button
          ref={addButton}
          type="button"
          variant={addVariant}
          leftIcon={<Plus aria-hidden="true" size={16} />}
          disabled={disabled || total >= TRIP_TRAVELER_COUNT_MAX}
          onClick={(event) => openPicker(event.currentTarget)}
        >
          {addLabel}
        </Button>
      </div>
      {travelers.length > 0 && (
        <ul className="divide-y divide-border-subtle rounded-xl border border-border-subtle">
          {travelers.map((traveler) => (
            <li
              key={traveler.id}
              className="flex flex-wrap items-center justify-between gap-x-3 px-3 py-2"
            >
              <div className="min-w-0 flex-1 basis-28">
                <p className="wrap-anywhere text-sm font-medium">{traveler.name}</p>
                {traveler.reuseUnavailable && (
                  <p className="text-xs text-warning">{t('traveler.unavailableReuse')}</p>
                )}
                <p className="wrap-anywhere text-xs text-text-secondary">
                  {preferencesText(traveler)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {!traveler.reuse && (
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={disabled || disableRowActions}
                    aria-label={t('traveler.editPerson', { name: traveler.name })}
                    onClick={(event) => openEditor(event.currentTarget, traveler)}
                  >
                    {t('action.edit')}
                  </Button>
                )}
                {renderRowActions(traveler)}
              </div>
            </li>
          ))}
        </ul>
      )}
      {renderUnnamed(unnamed, (event) => openPicker(event.currentTarget, true))}
      {total >= TRIP_TRAVELER_COUNT_MAX && (
        <p className="text-sm text-text-secondary">{t('traveler.limitReached')}</p>
      )}
      {picker && (
        <TravelerPicker
          tripId={tripId}
          knownKeys={new Set(travelers.map((traveler) => traveler.personKey ?? traveler.id))}
          alreadyCounted={picker.alreadyCounted}
          capacity={picker.alreadyCounted ? 1 : TRIP_TRAVELER_COUNT_MAX - total}
          onPick={(people) => onPick(people, picker.alreadyCounted)}
          onCreate={() => {
            setEditor({ alreadyCounted: picker.alreadyCounted });
            setPicker(null);
          }}
          onClose={() => setPicker(null)}
          restoreFocus={restoreFocus}
        />
      )}
      {editor && (
        <TravelerEditor
          traveler={editor.traveler}
          alreadyCounted={editor.alreadyCounted}
          onSave={onSave}
          onDraftChange={onDraftChange}
          onClose={() => {
            onDraftChange?.(false);
            setEditor(null);
          }}
          restoreFocus={restoreFocus}
        />
      )}
      {children}
    </div>
  );
}

function TravelerEditor({
  traveler,
  alreadyCounted,
  onSave,
  onDraftChange,
  onClose,
  restoreFocus,
}: Pick<TravelerRosterProps<void | Promise<void>>, 'onSave' | 'onDraftChange'> & {
  traveler?: DraftTraveler;
  alreadyCounted?: boolean;
  onClose: () => void;
  restoreFocus: () => void;
}) {
  const { t } = useTranslation('trips');
  const nameInput = useRef<HTMLInputElement>(null);
  const [section, setSection] = useState<TravelerPreferenceSection>('basics');
  const [details, setDetails] = useState<TravelerPayload>(
    traveler ?? { name: '', ageGroup: null, notes: null },
  );
  const [interestText, setInterestText] = useState(
    customTravelerInterests(details.travelInterests),
  );
  const [saveForFuture, setSaveForFuture] = useState(Boolean(traveler?.saveForFuture));
  const [nameError, setNameError] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<'interestsLimit' | { cause: unknown } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (pending) return;
    if (!details.name.trim()) {
      setNameError(true);
      setSection('basics');
      requestAnimationFrame(() => nameInput.current?.focus());
      return;
    }
    const interests = parseTravelerInterests(interestText, details.travelInterests);
    if (!interests) {
      setSection('preferences');
      setError('interestsLimit');
      return;
    }
    setPending(true);
    setError(null);
    try {
      await onSave(
        {
          name: details.name.trim(),
          ageGroup: details.ageGroup,
          notes: details.notes?.trim() || null,
          preferredPace: details.preferredPace,
          mobilityAccessibility: details.mobilityAccessibility,
          travelInterests: interests,
          ...(traveler && traveler.saveForFuture === undefined ? {} : { saveForFuture }),
        },
        traveler?.id,
        alreadyCounted,
      );
      onClose();
    } catch (error) {
      setError({ cause: error });
      setPending(false);
    }
  }

  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[2px]" />
        <Dialog.Content
          className="fixed left-1/2 top-1/2 z-40 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-3xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-border-strong bg-bg-surface p-5 shadow-2xl [--traveler-nav-top:0px]"
          onInteractOutside={(event) => event.preventDefault()}
          onEscapeKeyDown={(event) => {
            if (pending) event.preventDefault();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            restoreFocus();
          }}
        >
          <Dialog.Title className="font-display text-lg font-semibold">
            {traveler
              ? t('traveler.editTraveler')
              : alreadyCounted
                ? t('traveler.nameTraveler')
                : t('traveler.addTraveler')}
          </Dialog.Title>
          <Dialog.Description className="mt-1 text-sm text-text-secondary">
            {alreadyCounted ? t('traveler.alreadyCounted') : t('traveler.nameHint')}
          </Dialog.Description>
          <form
            noValidate
            onSubmit={(event) => void submit(event)}
            onChange={() => onDraftChange?.(true)}
            className="mt-4 space-y-4"
          >
            {error && (
              <p role="alert" className="text-sm text-danger">
                {error === 'interestsLimit'
                  ? t('traveler.interestsLimit', {
                      maxInterests: MAX_TRAVEL_INTERESTS,
                      maxLength: MAX_TRAVEL_INTEREST_LENGTH,
                    })
                  : getTravelerSaveErrorMessage(error.cause, t)}
              </p>
            )}
            <TravelerPreferenceFields
              value={details}
              section={section}
              onSectionChange={setSection}
              onChange={(value) => {
                setDetails(value);
                onDraftChange?.(true);
                if (value.name.trim()) setNameError(false);
              }}
              interestText={interestText}
              onInterestChange={setInterestText}
              disabled={pending}
              nameError={nameError ? t('traveler.nameRequired') : undefined}
              nameInput={nameInput}
              autoFocus={!traveler}
            />
            {(!traveler || traveler.saveForFuture !== undefined) && (
              <label className="flex min-h-11 items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  className="size-4 accent-accent-solid focus-visible:ring-2 focus-visible:ring-accent-text"
                  checked={saveForFuture}
                  disabled={pending}
                  onChange={(event) => setSaveForFuture(event.target.checked)}
                />
                {t('traveler.saveForFuture')}
              </label>
            )}
            <FormActions>
              <Dialog.Close asChild>
                <Button type="button" variant="secondary" disabled={pending}>
                  {t('action.cancel')}
                </Button>
              </Dialog.Close>
              <Button type="submit" isLoading={pending}>
                {traveler
                  ? t('traveler.saveTraveler')
                  : alreadyCounted
                    ? t('traveler.saveName')
                    : t('traveler.addToList')}
              </Button>
            </FormActions>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
