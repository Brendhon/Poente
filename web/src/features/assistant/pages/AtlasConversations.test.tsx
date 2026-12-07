// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TripWorkspacePage } from '@/features/trips/pages/TripWorkspacePage';
import { apiClient } from '@/shared/api/http-client';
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
} from '../atlas-test-utils';
import { atlasKeys } from '../hooks/atlas-query-keys';
import type { HistoryData } from '../hooks/useAtlasConversation';
import type {
  AtlasTurn,
  ProposalBlock,
  ProposalItemStatus,
  ReplyBlock,
} from '../model/atlas-types';
import { AtlasChat } from '../ui/AtlasChat';
import { AtlasTripLayout } from '../ui/AtlasTripLayout';
import { AtlasPage } from './AtlasPage';

// End-to-end conversations of a first-time traveler, with the API and the SSE stream faked.

const originalAdapter = apiClient.defaults.adapter;
beforeEach(stubRequestWithoutSignal);
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();
  apiClient.defaults.adapter = originalAdapter;
});

const input = () => screen.getByLabelText('Mensagem para o Atlas');

function bodyOf(fetchMock: ReturnType<typeof vi.fn>, call: number) {
  return JSON.parse((fetchMock.mock.calls[call][1] as RequestInit).body as string) as Record<
    string,
    unknown
  >;
}

function tripDraft(
  id: string,
  travelerCount: number,
  status: ProposalItemStatus = 'pending',
): ProposalBlock {
  return {
    type: 'proposal',
    id,
    revision: 1,
    items: [
      {
        id: `${id}-trip`,
        status,
        preview: {
          command: { action: 'createTrip' },
          before: {},
          after: {
            name: 'Férias em Natal',
            description: 'Praias tranquilas com as crianças.',
            country: { code: 'BR', name: 'Brasil' },
            destinations: ['Natal'],
            startDate: '2027-07-10',
            endDate: '2027-07-17',
            profile: {
              travelerCount,
              groupComposition: 'FAMILY_WITH_KIDS',
              budgetTier: 'BUDGET',
              pace: null,
              tripInterests: [],
              groupConstraints: 'Alergia a camarão',
            },
          },
        },
      },
    ],
  };
}

/** The label/value pairs a proposal row shows, in reading order. */
function changesOf(row: HTMLElement): Record<string, string | null | undefined> {
  return Object.fromEntries(
    [...row.querySelectorAll('dt')].map((dt) => [
      dt.textContent,
      dt.nextElementSibling?.textContent,
    ]),
  );
}

