import { isAxiosError } from 'axios';
import { apiClient } from '@/shared/api/http-client';
import type {
  ArchivedConversationPage,
  AtlasConversation,
  AtlasHistoryPage,
  AtlasMode,
  ConversationUsage,
  ProposalBlock,
  ProposalDecisionBody,
} from '../model/atlas-types';

const BASE = '/assistant/conversations';

/** Modes this server can run; `deep` only when its models are configured. */
export async function getAtlasModes(signal?: AbortSignal): Promise<AtlasMode[]> {
  const response = await apiClient.get<{ modes: AtlasMode[] }>(`${BASE}/modes`, { signal });
  return response.data.modes;
}

/** The active conversation of a scope (trip or Dashboard), or `null` before the first message. */
export async function getActiveConversation(
  tripId: string | null,
  signal?: AbortSignal,
): Promise<AtlasConversation | null> {
  const response = await apiClient.get<AtlasConversation | ''>(`${BASE}/active`, {
    params: tripId ? { tripId } : undefined,
    signal,
  });
  return response.status === 204 || !response.data ? null : response.data;
}

/** Starts a conversation; archives the previous active one in the same scope. */
export async function startConversation(tripId: string | null): Promise<AtlasConversation> {
  const response = await apiClient.post<AtlasConversation>(BASE, tripId ? { tripId } : {});
  return response.data;
}

/** Archived conversations of a scope with at least one message, most recently updated first. */
export async function listArchivedConversations(
  tripId: string | null,
  page: number,
  size: number,
  signal?: AbortSignal,
): Promise<ArchivedConversationPage> {
  const response = await apiClient.get<ArchivedConversationPage>(BASE, {
    params: { ...(tripId ? { tripId } : {}), page, size },
    signal,
  });
  return response.data;
}

export async function getConversationHistory(
  conversationId: string,
  page: number,
  size: number,
  signal?: AbortSignal,
): Promise<AtlasHistoryPage> {
  const response = await apiClient.get<AtlasHistoryPage>(`${BASE}/${conversationId}/messages`, {
    params: { page, size },
    signal,
  });
  return response.data;
}

export async function compactConversation(
  conversationId: string,
): Promise<{ compactedUntilMessageId: number }> {
  const response = await apiClient.post<{ compactedUntilMessageId: number }>(
    `${BASE}/${conversationId}/compact`,
  );
  return response.data;
}

/** Models, tokens, latency and estimated cost of a conversation, newest turn first. */
export async function getConversationUsage(
  conversationId: string,
  signal?: AbortSignal,
): Promise<ConversationUsage> {
  const response = await apiClient.get<ConversationUsage>(`${BASE}/${conversationId}/usage`, {
    signal,
  });
  return response.data;
}

export type DecisionResult =
  { kind: 'card'; card: ProposalBlock; stale: boolean } | { kind: 'tripDeleted' };

function isProposal(data: unknown): data is ProposalBlock {
  return (
    typeof data === 'object' && data !== null && (data as { type?: unknown }).type === 'proposal'
  );
}

/**
 * Sends a decision. A 409 whose body is a proposal means the card changed (stale revision or
 * preview) and must be reviewed again; it is returned, not thrown.
 */
export async function decideProposal(
  proposalId: string,
  body: ProposalDecisionBody,
  dedicatedTripDeletion = false,
): Promise<DecisionResult> {
  const path = `/assistant/proposals/${proposalId}/${dedicatedTripDeletion ? 'confirm-trip-deletion' : 'decisions'}`;
  try {
    const response = await apiClient.post<unknown>(path, body);
    return isProposal(response.data)
      ? { kind: 'card', card: response.data, stale: false }
      : { kind: 'tripDeleted' };
  } catch (error) {
    if (isAxiosError(error) && error.response?.status === 409 && isProposal(error.response.data)) {
      return { kind: 'card', card: error.response.data, stale: true };
    }
    throw error;
  }
}
