// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '@/shared/api/http-client';
import { ROUTES } from '@/shared/routes/routes';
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

async function selectCountry(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.type(screen.getByRole('combobox', { name: 'País principal' }), name);
  await user.click(screen.getByRole('option', { name }));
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

    const details = screen.getByRole('button', { name: 'Sobre a viagem' });
    const profile = screen.getByRole('button', { name: 'Perfil da viagem' });
    expect(details).toHaveAttribute('aria-expanded', 'false');
    expect(profile).toHaveAttribute('aria-expanded', 'false');
    expect(details).toHaveAccessibleDescription('Destinos e descrição.');
    expect(profile).toHaveAccessibleDescription(
      'Composição do grupo, orçamento, ritmo, interesses e restrições.',
    );
    expect(screen.getByLabelText(/Descrição/i)).not.toBeVisible();
    const submit = screen.getByRole('button', { name: 'Criar viagem' });
    await user.click(submit);
    expect(await screen.findByRole('region', { name: 'Revise os campos abaixo' })).toHaveFocus();
    const start = screen.getByLabelText(/Data de início/i);
    const end = screen.getByLabelText(/Data de término/i);
    await user.click(screen.getByRole('link', { name: 'Informe a data de início.' }));
    expect(start).toHaveFocus();

    await user.type(screen.getByLabelText(/Nome da viagem/i), 'Viagem Teste');
    await selectCountry(user, 'Portugal');
    fireEvent.change(start, { target: { value: '2027-03-10' } });
    expect(end).toHaveValue('2027-03-10');
    fireEvent.change(end, { target: { value: '2027-03-15' } });
    fireEvent.change(start, { target: { value: '2027-03-20' } });
    expect(end).toHaveAttribute('min', '2027-03-20');
    expect(end).toHaveValue('2027-03-15');
    await waitFor(() => expect(end).toHaveAccessibleDescription(/igual ou posterior/i));
    await user.click(details);
    await user.type(screen.getByLabelText(/Descrição/i), 'curta');
    await user.click(details);
    await user.click(submit);
    const descriptionError = await screen.findByRole('link', {
      name: /A descrição deve ter pelo menos/i,
    });
    expect(details).toHaveAttribute('aria-expanded', 'true');
    expect(profile).toHaveAttribute('aria-expanded', 'false');
    await user.click(details);
    await user.click(descriptionError);
    expect(screen.getByLabelText(/Descrição/i)).toHaveFocus();
  });

  it('requires a listed country and supports accent-insensitive keyboard selection', async () => {
    const user = userEvent.setup();
    let payload: unknown;
    const adapter = vi.fn(async (config: InternalAxiosRequestConfig) => {
      payload = JSON.parse(String(config.data));
      return {
        data: { id: 'trip-with-country' },
        status: 201,
        statusText: 'Created',
        headers: new AxiosHeaders(),
        config,
      };
    });
    apiClient.defaults.adapter = adapter;
    renderCreatePage();

    await user.type(screen.getByLabelText(/Nome da viagem/i), 'Férias em São Tomé');
    fireEvent.change(screen.getByLabelText(/Data de início/i), { target: { value: '2027-03-10' } });
    const country = screen.getByRole('combobox', { name: 'País principal' });
    const submit = screen.getByRole('button', { name: 'Criar viagem' });
    await user.type(country, 'Lugar inventado');
    expect(screen.getByRole('status')).toHaveTextContent('Nenhum país encontrado.');
    await user.tab();
    expect(await screen.findByText('Selecione o país principal da viagem.')).toBeInTheDocument();
    await user.clear(country);
    await selectCountry(user, 'Brasil');
    expect(country).not.toHaveAttribute('aria-invalid');

    await user.clear(country);
    await user.type(country, 'Lugar inventado');
    await user.click(submit);
    await waitFor(() => expect(country).toHaveFocus());
    expect(country).toHaveAccessibleDescription('Selecione o país principal da viagem.');
    expect(country).toHaveValue('Lugar inventado');
    expect(adapter).not.toHaveBeenCalled();

    await user.clear(country);
    await user.type(country, 'sao tome');
    const suggestion = screen.getByRole('option', { name: 'São Tomé e Príncipe' });
    await user.keyboard('{Escape}');
    expect(country).toHaveAttribute('aria-expanded', 'false');
    await user.keyboard('{ArrowDown}');
    expect(country).toHaveAttribute('aria-activedescendant', suggestion.id);
    await user.keyboard('{Enter}');
    expect(country).toHaveValue('São Tomé e Príncipe');
    expect(country).toHaveAttribute('aria-expanded', 'false');
    expect(country).not.toHaveAttribute('aria-invalid');
    expect(adapter).not.toHaveBeenCalled();

    await user.click(submit);
    expect(await screen.findByText('Roteiro da Viagem')).toBeInTheDocument();
    expect(payload).toMatchObject({ country: { code: 'ST', name: 'São Tomé e Príncipe' } });
  });

  it('blocks navigation when form is dirty and lets the user stay or discard changes', async () => {
    const user = userEvent.setup();
    renderCreatePage();

    await user.type(screen.getByLabelText(/Nome da viagem/i), 'Rascunho');
    await user.click(screen.getByRole('link', { name: 'Voltar às minhas viagens' }));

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
    await selectCountry(user, 'Portugal');
    fireEvent.change(screen.getByLabelText(/Data de início/i), { target: { value: '2027-03-10' } });
    fireEvent.change(screen.getByLabelText(/Data de término/i), {
      target: { value: '2027-03-20' },
    });

    await user.click(screen.getByRole('button', { name: 'Sobre a viagem' }));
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
      profile: {
        travelerCount: null,
        groupComposition: null,
        budgetTier: null,
        pace: null,
        tripInterests: [],
        groupConstraints: null,
      },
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

    const details = screen.getByRole('button', { name: 'Sobre a viagem' });
    const toggle = screen.getByRole('button', { name: 'Perfil da viagem' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByLabelText(/Viajantes sem nome/i)).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/Nome da viagem/i), 'Viagem com Perfil');
    await selectCountry(user, 'Portugal');
    fireEvent.change(screen.getByLabelText(/Data de início/i), { target: { value: '2027-03-10' } });
    fireEvent.change(screen.getByLabelText(/Data de término/i), {
      target: { value: '2027-03-20' },
    });

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(details).toHaveAttribute('aria-expanded', 'false');
    await user.click(details);
    expect(details).toHaveAttribute('aria-expanded', 'true');
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await user.click(details);

    await user.click(screen.getByRole('button', { name: 'Viajantes' }));
    await user.type(screen.getByLabelText(/Viajantes sem nome/i), '2');
    await user.click(screen.getByRole('button', { name: 'Adicionar pessoa' }));
    await user.click(screen.getByRole('button', { name: 'Cadastrar pessoa' }));
    expect(
      screen.getByRole('checkbox', { name: 'Salvar para próximas viagens' }),
    ).not.toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Mobilidade' }));
    await user.click(screen.getByRole('button', { name: 'Adicionar à lista' }));
    expect(await screen.findByText('Informe um nome ou apelido.')).toBeInTheDocument();
    const nameInput = screen.getByLabelText(/Nome ou apelido/i);
    await waitFor(() => expect(nameInput).toHaveFocus());
    await user.type(nameInput, 'Vó');
    await user.click(screen.getByRole('radio', { name: '60 anos ou mais' }));
    await user.click(screen.getByRole('button', { name: 'Mobilidade' }));
    await user.click(screen.getByRole('radio', { name: /Caminhadas curtas/ }));
    await user.click(screen.getByRole('button', { name: 'Interesses e ritmo' }));
    await user.click(screen.getByRole('radio', { name: /Tranquilo/ }));
    await user.click(screen.getByRole('button', { name: 'Limpar ritmo' }));
    expect(screen.getByRole('radio', { name: /Tranquilo/ })).not.toBeChecked();
    await user.click(screen.getByRole('radio', { name: /Equilibrado/ }));
    await user.click(screen.getByRole('button', { name: 'Natureza' }));
    await user.type(screen.getByLabelText('Outros interesses (opcional)'), 'Fotografia');
    await user.click(screen.getByRole('button', { name: 'Adicionar à lista' }));
    expect(await screen.findByText('Vó')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Editar Vó' }));
    await user.click(screen.getByRole('checkbox', { name: 'Salvar para próximas viagens' }));
    await user.click(screen.getByRole('button', { name: 'Salvar viajante' }));
    expect(screen.getByText('3 viajantes · 1 com nome · 2 sem nome')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Identificar quem já está no grupo' }));
    await user.click(screen.getByRole('button', { name: 'Cadastrar pessoa' }));
    await user.type(screen.getByLabelText(/Nome ou apelido/i), 'Maria');
    await user.click(screen.getByRole('button', { name: 'Salvar nome' }));
    expect(await screen.findByText('3 viajantes · 2 com nome · 1 sem nome')).toBeInTheDocument();
    expect(capturedBody).toBeFalsy();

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
      travelers: [
        {
          name: 'Vó',
          ageGroup: 'older_adult',
          notes: null,
          saveForFuture: true,
          preferredPace: 'balanced',
          mobilityAccessibility: 'limited_walking',
          travelInterests: ['nature', 'Fotografia'],
        },
        { name: 'Maria', ageGroup: null, notes: null, saveForFuture: false, travelInterests: [] },
      ],
      profile: {
        travelerCount: 1,
        groupComposition: 'couple',
        budgetTier: 'comfort',
        pace: 'balanced',
        tripInterests: ['gastronomy'],
        groupConstraints: 'Evitar muitas escadas',
      },
    });
  });

  it('reviews an earlier roster before staging only the selected people', async () => {
    const user = userEvent.setup();
    const source = {
      id: 'old',
      name: 'Natal em família',
      startDate: '2024-12-21',
      endDate: '2024-12-26',
    };
    const candidate = (name: string, id: string) => ({
      personKey: id,
      reference: { sourceTripId: source.id, travelerId: id },
      details: { name, ageGroup: null, notes: null },
    });
    const response = (data: unknown, config: InternalAxiosRequestConfig) => ({
      data,
      status: 200,
      statusText: 'OK',
      headers: new AxiosHeaders(),
      config,
    });
    const writes = vi.fn();
    apiClient.defaults.adapter = async (config) => {
      if (config.url === '/profile/saved-travelers')
        return response({ items: [], total: 0, page: 0, size: 20 }, config);
      if (config.url === '/trips/traveler-sources')
        return response({ items: [source], total: 1, size: 20, page: 0 }, config);
      if (config.url === '/trips/old/travelers/reuse-preview')
        return response([candidate('Rui', 'rui'), candidate('Bia', 'bia')], config);
      writes(config);
      return response({ id: 'new' }, config);
    };

    renderCreatePage();
    await user.click(screen.getByRole('button', { name: 'Viajantes' }));
    await user.click(screen.getByRole('button', { name: 'Adicionar pessoa' }));
    await user.click(screen.getByRole('button', { name: 'Usar viajantes de outra viagem' }));
    await user.click(await screen.findByRole('button', { name: /Natal em família/ }));
    await user.click(await screen.findByRole('checkbox', { name: 'Rui' }));
    await user.click(screen.getByRole('button', { name: 'Adicionar 1 pessoa' }));

    expect(await screen.findByText('Bia')).toBeInTheDocument();
    expect(screen.queryByText('Rui')).not.toBeInTheDocument();
    expect(writes).not.toHaveBeenCalled();
  });

  it('validates invalid travelerCount, keeps section open on errors, and guards dirty profile changes', async () => {
    const user = userEvent.setup();
    renderCreatePage();

    const details = screen.getByRole('button', { name: 'Sobre a viagem' });
    const toggle = screen.getByRole('button', { name: 'Viajantes' });
    await user.click(toggle);
    await user.type(screen.getByLabelText(/Viajantes sem nome/i), '0');
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    await user.click(screen.getByRole('button', { name: 'Criar viagem' }));

    await waitFor(() => {
      expect(toggle).toHaveAttribute('aria-expanded', 'true');
      expect(details).toHaveAttribute('aria-expanded', 'false');
      expect(screen.getByLabelText(/Viajantes sem nome/i)).toHaveAccessibleDescription(
        /Informe um número inteiro entre 1 e 99/,
      );
    });

    await user.click(toggle);
    await user.click(screen.getByRole('link', { name: /Informe um número inteiro entre 1 e 99/ }));
    expect(screen.getByLabelText(/Viajantes sem nome/i)).toHaveFocus();
    expect(details).toHaveAttribute('aria-expanded', 'false');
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
    await selectCountry(user, 'Brasil');
    fireEvent.change(screen.getByLabelText(/Data de início/i), { target: { value: '2027-03-10' } });
    fireEvent.change(screen.getByLabelText(/Data de término/i), {
      target: { value: '2027-03-12' },
    });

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

  describe('when a reused traveler changed before the trip was created', () => {
    const LEO = { id: 'leo', details: { name: 'Léo', ageGroup: 'teen', notes: null } };

    /**
     * Serves the saved list from `savedList` (a status number fails the read), answers creation
     * with TRAVELER_REVIEW_STALE once, and records each creation payload.
     */
    function serveStaleReview(savedList: () => unknown) {
      const creations: unknown[] = [];
      let stale = true;
      apiClient.defaults.adapter = async (config) => {
        const reply = (data: unknown) => ({
          data,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        });
        const fail = (status: number, code: string) =>
          new AxiosError(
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
        if (config.url === '/profile/saved-travelers') {
          const list = savedList();
          if (typeof list === 'number') throw fail(list, 'INTERNAL_ERROR');
          return reply(list);
        }
        if (config.url === '/profile/saved-travelers/leo') throw fail(404, 'NOT_FOUND');
        if (config.url === '/trips') {
          creations.push(JSON.parse(config.data as string));
          if (stale) {
            stale = false;
            throw fail(409, 'TRAVELER_REVIEW_STALE');
          }
          return reply({ id: 'new' });
        }
        throw new Error(`Unexpected request ${config.url}`);
      };
      return creations;
    }

    function page(items: unknown[]) {
      return { items, total: items.length, page: 0, size: 20, self: null };
    }

    async function createWithLeo(user: ReturnType<typeof userEvent.setup>) {
      renderCreatePage();
      await user.type(screen.getByLabelText(/Nome da viagem/i), 'Recife');
      await selectCountry(user, 'Brasil');
      fireEvent.change(screen.getByLabelText(/Data de início/i), {
        target: { value: '2027-03-10' },
      });
      fireEvent.change(screen.getByLabelText(/Data de término/i), {
        target: { value: '2027-03-12' },
      });
      await user.click(screen.getByRole('button', { name: 'Viajantes' }));
      await user.click(screen.getByRole('button', { name: 'Adicionar pessoa' }));
      await user.click(await screen.findByRole('button', { name: 'Adicionar Léo' }));
      await user.click(screen.getByRole('button', { name: 'Criar viagem' }));
    }

    it('refreshes the staged details and sends them on the next attempt', async () => {
      const user = userEvent.setup();
      const updated = { ...LEO, details: { ...LEO.details, notes: 'Vegetariano' } };
      let reads = 0;
      const creations = serveStaleReview(() => page([reads++ === 0 ? LEO : updated]));

      await createWithLeo(user);

      expect(await screen.findByText(/As preferências mudaram/)).toHaveTextContent(
        'As preferências mudaram. Confira a lista atualizada antes de criar a viagem.',
      );
      expect(creations[0]).toMatchObject({
        travelers: [{ reuse: { reference: { travelerId: 'leo' }, details: LEO.details } }],
      });
      await user.click(screen.getByRole('button', { name: 'Criar viagem' }));
      expect(await screen.findByText('Roteiro da Viagem')).toBeInTheDocument();
      expect(creations[1]).toMatchObject({
        travelers: [{ reuse: { reference: { travelerId: 'leo' }, details: updated.details } }],
      });
    });

    it('marks a person who is gone and blocks creation until they are removed', async () => {
      const user = userEvent.setup();
      let reads = 0;
      const creations = serveStaleReview(() => page(reads++ === 0 ? [LEO] : []));

      await createWithLeo(user);

      expect(
        await screen.findByText(
          'Remova da lista as pessoas que ficaram indisponíveis antes de continuar.',
        ),
      ).toBeInTheDocument();
      expect(screen.getByText('Pessoa indisponível para reaproveitar')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Criar viagem' }));
      expect(creations).toHaveLength(1);
      // A late request from that blocked click would also show up as creations[1] below, with
      // travelers, instead of the creation sent after removing Léo.

      await user.click(screen.getByRole('button', { name: 'Remover Léo' }));
      expect(
        screen.queryByText(
          'Remova da lista as pessoas que ficaram indisponíveis antes de continuar.',
        ),
      ).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Criar viagem' }));
      expect(await screen.findByText('Roteiro da Viagem')).toBeInTheDocument();
      expect(creations[1]).not.toHaveProperty('travelers');
    });

    it('asks to try again when the refresh itself fails', async () => {
      const user = userEvent.setup();
      let reads = 0;
      serveStaleReview(() => (reads++ === 0 ? page([LEO]) : 500));

      await createWithLeo(user);

      expect(
        await screen.findByText(
          'Não foi possível atualizar as preferências. Tente criar a viagem novamente.',
        ),
      ).toBeInTheDocument();
      expect(screen.getByText('Léo')).toBeInTheDocument();
    });
  });
});
