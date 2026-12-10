import { useTranslation } from 'react-i18next';
import { cn } from '@/shared/ui';
import type { AtlasMode } from '../model/atlas-types';

const OPTIONS = ['fast', 'deep'] as const satisfies readonly AtlasMode[];
const HINTS = { fast: 'chat.fastHint', deep: 'chat.deepHint' } as const;

export interface AtlasModePickerProps {
  mode: AtlasMode;
  disabled: boolean;
  onChange: (mode: AtlasMode) => void;
}

export function AtlasModePicker({ mode, disabled, onChange }: AtlasModePickerProps) {
  const { t } = useTranslation('assistant');
  return (
    <fieldset className="flex flex-wrap items-center gap-x-3 gap-y-1" disabled={disabled}>
      <legend className="sr-only">{t('chat.mode')}</legend>
      <div className="inline-flex rounded-lg border border-border-subtle bg-bg-surface p-0.5">
        {OPTIONS.map((option) => (
          <label
            key={option}
            className={cn(
              'relative inline-flex min-h-9 cursor-pointer items-center rounded-md px-3 text-xs font-medium transition-colors motion-reduce:transition-none',
              'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent-text has-[:disabled]:cursor-not-allowed',
              option === mode
                ? 'bg-accent-soft text-accent-text'
                : 'text-text-secondary hover:text-text-primary',
            )}
          >
            <input
              type="radio"
              name="atlas-mode"
              value={option}
              checked={option === mode}
              onChange={() => onChange(option)}
              className="sr-only"
            />
            {t(`chat.${option}`)}
          </label>
        ))}
      </div>
      <p className="text-xs text-text-secondary">{t(HINTS[mode])}</p>
    </fieldset>
  );
}
