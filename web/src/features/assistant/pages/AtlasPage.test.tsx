// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, screen, waitFor } from '@testing-library/react';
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
});
