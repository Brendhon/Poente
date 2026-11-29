import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';
import {
  compactConversation,
  getActiveConversation,
  getConversationHistory,
  getConversationUsage,
  startConversation,
} from '../api/atlas-api';
import type { AtlasConversation, AtlasHistoryPage, AtlasTurn } from '../model/atlas-types';
import { atlasKeys } from './atlas-query-keys';

export const HISTORY_PAGE_SIZE = 30;

export type HistoryData = InfiniteData<AtlasHistoryPage, number>;

/** The scope's active conversation and its history, oldest turn first. */
export function useAtlasConversation(tripId: string | null) {
  const activeQuery = useQuery({
    queryKey: atlasKeys.active(tripId),
    queryFn: ({ signal }) => getActiveConversation(tripId, signal),
  });
  const conversation = activeQuery.data ?? null;

  const historyQuery = useInfiniteQuery({
    queryKey: atlasKeys.history(conversation?.id ?? ''),
    queryFn: ({ pageParam, signal }) =>
      getConversationHistory(conversation!.id, pageParam, HISTORY_PAGE_SIZE, signal),
    initialPageParam: 0,
    getNextPageParam: (last) =>
      (last.page + 1) * last.size < last.total ? last.page + 1 : undefined,
    enabled: Boolean(conversation),
    // A turn still pending after a reload resolves on the server; poll until it does.
    refetchInterval: (query) =>
      query.state.data?.pages[0]?.items[0]?.status === 'pending' ? 2000 : false,
  });

  const pages = historyQuery.data?.pages ?? [];
  // Turns cached after a reply shift the server's page boundaries, so a later page can repeat one.
  const seen = new Set<number>();
  const turns: AtlasTurn[] = pages
    .flatMap((page) => page.items)
    .filter((turn) => !seen.has(turn.id) && seen.add(turn.id))
    .reverse();
  const compactedUntil = Math.max(
    conversation?.compactedUntilMessageId ?? 0,
    pages[0]?.compactedUntilMessageId ?? 0,
  );

  return { activeQuery, historyQuery, conversation, turns, compactedUntil };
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
