// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { savedTravelerKeys } from '@/features/profile';
import { apiClient } from '@/shared/api/http-client';
import { mockApi, renderAtPath, type Call } from '../atlas-test-utils';
import type { ProposalBlock, ProposalItem } from '../model/atlas-types';
import { ProposalCard } from './ProposalCard';

const originalAdapter = apiClient.defaults.adapter;
afterEach(() => {
  cleanup();
  apiClient.defaults.adapter = originalAdapter;
});

function activityItem(id: string, title: string): ProposalItem {
  return {
    id,
    status: 'pending',
    preview: {
      command: { action: 'createActivity' },
      before: {},
      after: { title, startDate: '2027-03-10', type: 'food' },
    },
  };
}

function moveItem(id: string, title: string, status: ProposalItem['status']): ProposalItem {
  return {
    id,
    status,
    preview: {
      command: { action: 'moveActivities' },
      before: { title, startDate: '2027-04-12', startTime: '09:00:00', endTime: '11:00:00' },
      after: { destinationDate: '2027-04-13', conflicts: [] },
    },
  };
}

const card: ProposalBlock = {
  type: 'proposal',
  id: 'p1',
  revision: 1,
  items: [activityItem('i1', 'Jantar no Café Lua'), activityItem('i2', 'Almoço na Cantina')],
};

function decided(body: Call, status: ProposalItem['status']): ProposalBlock {
  const ids = (body.data as { itemIds: string[] }).itemIds;
  return {
    ...card,
    revision: 2,
    items: card.items.map((item) => (ids.includes(item.id) ? { ...item, status } : item)),
  };
}

