import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from './Button';
import { FormActions } from './FormActions';

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  trigger?: ReactElement;
  children?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'primary';
  isConfirming?: boolean;
  confirmDisabled?: boolean;
  onConfirm: () => void;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  trigger,
  children,
  confirmLabel,
  cancelLabel,
  variant = 'danger',
  isConfirming = false,
  confirmDisabled = false,
  onConfirm,
}: ConfirmDialogProps) {
  const { t } = useTranslation();
  function handleOpenChange(nextOpen: boolean) {
    if (isConfirming && !nextOpen) {
      return;
    }
    onOpenChange(nextOpen);
  }

  return (
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      {trigger ? <Dialog.Trigger asChild>{trigger}</Dialog.Trigger> : null}
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60 backdrop-blur-[2px]" />
        <Dialog.Content
          onEscapeKeyDown={(event) => {
            if (isConfirming) {
              event.preventDefault();
            }
          }}
          onInteractOutside={(event) => {
            if (isConfirming) {
              event.preventDefault();
            }
          }}
          className="fixed left-1/2 top-1/2 z-40 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-border-strong bg-bg-surface p-6 shadow-2xl focus:outline-none"
        >
          <div className="flex items-start justify-between gap-4">
            <Dialog.Title className="font-display text-lg font-semibold text-text-primary">
              {title}
            </Dialog.Title>
            <Dialog.Close asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label={t('actions.close')}
                disabled={isConfirming}
                className="-mr-2 -mt-2 text-text-secondary hover:text-text-primary"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </Button>
            </Dialog.Close>
          </div>

          <Dialog.Description className="mt-2 text-sm leading-relaxed text-text-secondary">
            {description}
          </Dialog.Description>
          {children}

          <FormActions divided={false} className="mt-6">
            <Dialog.Close asChild>
              <Button variant="secondary" disabled={isConfirming}>
                {cancelLabel ?? t('actions.cancel')}
              </Button>
            </Dialog.Close>
            <Button
              variant={variant}
              disabled={confirmDisabled}
              isLoading={isConfirming}
              onClick={() => {
                onConfirm();
              }}
            >
              {confirmLabel ?? t('actions.confirm')}
            </Button>
          </FormActions>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
