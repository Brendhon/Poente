// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '@/shared/api/http-client';
import { ROUTES } from '@/shared/routes/routes';
import type { ActivityPlaceDto } from '../api/activities-api';
import type { TripDto } from '../api/trips-api';
import { EMPTY_TRIP_PROFILE } from '../model/trip-profile-options';
import { CreateActivityPage } from './CreateActivityPage';

const originalAdapter = apiClient.defaults.adapter;
const OriginalRequest = globalThis.Request;

const TRIP: TripDto = {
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

function renderCreateActivity(entry = ROUTES.activityNew(TRIP.id, { date: '2027-03-11' })) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const router = createMemoryRouter(
    [
      { path: ROUTES.home, element: <div>Dashboard</div> },
      { path: ROUTES.tripDetailsPattern, element: <div>Workspace da Viagem</div> },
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
  it('walks through 3 steps, reuses the same sessionToken across autocomplete and details, and submits activity', async () => {
    const user = userEvent.setup();
    let autocompleteSessionToken: string | undefined;
    let detailsSessionToken: string | undefined;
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

    await waitFor(() => {
      expect(screen.getByText('Qual é o tipo de atividade?')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Lazer/i }));
    await user.selectOptions(screen.getByLabelText(/Subtipo/i), 'museum');
    await user.click(screen.getByRole('button', { name: 'Continuar para local' }));

    expect(screen.getByText('Buscar local (opcional)')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Pesquisar local/i), 'Prado');

    await waitFor(() => {
      expect(screen.getByText('Museu Nacional do Prado')).toBeInTheDocument();
    });
    expect(autocompleteSessionToken).toBeTruthy();

    await user.click(screen.getByRole('button', { name: /Museu Nacional do Prado/i }));

    await waitFor(() => {
      expect(screen.getByText('Local selecionado')).toBeInTheDocument();
    });
    expect(detailsSessionToken).toBe(autocompleteSessionToken);

    await user.click(screen.getByRole('button', { name: 'Continuar com local' }));

    await waitFor(() => {
      expect(screen.getByDisplayValue('Museu Nacional do Prado')).toBeInTheDocument();
    });
    expect(screen.getByLabelText(/Data de início/i)).toHaveValue('2027-03-11');

    await user.type(screen.getByLabelText(/Horário de início/i), '10:00');
    await user.type(screen.getByLabelText(/Horário de término/i), '12:30');
    await user.click(screen.getByRole('button', { name: 'Adicionar ao roteiro' }));

    await waitFor(() => {
      expect(screen.getByText('Workspace da Viagem')).toBeInTheDocument();
    });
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

  it('gracefully handles PLACES_UNAVAILABLE and allows manual skip + unsaved changes guard', async () => {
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

    await waitFor(() => {
      expect(screen.getByText('Qual é o tipo de atividade?')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Alimentação/i }));
    await user.click(screen.getByRole('button', { name: 'Continuar para local' }));

    await user.type(screen.getByLabelText(/Pesquisar local/i), 'Café Central');

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('indisponível no momento');
    });
    expect(screen.getByRole('alert')).not.toHaveTextContent('raw places key missing');

    await user.click(screen.getByRole('button', { name: 'Pular e preencher manualmente' }));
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

    await waitFor(() => {
      expect(screen.getByText('Qual é o tipo de atividade?')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Acomodação/i }));
    await user.click(screen.getByRole('button', { name: 'Continuar para local' }));

    await user.type(screen.getByLabelText(/Pesquisar local/i), 'Gran');
    await waitFor(() => {
      expect(screen.getByText('Hotel Gran Vía')).toBeInTheDocument();
    });
    expect(autocompleteCalls[0]?.includedPrimaryTypes).toHaveLength(5);

    await user.click(screen.getByRole('button', { name: /Hotel Gran Vía/i }));
    await waitFor(() => {
      expect(screen.getByText('Local selecionado')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Remover' }));
    await user.type(screen.getByLabelText(/Pesquisar local/i), 'Ritz');
    await waitFor(() => {
      expect(autocompleteCalls.length).toBeGreaterThanOrEqual(2);
    });
    expect(autocompleteCalls[1]?.sessionToken).toBeTruthy();
    expect(autocompleteCalls[1]?.sessionToken).not.toBe(autocompleteCalls[0]?.sessionToken);
  });
});
