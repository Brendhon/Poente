// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '@/shared/api/http-client';
import { ROUTES } from '@/shared/routes/routes';
import type { TripDto } from '../api/trips-api';
import { EMPTY_TRIP_PROFILE } from '../model/trip-profile-options';
import { TripSettingsPage } from './TripSettingsPage';

const originalAdapter = apiClient.defaults.adapter;
const OriginalRequest = globalThis.Request;

const EXISTING_TRIP: TripDto = {
  defaultCurrency: 'BRL',
  currencyFractionDigits: 2,
  id: '550e8400-e29b-41d4-a716-446655440000',
  name: 'Férias em Portugal',
  description: 'Roteiro de dez dias entre Lisboa e Porto.',
  country: { code: 'PT', name: 'Portugal' },
  destinations: ['Lisboa', 'Porto'],
  startDate: '2027-03-10',
  endDate: '2027-03-20',
  status: 'future',
  profile: EMPTY_TRIP_PROFILE,
  createdAt: '2026-11-26T00:00:00Z',
  updatedAt: '2026-11-26T00:00:00Z',
};

function renderSettings(tripId = EXISTING_TRIP.id, search = '') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, retryDelay: 0 } },
  });
  const router = createMemoryRouter(
    [
      { path: ROUTES.home, element: <div>Dashboard Viagens</div> },
      { path: ROUTES.tripDetailsPattern, element: <div>Roteiro da Viagem</div> },
      { path: ROUTES.tripEditPattern, element: <TripSettingsPage /> },
    ],
    { initialEntries: [`${ROUTES.tripEdit(tripId)}${search}`] },
  );

  return render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

function sectionButton(name: string) {
  return within(screen.getByRole('navigation', { name: 'Seções das configurações' })).getByRole(
    'button',
    { name },
  );
}

