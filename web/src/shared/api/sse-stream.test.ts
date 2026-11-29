// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearAuthSession, setAccessToken } from '@/shared/session/auth-session';
import { readApiError } from './error-reader';
import { configureApiClient, setUnauthorizedHandler } from './http-client';
import { parseSse, streamSse, type SseEvent } from './sse-stream';

function streamOf(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
}

async function collect(iterable: AsyncIterable<SseEvent>): Promise<SseEvent[]> {
  const events: SseEvent[] = [];
  for await (const event of iterable) events.push(event);
  return events;
}

afterEach(() => {
  vi.unstubAllGlobals();
  setUnauthorizedHandler(null);
  clearAuthSession();
});

describe('parseSse', () => {
  it('keeps an unfinished event as the rest', () => {
    const parsed = parseSse('event: delta\ndata: {"text":"Ol"}\n\nevent: done\ndata: {');
    expect(parsed.events).toEqual([{ event: 'delta', data: '{"text":"Ol"}' }]);
    expect(parsed.rest).toBe('event: done\ndata: {');
  });
});

describe('streamSse', () => {
  it('posts with the bearer token and yields events split across chunks', async () => {
    configureApiClient('https://api.test');
    setAccessToken('jwt');
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(
          streamOf([
            'event: accepted\ndata: {"id":1}\n',
            '\nevent: delta\nda',
            'ta: {"text":"Oi"}\n\n',
          ]),
          { status: 200 },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    const events = await collect(streamSse('/assistant/x', { a: 1 }));

    expect(events.map((e) => e.event)).toEqual(['accepted', 'delta']);
    expect(events[1].data).toBe('{"text":"Oi"}');
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.test/assistant/x');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer jwt');
  });

  it('reports HTTP errors by code and calls the unauthorized handler on 401', async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ code: 'ATLAS_CONFLICT' }), { status: 409 }),
        )
        .mockResolvedValueOnce(new Response('', { status: 401 })),
    );

    const conflict = await collect(streamSse('/x', {})).catch((error: unknown) => error);
    expect(readApiError(conflict)).toEqual({ kind: 'api', status: 409, code: 'ATLAS_CONFLICT' });
    await collect(streamSse('/x', {})).catch(() => undefined);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('maps a failed request to a network error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    const error = await collect(streamSse('/x', {})).catch((e: unknown) => e);
    expect(readApiError(error).kind).toBe('network');
  });
});
