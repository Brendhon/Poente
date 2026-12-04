// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TripWorkspacePage } from '@/features/trips/pages/TripWorkspacePage';
import { apiClient } from '@/shared/api/http-client';
import { ROUTES } from '@/shared/routes/routes';
import {
  CONVERSATION,
  history,
  mockApi,
  renderRoutes,
  sseResponse,
  stubRequestWithoutSignal,
} from '../atlas-test-utils';
import { AtlasTripLayout } from './AtlasTripLayout';

const TRIP = {
  id: 't1',
  name: 'Roteiro em Madri',
  description: null,
  country: { code: 'ES', name: 'Espanha' },
  destinations: [],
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

const originalAdapter = apiClient.defaults.adapter;
let wide = true;
let coarsePointer = false;

beforeEach(() => {
  coarsePointer = false;
  stubRequestWithoutSignal();
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(pointer: coarse)' ? coarsePointer : wide,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  mockApi((call) => {
    if (call.url.startsWith('/trips/t1/itinerary')) return [200, ITINERARY];
    if (call.url === '/trips/t1/travelers') return [200, { items: [], manualTravelerCount: null }];
    if (call.url.startsWith('/trips/t1')) return [200, TRIP];
    if (call.url.startsWith('/assistant/conversations/active')) {
      return [200, { ...CONVERSATION, tripId: 't1' }];
    }
    return [200, history([])];
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();
  apiClient.defaults.adapter = originalAdapter;
});

function renderTrip(entry: string = ROUTES.tripDetails('t1', { view: 'agenda' })) {
  return renderRoutes(
    [
      { path: ROUTES.home, element: <p>Dashboard</p> },
      {
        element: <AtlasTripLayout />,
        children: [{ path: ROUTES.tripDetailsPattern, element: <TripWorkspacePage /> }],
      },
    ],
    entry,
  );
}

describe('AtlasTripLayout', () => {
  it('opens the docked Atlas on request and closes it without changing the itinerary day', async () => {
    wide = true;
    const { router } = renderTrip(ROUTES.tripDetails('t1', { view: 'agenda', day: '2027-03-11' }));
    await screen.findByRole('heading', { name: 'Roteiro em Madri', level: 1 });
    expect(screen.queryByRole('complementary', { name: 'Atlas' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Atlas' }));
    expect(await screen.findByRole('complementary', { name: 'Atlas' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Fechar Atlas' }));
    expect(screen.queryByRole('complementary', { name: 'Atlas' })).not.toBeInTheDocument();
    expect(router.state.location.search).toContain('day=2027-03-11');
    expect(router.state.location.search).not.toContain('atlas=');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Atlas' })).toHaveFocus());
  });

  it('opens on small screens only on request and sends the day it was asked from', async () => {
    wide = false;
    coarsePointer = true;
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        sseResponse([['done', { id: 1, text: 'Que tal um passeio?', blocks: [] }]]),
      );
    vi.stubGlobal('fetch', fetchMock);
    const { router } = renderTrip();

    await screen.findByRole('heading', { name: 'Roteiro em Madri', level: 1 });
    expect(screen.queryByRole('dialog', { name: 'Atlas' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: 'Pedir ao Atlas' }));

    const dialog = await screen.findByRole('dialog', { name: 'Atlas' });
    expect(router.state.location.search).toContain('focusDate=2027-03-10');
    expect(await screen.findByText('Dia 1 · 10 de mar 2027')).toBeInTheDocument();
    const input = screen.getByLabelText('Mensagem para o Atlas');
    await userEvent.type(input, 'O que fazer?{Enter}Ao ar livre.');
    expect(input).toHaveValue('O que fazer?\nAo ar livre.');
    expect(fetchMock).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Enviar mensagem' }));
    expect(await screen.findByText('Que tal um passeio?')).toBeInTheDocument();
    const body = JSON.parse((fetchMock.mock.calls[0][1] as RequestInit).body as string);
    expect(body).toMatchObject({
      text: 'O que fazer?\nAo ar livre.',
      focus: { date: '2027-03-10' },
    });

    await userEvent.click(
      screen.getByRole('button', { name: 'Remover contexto: Dia 1 · 10 de mar 2027' }),
    );
    expect(router.state.location.search).not.toContain('focusDate');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    expect(router.state.location.search).not.toContain('atlas=1');
  });

  it('ignores a focus that no longer exists in the itinerary', async () => {
    wide = true;
    renderTrip('/trips/details/t1?view=agenda&atlas=1&focusDate=2027-02-30');
    expect(
      await screen.findByRole('heading', { name: 'Roteiro em Madri', level: 1 }),
    ).toBeInTheDocument();
    expect(screen.getByRole('complementary', { name: 'Atlas' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Remover contexto/ })).not.toBeInTheDocument();
  });
});
