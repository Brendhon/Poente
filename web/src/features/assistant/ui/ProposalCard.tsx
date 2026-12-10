import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { ShareActivityMoveDialog, type SharedActivityMove } from '@/features/trips';
import { useActiveLocale } from '@/shared/i18n';
import { Button } from '@/shared/ui';
import { useProposalDecision, type DecisionInput } from '../hooks/useProposalDecision';
import { getAtlasErrorKey } from '../model/atlas-errors';
import type { ProposalBlock, ProposalItem } from '../model/atlas-types';
import {
  canDecideAll,
  confirmedActivityMoves,
  formatDay,
  moveConflicts,
  pendingItems,
} from '../model/proposal-view';
import { ProposalItemRow } from './ProposalItemRow';
import { TripDeletionDialog } from './TripDeletionDialog';

export interface ProposalCardProps {
  card: ProposalBlock;
  conversationId: string;
  /** Trip of the conversation, to link confirmed activity changes to the itinerary. */
  tripId: string | null;
  onTripCreated?: (tripId: string) => void;
  onTripDeleted?: () => void;
  /** An archived conversation: shows each item's final state without any decision. */
  readOnly?: boolean;
  onProposalClosed?: (decisionId: string) => void;
}

export function ProposalCard({
  card,
  conversationId,
  tripId,
  onTripCreated,
  onTripDeleted,
  readOnly = false,
  onProposalClosed,
}: ProposalCardProps) {
  const { t } = useTranslation('assistant');
  const locale = useActiveLocale();
  const decision = useProposalDecision(conversationId, card, onProposalClosed);
  const [acceptOverlaps, setAcceptOverlaps] = useState(false);
  const [stale, setStale] = useState(false);
  const [deleting, setDeleting] = useState<ProposalItem | null>(null);
  const [lastMove, setLastMove] = useState<SharedActivityMove[]>([]);
  const pending = pendingItems(card);
  const addedTravelers = pending.filter(
    (item) =>
      item.preview.command.action === 'reuseTraveler' ||
      (item.preview.command.action === 'addTraveler' &&
        item.preview.command.args?.alreadyCounted !== true),
  );
  const source = card.items.find((item) => item.preview.command.action === 'reuseTraveler')?.preview
    .after?.sourceTrip as
    { name?: string; startDate?: string; endDate?: string; alreadyOnTrip?: string[] } | undefined;
  const alreadyOnTrip = source?.alreadyOnTrip;
  const availablePlaces = addedTravelers[0]?.preview.after?.remainingTravelerCapacity;
  const groupOverCapacity =
    typeof availablePlaces === 'number' && addedTravelers.length > availablePlaces;
  const hasConflicts = !readOnly && pending.some((item) => moveConflicts(item).length > 0);
  const error = decision.isError ? t(getAtlasErrorKey(decision.error)) : null;

  function decide(input: DecisionInput) {
    setStale(false);
    decision.mutate(
      { ...input, acceptOverlaps },
      {
        onSuccess: (result) => {
          if (result.kind === 'tripDeleted') {
            setDeleting(null);
            onTripDeleted?.();
            return;
          }
          setStale(result.stale);
          if (result.stale || input.action !== 'confirm') return;
          const moves = confirmedActivityMoves(result.card, input.itemIds);
          if (moves.length) setLastMove(moves);
          const created = result.card.items.find(
            (item) => input.itemIds.includes(item.id) && item.tripId,
          );
          if (created?.tripId) onTripCreated?.(created.tripId);
        },
      },
    );
  }

  return (
    <section
      aria-label={t('proposal.region')}
      className="flex flex-col gap-3 rounded-xl border border-border-strong bg-bg-surface p-4"
    >
      {source?.name && (
        <div className="min-w-0 wrap-anywhere text-xs text-text-secondary">
          <p className="text-sm font-medium text-text-primary">{source.name}</p>
          {source.startDate && source.endDate && (
            <p>
              {t('proposal.dateRange', {
                start: formatDay(source.startDate, locale),
                end: formatDay(source.endDate, locale),
              })}
            </p>
          )}
          {alreadyOnTrip && alreadyOnTrip.length > 0 ? (
            <p>{t('proposal.alreadyOnTrip', { names: alreadyOnTrip.join(', ') })}</p>
          ) : null}
        </div>
      )}
      <ul className="space-y-3">
        {card.items.map((item) => (
          <ProposalItemRow
            key={item.id}
            item={item}
            tripId={tripId}
            isPending={decision.isPending}
            readOnly={readOnly}
            onReject={() => decide({ action: 'reject', itemIds: [item.id] })}
            onConfirm={() =>
              item.preview.command.action === 'deleteTrip'
                ? setDeleting(item)
                : decide({ action: 'confirm', itemIds: [item.id] })
            }
          />
        ))}
      </ul>

      {hasConflicts ? (
        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-text-primary">
          <input
            type="checkbox"
            checked={acceptOverlaps}
            onChange={(event) => setAcceptOverlaps(event.target.checked)}
            className="h-4 w-4 accent-accent-solid"
          />
          {t('proposal.acceptOverlap')}
        </label>
      ) : null}

      {!readOnly && groupOverCapacity && (
        <p className="text-xs text-warning">{t('proposal.capacity', { count: availablePlaces })}</p>
      )}
      {!readOnly && canDecideAll(card) ? (
        <div className="flex flex-wrap justify-end gap-2 border-t border-border-subtle pt-3">
          <Button
            variant="secondary"
            size="sm"
            disabled={decision.isPending}
            onClick={() => decide({ action: 'reject', itemIds: pending.map((item) => item.id) })}
          >
            {t('proposal.declineAll')}
          </Button>
          <Button
            size="sm"
            isLoading={decision.isPending}
            disabled={groupOverCapacity}
            onClick={() => decide({ action: 'confirm', itemIds: pending.map((item) => item.id) })}
          >
            {t('proposal.confirmAll')}
          </Button>
        </div>
      ) : null}

      <div aria-live="polite" className="text-xs empty:sr-only">
        {stale ? <p className="text-warning">{t('proposal.stale')}</p> : null}
        {error && !deleting ? (
          <p role="alert" className="text-danger">
            {error}
          </p>
        ) : null}
      </div>

      {!readOnly && tripId && lastMove.length > 0 ? (
        <div>
          <p role="status" className="sr-only">
            {t('proposal.shareReady')}
          </p>
          <ShareActivityMoveDialog tripId={tripId} moves={lastMove} locale={locale} />
        </div>
      ) : null}

      {deleting ? (
        <TripDeletionDialog
          item={deleting}
          open
          onOpenChange={(open) => {
            if (!open) setDeleting(null);
          }}
          isConfirming={decision.isPending}
          error={error}
          onConfirm={() =>
            decide({ action: 'confirm', itemIds: [deleting.id], dedicatedTripDeletion: true })
          }
        />
      ) : null}
    </section>
  );
}
