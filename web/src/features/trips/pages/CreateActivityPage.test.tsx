// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  AxiosError,
  AxiosHeaders,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios';
import { createMemoryRouter, RouterProvider, useSearchParams } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '@/shared/api/http-client';
import { ROUTES } from '@/shared/routes/routes';
import type { ActivityPlaceDto, PreviousPlaceDto } from '../api/activities-api';
import type { TripDto } from '../api/trips-api';
import { EMPTY_TRIP_PROFILE } from '../model/trip-profile-options';
import { CreateActivityPage } from './CreateActivityPage';

const originalAdapter = apiClient.defaults.adapter;
const OriginalRequest = globalThis.Request;

const TRIP: TripDto = {
  defaultCurrency: 'BRL',
  currencyFractionDigits: 2,
  id: '550e8400-e29b-41d4-a716-446655440000',
  name: 'Roteiro em Madri',
  description: null,
  country: { code: 'ES', name: 'Espanha' },
  destinations: ['Madri'],
  startDate: '2027-03-10',
  endDate: '2027-03-12',
  status: 'future',
  profile: EMPTY_TRIP_PROFILE,
  createdAt: '2026-11-26T00:00:00Z',
  updatedAt: '2026-11-26T00:00:00Z',
};

const PLACE_DETAILS: ActivityPlaceDto = {
  placeId: 'place-prado',
  displayName: 'Museu Nacional do Prado',
  formattedAddress: 'C. de Ruiz de Alarcón, 23, Madri',
  latitude: 40.4137,
  longitude: -3.6921,
  primaryType: 'museum',
  types: ['museum', 'tourist_attraction'],
  rating: 4.8,
  userRatingCount: 112400,
  weekdayDescriptions: [],
  priceLevel: 'PRICE_LEVEL_MODERATE',
  priceRange: null,
  websiteUri: 'https://www.museodelprado.es',
  internationalPhoneNumber: null,
  googleMapsUri: 'https://maps.google.com/?cid=12345',
};

function Workspace() {
  const [searchParams] = useSearchParams();
  return <div>Workspace da Viagem {searchParams.get('activity')}</div>;
}

const PREVIOUS_CAFE: PreviousPlaceDto = {
  tripName: 'Madri 2025',
  match: 'DESTINATION',
  place: {
    ...PLACE_DETAILS,
    placeId: 'place-cafe',
    displayName: 'Café de Oriente',
    formattedAddress: 'Plaza de Oriente, 2, Madri',
    primaryType: 'cafe',
    types: ['cafe'],
    weekdayDescriptions: ['segunda-feira: 08:00 – 20:00'],
    openingHoursAsOf: '2025-04-20',
  },
};

/**
 * Renders the page; the earlier-trips list answers from {@code previousPlaces} (or fails) before
 * the test's own adapter sees the request.
 */
function renderCreateActivity(
  entry = ROUTES.activityNew(TRIP.id, { date: '2027-03-11' }),
  previousPlaces: PreviousPlaceDto[] | 'error' = [],
) {
  const testAdapter = apiClient.defaults.adapter as (
    config: InternalAxiosRequestConfig,
  ) => Promise<AxiosResponse>;
  apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    if (config.method !== 'get' || config.url !== `/trips/${TRIP.id}/previous-places`) {
      return testAdapter(config);
    }
    if (previousPlaces === 'error') {
      throw new AxiosError(
        'Server Error',
        'ERR_BAD_RESPONSE',
        config,
        {},
        {
          status: 500,
          statusText: 'Server Error',
          headers: new AxiosHeaders(),
          config,
          data: { code: 'INTERNAL_ERROR' },
        },
      );
    }
    return {
      data: { items: previousPlaces },
      status: 200,
      statusText: 'OK',
      headers: new AxiosHeaders(),
      config,
    };
  };
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const router = createMemoryRouter(
    [
      { path: ROUTES.home, element: <div>Dashboard</div> },
      { path: ROUTES.tripDetailsPattern, element: <Workspace /> },
      { path: ROUTES.activityNewPattern, element: <CreateActivityPage /> },
    ],
    { initialEntries: [entry] },
  );

  return render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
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

