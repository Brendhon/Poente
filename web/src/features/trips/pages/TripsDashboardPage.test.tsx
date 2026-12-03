// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { apiClient } from '@/shared/api/http-client';
import { ROUTES } from '@/shared/routes/routes';
import type { TripDto } from '../api/trips-api';
import { EMPTY_TRIP_PROFILE } from '../model/trip-profile-options';
import { TripsDashboardPage } from './TripsDashboardPage';

const originalAdapter = apiClient.defaults.adapter;

const SAMPLE_TRIPS: TripDto[] = [
  {
    id: 'trip-1',
    name: 'Férias em Portugal',
    description: 'Roteiro cultural entre Lisboa e Porto.',
    country: { code: 'PT', name: 'Portugal' },
    destinations: ['Lisboa', 'Porto', 'Sintra', 'Coimbra'],
    startDate: '2027-03-10',
    endDate: '2027-03-20',
    status: 'future',
    profile: EMPTY_TRIP_PROFILE,
    defaultCurrency: 'BRL',
    currencyFractionDigits: 2,
    createdAt: '2026-11-26T00:00:00Z',
    updatedAt: '2026-11-26T00:00:00Z',
  },
  {
    id: 'trip-2',
    name: 'Semana no Rio',
    description: null,
    country: { code: 'BR', name: 'Brasil' },
    destinations: [],
    startDate: '2026-11-24',
    endDate: '2026-11-28',
    status: 'active',
    profile: EMPTY_TRIP_PROFILE,
    defaultCurrency: 'BRL',
    currencyFractionDigits: 2,
    createdAt: '2026-11-20T00:00:00Z',
    updatedAt: '2026-11-20T00:00:00Z',
  },
];

function renderDashboard(initialEntry = '/') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path={ROUTES.home} element={<TripsDashboardPage />} />
          <Route path={ROUTES.tripNew} element={<div>Nova Viagem Rota</div>} />
          <Route path={ROUTES.tripDetailsPattern} element={<div>Roteiro da Viagem Rota</div>} />
          <Route path={ROUTES.tripEditPattern} element={<div>Configurações da Viagem Rota</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  apiClient.defaults.adapter = originalAdapter;
});

describe('TripsDashboardPage', () => {
  it('shows loading skeleton, then error state with retry, and recovers on retry', async () => {
    const user = userEvent.setup();
    let shouldFail = true;

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (shouldFail) {
        throw new AxiosError('Network Error', 'ERR_NETWORK', config);
      }
      return {
        data: { items: [SAMPLE_TRIPS[0]], total: 1, page: 0, size: 20 },
        status: 200,
        statusText: 'OK',
        headers: new AxiosHeaders(),
        config,
      };
    };

    renderDashboard();

    expect(screen.getByRole('status', { name: 'Carregando viagens' })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível carregar suas viagens');
    });

    shouldFail = false;
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    await waitFor(() => {
      expect(screen.getByText('Férias em Portugal')).toBeInTheDocument();
    });
  });

  it('shows empty workspace state when filter is all and no trips exist', async () => {
    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => ({
      data: { items: [], total: 0, page: 0, size: 20 },
      status: 200,
      statusText: 'OK',
      headers: new AxiosHeaders(),
      config,
    });

    renderDashboard();

    await waitFor(() => {
      expect(screen.getByText('Você ainda não tem viagens')).toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: 'Criar primeira viagem' })).toHaveAttribute(
      'href',
      ROUTES.tripNew,
    );
  });

  it('switches status filters, displays no-matches state, clears filters, and links cards to settings', async () => {
    const user = userEvent.setup();
    const recordedRequests: Array<{ filter?: string; today?: string }> = [];

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      const params = config.params as { filter?: string; today?: string } | undefined;
      recordedRequests.push({ filter: params?.filter, today: params?.today });

      const items =
        params?.filter === 'past'
          ? []
          : params?.filter === 'active'
            ? [SAMPLE_TRIPS[1]]
            : SAMPLE_TRIPS;

      return {
        data: { items, total: items.length, page: 0, size: 20 },
        status: 200,
        statusText: 'OK',
        headers: new AxiosHeaders(),
        config,
      };
    };

    renderDashboard();

    await waitFor(() => {
      expect(screen.getByText('Férias em Portugal')).toBeInTheDocument();
      expect(screen.getByText('Semana no Rio')).toBeInTheDocument();
    });

    expect(recordedRequests[0]?.filter).toBe('all');
    expect(recordedRequests[0]?.today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(screen.getByText('+1')).toBeInTheDocument();

    const cardLink = screen.getByRole('link', { name: /Férias em Portugal/i });
    expect(cardLink).toHaveAttribute('href', ROUTES.tripDetails('trip-1'));

    await user.click(screen.getByRole('button', { name: 'Ativas' }));
    await waitFor(() => {
      expect(screen.queryByText('Férias em Portugal')).not.toBeInTheDocument();
      expect(screen.getByText('Semana no Rio')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Passadas' }));
    await waitFor(() => {
      expect(screen.getByText('Nenhuma viagem encontrada neste filtro')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    await waitFor(() => {
      expect(screen.getByText('Férias em Portugal')).toBeInTheDocument();
      expect(screen.getByText('Semana no Rio')).toBeInTheDocument();
    });
  });

  it('honors initial filter query param and paginates when total exceeds page size', async () => {
    const user = userEvent.setup();
    const calls: Array<{ filter?: string; page?: number }> = [];

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      const params = config.params as { filter?: string; page?: number } | undefined;
      calls.push({ filter: params?.filter, page: params?.page });
      const currentPage = params?.page ?? 0;

      return {
        data: {
          items: [currentPage === 0 ? SAMPLE_TRIPS[0] : SAMPLE_TRIPS[1]],
          total: 25,
          page: currentPage,
          size: 20,
        },
        status: 200,
        statusText: 'OK',
        headers: new AxiosHeaders(),
        config,
      };
    };

    renderDashboard('/?filter=future');

    await waitFor(() => {
      expect(screen.getByText('Férias em Portugal')).toBeInTheDocument();
      expect(screen.getByText('Página 1 de 2')).toBeInTheDocument();
    });
    expect(calls[0]).toEqual({ filter: 'future', page: 0 });

    await user.click(screen.getByRole('button', { name: 'Próxima' }));

    await waitFor(() => {
      expect(screen.getByText('Semana no Rio')).toBeInTheDocument();
      expect(screen.getByText('Página 2 de 2')).toBeInTheDocument();
    });
    expect(calls[calls.length - 1]).toEqual({ filter: 'future', page: 1 });
  });

  it('wraps long unbroken names, descriptions, and destinations inside trip cards', async () => {
    const longName = 'ViagemSemEspacos'.repeat(12);
    const longDescription = 'a'.repeat(300);
    const longDestination = 'DestinoSemEspacos'.repeat(8);

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => ({
      data: {
        items: [
          {
            ...SAMPLE_TRIPS[0],
            name: longName,
            description: longDescription,
            destinations: [longDestination],
          },
        ],
        total: 1,
        page: 0,
        size: 20,
      },
      status: 200,
      statusText: 'OK',
      headers: new AxiosHeaders(),
      config,
    });

    renderDashboard();

    const heading = await screen.findByRole('heading', { name: longName });
    expect(heading).toHaveClass('wrap-anywhere');
    expect(screen.getByText(longDescription)).toHaveClass('wrap-anywhere');
    expect(screen.getByText(longDestination)).toHaveClass('truncate');
  });
});
