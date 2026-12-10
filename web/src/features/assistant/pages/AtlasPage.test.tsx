// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '@/shared/api/http-client';
import { applyLocale, DEFAULT_LOCALE } from '@/shared/i18n';
import { ApiReadinessProvider } from '@/shared/providers';
import { ROUTES } from '@/shared/routes/routes';
import {
  controlledSse,
  CONVERSATION,
  history,
  mockApi,
  renderRoutes,
  sseResponse,
  stubRequestWithoutSignal,
  turn,
  USAGE,
} from '../atlas-test-utils';
import { atlasKeys } from '../hooks/atlas-query-keys';
import type { HistoryData } from '../hooks/useAtlasConversation';
import type { ProposalBlock, ProposalItemStatus } from '../model/atlas-types';
import { AtlasPage } from './AtlasPage';

const originalAdapter = apiClient.defaults.adapter;
beforeEach(stubRequestWithoutSignal);
afterEach(() => {
  cleanup();
  applyLocale(DEFAULT_LOCALE);
  vi.useRealTimers();
  vi.unstubAllGlobals();
  apiClient.defaults.adapter = originalAdapter;
});

function renderPage() {
  return renderRoutes(
    [
      { path: ROUTES.assistant, element: <AtlasPage /> },
      { path: ROUTES.tripDetailsPattern, element: <p>Workspace da viagem</p> },
    ],
    ROUTES.assistant,
  );
}

function bodyOf(fetchMock: ReturnType<typeof vi.fn>, call: number) {
  return JSON.parse((fetchMock.mock.calls[call][1] as RequestInit).body as string) as Record<
    string,
    unknown
  >;
}

