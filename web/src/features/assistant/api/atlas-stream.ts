import { streamSse } from '@/shared/api/sse-stream';
import type { AtlasSendBody, ReplyBlock } from '../model/atlas-types';
import type { AtlasProgress } from '../model/progress-label';

export type AtlasStreamEvent =
  | { type: 'accepted'; id: number; status: string }
  | { type: 'delta'; text: string }
  | ({ type: 'status' } & AtlasProgress)
  | { type: 'done'; id: number; text: string; blocks: ReplyBlock[] }
  | { type: 'error'; code: string };

/** Streams one traveler turn; unknown event names are skipped. */
export async function* sendAtlasMessage(
  conversationId: string,
  body: AtlasSendBody,
  signal?: AbortSignal,
): AsyncGenerator<AtlasStreamEvent> {
  for await (const event of streamSse(
    `/assistant/conversations/${conversationId}/messages`,
    body,
    signal,
  )) {
    if (!['accepted', 'status', 'delta', 'done', 'error'].includes(event.event)) continue;
    yield { type: event.event, ...(JSON.parse(event.data) as object) } as AtlasStreamEvent;
  }
}