describe('Atlas conversations', () => {
  it('continues once from the closing decision, with no traveler message', async () => {
    const user = userEvent.setup();
    let card: ProposalBlock = {
      type: 'proposal',
      id: 'athens',
      revision: 1,
      items: ['Cafe Avissinia', 'Maiandros'].map((title) => ({
        id: title,
        status: 'pending',
        preview: { command: { action: 'createActivity' }, after: { title } },
      })),
    };
    const calls = mockApi((call) => {
      if (call.url.startsWith('/assistant/conversations/active')) return [200, CONVERSATION];
      if (call.url.includes('/messages?'))
        return [
          200,
          history([turn({ id: 1, question: 'Restaurantes em Atenas', blocks: [card] })]),
        ];
      if (call.url === '/assistant/proposals/athens/decisions') {
        const { action, itemIds } = call.data as { action: string; itemIds: string[] };
        card = {
          ...card,
          revision: card.revision + 1,
          items: card.items.map((item) =>
            itemIds.includes(item.id)
              ? { ...item, status: action === 'confirm' ? 'confirmed' : 'rejected' }
              : item,
          ),
        };
        return [200, card];
      }
      throw new Error(`Unexpected request ${call.url}`);
    });
    const stream = controlledSse();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(sseResponse([['error', { code: 'ATLAS_GENERATION_FAILED' }]]))
      .mockResolvedValueOnce(
        sseResponse([['done', { id: 2, text: 'Resposta do Atlas', blocks: [] }]]),
      )
      .mockResolvedValueOnce(stream.response);
    vi.stubGlobal('fetch', fetchMock);
    renderRoutes(
      [
        {
          path: '/',
          element: <AtlasChat tripId={null} title="Atlas" starters={[]} layout="page" />,
        },
      ],
      '/',
    );

    await user.click((await screen.findAllByRole('button', { name: 'Confirmar' }))[0]);
    await screen.findByText('Confirmado');
    expect(fetchMock).not.toHaveBeenCalled();
    await user.type(input(), 'Minha outra pergunta{Enter}');
    const retry = await screen.findByRole('button', { name: 'Tentar novamente' });
    await user.click(screen.getByRole('button', { name: 'Recusar' }));
    await screen.findByText('Recusado');
    expect(retry).toBeVisible();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await user.click(retry);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    const closing = calls.filter((call) => call.method === 'POST').at(-1)?.data as {
      decisionId: string;
    };
    expect(bodyOf(fetchMock, 2)).toEqual({ afterDecisionId: closing.decisionId, mode: 'fast' });

    await act(async () => {
      stream.emit('status', { step: 'places', detail: 'restaurantes em Heraklion' });
      stream.emit('delta', { text: 'Salvei a alteração.' });
    });
    const acknowledgement = await screen.findByText('Salvei a alteração.');
    expect(acknowledgement).toBeVisible();
    expect(acknowledgement.nextElementSibling).toBeNull();
    expect(screen.getByText('Buscando: restaurantes em Heraklion…')).toBeVisible();
    await act(async () => {
      stream.emit('delta', { text: '\n\nQuer ver restaurantes em Heraklion?' });
    });
    expect(await screen.findByText('Quer ver restaurantes em Heraklion?')).toBeVisible();
    expect(screen.queryByText('Buscando: restaurantes em Heraklion…')).toBeNull();
    await act(async () => {
      stream.emit('done', {
        id: 3,
        text: 'Salvei a alteração.\n\nQuer ver restaurantes em Heraklion?',
        blocks: [],
      });
      stream.close();
    });
    expect(await screen.findByText(/Quer ver restaurantes em Heraklion/)).toBeVisible();
    expect(screen.queryByText(closing.decisionId)).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('plans a family trip from a starter to a confirmed draft, correcting it on the way', async () => {
    // The server's stored turns: each reply lands here, so history reads match what streamed.
    const server: AtlasTurn[] = [];
    function reply(id: number, question: string, text: string, blocks: ReplyBlock[] = []) {
      server.push(turn({ id, question, answer: text, blocks }));
      return { id, text, blocks };
    }
    let started = false;
    const calls = mockApi((call) => {
      if (call.url.startsWith('/assistant/conversations/active')) {
        return started ? [200, CONVERSATION] : [204, ''];
      }
      if (call.method === 'POST' && call.url === '/assistant/conversations') {
        started = true;
        return [201, CONVERSATION];
      }
      if (call.url === '/assistant/proposals/p2/decisions') {
        const card = tripDraft('p2', 5);
        const confirmed: ProposalBlock = {
          ...card,
          revision: 2,
          items: [{ ...card.items[0], status: 'confirmed', tripId: 't9' }],
        };
        server[3] = { ...server[3], blocks: [confirmed] };
        server.push(
          turn({ id: 5, question: 'Qual é a previsão de chuva?', status: 'pending', answer: null }),
          turn({
            id: 6,
            question: '',
            answer: '',
            blocks: [
              {
                type: 'question',
                text: 'Quer planejar as atividades da viagem agora?',
                mode: 'single',
                choices: [
                  { id: 'plan-activities', label: 'Planejar as atividades agora' },
                  { id: 'defer-itinerary', label: 'Agora não' },
                ],
              },
            ],
          }),
        );
        return [200, confirmed];
      }
      return [200, history(server)];
    });
    const first = controlledSse();
    const third = controlledSse();
    const fetchMock = vi.fn().mockResolvedValueOnce(first.response);
    vi.stubGlobal('fetch', fetchMock);
    const { router } = renderRoutes(
      [
        { path: ROUTES.assistant, element: <AtlasPage /> },
        {
          path: ROUTES.tripDetailsPattern,
          element: (
            <AtlasChat tripId="t9" title="Workspace da viagem" starters={[]} layout="page" />
          ),
        },
      ],
      ROUTES.assistant,
    );

    // 1. A vague start: Atlas asks who is going.
    await userEvent.click(
      await screen.findByRole('button', { name: 'Quero planejar uma viagem do zero' }),
    );
    first.emit('accepted', { id: 1, status: 'pending' });
    first.emit('status', { step: 'understanding' });
    expect(await screen.findByText('Entendendo seu pedido…')).toBeInTheDocument();
    first.emit(
      'done',
      reply(1, 'Quero planejar uma viagem do zero', 'Que legal! Quem vai com você?', [
        {
          type: 'question',
          text: 'Quem vai?',
          mode: 'single',
          choices: [
            { id: '1', label: 'Sozinho' },
            { id: '2', label: 'Casal' },
            { id: '3', label: 'Família' },
          ],
        },
      ]),
    );
    first.close();
    expect(await screen.findByText('Que legal! Quem vai com você?')).toBeInTheDocument();

    // 2. A tap on a choice instead of typing.
    fetchMock.mockResolvedValueOnce(
      sseResponse([
        [
          'done',
          reply(
            2,
            'Escolha do turno 1 [3]: Família',
            'Para onde e quando? Conte também o orçamento e qualquer cuidado especial.',
          ),
        ],
      ]),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Família' }));
    expect(await screen.findByText(/Para onde e quando\?/)).toBeInTheDocument();
    expect(bodyOf(fetchMock, 1)).toMatchObject({ choice: { turnId: 1, ids: ['3'] } });

    // 3. Plain words with no year: Atlas drafts the trip with description and profile.
    fetchMock.mockResolvedValueOnce(third.response);
    const ask = 'Natal em julho, somos 4, grana curta, meu filho tem alergia a camarão';
    await userEvent.type(input(), `${ask}{Enter}`);
    third.emit('status', { step: 'thinking' });
    expect(await screen.findByText('Pensando na melhor resposta…')).toBeInTheDocument();
    third.emit('status', { step: 'writing' });
    expect(await screen.findByText('Escrevendo a resposta…')).toBeInTheDocument();
    third.emit(
      'done',
      reply(3, ask, 'Montei a viagem:\n\n- **4 pessoas**, sem camarão no cardápio', [
        tripDraft('p1', 4),
      ]),
    );
    third.close();
    expect(await screen.findByText('4 pessoas', { selector: 'strong' })).toBeInTheDocument();
    const draft = screen.getByRole('heading', { name: 'Férias em Natal' }).closest('li')!;
    expect(changesOf(draft)).toMatchObject({
      Descrição: 'Praias tranquilas com as crianças.',
      Início: '10 de jul 2027',
      'Viajantes sem nome': '4',
      Grupo: 'Família com crianças',
      Orçamento: 'Econômico',
      Restrições: 'Alergia a camarão',
    });
    expect(changesOf(draft)).not.toHaveProperty('Ritmo do grupo');

    // 4. A correction: the new draft replaces the old one, which the history read now marks.
    fetchMock.mockResolvedValueOnce(
      sseResponse([
        ['done', reply(4, 'Na verdade somos 5', 'Corrigi para 5 pessoas.', [tripDraft('p2', 5)])],
      ]),
    );
    server[2] = { ...server[2], blocks: [tripDraft('p1', 4, 'superseded')] };
    await userEvent.type(input(), 'Na verdade somos 5{Enter}');
    const old = (await screen.findByText('Substituída')).closest('li')!;
    expect(changesOf(old)).toMatchObject({ 'Viajantes sem nome': '4' });
    expect(within(old).queryByRole('button')).not.toBeInTheDocument();
    const [, fresh] = screen.getAllByRole('heading', { name: 'Férias em Natal' });
    const freshRow = fresh.closest('li')!;
    expect(changesOf(freshRow)).toMatchObject({ 'Viajantes sem nome': '5' });
    expect(screen.getAllByRole('button', { name: 'Confirmar' })).toHaveLength(1);

    // 5. Confirming opens the new trip with the conversation.
    await userEvent.click(within(freshRow).getByRole('button', { name: 'Confirmar' }));
    expect(await screen.findByText('Workspace da viagem')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/trips/details/t9');
    expect(router.state.location.search).toBe('?atlas=1');
    expect(
      calls.find((call) => call.url === '/assistant/proposals/p2/decisions')?.data,
    ).toMatchObject({ action: 'confirm', itemIds: ['p2-trip'] });

    const defer = await screen.findByRole('button', { name: 'Agora não' });
    expect(defer).toBeDisabled();
    server[4] = { ...server[4], status: 'completed', answer: 'Pode chover.' };
    await waitFor(() => expect(defer).toBeEnabled(), { timeout: 4000 });
    fetchMock.mockResolvedValueOnce(
      sseResponse([
        ['done', reply(7, 'Escolha do turno 6 [defer-itinerary]: Agora não', 'Tudo bem.')],
      ]),
    );
    await userEvent.click(defer);
    expect(await screen.findByText('Tudo bem.')).toBeInTheDocument();
    expect(bodyOf(fetchMock, 4)).toMatchObject({
      choice: { turnId: 6, ids: ['defer-itinerary'] },
    });
  });

  it.each(['cached', 'invalidated'])(
    'keeps the itinerary offer actionable when an older stream completes with %s history',
    async (historyState) => {
      const first = turn({ id: 1 });
      const pending = turn({ id: 2, question: 'E o clima?', answer: null, status: 'pending' });
      const offer = turn({
        id: 3,
        question: '',
        answer: '',
        blocks: [
          {
            type: 'question',
            text: 'Quer planejar as atividades da viagem agora?',
            mode: 'single',
            choices: [{ id: 'plan-activities', label: 'Planejar as atividades agora' }],
          },
        ],
      });
      let stored = [first];
      mockApi((call) =>
        call.url.startsWith('/assistant/conversations/active')
          ? [200, { ...CONVERSATION, tripId: 't9' }]
          : [200, history(stored)],
      );
      const stream = controlledSse();
      vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(stream.response));
      const { queryClient } = renderRoutes(
        [
          {
            path: '/',
            element: <AtlasChat tripId="t9" title="Atlas" starters={[]} layout="page" />,
          },
        ],
        '/',
      );
      await screen.findByText(first.answer!);
      await userEvent.type(input(), 'E o clima?{Enter}');
      await screen.findByText('E o clima?');

      const key = atlasKeys.history('c1');
      if (historyState === 'cached') {
        act(() => {
          queryClient.setQueryData<HistoryData>(key, {
            pages: [history([first, pending, offer])],
            pageParams: [0],
          });
        });
      } else {
        await queryClient.invalidateQueries({ queryKey: key, refetchType: 'none' });
      }
      stored = [first, { ...pending, status: 'completed', answer: 'Pode chover.' }, offer];
      stream.emit('done', { id: 2, text: 'Pode chover.', blocks: [] });
      stream.close();

      const choice = await screen.findByRole('button', { name: 'Planejar as atividades agora' });
      await waitFor(() => expect(choice).toBeEnabled());
      expect(queryClient.getQueryData<HistoryData>(key)?.pages[0]?.total).toBe(3);
    },
  );

  it('streams a Markdown itinerary in the trip panel after showing each research step', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('min-width'),
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    mockApi((call) => {
      if (call.url.startsWith('/trips/t1/itinerary')) return [200, ITINERARY];
      if (call.url === '/trips/t1/travelers')
        return [200, { items: [], manualTravelerCount: null }];
      if (call.url.startsWith('/trips/t1')) return [200, TRIP];
      if (call.url.startsWith('/assistant/conversations/active')) {
        return [200, { ...CONVERSATION, tripId: 't1' }];
      }
      return [200, history([])];
    });
    const stream = controlledSse();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(stream.response));
    renderRoutes(
      [
        {
          element: <AtlasTripLayout />,
          children: [{ path: ROUTES.tripDetailsPattern, element: <TripWorkspacePage /> }],
        },
      ],
      ROUTES.tripDetails('t1', { view: 'agenda', atlas: true }),
    );
    const panel = await screen.findByRole('complementary', { name: 'Atlas' });

    await userEvent.type(
      await within(panel).findByLabelText('Mensagem para o Atlas'),
      'Monta um roteiro de 2 dias com praia{Enter}',
    );
    stream.emit('status', { step: 'trip' });
    expect(await within(panel).findByText('Consultando sua viagem…')).toBeInTheDocument();
    stream.emit('status', { step: 'places', detail: 'praias em Natal' });
    expect(await within(panel).findByText('Buscando: praias em Natal…')).toBeInTheDocument();
    stream.emit('status', { step: 'web', detail: 'clima em julho' });
    expect(await within(panel).findByText('Pesquisando: clima em julho…')).toBeInTheDocument();

    const partial = '## Dia 1\n- **Manhã:** Praia de Ponta Negra\n';
    stream.emit('delta', { text: partial });
    expect(
      await within(panel).findByRole('heading', { name: 'Dia 1', level: 3 }),
    ).toBeInTheDocument();
    expect(within(panel).getByText('Manhã:', { selector: 'strong' })).toBeInTheDocument();
    expect(within(panel).queryByText(/Pesquisando|Buscando|Consultando/)).not.toBeInTheDocument();

    const rest =
      '- **Tarde:** feirinha de artesanato\n\n# Dia 2\n- Passeio de buggy em [Genipabu](https://example.com/genipabu)';
    stream.emit('delta', { text: rest });
    stream.emit('done', {
      id: 1,
      text: partial + rest,
      blocks: [
        {
          type: 'proposal',
          id: 'p7',
          revision: 1,
          items: [
            {
              id: 'a1',
              status: 'pending',
              preview: {
                command: { action: 'createActivity' },
                before: {},
                after: { title: 'Praia de Ponta Negra', startDate: '2027-03-10', type: 'leisure' },
              },
            },
          ],
        },
      ],
    });
    stream.close();

    expect(await within(panel).findByText('Nova atividade')).toBeInTheDocument();
    await waitFor(() =>
      expect(
        within(panel)
          .getAllByRole('heading', { level: 3 })
          .map((h) => h.textContent),
      ).toEqual(['Dia 1', 'Dia 2', 'Praia de Ponta Negra']),
    );
    expect(within(panel).getByRole('link', { name: 'Genipabu' })).toHaveAttribute(
      'target',
      '_blank',
    );
    expect(panel.textContent).not.toMatch(/\*\*|#/);
  });
});

const TRIP = {
  id: 't1',
  name: 'Férias em Natal',
  description: null,
  country: { code: 'BR', name: 'Brasil' },
  destinations: ['Natal'],
  startDate: '2027-03-10',
  endDate: '2027-03-11',
  defaultCurrency: 'BRL',
  currencyFractionDigits: 2,
  status: 'future',
  profile: {
    travelerCount: null,
    groupComposition: null,
    budgetTier: null,
    pace: null,
    tripInterests: [],
    groupConstraints: null,
  },
  createdAt: '2026-11-26T00:00:00Z',
  updatedAt: '2026-11-26T00:00:00Z',
};

const ITINERARY = {
  tripId: 't1',
  startDate: '2027-03-10',
  endDate: '2027-03-11',
  budget: { currency: 'BRL', total: '0.00', averagePerTraveler: '0.00' },
  days: ['2027-03-10', '2027-03-11'].map((date, index) => ({
    dayNumber: index + 1,
    date,
    dailyDurationMinutes: 0,
    hasTimeConflicts: false,
    banners: [],
    untimedItems: [],
    timedItems: [],
  })),
};
