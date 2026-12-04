import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { isApiWakeupError } from '@/shared/api/api-readiness';
import { StreamHttpError } from '@/shared/api/sse-stream';
import { useApiReadiness } from '@/shared/providers';
import { startConversation } from '../api/atlas-api';
import { sendAtlasMessage } from '../api/atlas-stream';
import { getAtlasErrorMessage } from '../model/atlas-errors';
import type {
  AtlasConversation,
  AtlasFocus,
  AtlasMode,
  AtlasSendBody,
  AtlasTurn,
  ReplyBlock,
} from '../model/atlas-types';
import type { AtlasProgress } from '../model/progress-label';
import { atlasKeys } from './atlas-query-keys';
import type { HistoryData } from './useAtlasConversation';

export interface AtlasDraft {
  text?: string;
  /** A pick is sent alone: the stored message cannot tell a note from a label. */
  choice?: { turnId: number; ids: string[]; labels: string[] };
  focus?: AtlasFocus;
  afterDecisionId?: string;
}

/** The turn being streamed, shown until it lands in the history cache. */
export interface LiveTurn {
  question: string;
  answer: string;
  status: 'streaming' | 'failed';
  /** The latest step the server reported before text streams. */
  progress?: AtlasProgress;
  error?: string;
  terminal?: boolean;
  draft: AtlasDraft;
}

/** Mirrors the message the API stores for a picked choice, so the cache matches a reload. */
function questionOf(draft: AtlasDraft): string {
  if (!draft.choice) return draft.text ?? '';
  const { turnId, ids, labels } = draft.choice;
  return `Escolha do turno ${turnId} [${ids.join(', ')}]: ${labels.join(', ')}`;
}

function mergeTurn(data: HistoryData | undefined, turn: AtlasTurn): HistoryData {
  if (!data) {
    return {
      pages: [{ items: [turn], total: 1, page: 0, size: 30, compactedUntilMessageId: 0 }],
      pageParams: [0],
    };
  }
  const [first, ...rest] = data.pages;
  const existing = first.items.filter((item) => item.id !== turn.id);
  const items = [turn, ...existing].sort((a, b) => b.id - a.id);
  const total = existing.length === first.items.length ? first.total + 1 : first.total;
  return { ...data, pages: [{ ...first, items, total }, ...rest] };
}

function draftsTrip(blocks: ReplyBlock[]): boolean {
  return blocks.some(
    (block) =>
      block.type === 'proposal' &&
      block.items.some((item) => item.preview.command.action === 'createTrip'),
  );
}