describe('ProposalCard', () => {
  it('confirms one item, then the rest together, and refreshes trip data', async () => {
    let current = card;
    const calls = mockApi((call) => {
      current = decided(
        call,
        (call.data as { action: string }).action === 'confirm' ? 'confirmed' : 'rejected',
      );
      return [200, current];
    });
    const { queryClient } = renderAtPath(
      <ProposalCard card={card} conversationId="c1" tripId="t1" />,
    );
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');

    const first = screen.getByText('Jantar no Café Lua').closest('li')!;
    expect(within(first).getByText('Alimentação')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirmar todas' })).toBeInTheDocument();
    await userEvent.click(within(first).getByRole('button', { name: 'Confirmar' }));

    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toMatchObject({
      method: 'POST',
      url: '/assistant/proposals/p1/decisions',
      data: { revision: 1, action: 'confirm', itemIds: ['i1'], acceptOverlaps: false },
    });
    await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ['trips'] }));
    expect(typeof (calls[0].data as { decisionId: string }).decisionId).toBe('string');
  });

  it('shows resolved items from history without actions', () => {
    mockApi(() => [500, {}]);
    renderAtPath(
      <ProposalCard
        card={{
          ...card,
          items: [
            { ...card.items[0], status: 'confirmed' },
            { ...card.items[1], status: 'rejected' },
          ],
        }}
        conversationId="c1"
        tripId="t1"
      />,
    );
    expect(screen.getByText('Confirmado')).toBeInTheDocument();
    expect(screen.getByText('Recusado')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Confirmar|Recusar/ })).not.toBeInTheDocument();
  });

  it('opens the created trip after confirming a trip creation', async () => {
    const onTripCreated = vi.fn();
    const trip: ProposalBlock = {
      type: 'proposal',
      id: 'p2',
      revision: 1,
      items: [
        {
          id: 'i9',
          status: 'pending',
          preview: {
            command: { action: 'createTrip' },
            before: {},
            after: { name: 'Recife', startDate: '2027-03-10', endDate: '2027-03-12' },
          },
        },
      ],
    };
    mockApi(() => [
      200,
      { ...trip, revision: 2, items: [{ ...trip.items[0], status: 'confirmed', tripId: 't-new' }] },
    ]);
    const { queryClient } = renderAtPath(
      <ProposalCard card={trip} conversationId="c1" tripId={null} onTripCreated={onTripCreated} />,
    );
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    await waitFor(() => expect(onTripCreated).toHaveBeenCalledWith('t-new'));
    // The turn is read again so the offer to add the agreed itinerary shows up.
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['atlas', 'history', 'c1'] });
  });

  it('asks to review a proposal that changed since it was made', async () => {
    mockApi(() => [409, { ...card, revision: 3 }]);
    renderAtPath(<ProposalCard card={card} conversationId="c1" tripId="t1" />);
    await userEvent.click(screen.getByRole('button', { name: 'Recusar todas' }));
    expect(await screen.findByText(/A proposta mudou/)).toBeInTheDocument();
  });

  it('shares only the activities confirmed by the latest decision', async () => {
    const beach = moveItem('beach', 'Praia', 'pending');
    const lookout = moveItem('lookout', 'Mirante', 'pending');
    const lunch = moveItem('lunch', 'Almoço', 'confirmed');
    const moveCard = { ...card, items: [beach, lookout, lunch] };
    const calls = mockApi(({ method }) => [
      200,
      method === 'POST'
        ? {
            ...moveCard,
            revision: 2,
            items: [{ ...beach, status: 'confirmed' }, lookout, lunch],
          }
        : { days: [] },
    ]);
    const user = userEvent.setup();
    renderAtPath(<ProposalCard card={moveCard} conversationId="c1" tripId="t1" />);

    expect(screen.queryByRole('button', { name: 'Compartilhar alteração' })).toBeNull();
    const row = screen.getByText('Praia').closest('li')!;
    await user.click(within(row).getByRole('button', { name: 'Confirmar' }));
    const trigger = await screen.findByRole('button', { name: 'Compartilhar alteração' });
    await user.click(trigger);
    const dialog = screen.getByRole('dialog', { name: 'Compartilhar alteração' });
    const message = within(dialog).getByRole<HTMLTextAreaElement>('textbox', { name: 'Mensagem' });
    expect(message.value).toContain(
      'Praia: de segunda-feira, 12 de abril para terça-feira, 13 de abril · 09:00 – 11:00',
    );
    expect(message.value).not.toMatch(/Mirante|Almoço/);
    await user.click(within(dialog).getByRole('button', { name: 'Copiar alteração' }));
    expect(await navigator.clipboard.readText()).toBe(message.value);
    expect(calls.map(({ url }) => url)).toEqual([
      '/assistant/proposals/p1/decisions',
      '/trips/t1/itinerary',
    ]);
    await user.keyboard('{Escape}');
    expect(trigger).toHaveFocus();
  });

  it.each([409, 500])('does not offer sharing after a %s decision', async (status) => {
    const beach = moveItem('beach', 'Praia', 'pending');
    const moveCard = { ...card, items: [beach] };
    mockApi(() => [status, { ...moveCard, revision: 2 }]);
    renderAtPath(<ProposalCard card={moveCard} conversationId="c1" tripId="t1" />);

    await userEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    await screen.findByText(/A proposta mudou|Algo deu errado/);
    expect(screen.queryByRole('button', { name: 'Compartilhar alteração' })).toBeNull();
  });

  it('deletes a trip only through its dedicated confirmation', async () => {
    const onTripDeleted = vi.fn();
    const deletion: ProposalBlock = {
      type: 'proposal',
      id: 'p3',
      revision: 1,
      items: [
        {
          id: 'd1',
          status: 'pending',
          preview: {
            command: { action: 'deleteTrip' },
            before: {
              name: 'Recife',
              startDate: '2027-03-10',
              endDate: '2027-03-12',
              activities: [['a1', 'Praia']],
              conversationCount: 1,
              messageCount: 4,
            },
            after: {},
          },
        },
      ],
    };
    const calls = mockApi(() => [200, { id: 'p3', status: 'confirmed' }]);
    renderAtPath(
      <ProposalCard
        card={deletion}
        conversationId="c1"
        tripId="t1"
        onTripDeleted={onTripDeleted}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Confirmar todas' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Revisar exclusão' }));

    const dialog = await screen.findByRole('dialog', { name: 'Excluir “Recife”?' });
    expect(within(dialog).getByText('10 de mar 2027 a 12 de mar 2027')).toBeInTheDocument();
    expect(within(dialog).getByText('1 atividade')).toBeInTheDocument();
    expect(within(dialog).getByText(/1 conversa, 4 mensagens/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Excluir viagem' }));

    await waitFor(() => expect(onTripDeleted).toHaveBeenCalled());
    expect(calls[0]).toMatchObject({
      url: '/assistant/proposals/p3/confirm-trip-deletion',
      data: { action: 'confirm', itemIds: ['d1'] },
    });
  });

  it('shows a trip draft with its description and full profile', () => {
    mockApi(() => [500, {}]);
    const draft: ProposalBlock = {
      type: 'proposal',
      id: 'p4',
      revision: 1,
      items: [
        {
          id: 't1',
          status: 'pending',
          preview: {
            command: { action: 'createTrip' },
            before: {},
            after: {
              name: 'Férias em Natal',
              description: 'Praias calmas para a família, sem pressa.',
              country: { code: 'BR', name: 'Brasil' },
              destinations: ['Natal', 'Pipa'],
              startDate: '2027-07-10',
              endDate: '2027-07-17',
              profile: {
                travelerCount: 4,
                groupComposition: 'FAMILY_WITH_KIDS',
                budgetTier: 'BUDGET',
                pace: 'RELAXED',
                tripInterests: ['praia', 'gastronomia'],
                groupConstraints: 'Alergia a camarão',
              },
            },
          },
        },
      ],
    };
    renderAtPath(<ProposalCard card={draft} conversationId="c1" tripId={null} />);

    const row = screen.getByRole('heading', { name: 'Férias em Natal' }).closest('li')!;
    const pairs = [...row.querySelectorAll('dt')].map((dt) => [
      dt.textContent,
      dt.nextElementSibling?.textContent,
    ]);
    expect(pairs).toEqual([
      ['Descrição', 'Praias calmas para a família, sem pressa.'],
      ['País', 'Brasil'],
      ['Destinos', 'Natal, Pipa'],
      ['Início', '10 de jul 2027'],
      ['Fim', '17 de jul 2027'],
      ['Viajantes sem nome', '4'],
      ['Grupo', 'Família com crianças'],
      ['Orçamento', 'Econômico'],
      ['Ritmo do grupo', 'Tranquilo'],
      ['Interesses do grupo', 'praia, gastronomia'],
      ['Restrições', 'Alergia a camarão'],
    ]);
    expect(within(row).getByRole('button', { name: 'Confirmar' })).toBeInTheDocument();
  });

  it('shows a superseded trip draft without actions', () => {
    mockApi(() => [500, {}]);
    renderAtPath(
      <ProposalCard
        card={{
          type: 'proposal',
          id: 'p5',
          revision: 2,
          items: [
            {
              id: 's1',
              status: 'superseded',
              preview: { command: { action: 'createTrip' }, before: {}, after: { name: 'Natal' } },
            },
          ],
        }}
        conversationId="c1"
        tripId={null}
      />,
    );
    expect(screen.getByText('Substituída')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('renders proposed travelers in createTrip and invalidates saved travelers when saving for future', async () => {
    const draft: ProposalBlock = {
      type: 'proposal',
      id: 'p6',
      revision: 1,
      items: [
        {
          id: 't2',
          status: 'pending',
          preview: {
            command: { action: 'createTrip' },
            before: {},
            after: {
              name: 'Viagem a Petrópolis',
              country: { code: 'BR', name: 'Brasil' },
              startDate: '2027-07-17',
              endDate: '2027-07-21',
              effectiveTravelerCount: 3,
              profile: {
                groupComposition: 'GROUP',
                tripInterests: ['nature', 'culture'],
              },
              travelers: [
                { name: 'Lucas', ageGroup: 'adult', reused: true },
                {
                  name: 'Carlos',
                  ageGroup: 'adult',
                  notes: '50+',
                  reused: false,
                  saveForFuture: true,
                },
                {
                  name: 'Helena',
                  ageGroup: 'adult',
                  mobilityAccessibility: 'LIMITED_WALKING',
                  notes: '50+',
                  reused: false,
                },
              ],
            },
          },
        },
      ],
    };
    mockApi(() => [
      200,
      {
        ...draft,
        revision: 2,
        items: [{ ...draft.items[0], status: 'confirmed', tripId: 't-petropolis' }],
      },
    ]);
    const { queryClient } = renderAtPath(
      <ProposalCard card={draft} conversationId="c1" tripId={null} />,
    );
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');

    expect(screen.getByText('Natureza, Cultura e museus')).toBeInTheDocument();
    expect(screen.getByText('Lucas')).toBeInTheDocument();
    expect(screen.getByText('Perfil salvo')).toBeInTheDocument();
    expect(screen.getByText('Carlos')).toBeInTheDocument();
    expect(screen.getByText('Salvar na conta')).toBeInTheDocument();
    expect(screen.getByText('Helena')).toBeInTheDocument();
    expect(screen.getByText(/Caminhadas curtas/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    await waitFor(() =>
      expect(invalidate).toHaveBeenCalledWith({ queryKey: savedTravelerKeys.all }),
    );
  });

  it('disables batch confirm when addTraveler items exceed remaining traveler capacity', () => {
    mockApi(() => [500, {}]);
    const batch: ProposalBlock = {
      type: 'proposal',
      id: 'p7',
      revision: 1,
      items: [
        {
          id: 'a1',
          status: 'pending',
          preview: {
            command: { action: 'addTraveler', args: { name: 'Carlos' } },
            before: { travelerCount: 98 },
            after: { name: 'Carlos', travelerCount: 99, remainingTravelerCapacity: 1 },
          },
        },
        {
          id: 'a2',
          status: 'pending',
          preview: {
            command: { action: 'addTraveler', args: { name: 'Helena' } },
            before: { travelerCount: 98 },
            after: { name: 'Helena', travelerCount: 99, remainingTravelerCapacity: 1 },
          },
        },
      ],
    };
    renderAtPath(<ProposalCard card={batch} conversationId="c1" tripId="t1" />);
    expect(
      screen.getByText('Há 1 vagas. Confirme as pessoas individualmente.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirmar todas' })).toBeDisabled();
  });

  it('renders createActivity with cost and general expense proposals', () => {
    mockApi(() => [500, {}]);
    const expenseProposal: ProposalBlock = {
      type: 'proposal',
      id: 'p8',
      revision: 1,
      items: [
        {
          id: 't1',
          status: 'pending',
          preview: {
            command: { action: 'createActivity' },
            before: {},
            after: {
              title: 'Viagem de carro: Ida',
              type: 'TRANSPORTATION',
              startDate: '2027-07-17',
              cost: { amount: '320.00', currency: 'BRL' },
            },
          },
        },
        {
          id: 'e1',
          status: 'pending',
          preview: {
            command: { action: 'createExpense' },
            before: {},
            after: {
              title: 'Alimentação avulsa',
              category: 'FOOD',
              cost: { amount: '450.00', currency: 'BRL' },
            },
          },
        },
        {
          id: 'e2',
          status: 'pending',
          preview: {
            command: { action: 'deleteExpense' },
            before: {
              title: 'Pedágio extra',
              category: 'TRANSPORTATION',
              cost: { amount: '50.00', currency: 'BRL' },
            },
            after: {},
          },
        },
      ],
    };

    renderAtPath(<ProposalCard card={expenseProposal} conversationId="c1" tripId="t1" />);
    expect(screen.getByText('Nova atividade')).toBeInTheDocument();
    expect(screen.getByText('Viagem de carro: Ida')).toBeInTheDocument();
    expect(screen.getByText('Novo custo geral')).toBeInTheDocument();
    expect(screen.getByText('Alimentação avulsa')).toBeInTheDocument();
    expect(screen.getByText('Excluir custo geral')).toBeInTheDocument();
    expect(screen.getByText('Pedágio extra')).toBeInTheDocument();
    expect(screen.getByText(/R\$\s*320,00 \(BRL\)/)).toBeInTheDocument();
    expect(screen.getByText(/R\$\s*450,00 \(BRL\)/)).toBeInTheDocument();
  });

  it('renders and confirms a mixed card with moveActivities, updateActivity, and createActivity', async () => {
    const mixed: ProposalBlock = {
      type: 'proposal',
      id: 'p9',
      revision: 1,
      items: [
        moveItem('m1', 'Mesquita', 'pending'),
        {
          id: 'u1',
          status: 'pending',
          preview: {
            command: { action: 'updateActivity', args: { activityId: 'u1' } },
            before: {
              title: 'Itaipu Panorâmica e Templo Budista',
              startDate: '2027-07-13',
              startTime: '09:00:00',
              endTime: '12:00:00',
            },
            after: {
              title: 'Itaipu Panorâmica',
              startDate: '2027-07-13',
              startTime: '09:00:00',
              endTime: '11:30:00',
            },
          },
        },
        activityItem('c1', 'Templo Budista'),
      ],
    };
    const calls = mockApi((call) => [
      200,
      call.method === 'POST'
        ? {
            ...mixed,
            revision: 2,
            items: mixed.items.map((item) => ({ ...item, status: 'confirmed' })),
          }
        : { days: [] },
    ]);
    renderAtPath(<ProposalCard card={mixed} conversationId="c1" tripId="t1" />);

    expect(screen.getByText('Mudar de dia')).toBeInTheDocument();
    expect(screen.getByText('Alterar atividade')).toBeInTheDocument();
    expect(screen.getByText('Nova atividade')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Confirmar todas' }));
    await waitFor(() =>
      expect(calls[0]).toMatchObject({
        method: 'POST',
        url: '/assistant/proposals/p9/decisions',
        data: { action: 'confirm', itemIds: ['m1', 'u1', 'c1'] },
      }),
    );
    expect(
      await screen.findByRole('button', { name: 'Compartilhar alteração' }),
    ).toBeInTheDocument();
  });
});