describe('AtlasPage', () => {
  it('localizes the more-options action and history without changing the stored choice', async () => {
    applyLocale('en');
    const storedChoice = 'Escolha do turno 19 [more-options]: Ver outras opções';
    let turns = [
      turn({
        id: 19,
        question: 'Sugira um café',
        answer: 'Conheça o Café Lua.',
        blocks: [
          {
            type: 'options',
            mode: 'single',
            options: [{ placeId: 'p1', displayName: 'Café Lua' }],
          },
        ],
      }),
    ];
    mockApi((call) => {
      if (call.url.startsWith('/assistant/conversations/active')) return [200, CONVERSATION];
      if (call.url.includes('/messages')) return [200, history(turns)];
      return [404, { code: 'NOT_FOUND' }];
    });
    const stream = controlledSse();
    const fetchMock = vi.fn().mockResolvedValue(stream.response);
    vi.stubGlobal('fetch', fetchMock);
    const { queryClient } = renderPage();

    expect(await screen.findByText('Conheça o Café Lua.')).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: 'Discard' }));
    await userEvent.click(screen.getByRole('button', { name: 'Show other options' }));

    expect(await screen.findByText('Show other options')).toBeInTheDocument();
    expect(bodyOf(fetchMock, 0)).toMatchObject({ choice: { turnId: 19, ids: ['more-options'] } });
    expect(bodyOf(fetchMock, 0)).not.toHaveProperty('text');
    stream.emit('done', { id: 20, text: 'Encontrei outras opções.', blocks: [] });
    stream.close();
    expect(await screen.findByText('Encontrei outras opções.')).toBeInTheDocument();
    expect(
      queryClient.getQueryData<HistoryData>(atlasKeys.history(CONVERSATION.id))?.pages[0].items[0]
        .question,
    ).toBe(storedChoice);

    turns = [
      ...turns,
      turn({ id: 20, question: storedChoice, answer: 'Encontrei outras opções.' }),
    ];
    cleanup();
    renderPage();
    expect(await screen.findByText('Show other options')).toBeInTheDocument();
    expect(screen.getByText('Sugira um café')).toBeInTheDocument();
  });

  it('starts a conversation from a starter, streams the reply and answers its question', async () => {
    const calls = mockApi((call) => {
      if (call.url.startsWith('/assistant/conversations/active')) return [204, ''];
      if (call.method === 'POST' && call.url === '/assistant/conversations')
        return [201, CONVERSATION];
      return [200, history([])];
    });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        sseResponse([
          ['accepted', { id: 1, status: 'pending' }],
          ['delta', { text: 'Ótimo! ' }],
          [
            'done',
            {
              id: 1,
              text: 'Ótimo! Quem vai com você?',
              blocks: [
                {
                  type: 'question',
                  text: 'Quem vai?',
                  mode: 'single',
                  choices: [
                    { id: '1', label: 'Sozinho' },
                    { id: '2', label: 'Casal' },
                  ],
                },
              ],
            },
          ],
        ]),
      )
      .mockResolvedValueOnce(
        sseResponse([
          ['accepted', { id: 2, status: 'pending' }],
          ['done', { id: 2, text: 'Perfeito.', blocks: [] }],
        ]),
      );
    vi.stubGlobal('fetch', fetchMock);
    renderPage();

    await userEvent.click(
      await screen.findByRole('button', { name: 'Quero planejar uma viagem do zero' }),
    );
    expect(await screen.findByText('Ótimo! Quem vai com você?')).toBeInTheDocument();
    expect(
      calls.some((call) => call.method === 'POST' && call.url === '/assistant/conversations'),
    ).toBe(true);
    expect(bodyOf(fetchMock, 0)).toMatchObject({ text: 'Quero planejar uma viagem do zero' });
    expect(screen.getByPlaceholderText('Ou responda com suas palavras…')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Casal' }));
    expect(await screen.findByText('Perfeito.')).toBeInTheDocument();
    expect(bodyOf(fetchMock, 1)).toMatchObject({ choice: { turnId: 1, ids: ['2'] } });
    expect(screen.getByText('Casal', { selector: 'span' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Casal' })).toBeDisabled();
  });

  it('sends the picked mode and hides the picker when deep is not configured', async () => {
    mockApi(
      (call) =>
        call.url.startsWith('/assistant/conversations/active')
          ? [200, CONVERSATION]
          : [200, history([])],
      ['fast', 'deep'],
    );
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(sseResponse([['done', { id: 5, text: 'Pronto.', blocks: [] }]]));
    vi.stubGlobal('fetch', fetchMock);
    renderPage();

    await userEvent.click(await screen.findByRole('radio', { name: 'Caprichado' }));
    expect(screen.getByText('Pensa mais antes de responder e demora mais.')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Mensagem para o Atlas'), 'Natal em julho{Enter}');
    expect(await screen.findByText('Pronto.')).toBeInTheDocument();
    expect(bodyOf(fetchMock, 0)).toMatchObject({ mode: 'deep' });
    cleanup();

    mockApi((call) =>
      call.url.startsWith('/assistant/conversations/active')
        ? [200, CONVERSATION]
        : [200, history([])],
    );
    renderPage();
    await screen.findByLabelText('Mensagem para o Atlas');
    expect(screen.queryByRole('radio', { name: 'Caprichado' })).not.toBeInTheDocument();
    window.localStorage.clear();
  });

  it('offers a retry when the reply fails', async () => {
    mockApi((call) =>
      call.url.startsWith('/assistant/conversations/active')
        ? [200, CONVERSATION]
        : [200, history([])],
    );
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(sseResponse([['error', { code: 'ATLAS_GENERATION_FAILED' }]]))
      .mockResolvedValueOnce(sseResponse([['done', { id: 5, text: 'Agora foi.', blocks: [] }]]));
    vi.stubGlobal('fetch', fetchMock);
    renderPage();

    await userEvent.type(
      await screen.findByLabelText('Mensagem para o Atlas'),
      'Lisboa em maio{Enter}',
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('não conseguiu responder');
    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByText('Agora foi.')).toBeInTheDocument();
    expect(bodyOf(fetchMock, 1).clientMessageId).not.toBe(bodyOf(fetchMock, 0).clientMessageId);
  });

  it('marks compacted history and compacts or restarts the conversation from the menu', async () => {
    const calls = mockApi((call) => {
      if (call.url.startsWith('/assistant/conversations/active')) return [200, CONVERSATION];
      if (call.url.endsWith('/compact')) return [200, { compactedUntilMessageId: 2 }];
      if (call.method === 'POST' && call.url === '/assistant/conversations') {
        return [201, { ...CONVERSATION, id: 'c2' }];
      }
      if (call.url.startsWith('/assistant/conversations/c2/')) return [200, history([])];
      return [200, history([turn({ id: 1 }), turn({ id: 2, question: 'E o clima?' })], 1)];
    });
    renderPage();

    expect(
      await screen.findByRole('separator', { name: 'Contexto compactado' }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Opções da conversa' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Compactar conversa' }));
    expect(await screen.findByText(/Conversa compactada/)).toBeInTheDocument();
    expect(calls.some((call) => call.url === '/assistant/conversations/c1/compact')).toBe(true);

    await userEvent.click(screen.getByRole('button', { name: 'Opções da conversa' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Nova conversa' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Nova conversa' }));
    await waitFor(() => expect(screen.queryByText('E o clima?')).not.toBeInTheDocument());
    expect(
      screen.getByRole('button', { name: 'Quero planejar uma viagem do zero' }),
    ).toBeInTheDocument();
  });

  it('opens the created trip with the conversation once its proposal is confirmed', async () => {
    const proposal = {
      type: 'proposal',
      id: 'p1',
      revision: 1,
      items: [
        {
          id: 'i1',
          status: 'pending',
          preview: { command: { action: 'createTrip' }, before: {}, after: { name: 'Recife' } },
        },
      ],
    };
    mockApi((call) => {
      if (call.url.startsWith('/assistant/conversations/active')) return [200, CONVERSATION];
      if (call.url.startsWith('/assistant/proposals/')) {
        return [
          200,
          {
            ...proposal,
            revision: 2,
            items: [{ ...proposal.items[0], status: 'confirmed', tripId: 't9' }],
          },
        ];
      }
      return [200, history([turn({ id: 1, blocks: [proposal as never] })])];
    });
    const { router, queryClient } = renderPage();

    await userEvent.click(await screen.findByRole('button', { name: 'Confirmar' }));
    expect(await screen.findByText('Workspace da viagem')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/trips/details/t9');
    expect(router.state.location.search).toBe('?atlas=1');
    expect(queryClient.getQueryData(['atlas', 'active', 't9'])).toMatchObject({
      id: 'c1',
      tripId: 't9',
    });
  });

  async function openDetails() {
    await userEvent.click(await screen.findByRole('button', { name: 'Opções da conversa' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Detalhes da conversa' }));
    return screen.findByRole('dialog', { name: 'Detalhes da conversa' });
  }

  it('shows usage summary with models by role, tokens, replies and average latency, hiding unavailable cost', async () => {
    mockApi((call) => {
      if (call.url.startsWith('/assistant/conversations/active')) return [200, CONVERSATION];
      if (call.url === '/assistant/conversations/c1/usage') return [200, USAGE];
      return [200, history([turn({ id: 1 })])];
    });
    renderPage();

    const dialog = await openDetails();
    expect(await within(dialog).findByText('Planejamento')).toBeInTheDocument();
    expect(within(dialog).getByText('gemini-lite')).toBeInTheDocument();
    expect(within(dialog).getByText('Resposta')).toBeInTheDocument();
    expect(within(dialog).getByText('gemini-flash')).toBeInTheDocument();
    expect(within(dialog).getByText('1.500')).toBeInTheDocument();
    expect(within(dialog).getByText('1.200')).toBeInTheDocument();
    expect(within(dialog).getByText('300')).toBeInTheDocument();
    expect(within(dialog).getByText('Respostas')).toBeInTheDocument();
    expect(within(dialog).getByText('2')).toBeInTheDocument();
    expect(within(dialog).getByText('Tempo médio')).toBeInTheDocument();
    expect(within(dialog).getByText('2,7 s')).toBeInTheDocument();
    expect(within(dialog).queryByText('Custo estimado')).not.toBeInTheDocument();
    expect(within(dialog).queryByText(/Estimativa indisponível/)).not.toBeInTheDocument();
    expect(within(dialog).queryByText(/tarifas de referência/)).not.toBeInTheDocument();
    expect(within(dialog).queryAllByRole('listitem')).toHaveLength(0);
    expect(dialog).not.toHaveTextContent(/TRUNCATED|PLAN|REPLY|CLASSIFY/);

    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Opções da conversa' })).toHaveFocus();
  });

  it('shows estimated cost, web searches and reasoning tokens when present', async () => {
    mockApi((call) => {
      if (call.url.startsWith('/assistant/conversations/active')) return [200, CONVERSATION];
      if (call.url === '/assistant/conversations/c1/usage') {
        return [
          200,
          {
            ...USAGE,
            totals: {
              ...USAGE.totals,
              reasoningTokens: 200,
              searches: 4,
              estimatedCostUsd: 0.0123,
            },
          },
        ];
      }
      return [200, history([turn({ id: 1 })])];
    });
    renderPage();

    const dialog = await openDetails();
    expect(await within(dialog).findByText('Custo estimado')).toBeInTheDocument();
    expect(within(dialog).getByText('US$ 0,0123')).toBeInTheDocument();
    expect(within(dialog).getByText(/tarifas de referência/)).toBeInTheDocument();
    expect(within(dialog).getByText('Pesquisas na web')).toBeInTheDocument();
    expect(within(dialog).getByText('4')).toBeInTheDocument();
    expect(within(dialog).getByText('Raciocínio')).toBeInTheDocument();
    expect(within(dialog).getByText('200')).toBeInTheDocument();
  });

  it('shows the empty and error states and retries the details', async () => {
    let usageCalls = 0;
    mockApi((call) => {
      if (call.url.startsWith('/assistant/conversations/active')) return [200, CONVERSATION];
      if (call.url === '/assistant/conversations/c1/usage') {
        usageCalls += 1;
        return usageCalls === 1 ? [500, {}] : [200, { totals: USAGE.totals, turns: [] }];
      }
      return [200, history([])];
    });
    renderPage();

    const dialog = await openDetails();
    expect(
      await within(dialog).findByText('Não foi possível carregar os detalhes'),
    ).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Tentar novamente' }));
    expect(await within(dialog).findByText('Nenhum uso registrado ainda')).toBeInTheDocument();
  });

  it('disables the details before the first message', async () => {
    mockApi((call) => {
      if (call.url.startsWith('/assistant/conversations/active')) return [204, ''];
      return [200, history([])];
    });
    renderPage();

    await userEvent.click(await screen.findByRole('button', { name: 'Opções da conversa' }));
    expect(await screen.findByRole('menuitem', { name: 'Detalhes da conversa' })).toHaveAttribute(
      'data-disabled',
    );
  });

  it('reads the details again after a new reply', async () => {
    let usage = {
      totals: { ...USAGE.totals, inputTokens: 700, outputTokens: 200 },
      turns: [USAGE.turns[1]],
    };
    const calls = mockApi((call) => {
      if (call.url.startsWith('/assistant/conversations/active')) return [200, CONVERSATION];
      if (call.url === '/assistant/conversations/c1/usage') return [200, usage];
      return [200, history([turn({ id: 1 })])];
    });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        sseResponse([
          ['accepted', { id: 2, status: 'pending' }],
          ['done', { id: 2, text: 'Feito.', blocks: [] }],
        ]),
      ),
    );
    renderPage();

    let dialog = await openDetails();
    expect(await within(dialog).findByText('900')).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    usage = USAGE;
    await userEvent.type(screen.getByRole('textbox'), 'E agora?{Enter}');
    expect(await screen.findByText('Feito.')).toBeInTheDocument();
    dialog = await openDetails();
    expect(await within(dialog).findByText('1.500')).toBeInTheDocument();
    expect(calls.filter((call) => call.url.endsWith('/usage'))).toHaveLength(2);
  });

  it('shows the progress step while waiting and drops it once text streams', async () => {
    mockApi((call) =>
      call.url.startsWith('/assistant/conversations/active')
        ? [200, CONVERSATION]
        : [200, history([])],
    );
    const stream = controlledSse();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(stream.response));
    renderPage();

    await userEvent.type(
      await screen.findByLabelText('Mensagem para o Atlas'),
      'O que fazer em Natal?{Enter}',
    );
    expect(await screen.findByText('Atlas está pensando…')).toBeInTheDocument();
    stream.emit('accepted', { id: 1, status: 'pending' });
    stream.emit('status', { step: 'understanding' });
    expect(await screen.findByText('Entendendo seu pedido…')).toBeInTheDocument();
    stream.emit('status', { step: 'web', detail: 'praias de Natal' });
    expect(await screen.findByText('Pesquisando: praias de Natal…')).toBeInTheDocument();
    stream.emit('status', { step: 'planner-internal' });
    expect(await screen.findByText('Atlas está pensando…')).toBeInTheDocument();
    stream.emit('status', { step: 'writing' });
    expect(await screen.findByText('Escrevendo a resposta…')).toBeInTheDocument();

    stream.emit('delta', { text: 'Ponta Negra ' });
    expect(await screen.findByText('Ponta Negra')).toBeInTheDocument();
    expect(screen.queryByText('Escrevendo a resposta…')).not.toBeInTheDocument();
    stream.emit('done', { id: 1, text: 'Ponta Negra e Genipabu.', blocks: [] });
    stream.close();
    expect(await screen.findByText('Ponta Negra e Genipabu.')).toBeInTheDocument();
  });

  it('marks older trip drafts as superseded without a reload', async () => {
    const draft = (
      id: string,
      name: string,
      status: ProposalItemStatus = 'pending',
    ): ProposalBlock => ({
      type: 'proposal',
      id,
      revision: 1,
      items: [
        {
          id: `${id}-i`,
          status,
          preview: { command: { action: 'createTrip' }, before: {}, after: { name } },
        },
      ],
    });
    let superseded = false;
    const calls = mockApi((call) => {
      if (call.url.startsWith('/assistant/conversations/active')) return [200, CONVERSATION];
      const first = turn({
        id: 1,
        blocks: [draft('p1', 'Natal', superseded ? 'superseded' : 'pending')],
      });
      return [
        200,
        history(
          superseded ? [first, turn({ id: 2, blocks: [draft('p2', 'Natal e Pipa')] })] : [first],
        ),
      ];
    });
    const historyReads = () =>
      calls.filter((call) => call.url.startsWith('/assistant/conversations/c1/messages')).length;
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          sseResponse([
            ['done', { id: 2, text: 'Ajustei.', blocks: [draft('p2', 'Natal e Pipa')] }],
          ]),
        )
        .mockResolvedValueOnce(sseResponse([['done', { id: 3, text: 'Combinado.', blocks: [] }]])),
    );
    renderPage();

    expect(await screen.findByRole('button', { name: 'Confirmar' })).toBeInTheDocument();
    const readsBefore = historyReads();
    superseded = true;
    await userEvent.type(screen.getByLabelText('Mensagem para o Atlas'), 'Inclui Pipa{Enter}');

    const old = (await screen.findByText('Substituída')).closest('li')!;
    expect(within(old).getByText('Natal')).toBeInTheDocument();
    expect(within(old).queryByRole('button')).not.toBeInTheDocument();
    const fresh = screen.getByText('Natal e Pipa').closest('li')!;
    expect(within(fresh).getByRole('button', { name: 'Confirmar' })).toBeInTheDocument();
    expect(historyReads()).toBe(readsBefore + 1);

    await userEvent.type(screen.getByLabelText('Mensagem para o Atlas'), 'Obrigado{Enter}');
    expect(await screen.findByText('Combinado.')).toBeInTheDocument();
    expect(historyReads()).toBe(readsBefore + 1);
  });

  it('waits for API readiness before loading active conversation and retries send after a 503 wakeup', async () => {
    const calls: string[] = [];
    let resolveHealth!: () => void;
    let healthCount = 0;

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      calls.push(config.url ?? '');
      if (config.url === '/actuator/health') {
        healthCount += 1;
        if (healthCount === 1) {
          await new Promise<void>((resolve) => {
            resolveHealth = resolve;
          });
        }
        return {
          data: { status: 'UP' },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.url === '/assistant/conversations/modes') {
        return {
          data: { modes: ['fast'] },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.url?.startsWith('/assistant/conversations/active')) {
        return {
          data: CONVERSATION,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.url?.startsWith('/assistant/conversations/c1/messages')) {
        return {
          data: history([]),
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      throw new AxiosError('Unexpected', 'ERR_BAD_REQUEST', config);
    };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({}), { status: 503 }))
      .mockResolvedValueOnce(
        sseResponse([['done', { id: 1, text: 'Acordei e respondi.', blocks: [] }]]),
      );
    vi.stubGlobal('fetch', fetchMock);

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 30_000 }, mutations: { retry: false } },
    });
    const router = createMemoryRouter([{ path: ROUTES.assistant, element: <AtlasPage /> }], {
      initialEntries: [ROUTES.assistant],
    });

    render(
      <QueryClientProvider client={queryClient}>
        <ApiReadinessProvider>
          <RouterProvider router={router} />
        </ApiReadinessProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(calls).toContain('/actuator/health');
    });
    expect(calls.some((url) => url.startsWith('/assistant/conversations/active'))).toBe(false);

    await act(async () => {
      resolveHealth();
    });

    await userEvent.type(
      await screen.findByLabelText('Mensagem para o Atlas'),
      'Bate-volta em Pipa{Enter}',
    );

    expect(await screen.findByText('Acordei e respondi.')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('reuses newly created conversation on 503 retry and preserves message when wakeup times out', async () => {
    let startCalls = 0;
    let healthCalls = 0;
    let activeCalls = 0;
    let failHealth = false;

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.url === '/actuator/health') {
        healthCalls += 1;
        if (failHealth) {
          throw new AxiosError('Network Error', 'ERR_NETWORK', config);
        }
        return {
          data: { status: 'UP' },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.url === '/assistant/conversations/modes') {
        return {
          data: { modes: ['fast'] },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.url?.startsWith('/assistant/conversations/active')) {
        activeCalls += 1;
        return {
          data: '',
          status: 204,
          statusText: 'No Content',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.method === 'post' && config.url === '/assistant/conversations') {
        startCalls += 1;
        return {
          data: CONVERSATION,
          status: 201,
          statusText: 'Created',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.url?.startsWith('/assistant/conversations/c1/messages')) {
        return {
          data: history([]),
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      throw new AxiosError('Unexpected', 'ERR_BAD_REQUEST', config);
    };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({}), { status: 503 }))
      .mockResolvedValueOnce(
        sseResponse([['done', { id: 1, text: 'Conversa única.', blocks: [] }]]),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({}), { status: 503 }));
    vi.stubGlobal('fetch', fetchMock);

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 30_000 }, mutations: { retry: false } },
    });
    const router = createMemoryRouter([{ path: ROUTES.assistant, element: <AtlasPage /> }], {
      initialEntries: [ROUTES.assistant],
    });

    render(
      <QueryClientProvider client={queryClient}>
        <ApiReadinessProvider>
          <RouterProvider router={router} />
        </ApiReadinessProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(activeCalls).toBeGreaterThanOrEqual(1);
    });
    await userEvent.click(
      await screen.findByRole('button', { name: 'Quero planejar uma viagem do zero' }),
    );
    expect(await screen.findByText('Conversa única.')).toBeInTheDocument();
    expect(startCalls).toBe(1);
    expect(healthCalls).toBeGreaterThanOrEqual(2);

    vi.useFakeTimers();
    failHealth = true;
    const input = screen.getByLabelText('Mensagem para o Atlas');
    await act(async () => {
      fireEvent.change(input, { target: { value: 'Segunda mensagem' } });
      fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });
      await vi.advanceTimersByTimeAsync(60_000);
    });
    vi.useRealTimers();

    expect(screen.getByText('Segunda mensagem')).toBeInTheDocument();
    expect(
      screen.getByText('O servidor demorou para responder. Tente enviar novamente.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument();
  });

  it('provides a back link to the trips dashboard', async () => {
    const user = userEvent.setup();
    mockApi((call) =>
      call.url.startsWith('/assistant/conversations/active') ? [204, ''] : [200, history([])],
    );
    renderRoutes(
      [
        { path: ROUTES.home, element: <p>Minhas viagens</p> },
        { path: ROUTES.assistant, element: <AtlasPage /> },
      ],
      ROUTES.assistant,
    );

    const backLink = await screen.findByRole('link', { name: 'Voltar às minhas viagens' });
    await user.click(backLink);
    expect(await screen.findByText('Minhas viagens')).toBeInTheDocument();
  });
});
