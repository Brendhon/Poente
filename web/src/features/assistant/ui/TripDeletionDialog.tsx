import { useActiveLocale } from '@/shared/i18n';
import { ConfirmDialog } from '@/shared/ui';
import type { ProposalItem } from '../model/atlas-types';
import { tripDeletionImpact } from '../model/proposal-view';

export interface TripDeletionDialogProps {
  item: ProposalItem;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isConfirming: boolean;
  error: string | null;
  onConfirm: () => void;
}

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}

/** Dedicated confirmation outside any batch: the trip, its period and what goes with it. */
export function TripDeletionDialog({
  item,
  open,
  onOpenChange,
  isConfirming,
  error,
  onConfirm,
}: TripDeletionDialogProps) {
  const locale = useActiveLocale();
  const impact = tripDeletionImpact(item, locale);
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Excluir “${impact.name}”?`}
      description="Esta ação não pode ser desfeita. A viagem e tudo o que pertence a ela serão apagados."
      confirmLabel="Excluir viagem"
      isConfirming={isConfirming}
      onConfirm={onConfirm}
    >
      <dl className="mt-4 space-y-2 rounded-xl border border-border-subtle bg-bg-elevated px-4 py-3 text-sm">
        {impact.period ? (
          <div className="flex justify-between gap-4">
            <dt className="text-text-secondary">Período</dt>
            <dd className="text-right text-text-primary">{impact.period}</dd>
          </div>
        ) : null}
        <div className="flex justify-between gap-4">
          <dt className="text-text-secondary">Atividades</dt>
          <dd className="text-text-primary">
            {plural(impact.activityCount, 'atividade', 'atividades')}
          </dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-text-secondary">Conversas com o Atlas</dt>
          <dd className="text-right text-text-primary">
            {plural(impact.conversationCount, 'conversa', 'conversas')},{' '}
            {plural(impact.messageCount, 'mensagem', 'mensagens')}
          </dd>
        </div>
      </dl>
      {error ? (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      ) : null}
    </ConfirmDialog>
  );
}
