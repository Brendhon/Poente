import { buttonVariants } from './Button';
import { cn } from './cn';

export interface SectionNavProps<T extends string> {
  /** Accessible name of the navigation landmark. */
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  className?: string;
}

/**
 * Wide-screen list for forms split into sections; pair it with `ChoiceMenu` below the breakpoint
 * so one section is visible at a time on every screen size.
 */
export function SectionNav<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled,
  className,
}: SectionNavProps<T>) {
  return (
    <nav
      aria-label={label}
      className={cn(
        'space-y-1 rounded-xl border border-border-subtle bg-bg-surface p-2',
        className,
      )}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          disabled={disabled}
          aria-current={option.value === value ? 'true' : undefined}
          onClick={() => onChange(option.value)}
          className={buttonVariants({
            variant: 'ghost',
            className:
              'w-full justify-start px-2 text-left aria-[current=true]:bg-accent-soft aria-[current=true]:text-accent-text',
          })}
        >
          {option.label}
        </button>
      ))}
    </nav>
  );
}
