import { getAccessToken } from '@/shared/session/auth-session';
import { apiClient, notifyUnauthorized } from './http-client';

export interface SseEvent {
  event: string;
  data: string;
}

/** Non-2xx answer before the stream opened; carries only status and machine `code`. */
export class StreamHttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | undefined,
  ) {
    super(`HTTP ${status}`);
  }
}

/** The request never reached the server or the connection dropped mid-stream. */
export class StreamNetworkError extends Error {}

/**
 * Splits buffered SSE text into complete events and returns the unfinished tail, so a chunk
 * boundary inside an event never loses or merges data.
 */
export function parseSse(buffer: string): { events: SseEvent[]; rest: string } {
  const normalized = buffer.replace(/\r\n/g, '\n');
  const blocks = normalized.split('\n\n');
  const rest = blocks.pop() ?? '';
  const events: SseEvent[] = [];
  for (const block of blocks) {
    let event = 'message';
    const data: string[] = [];
    for (const line of block.split('\n')) {
      if (line.startsWith('event:')) event = line.slice(6).trim();
      else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''));
    }
    if (data.length > 0) events.push({ event, data: data.join('\n') });
  }
  return { events, rest };
}

async function readCode(response: Response): Promise<string | undefined> {
  try {
    const body = (await response.json()) as { code?: unknown };
    return typeof body.code === 'string' ? body.code : undefined;
  } catch {
    return undefined;
  }
}

/**
 * POSTs JSON and yields server-sent events. Lives beside `apiClient` because axios cannot stream
 * a response body in the browser; it reuses the same base URL, bearer token and 401 handling.
 */
export async function* streamSse(
  path: string,
  body: unknown,
  signal?: AbortSignal,
): AsyncGenerator<SseEvent> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream',
  };
  const token = getAccessToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let response: Response;
  try {
    response = await fetch(`${apiClient.defaults.baseURL ?? ''}${path}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new StreamNetworkError('Request failed');
  }
  if (!response.ok) {
    if (response.status === 401) notifyUnauthorized();
    throw new StreamHttpError(response.status, await readCode(response));
  }
  if (!response.body) throw new StreamNetworkError('Empty stream');
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  try {
    for (;;) {
      let chunk: ReadableStreamReadResult<string>;
      try {
        chunk = await reader.read();
      } catch (error) {
        if (signal?.aborted) throw error;
        throw new StreamNetworkError('Stream interrupted');
      }
      if (chunk.done) break;
      const parsed = parseSse(buffer + chunk.value);
      buffer = parsed.rest;
      yield* parsed.events;
    }
    yield* parseSse(`${buffer}\n\n`).events;
  } finally {
    // A caller that stops early (e.g. after `done`) must not leave the connection open.
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}
