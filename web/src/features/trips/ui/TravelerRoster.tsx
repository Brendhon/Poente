import * as Dialog from '@radix-ui/react-dialog';
import { Plus } from 'lucide-react';
import { useId, useRef, useState, type FormEvent } from 'react';
import { readApiError } from '@/shared/api/error-reader';
import { Button, ConfirmDialog, Field, Input, Select, Textarea } from '@/shared/ui';
import type { TravelerAgeGroup, TravelerDto, TravelerPayload } from '../api/trips-api';
import { TRIP_TRAVELER_COUNT_MAX } from '../model/trip-form-schema';

const AGE_GROUPS: Record<TravelerAgeGroup, string> = {
  child: '0 a 12 anos',
  teen: '13 a 17 anos',
  adult: '18 a 59 anos',
  older_adult: '60 anos ou mais',
};

interface Props {
  travelers: readonly TravelerDto[];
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
  manualCount,
  onSave,
  onRemove,
  disabled,
  persisted,
  onDraftChange,
}: Props) {
  const [editor, setEditor] = useState<{ traveler?: TravelerDto; alreadyCounted?: boolean } | null>(
    null,
  );
  const [removing, setRemoving] = useState<TravelerDto | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [removePending, setRemovePending] = useState(false);
  const addButton = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const removeButton = useRef<HTMLButtonElement>(null);

  const unnamed = manualCount ?? 0;
  const total = travelers.length + unnamed;

  function openEditor(trigger: HTMLButtonElement, traveler?: TravelerDto, alreadyCounted = false) {
    opener.current = trigger;
    setEditor({ traveler, alreadyCounted });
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
                {traveler.ageGroup && (
                  <p className="text-xs text-text-secondary">{AGE_GROUPS[traveler.ageGroup]}</p>
                )}
                {traveler.notes && (
                  <p className="line-clamp-2 wrap-anywhere text-xs text-text-secondary">
                    {traveler.notes}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  disabled={disabled || removePending}
                  aria-label={`Editar ${traveler.name}`}
                  onClick={(event) => openEditor(event.currentTarget, traveler)}
                >
                  Editar
                </Button>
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
          onClick={(event) => openEditor(event.currentTarget)}
        >
          Adicionar pessoa
        </Button>
        {unnamed > 0 && (
          <Button
            type="button"
            variant="secondary"
            disabled={disabled}
            onClick={(event) => openEditor(event.currentTarget, undefined, true)}
          >
            Identificar quem já está no grupo
          </Button>
        )}
      </div>
      {total >= TRIP_TRAVELER_COUNT_MAX && (
        <p className="text-sm text-text-secondary">O grupo atingiu o limite de viajantes.</p>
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
          restoreFocus={() =>
            (opener.current?.isConnected ? opener.current : addButton.current)?.focus()
          }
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
  traveler?: TravelerDto;
  alreadyCounted?: boolean;
  onClose: () => void;
  restoreFocus: () => void;
}) {
  const id = useId();
  const nameInput = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(traveler?.name ?? '');
  const [ageGroup, setAgeGroup] = useState<TravelerAgeGroup | ''>(traveler?.ageGroup ?? '');
  const [notes, setNotes] = useState(traveler?.notes ?? '');
  const [nameError, setNameError] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (pending) return;
    if (!name.trim()) {
      setNameError(true);
      nameInput.current?.focus();
      return;
    }
    setPending(true);
    setError(null);
    try {
      await onSave(
        { name: name.trim(), ageGroup: ageGroup || null, notes: notes.trim() || null },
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
            <Field
              htmlFor={`${id}-name`}
              label="Nome ou apelido"
              required
              error={nameError ? 'Informe um nome ou apelido.' : undefined}
            >
              <Input
                ref={nameInput}
                autoFocus={!traveler}
                value={name}
                maxLength={100}
                disabled={pending}
                onChange={(event) => {
                  setName(event.target.value);
                  if (nameError && event.target.value.trim()) setNameError(false);
                }}
                onBlur={() => {
                  if (name.length && !name.trim()) setNameError(true);
                }}
              />
            </Field>
            <Field htmlFor={`${id}-age`} label="Faixa etária (opcional)">
              <Select
                value={ageGroup}
                disabled={pending}
                onChange={(event) => setAgeGroup(event.target.value as TravelerAgeGroup | '')}
              >
                <option value="">Não informada</option>
                {Object.entries(AGE_GROUPS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              htmlFor={`${id}-notes`}
              label="Preferências e necessidades (opcional)"
              hint="Anote algo sobre ritmo, mobilidade ou interesses."
            >
              <Textarea
                value={notes}
                rows={3}
                maxLength={500}
                disabled={pending}
                onChange={(event) => setNotes(event.target.value)}
              />
            </Field>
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