export function useAtlasSend(
  tripId: string | null,
  conversation: AtlasConversation | null,
  mode: AtlasMode = 'fast',
) {
  const queryClient = useQueryClient();
  const { waitUntilReady, notifyPossiblySleeping } = useApiReadiness();
  const [live, setLive] = useState<LiveTurn | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const streamingIn = useRef<string | null>(null);

  useEffect(
    () => () => {
      abortRef.current?.abort();
      // The server still finishes an abandoned turn; read it again when the chat reopens.
      if (streamingIn.current) {
        void queryClient.invalidateQueries({ queryKey: atlasKeys.history(streamingIn.current) });
      }
    },
    [queryClient],
  );

  async function send(draft: AtlasDraft, retriedAfterWakeup = false): Promise<void> {
    if (!retriedAfterWakeup && abortRef.current) return;
    if (draft.afterDecisionId && !conversation) return;
    const controller = new AbortController();
    abortRef.current = controller;
    const question = questionOf(draft);
    setLive({ question, answer: '', status: 'streaming', draft });
    let answer = '';
    try {
      const ready = await waitUntilReady();
      if (controller.signal.aborted) return;
      if (!ready) {
        setLive((current) =>
          current
            ? {
                ...current,
                status: 'failed',
                error: 'O servidor demorou para responder. Tente enviar novamente.',
              }
            : current,
        );
        return;
      }
      let target =
        conversation ??
        queryClient.getQueryData<AtlasConversation | null>(atlasKeys.active(tripId)) ??
        null;
      if (!target) {
        target = await startConversation(tripId);
        // A new conversation has no history yet; seeding it avoids a read racing this turn.
        queryClient.setQueryData<HistoryData>(atlasKeys.history(target.id), {
          pages: [{ items: [], total: 0, page: 0, size: 30, compactedUntilMessageId: 0 }],
          pageParams: [0],
        });
        queryClient.setQueryData(atlasKeys.active(tripId), target);
      }
      const clientMessageId = draft.afterDecisionId ?? crypto.randomUUID();
      const body: AtlasSendBody = draft.afterDecisionId
        ? { afterDecisionId: draft.afterDecisionId, mode }
        : {
            clientMessageId,
            ...(draft.text ? { text: draft.text } : {}),
            ...(draft.choice
              ? { choice: { turnId: draft.choice.turnId, ids: draft.choice.ids } }
              : {}),
            ...(draft.focus ? { focus: draft.focus } : {}),
            mode,
          };
      streamingIn.current = target.id;
      for await (const event of sendAtlasMessage(target.id, body, controller.signal)) {
        if (event.type === 'status') {
          const progress = { step: event.step, detail: event.detail };
          setLive((current) => (current ? { ...current, progress } : current));
        } else if (event.type === 'delta') {
          answer += event.text;
          setLive((current) => (current ? { ...current, answer } : current));
        } else if (event.type === 'done') {
          const turn: AtlasTurn = {
            id: event.id,
            clientMessageId,
            question,
            answer: event.text,
            status: 'completed',
            createdAt: new Date().toISOString(),
            blocks: event.blocks as ReplyBlock[],
          };
          // A history read still in flight (e.g. for a just-created conversation) predates this
          // turn; cancel it so it cannot overwrite the reply.
          const historyKey = atlasKeys.history(target.id);
          await queryClient.cancelQueries({ queryKey: historyKey });
          const historyWasInvalidated = queryClient.getQueryState(historyKey)?.isInvalidated;
          queryClient.setQueryData<HistoryData>(historyKey, (data) => mergeTurn(data, turn));
          streamingIn.current = null;
          void queryClient.invalidateQueries({ queryKey: atlasKeys.usage(target.id) });
          // Resume a canceled refresh that may be fetching a newer turn, such as the itinerary offer.
          if (historyWasInvalidated || draftsTrip(turn.blocks)) {
            void queryClient.invalidateQueries({ queryKey: historyKey });
          }
          setLive(null);
          return;
        } else if (event.type === 'error') {
          throw Object.assign(new Error(event.code), { atlasCode: event.code });
        }
      }
      // The stream ended without a reply (e.g. a replayed pending turn): read the history.
      streamingIn.current = null;
      void queryClient.invalidateQueries({ queryKey: atlasKeys.usage(target.id) });
      await queryClient.invalidateQueries({ queryKey: atlasKeys.history(target.id) });
      setLive(null);
    } catch (error) {
      if (controller.signal.aborted) return;
      if (
        draft.afterDecisionId &&
        error instanceof StreamHttpError &&
        error.code === 'ATLAS_CONFLICT'
      ) {
        streamingIn.current = null;
        setLive(null);
        return;
      }
      if (!retriedAfterWakeup && answer === '' && isApiWakeupError(error)) {
        streamingIn.current = null;
        const woke = await notifyPossiblySleeping();
        if (controller.signal.aborted) return;
        if (woke) {
          await send(draft, true);
          return;
        }
        setLive((current) =>
          current
            ? {
                ...current,
                status: 'failed',
                error: 'O servidor demorou para responder. Tente enviar novamente.',
              }
            : current,
        );
        return;
      }
      if (streamingIn.current) {
        void queryClient.invalidateQueries({ queryKey: atlasKeys.usage(streamingIn.current) });
      }
      streamingIn.current = null;
      const code = (error as { atlasCode?: string }).atlasCode;
      const terminal = Boolean(draft.afterDecisionId && code === 'ATLAS_GENERATION_FAILED');
      setLive((current) =>
        current
          ? {
              ...current,
              status: 'failed',
              terminal,
              error: terminal
                ? 'A alteração foi salva. O Atlas não conseguiu continuar a conversa agora.'
                : code
                  ? 'O Atlas não conseguiu responder agora. Tente novamente.'
                  : getAtlasErrorMessage(error),
            }
          : current,
      );
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  }

  return {
    live,
    send,
    retry: () => (live && !live.terminal ? send(live.draft) : undefined),
    dismiss: () => setLive(null),
  };
}
