// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReviewedTraveler } from '@/features/profile';
import { apiClient } from '@/shared/api/http-client';
import { ROUTES } from '@/shared/routes/routes';
import type { TravelerDto, TripDto } from '../api/trips-api';
import { TripTravelersPage } from './TripTravelersPage';

const originalAdapter = apiClient.defaults.adapter;
const OriginalRequest = globalThis.Request;

const TRIP: TripDto = {
  id: 'trip-1',
  name: 'Recife em família',
  description: null,
  country: { code: 'BR', name: 'Brasil' },
  destinations: [],
  startDate: '2027-03-10',
  endDate: '2027-03-12',
  status: 'future',
  profile: {
    travelerCount: 3,
    namedTravelerCount: 2,
    manualTravelerCount: 1,
    groupComposition: null,
    budgetTier: null,
    pace: null,
    tripInterests: [],
    groupConstraints: null,
  },
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
  defaultCurrency: 'BRL',
  currencyFractionDigits: 2,
};

const ANA: TravelerDto = { id: 'ana', name: 'Ana', ageGroup: 'adult', notes: null };
const RUI: TravelerDto = { id: 'rui', name: 'Rui', ageGroup: 'child', notes: null };
const SELF = {
  personKey: 'me',
  reference: { travelerId: 'me' },
  details: { name: 'Bruna', ageGroup: null, notes: null },
};

function ok(data: unknown, config: InternalAxiosRequestConfig) {
  return { data, status: 200, statusText: 'OK', headers: new AxiosHeaders(), config };
}

function apiError(status: number, code: string, config: InternalAxiosRequestConfig) {
  return new AxiosError(
    'Request failed',
    'ERR_BAD_REQUEST',
    config,
    {},
    {
      status,
      statusText: 'Error',
      headers: new AxiosHeaders(),
      config,
      data: { error: 'Error', code, message: 'backend detail' },
    },
  );
}

/**
 * A fake API holding the roster, so writes show up on the next read. `fail` answers a
 * write with an error instead.
 */
function serveRoster(fail?: (config: InternalAxiosRequestConfig) => AxiosError | undefined) {
  const state = { travelers: [ANA, RUI], manual: 1 as number | null };
  const writes: InternalAxiosRequestConfig[] = [];
  let savedReads = 0;
  apiClient.defaults.adapter = async (config) => {
    const path = config.url ?? '';
    if (config.method === 'get') {
      if (path === '/trips/trip-1') return ok(TRIP, config);
      if (path === '/trips/trip-1/travelers')
        return ok({ items: state.travelers, manualTravelerCount: state.manual }, config);
      if (path === '/profile/saved-travelers') {
        savedReads += 1;
        return ok(
          {
            items: [{ id: 'leo', details: { name: 'Léo', ageGroup: 'teen', notes: null } }],
            total: 1,
            page: 0,
            size: 20,
            self: SELF,
          },
          config,
        );
      }
      throw new Error(`Unexpected read ${path}`);
    }
    writes.push(config);
    const error = fail?.(config);
    if (error) throw error;
    const body = config.data ? JSON.parse(config.data as string) : undefined;
    if (config.method === 'delete') {
      state.travelers = state.travelers.filter(
        ({ id }) => path !== `/trips/trip-1/travelers/${id}`,
      );
      return ok(undefined, config);
    }
    if (path === '/trips/trip-1/travelers/reuse') {
      const added = (body.travelers as ReviewedTraveler[]).map(({ reference, details }) => ({
        id: `new-${reference.travelerId}`,
        ...details,
      }));
      state.travelers = [...state.travelers, ...added];
      return ok({ items: state.travelers, manualTravelerCount: state.manual }, config);
    }
    const created = { id: `new-${body.name}`, ...body };
    state.travelers = [...state.travelers, created];
    if (body.alreadyCounted && state.manual) state.manual -= 1;
    return ok(created, config);
  };
  return { writes, savedReads: () => savedReads };
}

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [{ path: ROUTES.tripTravelersPattern, element: <TripTravelersPage /> }],
    { initialEntries: [ROUTES.tripTravelers(TRIP.id)] },
  );
  return render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  // React Router passes jsdom's AbortSignal into Node's undici Request during navigation.
  vi.stubGlobal(
    'Request',
    class extends OriginalRequest {
      constructor(input: RequestInfo | URL, init?: RequestInit) {
        if (init?.signal) {
          const rest = { ...init };
          delete rest.signal;
          super(input, rest);
          return;
        }
        super(input, init);
      }
    },
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  apiClient.defaults.adapter = originalAdapter;
});

