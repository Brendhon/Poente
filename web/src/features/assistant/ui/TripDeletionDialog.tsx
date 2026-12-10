import { useTranslation } from 'react-i18next';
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

/** Dedicated confirmation outside any batch: the trip, its period and what goes with it. */
export function TripDeletionDialog({
  item,
  open,
  onOpenChange,
  isConfirming,
  error,
  onConfirm,
}: TripDeletionDialogProps) {
  const { t } = useTranslation('assistant');
  const locale = useActiveLocale();
  const impact = tripDeletionImpact(item, t, locale);
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('deletion.title', { name: impact.name })}
      description={t('deletion.description')}
      confirmLabel={t('actions.deleteTrip')}
      cancelLabel={t('controls.cancel')}
      isConfirming={isConfirming}
      onConfirm={onConfirm}
    >
      <dl className="mt-4 space-y-2 rounded-xl border border-border-subtle bg-bg-elevated px-4 py-3 text-sm">
        {impact.period ? (
          <div className="flex justify-between gap-4">
            <dt className="text-text-secondary">{t('deletion.period')}</dt>
            <dd className="text-right text-text-primary">{impact.period}</dd>
          </div>
        ) : null}
        <div className="flex justify-between gap-4">
          <dt className="text-text-secondary">{t('deletion.activities')}</dt>
          <dd className="text-text-primary">
            {t('deletion.activityCount', { count: impact.activityCount })}
          </dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-text-secondary">{t('deletion.conversations')}</dt>
          <dd className="text-right text-text-primary">
            {t('deletion.conversationCount', { count: impact.conversationCount })},{' '}
            {t('deletion.messageCount', { count: impact.messageCount })}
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