function deleteTripButton() {
  const button = screen
    .getAllByRole('button', { name: 'Excluir viagem' })
    .find((candidate) => !candidate.closest('nav'));
  if (!button) throw new Error('Delete button not rendered');
  return button;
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

describe('TripSettingsPage', () => {
  it('displays not-found feedback when backend returns 404 TRIP_NOT_FOUND', async () => {
    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      throw new AxiosError(
        'Not Found',
        'ERR_BAD_REQUEST',
        config,
        {},
        {
          status: 404,
          statusText: 'Not Found',
          headers: new AxiosHeaders(),
          config,
          data: { error: 'Not Found', code: 'TRIP_NOT_FOUND', message: 'Trip not found' },
        },
      );
    };

    renderSettings('missing-id');

    await waitFor(() => {
      expect(screen.getByText('Viagem não encontrada')).toBeInTheDocument();
    });
    expect(screen.getByRole('link', { name: 'Voltar às viagens' })).toHaveAttribute(
      'href',
      ROUTES.home,
    );
  });

  it('keeps the itinerary view and day on the back and travelers links', async () => {
    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => ({
      data: EXISTING_TRIP,
      status: 200,
      statusText: 'OK',
      headers: new AxiosHeaders(),
      config,
    });

    renderSettings(EXISTING_TRIP.id, '?view=agenda&day=2027-01-11');

    const context = 'view=agenda&day=2027-01-11';
    expect(await screen.findByRole('link', { name: 'Voltar ao roteiro' })).toHaveAttribute(
      'href',
      `${ROUTES.tripDetails(EXISTING_TRIP.id)}?${context}`,
    );
    expect(screen.getByRole('link', { name: 'Viajantes' })).toHaveAttribute(
      'href',
      `${ROUTES.tripTravelers(EXISTING_TRIP.id)}?${context}`,
    );
  });

  it('switches to the section holding the first invalid field on save', async () => {
    const user = userEvent.setup();
    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => ({
      data: EXISTING_TRIP,
      status: 200,
      statusText: 'OK',
      headers: new AxiosHeaders(),
      config,
    });

    renderSettings();

    await user.clear(await screen.findByLabelText(/Nome da viagem/i));
    await user.click(sectionButton('Viajantes'));
    await user.click(screen.getByRole('button', { name: 'Salvar alterações' }));

    expect(sectionButton('Dados da viagem')).toHaveAttribute('aria-current', 'true');
    expect(screen.getByRole('heading', { level: 2, name: 'Dados da viagem' })).toBeVisible();
  });

  it('edits trip metadata via PUT and clears dirty state on success', async () => {
    const user = userEvent.setup();
    let updatedPayload: unknown = null;

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.method === 'get') {
        return {
          data: EXISTING_TRIP,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.method === 'put') {
        updatedPayload = JSON.parse(String(config.data));
        return {
          data: { ...EXISTING_TRIP, ...(updatedPayload as object) },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    };

    renderSettings();

    await waitFor(() => {
      expect(screen.getByDisplayValue('Férias em Portugal')).toBeInTheDocument();
    });
    expect(screen.getByRole('combobox', { name: 'País principal' })).toHaveValue('Portugal');
    expect(screen.getByRole('heading', { level: 2, name: 'Dados da viagem' })).toBeVisible();
    expect(sectionButton('Dados da viagem')).toHaveAttribute('aria-current', 'true');

    const nameInput = screen.getByLabelText(/Nome da viagem/i);
    await user.clear(nameInput);
    await user.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    await waitFor(() => expect(nameInput).toHaveFocus());
    await user.type(nameInput, 'Roteiro Ibérico');
    await user.click(screen.getByRole('button', { name: 'Salvar alterações' }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Alterações salvas com sucesso.');
    });
    expect(updatedPayload).toMatchObject({ name: 'Roteiro Ibérico' });

    await user.clear(nameInput);
    await user.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    await waitFor(() => expect(nameInput).toHaveFocus());
    await user.type(nameInput, 'Roteiro Ibérico');

    await user.click(screen.getByRole('link', { name: 'Voltar ao roteiro' }));
    await waitFor(() => {
      expect(screen.getByText('Roteiro da Viagem')).toBeInTheDocument();
    });
  });

  it('displays clear pt-BR message and itinerary link on 409 TRIP_DATES_CONFLICT_WITH_ACTIVITIES', async () => {
    const user = userEvent.setup();

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.method === 'get') {
        return {
          data: EXISTING_TRIP,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.method === 'put') {
        throw new AxiosError(
          'Conflict',
          'ERR_BAD_REQUEST',
          config,
          {},
          {
            status: 409,
            statusText: 'Conflict',
            headers: new AxiosHeaders(),
            config,
            data: {
              error: 'Conflict',
              code: 'TRIP_DATES_CONFLICT_WITH_ACTIVITIES',
              message: 'raw internal conflict detail',
              details: { affectedActivitiesCount: 2 },
            },
          },
        );
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    };

    renderSettings();

    await waitFor(() => {
      expect(screen.getByDisplayValue('Férias em Portugal')).toBeInTheDocument();
    });

    const endDateInput = screen.getByLabelText(/Data de término/i);
    await user.clear(endDateInput);
    await user.type(endDateInput, '2027-03-15');
    await user.click(screen.getByRole('button', { name: 'Salvar alterações' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        '2 atividades ficariam fora do novo período',
      );
    });
    expect(screen.getByRole('alert')).not.toHaveTextContent('raw internal conflict detail');
    expect(
      screen.getByRole('link', { name: 'Ir para o roteiro ajustar atividades' }),
    ).toHaveAttribute('href', ROUTES.tripDetails(EXISTING_TRIP.id));
  });

  it('requires explicit confirmation to delete a trip and navigates back to dashboard without refetching deleted trip', async () => {
    const user = userEvent.setup();
    let deleteCalled = false;
    let getCallsAfterDelete = 0;

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.method === 'get') {
        if (deleteCalled) {
          getCallsAfterDelete += 1;
        }
        return {
          data: EXISTING_TRIP,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.method === 'delete') {
        deleteCalled = true;
        return {
          data: '',
          status: 204,
          statusText: 'No Content',
          headers: new AxiosHeaders(),
          config,
        };
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    };

    renderSettings();

    await waitFor(() => {
      expect(screen.getByDisplayValue('Férias em Portugal')).toBeInTheDocument();
    });

    // Make form dirty to verify confirmed deletion still navigates cleanly without discard prompt.
    await user.type(screen.getByLabelText(/Nome da viagem/i), ' Editada');

    await user.click(sectionButton('Excluir viagem'));
    await user.click(deleteTripButton());
    expect(screen.getByText('Excluir viagem?')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(deleteCalled).toBe(false);

    await user.click(deleteTripButton());
    const dialogButtons = screen.getAllByRole('button', { name: 'Excluir viagem' });
    await user.click(dialogButtons[dialogButtons.length - 1]);

    await waitFor(() => {
      expect(deleteCalled).toBe(true);
      expect(screen.getByText('Dashboard Viagens')).toBeInTheDocument();
    });
    expect(getCallsAfterDelete).toBe(0);
  });

  it('recovers from transient load error via retry, guards dirty exit, and shows save/delete errors', async () => {
    const user = userEvent.setup();
    let failGet = true;

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.method === 'get') {
        if (failGet) {
          throw new AxiosError('Network Error', 'ERR_NETWORK', config);
        }
        return {
          data: EXISTING_TRIP,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.method === 'put' || config.method === 'delete') {
        throw new AxiosError('Network Error', 'ERR_NETWORK', config);
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    };

    renderSettings();

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível carregar a viagem');
    });

    failGet = false;
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    await waitFor(() => {
      expect(screen.getByDisplayValue('Férias em Portugal')).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText(/Nome da viagem/i), ' Editada');

    await user.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível conectar ao servidor');
    });

    await user.click(sectionButton('Excluir viagem'));
    await user.click(deleteTripButton());
    const dialogButtons = screen.getAllByRole('button', { name: 'Excluir viagem' });
    await user.click(dialogButtons[dialogButtons.length - 1]);
    await waitFor(() => {
      expect(screen.getByText(/tente excluir novamente/i)).toBeInTheDocument();
    });

    await user.click(screen.getByRole('link', { name: 'Voltar ao roteiro' }));
    await waitFor(() => {
      expect(screen.getByText('Descartar alterações não salvas?')).toBeInTheDocument();
    });
  });

  it('shows saved trip profile values in their section and supports editing and clearing profile fields', async () => {
    const user = userEvent.setup();
    let updatedPayload: unknown = null;

    const tripWithProfile: TripDto = {
      ...EXISTING_TRIP,
      description: null,
      destinations: [],
      profile: {
        travelerCount: 2,
        namedTravelerCount: 0,
        manualTravelerCount: 2,
        groupComposition: 'couple',
        budgetTier: 'comfort',
        pace: 'balanced',
        tripInterests: ['gastronomy'],
        groupConstraints: 'Evitar escadas',
      },
    };

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.method === 'get') {
        return {
          data: tripWithProfile,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.method === 'put') {
        updatedPayload = JSON.parse(String(config.data));
        return {
          data: { ...tripWithProfile, ...(updatedPayload as object) },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    };

    renderSettings();

    await waitFor(() => {
      expect(screen.getByDisplayValue('Férias em Portugal')).toBeInTheDocument();
    });

    await user.click(sectionButton('Viajantes'));
    expect(screen.getByLabelText(/Viajantes sem nome/i)).toHaveValue('2');

    // Clear couple and gastronomy, change travelerCount to 4 and pace to relaxed
    const countInput = screen.getByLabelText(/Viajantes sem nome/i);
    await user.clear(countInput);
    await user.type(countInput, '4');
    await user.click(sectionButton('Perfil da viagem'));
    expect(sectionButton('Perfil da viagem')).toHaveAttribute('aria-current', 'true');
    expect(screen.getByRole('button', { name: 'Casal' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Gastronomia' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(screen.getByRole('button', { name: 'Casal' }));
    await user.click(screen.getByRole('button', { name: /^Tranquilo/i }));
    await user.click(screen.getByRole('button', { name: 'Gastronomia' }));
    await user.clear(screen.getByLabelText(/Restrições ou acessibilidade/i));

    await user.click(screen.getByRole('button', { name: 'Salvar alterações' }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Alterações salvas com sucesso.');
    });
    expect(updatedPayload).toMatchObject({
      profile: {
        travelerCount: 4,
        groupComposition: null,
        budgetTier: 'comfort',
        pace: 'relaxed',
        tripInterests: [],
        groupConstraints: null,
      },
    });
  });

  it('shows shiftActivities checkbox when startDate changes and sends shiftActivities=true when checked', async () => {
    const user = userEvent.setup();
    let currentTrip: TripDto = EXISTING_TRIP;
    let updatedPayload: Record<string, unknown> | null = null;

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.method === 'get') {
        return {
          data: currentTrip,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.method === 'put') {
        updatedPayload = JSON.parse(String(config.data)) as Record<string, unknown>;
        currentTrip = {
          ...currentTrip,
          startDate: '2027-03-05',
          endDate: '2027-03-15',
        };
        return {
          data: currentTrip,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    };

    renderSettings();

    await waitFor(() => {
      expect(screen.getByDisplayValue('Férias em Portugal')).toBeInTheDocument();
    });

    expect(
      screen.queryByRole('checkbox', {
        name: /Deslocar as atividades do roteiro junto com a nova data de início/i,
      }),
    ).not.toBeInTheDocument();

    const startInput = screen.getByLabelText(/Data de início/i);
    const endInput = screen.getByLabelText(/Data de término/i);
    await user.clear(startInput);
    await user.type(startInput, '2027-03-05');
    await user.clear(endInput);
    await user.type(endInput, '2027-03-15');

    const checkbox = screen.getByRole('checkbox', {
      name: /Deslocar as atividades do roteiro junto com a nova data de início/i,
    });
    expect(checkbox).not.toBeChecked();
    await user.click(checkbox);
    expect(checkbox).toBeChecked();

    await user.click(screen.getByRole('button', { name: 'Salvar alterações' }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Alterações salvas com sucesso.');
    });
    expect(updatedPayload).toMatchObject({
      startDate: '2027-03-05',
      endDate: '2027-03-15',
      shiftActivities: true,
    });
    expect(
      screen.queryByRole('checkbox', {
        name: /Deslocar as atividades do roteiro junto com a nova data de início/i,
      }),
    ).not.toBeInTheDocument();
  });

  it('offers one-click shift retry on 409 conflict when startDate changed and hides retry when shortening still conflicts', async () => {
    const user = userEvent.setup();
    let currentTrip: TripDto = EXISTING_TRIP;
    const putPayloads: Record<string, unknown>[] = [];

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.method === 'get') {
        return {
          data: currentTrip,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.method === 'put') {
        const body = JSON.parse(String(config.data)) as Record<string, unknown>;
        putPayloads.push(body);
        if (body.endDate === '2027-03-15' && !body.shiftActivities) {
          throw new AxiosError(
            'Conflict',
            'ERR_BAD_REQUEST',
            config,
            {},
            {
              status: 409,
              statusText: 'Conflict',
              headers: new AxiosHeaders(),
              config,
              data: {
                error: 'Conflict',
                code: 'TRIP_DATES_CONFLICT_WITH_ACTIVITIES',
                message: 'conflict',
                details: { affectedActivitiesCount: 2 },
              },
            },
          );
        }
        if (body.endDate === '2027-03-06') {
          throw new AxiosError(
            'Conflict',
            'ERR_BAD_REQUEST',
            config,
            {},
            {
              status: 409,
              statusText: 'Conflict',
              headers: new AxiosHeaders(),
              config,
              data: {
                error: 'Conflict',
                code: 'TRIP_DATES_CONFLICT_WITH_ACTIVITIES',
                message: 'conflict',
                details: { affectedActivitiesCount: 1 },
              },
            },
          );
        }
        currentTrip = {
          ...currentTrip,
          startDate: String(body.startDate),
          endDate: String(body.endDate),
        };
        return {
          data: currentTrip,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    };

    renderSettings();

    await waitFor(() => {
      expect(screen.getByDisplayValue('Férias em Portugal')).toBeInTheDocument();
    });

    const startInput = screen.getByLabelText(/Data de início/i);
    const endInput = screen.getByLabelText(/Data de término/i);
    await user.clear(startInput);
    await user.type(startInput, '2027-03-05');
    await user.clear(endInput);
    await user.type(endInput, '2027-03-15');
    await user.click(screen.getByRole('button', { name: 'Salvar alterações' }));

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Salvar deslocando atividades' }),
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Salvar deslocando atividades' }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Alterações salvas com sucesso.');
    });
    expect(putPayloads).toHaveLength(2);
    expect(putPayloads[0].shiftActivities).toBeUndefined();
    expect(putPayloads[1].shiftActivities).toBe(true);

    // Shortening with shiftActivities=true that still conflicts hides the retry button.
    await user.clear(startInput);
    await user.type(startInput, '2027-03-06');
    await user.clear(endInput);
    await user.type(endInput, '2027-03-06');
    await user.click(
      screen.getByRole('checkbox', {
        name: /Deslocar as atividades do roteiro junto com a nova data de início/i,
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Salvar alterações' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        '1 atividade ficaria fora do novo período',
      );
    });
    expect(
      screen.queryByRole('button', { name: 'Salvar deslocando atividades' }),
    ).not.toBeInTheDocument();
  });

  it('clears stale conflict retry button when the user edits the form after a 409', async () => {
    const user = userEvent.setup();

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.method === 'get') {
        return {
          data: EXISTING_TRIP,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.method === 'put') {
        throw new AxiosError(
          'Conflict',
          'ERR_BAD_REQUEST',
          config,
          {},
          {
            status: 409,
            statusText: 'Conflict',
            headers: new AxiosHeaders(),
            config,
            data: {
              error: 'Conflict',
              code: 'TRIP_DATES_CONFLICT_WITH_ACTIVITIES',
              message: 'conflict',
              details: { affectedActivitiesCount: 2 },
            },
          },
        );
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    };

    renderSettings();

    await waitFor(() => {
      expect(screen.getByDisplayValue('Férias em Portugal')).toBeInTheDocument();
    });

    const startInput = screen.getByLabelText(/Data de início/i);
    const endInput = screen.getByLabelText(/Data de término/i);
    await user.clear(startInput);
    await user.type(startInput, '2027-03-05');
    await user.clear(endInput);
    await user.type(endInput, '2027-03-15');
    await user.click(screen.getByRole('button', { name: 'Salvar alterações' }));

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Salvar deslocando atividades' }),
      ).toBeInTheDocument();
    });

    const nameInput = screen.getByLabelText(/Nome da viagem/i);
    await user.type(nameInput, ' Atualizada');

    await waitFor(() => {
      expect(
        screen.queryByRole('button', { name: 'Salvar deslocando atividades' }),
      ).not.toBeInTheDocument();
    });
  });
});
