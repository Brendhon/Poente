import * as Dialog from '@radix-ui/react-dialog';
import { Plus } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import {
  parseTravelerInterests,
  TravelerPreferenceFields,
  travelerPreferencesText,
  type TravelerCandidate,
} from '@/features/profile';
import { readApiError } from '@/shared/api/error-reader';
import { Button, ConfirmDialog } from '@/shared/ui';
import type { DraftTraveler, TravelerPayload } from '../api/trips-api';
import { TRIP_TRAVELER_COUNT_MAX } from '../model/trip-form-schema';

import { TravelerPicker } from './TravelerPicker';

interface Props {
  travelers: readonly DraftTraveler[];
  tripId?: string;
  onPick: (people: TravelerCandidate[], alreadyCounted: boolean) => Promise<void> | void;
  manualCount?: number | null;
  onSave: (payload: TravelerPayload, id?: string, alreadyCounted?: boolean) => Promise<void> | void;
  onRemove: (id: string) => Promise<void> | void;
  disabled?: boolean;
  persisted?: boolean;
  onDraftChange?: (dirty: boolean) => void;
}

function getTravelerError(error: unknown) {
  const parsed = readApiError(error);
  if (parsed.kind === 'api' && parsed.code === 'TRAVELER_NOT_FOUND') {
    return 'Este viajante já foi removido. Atualize a página e tente novamente.';
  }
  return 'Não foi possível salvar a alteração. Tente novamente.';
}

export function TravelerRoster({
  travelers,
  tripId,
  onPick,
  manualCount,
  onSave,
  onRemove,
  disabled,
  persisted,
  onDraftChange,
}: Props) {
  const [editor, setEditor] = useState<{
    traveler?: DraftTraveler;
    alreadyCounted?: boolean;
  } | null>(null);
  const [picker, setPicker] = useState<{ alreadyCounted: boolean } | null>(null);
  const [removing, setRemoving] = useState<DraftTraveler | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [removePending, setRemovePending] = useState(false);
  const addButton = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const removeButton = useRef<HTMLButtonElement>(null);

  const unnamed = manualCount ?? 0;
  const total = travelers.length + unnamed;

  function openEditor(
    trigger: HTMLButtonElement,
    traveler?: DraftTraveler,
    alreadyCounted = false,
  ) {
    opener.current = trigger;
    setEditor({ traveler, alreadyCounted });
  }

  function openPicker(trigger: HTMLButtonElement, alreadyCounted = false) {
    opener.current = trigger;
    setPicker({ alreadyCounted });
  }

  function restoreFocus() {
    (opener.current?.isConnected ? opener.current : addButton.current)?.focus();
  }

  async function handleRemove() {
    if (!removing || removePending) return;
    setRemovePending(true);
    setRemoveError(null);
    try {
      await onRemove(removing.id);
      setRemoving(null);
      requestAnimationFrame(() => addButton.current?.focus());
    } catch (error) {
      setRemoveError(getTravelerError(error));
    } finally {
      setRemovePending(false);
    }
  }

  return (
    <div className="min-w-0 space-y-4">
      <p aria-live="polite" className="text-sm leading-relaxed text-text-secondary">
        {total
          ? `${total} ${total === 1 ? 'viajante' : 'viajantes'} · ${travelers.length} com nome · ${unnamed} sem nome`
          : 'Nenhum viajante informado.'}
      </p>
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
                  <p className="text-xs text-warning">Pessoa indisponível para reaproveitar</p>
                )}
                <p className="wrap-anywhere text-xs text-text-secondary">
                  {travelerPreferencesText(traveler)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {!traveler.reuse && (
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={disabled || removePending}
                    aria-label={`Editar ${traveler.name}`}
                    onClick={(event) => openEditor(event.currentTarget, traveler)}
                  >
                    Editar
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  disabled={disabled || removePending}
                  aria-label={`Remover ${traveler.name}`}
                  onClick={(event) => {
                    removeButton.current = event.currentTarget;
                    setRemoveError(null);
                    if (persisted) setRemoving(traveler);
                    else {
                      void onRemove(traveler.id);
                      requestAnimationFrame(() => addButton.current?.focus());
                    }
                  }}
                >
                  Remover
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          ref={addButton}
          type="button"
          variant="secondary"
          leftIcon={<Plus aria-hidden="true" size={16} />}
          disabled={disabled || total >= TRIP_TRAVELER_COUNT_MAX}
          onClick={(event) => openPicker(event.currentTarget)}
        >
          Adicionar pessoa
        </Button>
        {unnamed > 0 && (
          <Button
            type="button"
            variant="secondary"
            disabled={disabled}
            onClick={(event) => openPicker(event.currentTarget, true)}
          >
            Identificar quem já está no grupo
          </Button>
        )}
      </div>
      {total >= TRIP_TRAVELER_COUNT_MAX && (
        <p className="text-sm text-text-secondary">O grupo atingiu o limite de viajantes.</p>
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
      {persisted && (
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
      )}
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
}: Pick<Props, 'onSave' | 'onDraftChange'> & {
  traveler?: DraftTraveler;
  alreadyCounted?: boolean;
  onClose: () => void;
  restoreFocus: () => void;
}) {
  const nameInput = useRef<HTMLInputElement>(null);
  const [details, setDetails] = useState<TravelerPayload>(
    traveler ?? { name: '', ageGroup: null, notes: null },
  );
  const [interestText, setInterestText] = useState(details.travelInterests?.join(', ') ?? '');
  const [saveForFuture, setSaveForFuture] = useState(Boolean(traveler?.saveForFuture));
  const [nameError, setNameError] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (pending) return;
    if (!details.name.trim()) {
      setNameError(true);
      nameInput.current?.focus();
      return;
    }
    const interests = parseTravelerInterests(interestText);
    if (!interests) {
      setError('Use até 20 interesses, com no máximo 50 caracteres cada.');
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
      setError(getTravelerError(error));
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
          className="fixed left-1/2 top-1/2 z-40 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-border-strong bg-bg-surface p-5 shadow-2xl"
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
              ? 'Editar viajante'
              : alreadyCounted
                ? 'Identificar viajante'
                : 'Adicionar viajante'}
          </Dialog.Title>
          <Dialog.Description className="mt-1 text-sm text-text-secondary">
            {alreadyCounted
              ? 'Esta pessoa já está na contagem. O total do grupo fica igual.'
              : 'Use um nome ou apelido que identifique a pessoa nesta viagem.'}
          </Dialog.Description>
          <form
            noValidate
            onSubmit={(event) => void submit(event)}
            onChange={() => onDraftChange?.(true)}
            className="mt-4 space-y-4"
          >
            {error && (
              <p role="alert" className="text-sm text-danger">
                {error}
              </p>
            )}
            <TravelerPreferenceFields
              value={details}
              onChange={(value) => {
                setDetails(value);
                if (value.name.trim()) setNameError(false);
              }}
              interestText={interestText}
              onInterestChange={setInterestText}
              disabled={pending}
              nameError={nameError ? 'Informe um nome ou apelido.' : undefined}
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
                Salvar para próximas viagens
              </label>
            )}
            <div className="flex flex-col gap-3 border-t border-border-subtle pt-4 sm:flex-row sm:justify-end">
              <Button type="submit" isLoading={pending}>
                {traveler
                  ? 'Salvar viajante'
                  : alreadyCounted
                    ? 'Salvar nome'
                    : 'Adicionar à lista'}
              </Button>
              <Dialog.Close asChild>
                <Button type="button" variant="secondary" disabled={pending}>
                  Cancelar
                </Button>
              </Dialog.Close>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