describe('CreateActivityPage', () => {
  it('links a place inline, reuses the search session token, and opens the saved activity', async () => {
    const user = userEvent.setup();
    let autocompleteSessionToken: string | undefined;
    let detailsSessionToken: string | undefined;
    let releaseDetails!: () => void;
    const detailsGate = new Promise<void>((resolve) => {
      releaseDetails = resolve;
    });
    let createdPayload: unknown = null;

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.method === 'get' && config.url === `/trips/${TRIP.id}`) {
        return {
          data: TRIP,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      // The save awaits the itinerary refetch before navigating; a failing stub would add the
      // query's real 1s retry delay and race the navigation assertion.
      if (config.method === 'get' && config.url === `/trips/${TRIP.id}/itinerary`) {
        return {
          data: { days: [] },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.method === 'post' && config.url === '/places/autocomplete') {
        const body = JSON.parse(String(config.data)) as { sessionToken?: string };
        autocompleteSessionToken = body.sessionToken;
        return {
          data: {
            suggestions: [
              {
                placeId: PLACE_DETAILS.placeId,
                text: 'Museu Nacional do Prado, Madri',
                mainText: 'Museu Nacional do Prado',
                secondaryText: 'Retiro, Madri, Espanha',
                types: ['museum'],
              },
            ],
          },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.method === 'get' && config.url === `/places/${PLACE_DETAILS.placeId}`) {
        detailsSessionToken = (config.params as { sessionToken?: string } | undefined)
          ?.sessionToken;
        await detailsGate;
        return {
          data: PLACE_DETAILS,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.method === 'post' && config.url === `/trips/${TRIP.id}/activities`) {
        createdPayload = JSON.parse(String(config.data));
        return {
          data: {
            id: 'act-created-1',
            tripId: TRIP.id,
            ...(createdPayload as object),
            createdAt: '2026-11-26T00:00:00Z',
            updatedAt: '2026-11-26T00:00:00Z',
          },
          status: 201,
          statusText: 'Created',
          headers: new AxiosHeaders(),
          config,
        };
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    };

    renderCreateActivity();

    expect(await screen.findByLabelText(/Título da atividade/i)).toHaveFocus();
    expect(screen.getByLabelText(/Categoria/i)).toHaveValue('leisure');
    expect(screen.getByLabelText(/Data da atividade/i)).toHaveValue('2027-03-11');
    await user.click(screen.getByRole('button', { name: 'Buscar local (opcional)' }));
    expect(screen.queryByLabelText('Modo de busca')).not.toBeInTheDocument();
    await user.type(screen.getByLabelText(/Pesquisar local/i), 'Prado');

    await waitFor(() => {
      expect(screen.getByText('Museu Nacional do Prado')).toBeInTheDocument();
    });
    expect(autocompleteSessionToken).toBeTruthy();

    await user.click(screen.getByRole('button', { name: /Museu Nacional do Prado/i }));

    expect(screen.getByRole('button', { name: 'Adicionar ao roteiro' })).toBeDisabled();
    releaseDetails();
    const linkedPlace = await screen.findByRole('button', {
      name: 'Local: Museu Nacional do Prado',
    });
    expect(linkedPlace).toHaveAttribute('aria-expanded', 'false');
    expect(linkedPlace).toHaveFocus();
    expect(detailsSessionToken).toBe(autocompleteSessionToken);
    expect(screen.getByLabelText(/Título da atividade/i)).toHaveValue('Museu Nacional do Prado');
    await user.click(screen.getByRole('button', { name: 'Mais detalhes' }));
    await user.type(screen.getByLabelText(/Horário de início/i), '10:00');
    await user.type(screen.getByLabelText(/Horário de término/i), '12:30');
    await user.click(screen.getByRole('button', { name: 'Adicionar ao roteiro' }));

    expect(await screen.findByText('Workspace da Viagem act-created-1')).toBeInTheDocument();
    expect(createdPayload).toMatchObject({
      type: 'leisure',
      subType: 'museum',
      title: 'Museu Nacional do Prado',
      startDate: '2027-03-11',
      endDate: '2027-03-11',
      startTime: '10:00',
      endTime: '12:30',
      place: PLACE_DETAILS,
    });
  });

  it('gracefully handles PLACES_UNAVAILABLE and lets the user keep editing manually and guards unsaved changes', async () => {
    const user = userEvent.setup();

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.method === 'get' && config.url === `/trips/${TRIP.id}`) {
        return {
          data: TRIP,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.method === 'post' && config.url === '/places/autocomplete') {
        throw new AxiosError(
          'Service Unavailable',
          'ERR_BAD_RESPONSE',
          config,
          {},
          {
            status: 503,
            statusText: 'Service Unavailable',
            headers: new AxiosHeaders(),
            config,
            data: {
              error: 'Service Unavailable',
              code: 'PLACES_UNAVAILABLE',
              message: 'raw places key missing',
            },
          },
        );
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    };

    renderCreateActivity();

    await user.selectOptions(await screen.findByLabelText(/Categoria/i), 'food');
    await user.click(screen.getByRole('button', { name: 'Buscar local (opcional)' }));

    await user.type(screen.getByLabelText(/Pesquisar local/i), 'Café Central');

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('indisponível no momento');
    });
    expect(screen.getByRole('alert')).not.toHaveTextContent('raw places key missing');

    await user.click(screen.getByRole('button', { name: 'Usar busca como título' }));
    expect(screen.getByDisplayValue('Café Central')).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Voltar ao roteiro' }));
    await waitFor(() => {
      expect(screen.getByText('Descartar alterações não salvas?')).toBeInTheDocument();
    });
  });

  it('sends up to 5 primary types for accommodation and rotates sessionToken after removing a selected place', async () => {
    const user = userEvent.setup();
    const autocompleteCalls: Array<{
      includedPrimaryTypes?: string[];
      sessionToken?: string;
    }> = [];

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.method === 'get' && config.url === `/trips/${TRIP.id}`) {
        return {
          data: TRIP,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.method === 'post' && config.url === '/places/autocomplete') {
        const body = JSON.parse(String(config.data)) as {
          includedPrimaryTypes?: string[];
          sessionToken?: string;
        };
        autocompleteCalls.push(body);
        return {
          data: {
            suggestions: [
              {
                placeId: PLACE_DETAILS.placeId,
                text: 'Hotel Gran Vía, Madri',
                mainText: 'Hotel Gran Vía',
                secondaryText: 'Madri, Espanha',
                types: ['hotel'],
              },
            ],
          },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.method === 'get' && config.url === `/places/${PLACE_DETAILS.placeId}`) {
        return {
          data: { ...PLACE_DETAILS, displayName: 'Hotel Gran Vía', primaryType: 'hotel' },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    };

    renderCreateActivity();

    await user.selectOptions(await screen.findByLabelText(/Categoria/i), 'accommodation');
    await user.type(screen.getByLabelText(/Título da atividade/i), 'Minha hospedagem');
    await user.click(screen.getByRole('button', { name: 'Buscar local (opcional)' }));

    await user.type(screen.getByLabelText(/Pesquisar local/i), 'Gran');
    await waitFor(() => {
      expect(screen.getByText('Hotel Gran Vía')).toBeInTheDocument();
    });
    expect(autocompleteCalls[0]?.includedPrimaryTypes).toHaveLength(5);

    await user.click(screen.getByRole('button', { name: /Hotel Gran Vía/i }));
    await user.click(await screen.findByRole('button', { name: 'Local: Hotel Gran Vía' }));
    expect(screen.getByLabelText(/Título da atividade/i)).toHaveValue('Minha hospedagem');
    await user.click(screen.getByRole('button', { name: 'Remover' }));
    expect(screen.getByLabelText(/Pesquisar local/i)).toHaveFocus();
    await user.type(screen.getByLabelText(/Pesquisar local/i), 'Ritz');
    await waitFor(() => {
      expect(autocompleteCalls.length).toBeGreaterThanOrEqual(2);
    });
    expect(autocompleteCalls[1]?.sessionToken).toBeTruthy();
    expect(autocompleteCalls[1]?.sessionToken).not.toBe(autocompleteCalls[0]?.sessionToken);
  });

  it('prefills a one-day activity and saves it without looking up a place or opening details', async () => {
    const user = userEvent.setup();
    const requests: string[] = [];
    let payload: unknown;
    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      requests.push(String(config.url));
      if (config.url === `/trips/${TRIP.id}/itinerary`)
        return {
          data: {
            days: ['2027-03-11', TRIP.endDate].map((date) => ({
              date,
              timedItems: [],
              untimedItems: [],
              banners: [
                {
                  id: 'hotel',
                  type: 'accommodation',
                  title: 'Pousada',
                  startDate: '2027-03-11',
                  endDate: TRIP.endDate,
                  startTime: '15:00',
                  endTime: '11:00',
                },
              ],
            })),
          },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      if (config.method === 'get') {
        return { data: TRIP, status: 200, statusText: 'OK', headers: new AxiosHeaders(), config };
      }
      payload = JSON.parse(String(config.data));
      return {
        data: { id: 'act-created-1' },
        status: 201,
        statusText: 'Created',
        headers: new AxiosHeaders(),
        config,
      };
    };

    renderCreateActivity();
    const title = await screen.findByLabelText(/Título da atividade/i);
    expect(screen.getByRole('button', { name: 'Mais detalhes' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(screen.getByRole('button', { name: 'Buscar local (opcional)' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect((await screen.findAllByText('Check-in · 15:00')).length).toBeGreaterThan(0);
    await user.type(title, 'Caminhada');
    fireEvent.change(screen.getByLabelText(/Data da atividade/i), {
      target: { value: TRIP.endDate },
    });
    expect(screen.getAllByText('Check-out · 11:00').length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: 'Adicionar ao roteiro' }));

    expect(await screen.findByText('Workspace da Viagem act-created-1')).toBeInTheDocument();
    expect(requests).toContain(`/trips/${TRIP.id}/itinerary`);
    expect(requests.some((url) => url.startsWith('/places'))).toBe(false);
    expect(payload).toEqual({
      type: 'leisure',
      status: 'idea',
      title: 'Caminhada',
      startDate: TRIP.endDate,
      endDate: TRIP.endDate,
      subType: null,
      startTime: null,
      endTime: null,
      notes: null,
      place: null,
    });
  });

  it('retains a manual end date, reopens invalid details, and validates the trip bounds and times', async () => {
    const user = userEvent.setup();
    const adapter = vi.fn(async (config: InternalAxiosRequestConfig) => {
      if (config.url === `/trips/${TRIP.id}/itinerary`)
        return {
          data: { days: [] },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      if (config.method === 'get')
        return { data: TRIP, status: 200, statusText: 'OK', headers: new AxiosHeaders(), config };
      throw new Error('Invalid schedules should never be sent');
    });
    apiClient.defaults.adapter = adapter;
    renderCreateActivity();

    await user.type(await screen.findByLabelText(/Título da atividade/i), 'Passeio');
    const details = screen.getByRole('button', { name: 'Mais detalhes' });
    expect(details).toHaveAccessibleDescription('Data de término, horários e notas.');
    await user.click(details);
    expect(details).not.toHaveAccessibleDescription();
    await user.click(screen.getByRole('button', { name: 'Adicionar data de término' }));
    const start = screen.getByLabelText(/Data de início/i);
    const end = screen.getByLabelText(/Data de término/i);
    await user.tab();
    expect(end).toHaveFocus();
    fireEvent.change(start, { target: { value: '2027-03-10' } });
    expect(end).toHaveValue('2027-03-10');
    fireEvent.change(end, { target: { value: '2027-03-11' } });
    await user.click(details);
    expect(details).toHaveAccessibleDescription('Data de término, horários e notas.');
    fireEvent.change(start, { target: { value: '2027-03-12' } });
    expect(end).toHaveValue('2027-03-11');
    expect(end).toHaveAttribute('min', '2027-03-12');
    await user.click(screen.getByRole('button', { name: 'Adicionar ao roteiro' }));
    await waitFor(() => expect(end).toHaveFocus());
    expect(end).toHaveAccessibleDescription(
      'A data de término deve ser igual ou posterior à data de início.',
    );

    fireEvent.change(start, { target: { value: '2027-03-15' } });
    await waitFor(() =>
      expect(start).toHaveAccessibleDescription(/data de início deve estar dentro/i),
    );
    fireEvent.change(start, { target: { value: '2027-03-12' } });
    await user.click(screen.getByRole('button', { name: 'Usar a mesma data' }));
    const startTime = screen.getByLabelText(/Horário de início/i);
    const endTime = screen.getByLabelText(/Horário de término/i);
    await user.type(endTime, '10:00');
    await waitFor(() =>
      expect(startTime).toHaveAccessibleDescription(/informe o horário de início/i),
    );
    await user.type(startTime, '11:00');
    await waitFor(() =>
      expect(endTime).toHaveAccessibleDescription(/horário de término deve ser posterior/i),
    );
    expect(adapter.mock.calls.map(([config]) => config.method)).toEqual(['get', 'get']);
  });

  it('retains edits and prevents accidental exit when creating the activity fails', async () => {
    const user = userEvent.setup();
    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.url === `/trips/${TRIP.id}/itinerary`)
        return {
          data: { days: [] },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      if (config.method === 'get') {
        return { data: TRIP, status: 200, statusText: 'OK', headers: new AxiosHeaders(), config };
      }
      throw new AxiosError(
        'Internal Server Error',
        'ERR_BAD_RESPONSE',
        config,
        {},
        {
          status: 500,
          statusText: 'Internal Server Error',
          headers: new AxiosHeaders(),
          config,
          data: { code: 'UNEXPECTED_ERROR' },
        },
      );
    };

    renderCreateActivity();
    const title = await screen.findByLabelText(/Título da atividade/i);
    await user.type(title, 'Passeio da manhã');
    await user.click(screen.getByRole('button', { name: 'Adicionar ao roteiro' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/não foi possível salvar/i);
    expect(title).toHaveValue('Passeio da manhã');
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(await screen.findByText('Descartar alterações não salvas?')).toBeInTheDocument();
  });

  it('reuses a place from an earlier trip on the chosen day with its hours marked as historical', async () => {
    const user = userEvent.setup();
    let createdPayload: unknown = null;
    const requests: string[] = [];
    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      requests.push(String(config.url));
      if (config.method === 'post' && config.url === `/trips/${TRIP.id}/activities`) {
        createdPayload = JSON.parse(String(config.data));
        return {
          data: { id: 'act-created-1' },
          status: 201,
          statusText: 'Created',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.method === 'get' && config.url === `/trips/${TRIP.id}`) {
        return { data: TRIP, status: 200, statusText: 'OK', headers: new AxiosHeaders(), config };
      }
      return {
        data: { days: [] },
        status: 200,
        statusText: 'OK',
        headers: new AxiosHeaders(),
        config,
      };
    };

    renderCreateActivity(ROUTES.activityNew(TRIP.id, { date: '2027-03-12' }), [PREVIOUS_CAFE]);
    await user.click(await screen.findByRole('button', { name: 'Buscar local (opcional)' }));
    const section = await screen.findByRole('region', { name: 'Locais de viagens anteriores' });
    expect(section).toHaveTextContent('Plaza de Oriente, 2, Madri');
    expect(section).toHaveTextContent('Madri 2025');
    expect(screen.getByLabelText(/Pesquisar local/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Café de Oriente/i }));
    const linked = await screen.findByRole('button', { name: 'Local: Café de Oriente' });
    await user.click(linked);
    expect(
      screen.getByText('Horário consultado em 20/04/2025, pode ter mudado.'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('region', { name: 'Locais de viagens anteriores' }),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Data da atividade/i)).toHaveValue('2027-03-12');

    await user.click(screen.getByRole('button', { name: 'Adicionar ao roteiro' }));
    expect(await screen.findByText('Workspace da Viagem act-created-1')).toBeInTheDocument();
    expect(createdPayload).toMatchObject({
      title: 'Café de Oriente',
      startDate: '2027-03-12',
      endDate: '2027-03-12',
      place: PREVIOUS_CAFE.place,
    });
    expect(requests.some((url) => url.startsWith('/places'))).toBe(false);
  });

  it('keeps the regular search when there are no earlier places or they fail to load', async () => {
    const user = userEvent.setup();
    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => ({
      data: config.url === `/trips/${TRIP.id}` ? TRIP : { days: [] },
      status: 200,
      statusText: 'OK',
      headers: new AxiosHeaders(),
      config,
    });

    renderCreateActivity(undefined, 'error');
    await user.click(await screen.findByRole('button', { name: 'Buscar local (opcional)' }));
    // The query retries once before showing the error.
    expect(await screen.findByRole('alert', {}, { timeout: 3000 })).toHaveTextContent(
      'Não foi possível carregar os locais de viagens anteriores.',
    );
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument();
    expect(screen.getByLabelText(/Pesquisar local/i)).toBeInTheDocument();

    cleanup();
    renderCreateActivity();
    await user.click(await screen.findByRole('button', { name: 'Buscar local (opcional)' }));
    expect(await screen.findByLabelText(/Pesquisar local/i)).toBeInTheDocument();
    await waitFor(() => {
      expect(
        screen.queryByLabelText('Carregando locais de viagens anteriores'),
      ).not.toBeInTheDocument();
    });
    expect(
      screen.queryByRole('region', { name: 'Locais de viagens anteriores' }),
    ).not.toBeInTheDocument();
  });
});
