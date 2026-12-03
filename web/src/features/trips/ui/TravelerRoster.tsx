import * as Dialog from '@radix-ui/react-dialog';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { Ellipsis, Plus, UsersRound } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import {
  customTravelerInterests,
  parseTravelerInterests,
  TravelerPreferenceFields,
  travelerPreferencesText,
  type TravelerCandidate,
  type TravelerPreferenceSection,
} from '@/features/profile';
import { readApiError } from '@/shared/api/error-reader';
import { Button, ConfirmDialog, FormActions } from '@/shared/ui';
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
  countSettings?: React.ReactNode;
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
  countSettings,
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p
          aria-live="polite"
          className={
            persisted ? 'text-base font-semibold' : 'text-sm leading-relaxed text-text-secondary'
          }
        >
          {total
            ? `${total} ${total === 1 ? 'viajante' : 'viajantes'} · ${travelers.length} com nome${unnamed ? ` · ${unnamed} sem nome` : ''}`
            : 'Nenhum viajante informado.'}
        </p>
        <Button
          ref={addButton}
          type="button"
          variant={persisted ? 'primary' : 'secondary'}
          leftIcon={<Plus aria-hidden="true" size={16} />}
          disabled={disabled || total >= TRIP_TRAVELER_COUNT_MAX}
          onClick={(event) => openPicker(event.currentTarget)}
        >
          {persisted ? 'Adicionar viajantes' : 'Adicionar pessoa'}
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
                  <p className="text-xs text-warning">Pessoa indisponível para reaproveitar</p>
                )}
                <p className="wrap-anywhere text-xs text-text-secondary">
                  {travelerPreferencesText(
                    persisted
                      ? {
                          name: traveler.name,
                          ageGroup: traveler.ageGroup,
                          preferredPace: traveler.preferredPace,
                          mobilityAccessibility: traveler.mobilityAccessibility,
                          notes: null,
                        }
                      : traveler,
                  )}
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
                {persisted ? (
                  <DropdownMenu.Root>
                    <DropdownMenu.Trigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={disabled || removePending}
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
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={disabled || removePending}
                    aria-label={`Remover ${traveler.name}`}
                    onClick={() => {
                      void onRemove(traveler.id);
                      requestAnimationFrame(() => addButton.current?.focus());
                    }}
                  >
                    Remover
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {(unnamed > 0 || countSettings) && (
        <div
          className={
            persisted ? 'rounded-xl border border-border-subtle bg-bg-elevated/50 p-3' : ''
          }
        >
          {persisted && (
            <p className="flex items-center gap-2 text-sm font-medium">
              <UsersRound size={16} aria-hidden="true" className="text-accent-text" />
              {unnamed
                ? `${unnamed} ${unnamed === 1 ? 'pessoa sem nome' : 'pessoas sem nome'}`
                : 'Pessoas sem nome'}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {unnamed > 0 && (
              <Button
                type="button"
                variant="secondary"
                disabled={disabled}
                onClick={(event) => openPicker(event.currentTarget, true)}
              >
                {persisted ? 'Dar nome a uma pessoa' : 'Identificar quem já está no grupo'}
              </Button>
            )}
            {countSettings}
          </div>
        </div>
      )}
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
  const [error, setError] = useState<string | null>(null);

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
            <FormActions>
              <Dialog.Close asChild>
                <Button type="button" variant="secondary" disabled={pending}>
                  Cancelar
                </Button>
              </Dialog.Close>
              <Button type="submit" isLoading={pending}>
                {traveler
                  ? 'Salvar viajante'
                  : alreadyCounted
                    ? 'Salvar nome'
                    : 'Adicionar à lista'}
              </Button>
            </FormActions>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