describe('TripTravelersPage', () => {
  it('lists named and unnamed travelers and removes one after confirmation', async () => {
    const user = userEvent.setup();
    const { writes } = serveRoster();
    renderPage();

    expect(await screen.findByText('3 viajantes · 2 com nome · 1 sem nome')).toBeInTheDocument();
    expect(screen.getByText('1 pessoa sem nome')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ajustar quantidade' })).toHaveAttribute(
      'href',
      `${ROUTES.tripEdit(TRIP.id)}#travelers-without-names`,
    );

    await user.click(screen.getByRole('button', { name: 'Mais ações para Rui' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Remover Rui' }));
    const dialog = await screen.findByRole('dialog', { name: 'Remover viajante?' });
    expect(dialog).toHaveTextContent(
      'Você quer retirar Rui da viagem? O grupo ficará com 2 viajantes.',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Remover viajante' }));

    await waitFor(() => expect(screen.queryByText('Rui')).not.toBeInTheDocument());
    expect(screen.getByText('2 viajantes · 1 com nome · 1 sem nome')).toBeInTheDocument();
    expect(writes.map(({ method, url }) => `${method} ${url}`)).toEqual([
      'delete /trips/trip-1/travelers/rui',
    ]);
  });

  it('keeps the confirmation open with a refresh hint when the traveler was already removed', async () => {
    const user = userEvent.setup();
    serveRoster((config) => apiError(404, 'TRAVELER_NOT_FOUND', config));
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Mais ações para Ana' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Remover Ana' }));
    const dialog = await screen.findByRole('dialog', { name: 'Remover viajante?' });
    await user.click(within(dialog).getByRole('button', { name: 'Remover viajante' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Este viajante já foi removido. Atualize a página e tente novamente.',
    );
  });

  it('names one of the unnamed travelers without changing the group total', async () => {
    const user = userEvent.setup();
    const { writes } = serveRoster();
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Dar nome a uma pessoa' }));
    const picker = await screen.findByRole('dialog', { name: 'Identificar quem já está no grupo' });
    await user.click(within(picker).getByRole('button', { name: 'Cadastrar pessoa' }));

    const editor = await screen.findByRole('dialog', { name: 'Identificar viajante' });
    expect(editor).toHaveTextContent(
      'Esta pessoa já está na contagem. O total do grupo fica igual.',
    );
    await user.type(within(editor).getByRole('textbox', { name: /Nome/ }), 'Bia');
    await user.click(within(editor).getByRole('button', { name: 'Salvar nome' }));

    expect(await screen.findByText('3 viajantes · 3 com nome')).toBeInTheDocument();
    expect(writes).toHaveLength(1);
    expect(writes[0].url).toBe('/trips/trip-1/travelers');
    expect(JSON.parse(writes[0].data as string)).toMatchObject({
      name: 'Bia',
      alreadyCounted: true,
    });
  });

  it('adds saved travelers picked together in one request', async () => {
    const user = userEvent.setup();
    const { writes } = serveRoster();
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Adicionar viajantes' }));
    const picker = await screen.findByRole('dialog', { name: 'Adicionar viajantes' });
    await user.click(await within(picker).findByRole('checkbox', { name: 'Selecionar Eu' }));
    await user.click(within(picker).getByRole('checkbox', { name: 'Selecionar Léo' }));
    await user.click(within(picker).getByRole('button', { name: 'Adicionar 2 pessoas' }));

    expect(await screen.findByText('5 viajantes · 4 com nome · 1 sem nome')).toBeInTheDocument();
    expect(writes).toHaveLength(1);
    expect(JSON.parse(writes[0].data as string)).toEqual({
      travelers: [
        { reference: { travelerId: 'me' }, details: SELF.details },
        {
          reference: { travelerId: 'leo' },
          details: { name: 'Léo', ageGroup: 'teen', notes: null },
        },
      ],
      alreadyCounted: false,
    });
  });

  it('reloads the saved list and clears the selection when the reviewed people changed', async () => {
    const user = userEvent.setup();
    const { writes, savedReads } = serveRoster((config) =>
      apiError(409, 'TRAVELER_REVIEW_STALE', config),
    );
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Adicionar viajantes' }));
    const picker = await screen.findByRole('dialog', { name: 'Adicionar viajantes' });
    await user.click(await within(picker).findByRole('checkbox', { name: 'Selecionar Léo' }));
    const readsBefore = savedReads();
    await user.click(within(picker).getByRole('button', { name: 'Adicionar 1 pessoa' }));

    expect(await within(picker).findByRole('alert')).toHaveTextContent(
      'Os dados mudaram. Confira a lista atualizada antes de continuar.',
    );
    expect(within(picker).getByRole('checkbox', { name: 'Selecionar Léo' })).not.toBeChecked();
    expect(screen.getByRole('dialog', { name: 'Adicionar viajantes' })).toBeInTheDocument();
    expect(writes).toHaveLength(1);
    expect(savedReads()).toBeGreaterThan(readsBefore);
  });
});
