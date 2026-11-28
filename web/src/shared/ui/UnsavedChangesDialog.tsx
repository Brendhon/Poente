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
  title = 'Descartar alterações não salvas?',
  description = 'Você tem alterações pendentes neste formulário. Se sair agora, o que foi modificado será perdido.',
  cancelLabel = 'Continuar editando',
}: UnsavedChangesDialogProps) {
  return (
    <ConfirmDialog
      open={guard.isPromptOpen}
      onOpenChange={(open) => {
        if (!open) guard.cancelLeave();
      }}
      title={title}
      description={description}
      confirmLabel="Sair sem salvar"
      cancelLabel={cancelLabel}
      variant="danger"
      onConfirm={guard.confirmLeave}
    />
  );
}
