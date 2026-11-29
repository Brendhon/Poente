import { cn } from '@/shared/ui';
import type { AtlasMode } from '../model/atlas-types';

const OPTIONS: { value: AtlasMode; label: string; hint: string }[] = [
  { value: 'fast', label: 'Rápido', hint: 'Responde em segundos.' },
  { value: 'deep', label: 'Caprichado', hint: 'Pensa mais antes de responder e demora mais.' },
];

export interface AtlasModePickerProps {
  mode: AtlasMode;
  disabled: boolean;
  onChange: (mode: AtlasMode) => void;
}

export function AtlasModePicker({ mode, disabled, onChange }: AtlasModePickerProps) {
  const current = OPTIONS.find((option) => option.value === mode) ?? OPTIONS[0];
  return (
    <fieldset className="flex flex-wrap items-center gap-x-3 gap-y-1" disabled={disabled}>
      <legend className="sr-only">Modo do Atlas</legend>
      <div className="inline-flex rounded-lg border border-border-subtle bg-bg-surface p-0.5">
        {OPTIONS.map((option) => (
          <label
            key={option.value}
            className={cn(
              'relative inline-flex min-h-9 cursor-pointer items-center rounded-md px-3 text-xs font-medium transition-colors motion-reduce:transition-none',
              'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent-text has-[:disabled]:cursor-not-allowed',
              option.value === mode
                ? 'bg-accent-soft text-accent-text'
                : 'text-text-secondary hover:text-text-primary',
            )}
          >
            <input
              type="radio"
              name="atlas-mode"
              value={option.value}
              checked={option.value === mode}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
      <p className="text-xs text-text-secondary">{current.hint}</p>
    </fieldset>
  );
}
