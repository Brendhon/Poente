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
import { EMPTY_TRIP_PROFILE } from '../model/trip-profile-options';
import { CreateTripPage } from './CreateTripPage';

const originalAdapter = apiClient.defaults.adapter;
const OriginalRequest = globalThis.Request;

function renderCreatePage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const router = createMemoryRouter(
    [
      { path: ROUTES.home, element: <div>Dashboard Viagens</div> },
      { path: ROUTES.tripNew, element: <CreateTripPage /> },
      { path: ROUTES.tripDetailsPattern, element: <div>Roteiro da Viagem</div> },
    ],
    { initialEntries: [ROUTES.tripNew] },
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

describe('CreateTripPage', () => {
  it('validates required fields, description length, and endDate >= startDate via Zod', async () => {
    const user = userEvent.setup();
    renderCreatePage();

    await user.click(screen.getByRole('button', { name: 'Criar viagem' }));

    await waitFor(() => {
      expect(screen.getByText('O nome deve ter pelo menos 3 caracteres.')).toBeInTheDocument();
      expect(screen.getByText('Selecione o país principal da viagem.')).toBeInTheDocument();
      expect(screen.getByText('Informe a data de início.')).toBeInTheDocument();
      expect(screen.getByText('Informe a data de término.')).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText(/Nome da viagem/i), 'Viagem Teste');
    await user.selectOptions(screen.getByLabelText(/País principal/i), 'PT');
    await user.type(screen.getByLabelText(/Data de início/i), '2027-03-20');
    await user.type(screen.getByLabelText(/Data de término/i), '2027-03-10');
    await user.type(screen.getByLabelText(/Descrição/i), 'curta');

    await user.click(screen.getByRole('button', { name: 'Criar viagem' }));

    await waitFor(() => {
      expect(
        screen.getByText('A data de término deve ser igual ou posterior à data de início.'),
      ).toBeInTheDocument();
      expect(
        screen.getByText('A descrição deve ter pelo menos 10 caracteres ou ficar vazia.'),
      ).toBeInTheDocument();
    });
  });

  it('blocks navigation when form is dirty and lets the user stay or discard changes', async () => {
    const user = userEvent.setup();
    renderCreatePage();

    await user.type(screen.getByLabelText(/Nome da viagem/i), 'Rascunho');
    await user.click(screen.getByRole('link', { name: 'Voltar às viagens' }));

    await waitFor(() => {
      expect(screen.getByText('Descartar alterações não salvas?')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Continuar editando' }));
    await waitFor(() => {
      expect(screen.queryByText('Descartar alterações não salvas?')).not.toBeInTheDocument();
    });
    expect(screen.getByDisplayValue('Rascunho')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => {
      expect(screen.getByText('Descartar alterações não salvas?')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Sair sem salvar' }));
    await waitFor(() => {
      expect(screen.getByText('Dashboard Viagens')).toBeInTheDocument();
    });
  });

  it('creates trip with optional destinations and navigates back without discard warning', async () => {
    const user = userEvent.setup();
    let capturedBody: unknown = null;

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.method === 'post' && config.url === '/trips') {
        capturedBody = JSON.parse(String(config.data));
        return {
          data: {
            id: 'trip-new-1',
            ...(capturedBody as object),
            status: 'future',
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

    renderCreatePage();

    await user.type(screen.getByLabelText(/Nome da viagem/i), 'Férias em Portugal');
    await user.selectOptions(screen.getByLabelText(/País principal/i), 'PT');
    await user.type(screen.getByLabelText(/Data de início/i), '2027-03-10');
    await user.type(screen.getByLabelText(/Data de término/i), '2027-03-20');

    const destInput = screen.getByLabelText(/Destinos \(opcional\)/i);
    await user.type(destInput, 'Lisboa, Porto');
    await user.click(screen.getByRole('button', { name: 'Adicionar' }));
    expect(screen.getByText('Lisboa')).toBeInTheDocument();
    expect(screen.getByText('Porto')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Criar viagem' }));

    await waitFor(() => {
      expect(screen.getByText('Roteiro da Viagem')).toBeInTheDocument();
    });
    expect(screen.queryByText('Descartar alterações não salvas?')).not.toBeInTheDocument();
    expect(capturedBody).toEqual({
      name: 'Férias em Portugal',
      description: null,
      country: { code: 'PT', name: 'Portugal' },
      destinations: ['Lisboa', 'Porto'],
      startDate: '2027-03-10',
      endDate: '2027-03-20',
      profile: EMPTY_TRIP_PROFILE,
    });
  });

  it('keeps trip profile section collapsed by default and persists optional profile fields when expanded', async () => {
    const user = userEvent.setup();
    let capturedBody: unknown = null;

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.method === 'post' && config.url === '/trips') {
        capturedBody = JSON.parse(String(config.data));
        return {
          data: {
            id: 'trip-new-profile',
            ...(capturedBody as object),
            status: 'future',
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

    renderCreatePage();

    const toggle = screen.getByRole('button', { name: /Perfil da viagem/i });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByLabelText(/Quantidade de viajantes/i)).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/Nome da viagem/i), 'Viagem com Perfil');
    await user.selectOptions(screen.getByLabelText(/País principal/i), 'PT');
    await user.type(screen.getByLabelText(/Data de início/i), '2027-03-10');
    await user.type(screen.getByLabelText(/Data de término/i), '2027-03-20');

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');

    await user.type(screen.getByLabelText(/Quantidade de viajantes/i), '2');
    await user.click(screen.getByRole('button', { name: 'Casal' }));
    await user.click(screen.getByRole('button', { name: /^Conforto/i }));
    await user.click(screen.getByRole('button', { name: /^Equilibrado/i }));
    await user.click(screen.getByRole('button', { name: 'Gastronomia' }));
    await user.type(
      screen.getByLabelText(/Restrições ou acessibilidade/i),
      'Evitar muitas escadas',
    );

    await user.click(screen.getByRole('button', { name: 'Criar viagem' }));

    await waitFor(() => {
      expect(screen.getByText('Roteiro da Viagem')).toBeInTheDocument();
    });
    expect(capturedBody).toEqual({
      name: 'Viagem com Perfil',
      description: null,
      country: { code: 'PT', name: 'Portugal' },
      destinations: [],
      startDate: '2027-03-10',
      endDate: '2027-03-20',
      profile: {
        travelerCount: 2,
        groupComposition: 'couple',
        budgetTier: 'comfort',
        pace: 'balanced',
        tripInterests: ['gastronomy'],
        groupConstraints: 'Evitar muitas escadas',
      },
    });
  });

  it('validates invalid travelerCount, keeps section open on errors, and guards dirty profile changes', async () => {
    const user = userEvent.setup();
    renderCreatePage();

    const toggle = screen.getByRole('button', { name: /Perfil da viagem/i });
    await user.click(toggle);
    await user.type(screen.getByLabelText(/Quantidade de viajantes/i), '0');
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    await user.click(screen.getByRole('button', { name: 'Criar viagem' }));

    await waitFor(() => {
      expect(toggle).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getByText('Informe um número inteiro entre 1 e 99.')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => {
      expect(screen.getByText('Descartar alterações não salvas?')).toBeInTheDocument();
    });
  });

  it('shows pt-BR API error alert and keeps unsaved-change protection when creation fails', async () => {
    const user = userEvent.setup();

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      throw new AxiosError(
        'Bad Request',
        'ERR_BAD_REQUEST',
        config,
        {},
        {
          status: 400,
          statusText: 'Bad Request',
          headers: new AxiosHeaders(),
          config,
          data: {
            error: 'Bad Request',
            code: 'VALIDATION_ERROR',
            message: 'internal backend detail',
          },
        },
      );
    };

    renderCreatePage();

    await user.type(screen.getByLabelText(/Nome da viagem/i), 'Viagem Teste');
    await user.selectOptions(screen.getByLabelText(/País principal/i), 'BR');
    await user.type(screen.getByLabelText(/Data de início/i), '2027-03-10');
    await user.type(screen.getByLabelText(/Data de término/i), '2027-03-12');

    await user.click(screen.getByRole('button', { name: 'Criar viagem' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Revise os campos da viagem');
    });
    expect(screen.getByRole('alert')).not.toHaveTextContent('internal backend detail');

    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => {
      expect(screen.getByText('Descartar alterações não salvas?')).toBeInTheDocument();
    });
  });
});
