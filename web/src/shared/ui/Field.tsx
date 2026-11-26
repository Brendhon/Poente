import {
  createContext,
  useContext,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type Ref,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from './cn';

interface FieldContextValue {
  id: string;
  describedBy?: string;
  hasError: boolean;
  required?: boolean;
}

const FieldContext = createContext<FieldContextValue | null>(null);

export interface FieldProps {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  className?: string;
  children: ReactNode;
}

export function Field({ label, htmlFor, hint, error, required, className, children }: FieldProps) {
  const generatedId = useId();
  const id = htmlFor ?? generatedId;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={id} className="block text-sm font-medium text-[var(--color-text-primary)]">
        {label}
        {required ? (
          <span className="ml-1 text-[var(--color-danger)]" aria-hidden="true">
            *
          </span>
        ) : null}
      </label>

      <FieldContext.Provider value={{ id, describedBy, hasError: Boolean(error), required }}>
        {children}
      </FieldContext.Provider>

      {hint ? (
        <p id={hintId} className="text-xs text-[var(--color-text-secondary)]">
          {hint}
        </p>
      ) : null}

      {error ? (
        <p id={errorId} role="alert" className="text-xs font-medium text-[var(--color-danger)]">
          {error}
        </p>
      ) : null}
    </div>
  );
}

const CONTROL_BASE_CLASSES = cn(
  'w-full min-h-11 rounded-lg border bg-[var(--color-bg-elevated)] px-3.5 py-2.5 text-sm text-[var(--color-text-primary)]',
  'placeholder:text-[var(--color-text-secondary)]',
  'transition-colors duration-150 motion-reduce:transition-none',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent-text)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-bg-canvas)]',
  'disabled:cursor-not-allowed disabled:opacity-50',
);

function getControlBorderClass(hasError: boolean): string {
  return hasError
    ? 'border-[var(--color-danger)]'
    : 'border-[var(--color-border-strong)] hover:border-[var(--color-text-secondary)]/45';
}

function mergeDescribedBy(contextValue?: string, propValue?: string): string | undefined {
  const merged = [contextValue, propValue].filter(Boolean).join(' ');
  return merged || undefined;
}

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
  ref?: Ref<HTMLInputElement>;
}

export function Input({
  id,
  hasError,
  required,
  className,
  'aria-describedby': ariaDescribedBy,
  'aria-invalid': ariaInvalid,
  ref,
  ...props
}: InputProps) {
  const field = useContext(FieldContext);
  const isInvalid = hasError ?? field?.hasError ?? false;

  return (
    <input
      ref={ref}
      id={id ?? field?.id}
      required={required ?? field?.required}
      aria-describedby={mergeDescribedBy(field?.describedBy, ariaDescribedBy)}
      aria-invalid={ariaInvalid ?? (isInvalid || undefined)}
      className={cn(CONTROL_BASE_CLASSES, getControlBorderClass(isInvalid), className)}
      {...props}
    />
  );
}

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  hasError?: boolean;
  ref?: Ref<HTMLTextAreaElement>;
}

export function Textarea({
  id,
  hasError,
  required,
  className,
  'aria-describedby': ariaDescribedBy,
  'aria-invalid': ariaInvalid,
  ref,
  ...props
}: TextareaProps) {
  const field = useContext(FieldContext);
  const isInvalid = hasError ?? field?.hasError ?? false;

  return (
    <textarea
      ref={ref}
      id={id ?? field?.id}
      required={required ?? field?.required}
      aria-describedby={mergeDescribedBy(field?.describedBy, ariaDescribedBy)}
      aria-invalid={ariaInvalid ?? (isInvalid || undefined)}
      className={cn(
        CONTROL_BASE_CLASSES,
        'min-h-24 resize-y leading-relaxed',
        getControlBorderClass(isInvalid),
        className,
      )}
      {...props}
    />
  );
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  hasError?: boolean;
  wrapperClassName?: string;
  ref?: Ref<HTMLSelectElement>;
}

export function Select({
  id,
  hasError,
  required,
  className,
  wrapperClassName,
  'aria-describedby': ariaDescribedBy,
  'aria-invalid': ariaInvalid,
  children,
  ref,
  ...props
}: SelectProps) {
  const field = useContext(FieldContext);
  const isInvalid = hasError ?? field?.hasError ?? false;

  return (
    <div className={cn('relative', wrapperClassName)}>
      <select
        ref={ref}
        id={id ?? field?.id}
        required={required ?? field?.required}
        aria-describedby={mergeDescribedBy(field?.describedBy, ariaDescribedBy)}
        aria-invalid={ariaInvalid ?? (isInvalid || undefined)}
        className={cn(
          CONTROL_BASE_CLASSES,
          'cursor-pointer appearance-none pr-10',
          getControlBorderClass(isInvalid),
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-secondary)]"
        aria-hidden="true"
      />
    </div>
  );
}
