import { useTranslation } from 'react-i18next';
import type { UnsavedChangesGuard } from '../hooks/useUnsavedChangesGuard';
import { ConfirmDialog } from './ConfirmDialog';

interface UnsavedChangesDialogProps {
  guard: UnsavedChangesGuard;
  title?: string;
  description?: string;
  cancelLabel?: string;
}

export function UnsavedChangesDialog({
  guard,
  title,
  description,
  cancelLabel,
}: UnsavedChangesDialogProps) {
  const { t } = useTranslation();
  return (
    <ConfirmDialog
      open={guard.isPromptOpen}
      onOpenChange={(open) => {
        if (!open) guard.cancelLeave();
      }}
      title={title ?? t('unsaved.title')}
      description={description ?? t('unsaved.description')}
      confirmLabel={t('actions.leaveWithoutSaving')}
      cancelLabel={cancelLabel ?? t('actions.keepEditing')}
      variant="danger"
      onConfirm={guard.confirmLeave}
    />
  );
}
