// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '@/shared/api/http-client';
import { ROUTES } from '@/shared/routes/routes';
import type { ActivityDto } from '../api/activities-api';
import type { TripDto } from '../api/trips-api';
import { EMPTY_TRIP_PROFILE } from '../model/trip-profile-options';
import { EditActivityPage } from './EditActivityPage';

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

const ACTIVITY: ActivityDto = {
  costAmount: null,
  id: 'act-1',
  tripId: TRIP.id,
  type: 'leisure',
  subType: 'museum',
  title: 'Museu do Prado',
  place: null,
  startDate: '2027-03-11',
  endDate: '2027-03-11',
  startTime: '10:00',
  endTime: '12:00',
  notes: 'Entrada principal',
  status: 'idea',
  createdAt: '2026-11-26T00:00:00Z',
  updatedAt: '2026-11-26T00:00:00Z',
};

function renderEditActivity() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const router = createMemoryRouter(
    [
      { path: ROUTES.tripDetailsPattern, element: <div>Workspace da Viagem</div> },
      { path: ROUTES.activityEditPattern, element: <EditActivityPage /> },
    ],
    { initialEntries: [ROUTES.activityEdit(TRIP.id, ACTIVITY.id)] },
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

describe('EditActivityPage', () => {
  it('shows saved details and preserves them when updating the title via PUT', async () => {
    const user = userEvent.setup();
    let updatedPayload: unknown = null;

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
      if (config.method === 'get' && config.url === `/trips/${TRIP.id}/activities/${ACTIVITY.id}`) {
        return {
          data: ACTIVITY,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.method === 'put' && config.url === `/trips/${TRIP.id}/activities/${ACTIVITY.id}`) {
        updatedPayload = JSON.parse(String(config.data));
        return {
          data: { ...ACTIVITY, ...(updatedPayload as object) },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    };

    renderEditActivity();

    await waitFor(() => {
      expect(screen.getByDisplayValue('Museu do Prado')).toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: 'Mais detalhes' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByLabelText(/Horário de início/i)).toHaveValue('10:00');
    expect(screen.getByLabelText(/Notas/i)).toHaveValue('Entrada principal');

    const titleInput = screen.getByLabelText(/Título da atividade/i);
    await user.clear(titleInput);
    await user.type(titleInput, 'Museu Reina Sofía');
    await user.click(screen.getByRole('button', { name: 'Salvar alterações' }));

    await waitFor(() => {
      expect(screen.getByText('Workspace da Viagem')).toBeInTheDocument();
    });
    expect(updatedPayload).toMatchObject({
      title: 'Museu Reina Sofía',
      type: 'leisure',
      subType: 'museum',
      startDate: ACTIVITY.startDate,
      endDate: ACTIVITY.endDate,
      startTime: ACTIVITY.startTime,
      endTime: ACTIVITY.endTime,
      notes: ACTIVITY.notes,
    });
  });
});
