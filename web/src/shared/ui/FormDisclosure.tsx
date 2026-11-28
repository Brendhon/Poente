import { ChevronDown } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { cn } from './cn';

interface FormDisclosureProps {
  id?: string;
  label: string;
  open: boolean;
  onToggle: () => void;
  keepMounted?: boolean;
  disabled?: boolean;
  children: ReactNode;
}

export function FormDisclosure({
  id,
  label,
  open,
  onToggle,
  keepMounted = true,
  disabled,
  children,
}: FormDisclosureProps) {
  const panelId = useId();

  return (
    <div className="min-w-0 rounded-xl border border-border-subtle bg-bg-elevated/35">
      <button
        id={id}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        disabled={disabled}
        onClick={onToggle}
        className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-4 py-2.5 text-left text-sm font-medium text-text-primary hover:bg-bg-elevated/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-text disabled:cursor-not-allowed disabled:opacity-50"
      >
        <span className="min-w-0 wrap-break-word">{label}</span>
        <ChevronDown
          aria-hidden="true"
          className={cn('h-4 w-4 shrink-0 text-text-secondary', open && 'rotate-180')}
        />
      </button>
      <div id={panelId} hidden={!open} className="space-y-4 border-t border-border-subtle p-4">
        {open || keepMounted ? children : null}
      </div>
    </div>
  );
}
