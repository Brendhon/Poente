// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '@/shared/api/http-client';
import { ROUTES } from '@/shared/routes/routes';
import {
  CONVERSATION,
  history,
  mockApi,
  renderRoutes,
  sseResponse,
  stubRequestWithoutSignal,
  turn,
  USAGE,
} from '../atlas-test-utils';
import { AtlasPage } from './AtlasPage';

const originalAdapter = apiClient.defaults.adapter;
beforeEach(stubRequestWithoutSignal);
afterEach(() => {
  cleanup();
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

  it('shows models by role, tokens, estimated cost, latency and friendly failures', async () => {
    mockApi((call) => {
      if (call.url.startsWith('/assistant/conversations/active')) return [200, CONVERSATION];
      if (call.url === '/assistant/conversations/c1/usage') return [200, USAGE];
      return [200, history([turn({ id: 1 })])];
    });
    renderPage();

    const dialog = await openDetails();
    expect(await within(dialog).findByText('Modelo de planejamento')).toBeInTheDocument();
    expect(within(dialog).getByText('gemini-lite')).toBeInTheDocument();
    expect(within(dialog).getByText('Modelo de resposta')).toBeInTheDocument();
    expect(within(dialog).getByText('gemini-flash')).toBeInTheDocument();
    expect(within(dialog).getByText('1.500')).toBeInTheDocument();
    expect(within(dialog).getByText('Custo estimado')).toBeInTheDocument();
    expect(within(dialog).getAllByText(/Estimativa indisponível/)).toHaveLength(3);
    expect(within(dialog).getByText(/3,2 s/)).toBeInTheDocument();
    expect(within(dialog).getByText(/2,2 s/)).toBeInTheDocument();
    expect(
      within(dialog).getByText('A resposta foi interrompida. Tente de novo.'),
    ).toBeInTheDocument();
    expect(dialog).not.toHaveTextContent(/TRUNCATED|PLAN|REPLY|CLASSIFY/);

    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Opções da conversa' })).toHaveFocus();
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
    let usage = { totals: USAGE.totals, turns: [USAGE.turns[1]] };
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
    expect(await within(dialog).findAllByRole('listitem')).toHaveLength(1);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    usage = USAGE;
    await userEvent.type(screen.getByRole('textbox'), 'E agora?{Enter}');
    expect(await screen.findByText('Feito.')).toBeInTheDocument();
    dialog = await openDetails();
    await waitFor(() => expect(within(dialog).getAllByRole('listitem')).toHaveLength(2));
    expect(calls.filter((call) => call.url.endsWith('/usage'))).toHaveLength(2);
  });
});
