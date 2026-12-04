import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';
import { useApiReadiness } from '@/shared/providers';
import {
  compactConversation,
  getActiveConversation,
  getConversationHistory,
  getConversationUsage,
  listArchivedConversations,
  startConversation,
} from '../api/atlas-api';
import type {
  ArchivedConversationPage,
  AtlasConversation,
  AtlasHistoryPage,
  AtlasTurn,
} from '../model/atlas-types';
import { atlasKeys } from './atlas-query-keys';

export const HISTORY_PAGE_SIZE = 30;
const ARCHIVED_PAGE_SIZE = 20;

export type HistoryData = InfiniteData<AtlasHistoryPage, number>;

/** A conversation's history, oldest turn first; idle while `conversationId` is null. */
export function useConversationHistory(conversationId: string | null) {
  const historyQuery = useInfiniteQuery({
    queryKey: atlasKeys.history(conversationId ?? ''),
    queryFn: ({ pageParam, signal }) =>
      getConversationHistory(conversationId!, pageParam, HISTORY_PAGE_SIZE, signal),
    initialPageParam: 0,
    getNextPageParam: (last) =>
      (last.page + 1) * last.size < last.total ? last.page + 1 : undefined,
    enabled: Boolean(conversationId),
    // A turn still pending after a reload resolves on the server; poll until it does.
    refetchInterval: (query) =>
      query.state.data?.pages[0]?.items.some((turn) => turn.status === 'pending') ? 2000 : false,
  });

  const pages = historyQuery.data?.pages ?? [];
  // Turns cached after a reply shift the server's page boundaries, so a later page can repeat one.
  const seen = new Set<number>();
  const turns: AtlasTurn[] = pages
    .flatMap((page) => page.items)
    .filter((turn) => !seen.has(turn.id) && seen.add(turn.id))
    .reverse();

  return { historyQuery, turns, compactedUntil: pages[0]?.compactedUntilMessageId ?? 0 };
}

/** The scope's active conversation and its history, oldest turn first. */
export function useAtlasConversation(tripId: string | null) {
  const { status: apiStatus } = useApiReadiness();
  const activeQuery = useQuery({
    queryKey: atlasKeys.active(tripId),
    queryFn: ({ signal }) => getActiveConversation(tripId, signal),
    enabled: apiStatus === 'ready',
  });
  const conversation = activeQuery.data ?? null;
  const history = useConversationHistory(conversation?.id ?? null);
  const compactedUntil = Math.max(
    conversation?.compactedUntilMessageId ?? 0,
    history.compactedUntil,
  );

  return { activeQuery, ...history, conversation, compactedUntil };
}

/** Archived conversations of a scope, read only while the list is open and again on each opening. */
export function useArchivedConversations(tripId: string | null, open: boolean) {
  return useInfiniteQuery({
    queryKey: atlasKeys.archived(tripId),
    queryFn: ({ pageParam, signal }) =>
      listArchivedConversations(tripId, pageParam, ARCHIVED_PAGE_SIZE, signal),
    initialPageParam: 0,
    getNextPageParam: (last: ArchivedConversationPage) =>
      (last.page + 1) * last.size < last.total ? last.page + 1 : undefined,
    enabled: open,
    staleTime: 0,
  });
}

export function useConversationControls(tripId: string | null, conversationId: string | null) {
  const queryClient = useQueryClient();

  const compact = useMutation({
    mutationFn: () => compactConversation(conversationId!),
    onSuccess: ({ compactedUntilMessageId }) => {
      void queryClient.invalidateQueries({ queryKey: atlasKeys.usage(conversationId!) });
      queryClient.setQueryData<AtlasConversation | null>(atlasKeys.active(tripId), (current) =>
        current ? { ...current, compactedUntilMessageId } : current,
      );
    },
  });

  const restart = useMutation({
    mutationFn: () => startConversation(tripId),
    onSuccess: (conversation) => {
      queryClient.setQueryData(atlasKeys.active(tripId), conversation);
      void queryClient.invalidateQueries({ queryKey: atlasKeys.archived(tripId) });
    },
  });

  return { compact, restart };
}

/** Usage details, read only while the dialog is open and again on every opening. */
export function useConversationUsage(conversationId: string, open: boolean) {
  return useQuery({
    queryKey: atlasKeys.usage(conversationId),
    queryFn: ({ signal }) => getConversationUsage(conversationId, signal),
    enabled: open,
    staleTime: 0,
  });
}
