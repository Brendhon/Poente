import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { Check, ChevronDown } from 'lucide-react';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from './Button';

interface ChoiceMenuProps {
  label: string;
  descriptionId?: string;
  placeholder?: string;
  options: readonly { value: string; label: string }[];
  value?: string;
  disabled?: boolean;
  restoreFocusOnSelect?: boolean;
  onChange: (value: string) => void;
}

export function ChoiceMenu({
  label,
  descriptionId,
  placeholder = label,
  options,
  value = '',
  disabled,
  restoreFocusOnSelect = true,
  onChange,
}: ChoiceMenuProps) {
  const { t } = useTranslation();
  const pendingChoice = useRef<string | null>(null);
  const selected = options.find((option) => option.value === value);

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <Button
          type="button"
          variant="secondary"
          disabled={disabled}
          aria-label={
            selected ? t('choiceMenu.selection', { label, selection: selected.label }) : label
          }
          aria-describedby={descriptionId}
          className="min-h-11 w-full justify-between gap-2 bg-bg-elevated/50 px-3 text-left data-[state=open]:border-accent-text"
        >
          <span className="min-w-0 truncate">{selected?.label ?? placeholder}</span>
          <ChevronDown className="size-4 shrink-0 text-text-secondary" aria-hidden="true" />
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={6}
          collisionPadding={12}
          onCloseAutoFocus={(event) => {
            if (pendingChoice.current === null) return;
            const choice = pendingChoice.current;
            pendingChoice.current = null;
            if (!restoreFocusOnSelect) event.preventDefault();
            onChange(choice);
          }}
          className="z-50 max-h-[var(--radix-dropdown-menu-content-available-height)] max-w-[var(--radix-dropdown-menu-content-available-width)] min-w-[var(--radix-dropdown-menu-trigger-width)] overflow-y-auto rounded-xl border border-border-strong bg-bg-surface p-1 shadow-xl"
        >
          <DropdownMenu.RadioGroup
            value={value}
            onValueChange={(choice) => {
              pendingChoice.current = choice;
            }}
          >
            {options.map((option) => (
              <DropdownMenu.RadioItem
                key={option.value}
                value={option.value}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-3 py-1.5 text-sm wrap-anywhere outline-none data-[state=checked]:bg-accent-soft data-[state=checked]:text-accent-text data-highlighted:bg-bg-elevated data-highlighted:text-text-primary"
              >
                <span className="min-w-0 flex-1">{option.label}</span>
                <DropdownMenu.ItemIndicator
                  className="shrink-0 text-accent-text"
                  aria-hidden="true"
                >
                  <Check className="size-4" />
                </DropdownMenu.ItemIndicator>
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
