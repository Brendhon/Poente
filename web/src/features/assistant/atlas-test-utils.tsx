import { vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import type { ReactElement } from 'react';
import { createMemoryRouter, RouterProvider, type RouteObject } from 'react-router-dom';
import { apiClient } from '@/shared/api/http-client';
import { AuthProvider } from '@/shared/session';
import type {
  AtlasConversation,
  AtlasHistoryPage,
  AtlasTurn,
  ConversationUsage,
} from './model/atlas-types';

export interface Call {
  method: string;
  url: string;
  data: unknown;
}

/** Fake API: `handler` returns `[status, body]` per request; every call is recorded. */
export function mockApi(handler: (call: Call) => [number, unknown], modes = ['fast']) {
  const calls: Call[] = [];
  apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    const call = {
      method: (config.method ?? 'get').toUpperCase(),
      url: `${config.url}${config.params ? `?${new URLSearchParams(config.params as Record<string, string>)}` : ''}`,
      data: config.data ? JSON.parse(config.data as string) : undefined,
    };
    calls.push(call);
    const [status, data] =
      call.url === '/assistant/conversations/modes' ? [200, { modes }] : handler(call);
    const response = { data, status, statusText: '', headers: new AxiosHeaders(), config };
    if (status >= 400) {
      throw new AxiosError('fail', String(status), config, undefined, response);
    }
    return response;
  };
  return calls;
}

/** A fetch stub answering one SSE stream per call, each a list of `[event, payload]`. */
export function sseResponse(events: [string, unknown][]): Response {
  const text = events.map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream({
      start(controller) {
        text.forEach((chunk) => controller.enqueue(encoder.encode(chunk)));
        controller.close();
      },
    }),
    { status: 200 },
  );
}

/** An SSE stream the test feeds event by event, to assert what shows between events. */
export function controlledSse() {
  const encoder = new TextEncoder();
  let controller!: ReadableStreamDefaultController<Uint8Array>;
  const response = new Response(
    new ReadableStream<Uint8Array>({
      start(c) {
        controller = c;
      },
    }),
    { status: 200 },
  );
  return {
    response,
    emit(event: string, data: unknown) {
      controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
    },
    close: () => controller.close(),
  };
}

export const CONVERSATION: AtlasConversation = {
  id: 'c1',
  tripId: null,
  archived: false,
  updatedAt: '2026-11-29T00:00:00Z',
  compactedUntilMessageId: 0,
};

export function history(items: AtlasTurn[], compactedUntilMessageId = 0): AtlasHistoryPage {
  return {
    items: [...items].reverse(),
    total: items.length,
    page: 0,
    size: 30,
    compactedUntilMessageId,
  };
}

export function turn(overrides: Partial<AtlasTurn> & { id: number }): AtlasTurn {
  return {
    clientMessageId: `m${overrides.id}`,
    question: 'Olá',
    answer: 'Oi! Para onde vamos?',
    status: 'completed',
    createdAt: '2026-11-29T00:00:00Z',
    blocks: [],
    ...overrides,
  };
}

export function renderRoutes(routes: RouteObject[], initialEntry: string) {
  const queryClient = new QueryClient({
    // Same staleTime as AppProviders, so cached replies are not refetched on mount.
    defaultOptions: { queries: { retry: false, staleTime: 30_000 }, mutations: { retry: false } },
  });
  const router = createMemoryRouter(routes, { initialEntries: [initialEntry] });
  const view = render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>,
  );
  return { ...view, router, queryClient };
}

export function renderAtPath(element: ReactElement, path = '/') {
  return renderRoutes(
    [
      { path, element },
      { path: '*', element: <p>Outra rota</p> },
    ],
    path,
  );
}

/** jsdom's AbortSignal is not the one undici's Request accepts; router navigations need this. */
export function stubRequestWithoutSignal() {
  const OriginalRequest = globalThis.Request;
  vi.stubGlobal(
    'Request',
    class extends OriginalRequest {
      constructor(input: RequestInfo | URL, init?: RequestInit) {
        const rest = { ...init };
        delete rest.signal;
        super(input, rest);
      }
    },
  );
}

/** Usage of two turns, newest first: a failed reply after a completed one. */
export const USAGE: ConversationUsage = {
  totals: {
    inputTokens: 1200,
    outputTokens: 300,
    reasoningTokens: 0,
    searches: 0,
    latencyMs: 5440,
    estimatedCostUsd: null,
    models: ['gemini-lite', 'gemini-flash'],
  },
  turns: [
    {
      messageId: 2,
      status: 'failed',
      createdAt: '2026-11-29T14:40:00Z',
      failure: 'TRUNCATED',
      latencyMs: 2200,
      estimatedCostUsd: null,
      operations: [
        {
          operation: 'REPLY',
          model: 'gemini-flash',
          inputTokens: 500,
          outputTokens: 100,
          reasoningTokens: null,
          latencyMs: 2200,
          searches: 0,
          failure: 'TRUNCATED',
          estimatedCostUsd: null,
        },
      ],
    },
    {
      messageId: 1,
      status: 'completed',
      createdAt: '2026-11-29T14:32:00Z',
      failure: null,
      latencyMs: 3240,
      estimatedCostUsd: null,
      operations: [
        {
          operation: 'PLAN',
          model: 'gemini-lite',
          inputTokens: 400,
          outputTokens: 50,
          reasoningTokens: null,
          latencyMs: 900,
          searches: 0,
          failure: null,
          estimatedCostUsd: null,
        },
        {
          operation: 'REPLY',
          model: 'gemini-flash',
          inputTokens: 300,
          outputTokens: 150,
          reasoningTokens: null,
          latencyMs: 2340,
          searches: 0,
          failure: null,
          estimatedCostUsd: null,
        },
      ],
    },
  ],
};
