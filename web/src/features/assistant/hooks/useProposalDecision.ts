import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { savedTravelerKeys } from '@/features/profile';
import { tripKeys } from '@/features/trips';
import { decideProposal, type DecisionResult } from '../api/atlas-api';
import type { ProposalBlock, ProposalDecisionBody } from '../model/atlas-types';
import { atlasKeys } from './atlas-query-keys';
import type { HistoryData } from './useAtlasConversation';

export interface DecisionInput {
  action: 'confirm' | 'reject';
  itemIds: string[];
  acceptOverlaps?: boolean;
  dedicatedTripDeletion?: boolean;
}

function replaceCard(data: HistoryData | undefined, card: ProposalBlock): HistoryData | undefined {
  if (!data) return data;
  return {
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      items: page.items.map((turn) => ({
        ...turn,
        blocks: turn.blocks.map((block) =>
          block.type === 'proposal' && block.id === card.id ? card : block,
        ),
      })),
    })),
  };
}

/**
 * Decides items of one proposal card. The same `decisionId` is resent while the same decision is
 * retried, so a lost response can never apply a write twice.
 */
export function useProposalDecision(
  conversationId: string,
  card: ProposalBlock,
  onProposalClosed?: (decisionId: string) => void,
) {
  const queryClient = useQueryClient();
  const pendingDecision = useRef<{ key: string; id: string } | null>(null);

  return useMutation<DecisionResult, unknown, DecisionInput>({
    mutationFn: (input) => {
      const key = JSON.stringify([card.revision, input]);
      if (pendingDecision.current?.key !== key) {
        pendingDecision.current = { key, id: crypto.randomUUID() };
      }
      const body: ProposalDecisionBody = {
        decisionId: pendingDecision.current.id,
        revision: card.revision,
        action: input.action,
        itemIds: input.itemIds,
        acceptOverlaps: input.acceptOverlaps ?? false,
      };
      return decideProposal(card.id, body, input.dedicatedTripDeletion);
    },
    onSuccess: async (result, input) => {
      const decisionId = pendingDecision.current?.id;
      pendingDecision.current = null;
      if (result.kind === 'card') {
        queryClient.setQueryData<HistoryData>(atlasKeys.history(conversationId), (data) =>
          replaceCard(data, result.card),
        );
        const items = result.card.items;
        if (
          decisionId &&
          !result.stale &&
          items.some((item) => item.status === 'confirmed') &&
          !items.some((item) => item.status === 'pending' || item.tripId)
        ) {
          onProposalClosed?.(decisionId);
        }
      }
      if (result.kind === 'tripDeleted') {
        // The trip is gone: refresh lists only, so its open workspace does not refetch a 404.
        await queryClient.invalidateQueries({ queryKey: tripKeys.lists() });
        return;
      }
      if (input.action === 'confirm' && !result.stale) {
        // The new trip's first question comes from history, outside the decision receipt.
        if (result.card.items.some((item) => item.tripId)) {
          void queryClient.invalidateQueries({ queryKey: atlasKeys.history(conversationId) });
        }
        const savesTraveler = result.card.items.some((item) => {
          if (!input.itemIds.includes(item.id)) return false;
          const { action } = item.preview.command;
          if (action === 'removeSavedTraveler') return true;
          if (action === 'addTraveler') return item.preview.after?.saveForFuture === true;
          if (action === 'createTrip') {
            const travelers = item.preview.after?.travelers;
            return (
              Array.isArray(travelers) &&
              travelers.some(
                (entry) =>
                  typeof entry === 'object' &&
                  entry !== null &&
                  (entry as Record<string, unknown>).saveForFuture === true,
              )
            );
          }
          return false;
        });
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: tripKeys.all }),
          savesTraveler
            ? queryClient.invalidateQueries({ queryKey: savedTravelerKeys.all })
            : undefined,
        ]);
      }
    },
  });
}
