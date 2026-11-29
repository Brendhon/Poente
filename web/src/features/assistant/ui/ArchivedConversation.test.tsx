// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { apiClient } from '@/shared/api/http-client';
import { CONVERSATION, history, mockApi, renderAtPath, turn } from '../atlas-test-utils';
import type { ArchivedConversation, ProposalItem } from '../model/atlas-types';
import { AtlasChat } from './AtlasChat';

const originalAdapter = apiClient.defaults.adapter;
afterEach(() => {
  cleanup();
  apiClient.defaults.adapter = originalAdapter;
});

function archived(id: string, preview: string, messageCount = 2): ArchivedConversation {
  return { id, tripId: null, updatedAt: '2026-11-12T17:30:00Z', preview, messageCount };
}

function page(items: ArchivedConversation[], total = items.length, pageNumber = 0, size = 20) {
  return { items, total, page: pageNumber, size };
}

function item(id: string, title: string, status: ProposalItem['status']): ProposalItem {
  return {
    id,
    status,
    preview: {
      command: { action: 'createActivity' },
      before: {},
      after: { title, startDate: '2027-03-10', type: 'food' },
    },
  };
}

const ARCHIVED_TURNS = [
  turn({ id: 10, question: 'Praias no Nordeste?', answer: 'Veja estas opções.' }),
  turn({
    id: 11,
    question: 'Monte o primeiro dia',
    answer: 'Preparei duas atividades.',
    blocks: [
      { type: 'options', options: [{ placeId: 'p1', displayName: 'Praia de Carneiros' }] },
      { type: 'sources', sources: [{ title: 'turismo.pe.gov.br', url: 'https://example.com' }] },
      {
        type: 'proposal',
        id: 'pr1',
        revision: 2,
        items: [
          item('i1', 'Jantar no Café Lua', 'confirmed'),
          item('i2', 'Almoço na Cantina', 'pending'),
        ],
      },
      {
        type: 'question',
        text: 'Quem vai?',
        mode: 'single',
        choices: [{ id: '1', label: 'Casal' }],
      },
    ],
  }),
];

function renderChat(tripId: string | null = null) {
  return renderAtPath(
    <AtlasChat tripId={tripId} title="Atlas" starters={[]} layout="page" className="h-full" />,
  );
}

async function openArchivedList() {
  await userEvent.click(await screen.findByRole('button', { name: 'Opções da conversa' }));
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Conversas anteriores' }));
  return screen.findByRole('dialog', { name: 'Conversas anteriores' });
}

describe('Archived Atlas conversations', () => {
  it('lists the scope archive newest first and loads more on request', async () => {
    const calls = mockApi((call) => {
      if (call.url.startsWith('/assistant/conversations/active')) return [200, CONVERSATION];
      if (call.url === '/assistant/conversations?page=0&size=20')
        return [200, page([archived('a1', 'Praias no Nordeste?', 1)], 2, 0, 1)];
      if (call.url === '/assistant/conversations?page=1&size=20')
        return [200, page([archived('a2', 'Fim de semana na serra')], 2, 1, 1)];
      return [200, history([])];
    });
    renderChat();

    const dialog = await openArchivedList();
    expect(await within(dialog).findByText('Praias no Nordeste?')).toBeInTheDocument();
    expect(within(dialog).getByText(/12 de nov\. de 2026.*· 1 mensagem$/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Carregar mais' }));
    expect(await within(dialog).findByText('Fim de semana na serra')).toBeInTheDocument();
    expect(within(dialog).getByText(/· 2 mensagens$/)).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Carregar mais' })).not.toBeInTheDocument();
    expect(calls.map((call) => call.url)).toContain('/assistant/conversations?page=1&size=20');
  });

  it('reads the archive of the open trip', async () => {
    const calls = mockApi((call) => {
      if (call.url.startsWith('/assistant/conversations/active')) return [200, CONVERSATION];
      if (call.url.startsWith('/assistant/conversations?')) return [200, page([])];
      return [200, history([])];
    });
    renderChat('t1');

    await openArchivedList();
    await waitFor(() =>
      expect(calls.map((call) => call.url)).toContain(
        '/assistant/conversations?tripId=t1&page=0&size=20',
      ),
    );
  });

  it('shows the error with a retry, then the empty state', async () => {
    let listCalls = 0;
    mockApi((call) => {
      if (call.url.startsWith('/assistant/conversations/active')) return [204, ''];
      if (call.url.startsWith('/assistant/conversations?')) {
        listCalls += 1;
        return listCalls === 1 ? [500, {}] : [200, page([])];
      }
      return [200, history([])];
    });
    renderChat();

    const dialog = await openArchivedList();
    expect(
      await within(dialog).findByText('Não foi possível carregar as conversas'),
    ).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Tentar novamente' }));
    expect(await within(dialog).findByText('Nenhuma conversa anterior')).toBeInTheDocument();
  });

  it('opens an archived conversation read-only and goes back to the current one', async () => {
    mockApi((call) => {
      if (call.url.startsWith('/assistant/conversations/active')) return [200, CONVERSATION];
      if (call.url.startsWith('/assistant/conversations?'))
        return [200, page([archived('a1', 'Praias no Nordeste?')])];
      if (call.url.startsWith('/assistant/conversations/a1/messages'))
        return [200, history(ARCHIVED_TURNS)];
      return [200, history([turn({ id: 1, question: 'Conversa atual', answer: 'Oi' })])];
    });
    renderChat();
    expect(await screen.findByText('Conversa atual')).toBeInTheDocument();

    const dialog = await openArchivedList();
    await userEvent.click(
      await within(dialog).findByRole('button', { name: /Praias no Nordeste/ }),
    );

    expect(await screen.findByText('Preparei duas atividades.')).toBeInTheDocument();
    expect(screen.getByText('Conversa arquivada')).toBeInTheDocument();
    expect(screen.getByText('Conversa atual')).not.toBeVisible();
    expect(screen.getByText('Praia de Carneiros')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /turismo\.pe\.gov\.br/ })).toBeInTheDocument();
    expect(screen.getByText('Confirmado')).toBeInTheDocument();
    const pending = screen.getByText('Almoço na Cantina').closest('li')!;
    expect(within(pending).getByText('Não decidida')).toBeInTheDocument();
    const proposal = screen.getByRole('region', { name: 'Proposta de alteração' });
    expect(within(proposal).queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Casal' })).toBeDisabled();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Opções da conversa' }));
    expect(await screen.findByRole('menuitem', { name: 'Nova conversa' })).toHaveAttribute(
      'data-disabled',
    );
    expect(screen.getByRole('menuitem', { name: 'Compactar conversa' })).toHaveAttribute(
      'data-disabled',
    );
    await userEvent.keyboard('{Escape}');

    await userEvent.click(screen.getByRole('button', { name: 'Voltar à conversa atual' }));
    expect(screen.getByText('Conversa atual')).toBeVisible();
    expect(screen.getByRole('textbox')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Opções da conversa' })).toHaveFocus();
  });
});
