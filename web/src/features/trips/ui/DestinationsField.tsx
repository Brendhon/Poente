import { Plus, X } from 'lucide-react';
import { useId, type KeyboardEvent } from 'react';
import { Badge, Button, Input } from '@/shared/ui';
import {
  mergeDestinations,
  parseDestinationInput,
  TRIP_DESTINATIONS_MAX,
} from '../model/trip-form-schema';

export interface DestinationsFieldProps {
  value: string[];
  draft: string;
  onDraftChange: (nextDraft: string) => void;
  onChange: (nextDestinations: string[]) => void;
  error?: string;
  disabled?: boolean;
}

export function DestinationsField({
  value,
  draft,
  onDraftChange,
  onChange,
  error,
  disabled = false,
}: DestinationsFieldProps) {
  const inputId = useId();
  const hintId = `${inputId}-hint`;
  const errorId = error ? `${inputId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  function commitDraft() {
    const parsed = parseDestinationInput(draft);
    if (parsed.length === 0) {
      return;
    }
    const merged = mergeDestinations(value, parsed);
    onChange(merged);
    onDraftChange('');
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      commitDraft();
    }
  }

  function handleRemove(targetIndex: number) {
    onChange(value.filter((_, index) => index !== targetIndex));
  }

  const canAdd = !disabled && draft.trim().length > 0 && value.length < TRIP_DESTINATIONS_MAX;

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <label
          htmlFor={inputId}
          className="block text-sm font-medium text-[var(--color-text-primary)]"
        >
          Destinos (opcional)
        </label>
        <span className="text-xs text-[var(--color-text-secondary)]">
          {value.length}/{TRIP_DESTINATIONS_MAX}
        </span>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          id={inputId}
          value={draft}
          disabled={disabled}
          hasError={Boolean(error)}
          aria-describedby={describedBy}
          placeholder="Ex.: Lisboa, Porto"
          onChange={(event) => onDraftChange(event.target.value)}
          onKeyDown={handleKeyDown}
        />
        <Button
          type="button"
          variant="secondary"
          disabled={!canAdd}
          onClick={commitDraft}
          leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
          className="sm:shrink-0"
        >
          Adicionar
        </Button>
      </div>

      <p id={hintId} className="text-xs text-[var(--color-text-secondary)]">
        Digite cidades ou regiões e pressione Enter, vírgula ou clique em Adicionar.
      </p>

      {error ? (
        <p id={errorId} role="alert" className="text-xs font-medium text-[var(--color-danger)]">
          {error}
        </p>
      ) : null}

      {value.length > 0 ? (
        <ul className="flex flex-wrap gap-2 pt-1" aria-label="Destinos adicionados">
          {value.map((destination, index) => (
            <li key={`${destination}-${index}`} className="max-w-full">
              <Badge
                variant="neutral"
                size="md"
                className="min-h-11 max-w-full gap-1 py-0 pl-3 pr-0 sm:min-h-0 sm:gap-1.5 sm:py-1 sm:pr-1.5"
              >
                <span className="truncate">{destination}</span>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => handleRemove(index)}
                  aria-label={`Remover destino ${destination}`}
                  className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-bg-surface)] hover:text-[var(--color-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent-text)] disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-none sm:h-7 sm:w-7"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </Badge>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
