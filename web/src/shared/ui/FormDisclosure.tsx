import { ChevronDown } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { cn } from './cn';

interface FormDisclosureProps {
  id?: string;
  label: string;
  description?: string;
  open: boolean;
  onToggle: () => void;
  keepMounted?: boolean;
  disabled?: boolean;
  children: ReactNode;
}

export function FormDisclosure({
  id,
  label,
  description,
  open,
  onToggle,
  keepMounted = true,
  disabled,
  children,
}: FormDisclosureProps) {
  const panelId = useId();
  const descriptionId = !open && description ? `${panelId}-description` : undefined;

  return (
    <div className="min-w-0 rounded-xl border border-border-subtle bg-bg-elevated/35">
      <div className="relative">
        <button
          id={id}
          type="button"
          aria-describedby={descriptionId}
          aria-expanded={open}
          aria-controls={panelId}
          disabled={disabled}
          onClick={onToggle}
          className={cn(
            'flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-4 py-2.5 text-left text-sm font-medium text-text-primary focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50',
            descriptionId
              ? 'after:absolute after:inset-0 after:rounded-xl hover:after:bg-bg-elevated/20 focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-accent-text'
              : 'hover:bg-bg-elevated/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-text',
          )}
        >
          <span className="min-w-0 wrap-break-word">{label}</span>
          <ChevronDown
            aria-hidden="true"
            className={cn('h-4 w-4 shrink-0 text-text-secondary', open && 'rotate-180')}
          />
        </button>
        {descriptionId ? (
          <p
            id={descriptionId}
            className="-mt-1 px-4 pb-3 text-xs leading-relaxed text-text-secondary"
          >
            {description}
          </p>
        ) : null}
      </div>
      <div id={panelId} hidden={!open} className="space-y-4 border-t border-border-subtle p-4">
        {open || keepMounted ? children : null}
      </div>
    </div>
  );
}
