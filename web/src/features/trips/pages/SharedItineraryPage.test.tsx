// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as apiReadiness from '@/shared/api/api-readiness';
import { apiClient } from '@/shared/api/http-client';
import { ApiReadinessProvider } from '@/shared/providers';
import { applyLocale, DEFAULT_LOCALE } from '@/shared/i18n';
import { ROUTES } from '@/shared/routes/routes';
import type { SharedItinerary } from '../api/trip-sharing-api';
import { SharedItineraryPage } from './SharedItineraryPage';

const originalAdapter = apiClient.defaults.adapter;
const VALID_TOKEN = 'a'.repeat(43);

const ITINERARY: SharedItinerary = {
  title: 'Fim de semana em Curitiba',
  country: 'Brasil',
  destinations: ['Curitiba'],
  startDate: '2027-03-12',
  endDate: '2027-03-13',
  days: [
    {
      date: '2027-03-12',
      spans: [],
      timed: [],
      untimed: [{ title: 'Pausa para café', startDate: '2027-03-12', endDate: '2027-03-12' }],
    },
  ],
};

function renderPage(hash: string, withReadinessProvider = false, search = '') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const entry = hash
    ? `${ROUTES.sharedItinerary}${search}#${hash}`
    : `${ROUTES.sharedItinerary}${search}`;
  window.history.replaceState(null, '', entry);
  const router = createMemoryRouter(
    [
      { path: ROUTES.sharedItinerary, element: <SharedItineraryPage /> },
      { path: ROUTES.home, element: <div>Início Poente</div> },
    ],
    { initialEntries: [entry] },
  );
  const tree = (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
  return render(withReadinessProvider ? <ApiReadinessProvider>{tree}</ApiReadinessProvider> : tree);
}

afterEach(() => {
  cleanup();
  applyLocale(DEFAULT_LOCALE);
  vi.useRealTimers();
  vi.restoreAllMocks();
  apiClient.defaults.adapter = originalAdapter;
  window.history.replaceState(null, '', '/');
  Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
  Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true });
});

describe('SharedItineraryPage', () => {
  it('waits for API readiness during cold start before requesting the shared itinerary', async () => {
    let resolveHealth!: (ready: boolean) => void;
    vi.spyOn(apiReadiness, 'checkApiHealth').mockImplementation(
      () =>
        new Promise<boolean>((resolve) => {
          resolveHealth = resolve;
        }),
    );

    const itineraryCalls: string[] = [];
    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.url === '/shared-itinerary') {
        itineraryCalls.push(String(config.headers['X-Trip-Share-Token']));
        return {
          data: ITINERARY,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    };

    renderPage(VALID_TOKEN, true);

    expect(screen.getByRole('status', { name: 'Carregando roteiro' })).toBeInTheDocument();
    expect(itineraryCalls).toHaveLength(0);

    resolveHealth(true);

    expect(
      await screen.findByRole('heading', { name: 'Fim de semana em Curitiba' }),
    ).toBeInTheDocument();
    expect(itineraryCalls).toEqual([VALID_TOKEN]);
    expect(document.title).toBe('Fim de semana em Curitiba · Poente');
  });

  it('renders the shared itinerary in the visitor locale while retaining the itinerary and its link', async () => {
    const itinerary = {
      ...ITINERARY,
      budget: { currency: 'BRL', total: '1200.50', hasCosts: true },
      travelers: { count: 1, names: ['Luísa'] },
    };
    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => ({
      data: itinerary,
      status: 200,
      statusText: 'OK',
      headers: new AxiosHeaders(),
      config,
    });

    applyLocale('en');
    renderPage(VALID_TOKEN);
    expect(await screen.findByRole('heading', { name: itinerary.title })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Friday, March 12' })).toBeInTheDocument();
    expect(screen.getByText('1 traveler')).toBeInTheDocument();
    expect(screen.getByText('Luísa')).toBeInTheDocument();
    expect(screen.getByText('Pausa para café')).toBeInTheDocument();
    expect(screen.getByText(/R\$1,200\.50/)).toBeInTheDocument();
    expect(window.location.hash).toBe('#' + VALID_TOKEN);
  });

  it('strips tracking query params when sharing or copying, and handles share/clipboard fallbacks', async () => {
    const user = userEvent.setup();
    const shareMock = vi.fn().mockResolvedValue(undefined);
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', { value: shareMock, configurable: true });
    Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.url === '/shared-itinerary') {
        return {
          data: ITINERARY,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    };

    const canonicalUrl = `${window.location.origin}/itinerary#${VALID_TOKEN}`;
    renderPage(VALID_TOKEN, false, '?fbclid=tracking123');

    await screen.findByRole('heading', { name: 'Fim de semana em Curitiba' });
    expect(screen.getByText('Roteiro somente leitura · atualizado ao vivo')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Poente' })).toHaveAttribute('href', ROUTES.home);

    await user.click(screen.getByRole('button', { name: 'Compartilhar' }));
    expect(shareMock).toHaveBeenCalledWith({
      title: 'Fim de semana em Curitiba · Poente',
      text: 'Confira o roteiro "Fim de semana em Curitiba" (12 – 13 mar 2027) no Poente:',
      url: canonicalUrl,
    });

    // Non-AbortError from navigator.share falls back to copying the canonical link.
    shareMock.mockRejectedValueOnce(new Error('share blocked'));
    await user.click(screen.getByRole('button', { name: 'Compartilhar' }));
    expect(writeText).toHaveBeenCalledWith(canonicalUrl);
    expect(screen.getByRole('status')).toHaveTextContent('Link copiado.');

    cleanup();
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    renderPage(VALID_TOKEN, false, '?utm_source=whatsapp');

    await user.click(await screen.findByRole('button', { name: 'Copiar link' }));
    expect(writeText).toHaveBeenLastCalledWith(canonicalUrl);

    writeText.mockRejectedValueOnce(new Error('clipboard denied'));
    await user.click(screen.getByRole('button', { name: 'Copiar link' }));
    expect(screen.getByRole('status')).toHaveTextContent(
      'Copie o endereço pela barra do navegador.',
    );
  });

  it('shows Link indisponível for revoked 43-char tokens and retries generic API errors', async () => {
    const user = userEvent.setup();
    let attempt = 0;

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.url === '/shared-itinerary') {
        attempt += 1;
        if (attempt === 1) {
          throw new AxiosError('Not Found', 'ERR_BAD_REQUEST', config, undefined, {
            data: { code: 'SHARED_ITINERARY_NOT_FOUND' },
            status: 404,
            statusText: 'Not Found',
            headers: new AxiosHeaders(),
            config,
          });
        }
        if (attempt === 2) {
          throw new AxiosError('Server Error', 'ERR_BAD_RESPONSE', config, undefined, {
            data: { code: 'INTERNAL_ERROR' },
            status: 500,
            statusText: 'Internal Server Error',
            headers: new AxiosHeaders(),
            config,
          });
        }
        return {
          data: ITINERARY,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    };

    renderPage(VALID_TOKEN);
    expect(await screen.findByText('Link indisponível')).toBeInTheDocument();

    cleanup();
    renderPage(VALID_TOKEN);
    expect(await screen.findByText('Não foi possível carregar o roteiro')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(
      await screen.findByRole('heading', { name: 'Fim de semana em Curitiba' }),
    ).toBeInTheDocument();
  });

  it('shows retry feedback when API readiness becomes unavailable and recovers on retry', async () => {
    vi.useFakeTimers();
    let healthReady = false;
    const healthSpy = vi
      .spyOn(apiReadiness, 'checkApiHealth')
      .mockImplementation(async () => healthReady);

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.url === '/shared-itinerary') {
        return {
          data: ITINERARY,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    };

    renderPage(VALID_TOKEN, true);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(apiReadiness.API_WAKEUP_TIMEOUT_MS + 100);
    });

    expect(screen.getByText('Não foi possível carregar o roteiro')).toBeInTheDocument();

    vi.useRealTimers();
    healthReady = true;
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    expect(
      await screen.findByRole('heading', { name: 'Fim de semana em Curitiba' }),
    ).toBeInTheDocument();
    expect(healthSpy.mock.calls.length).toBeGreaterThan(1);
  });

  it('shows Link indisponível immediately when the URL hash token is missing or invalid', () => {
    renderPage('short-token');
    expect(screen.getByText('Link indisponível')).toBeInTheDocument();
    expect(document.title).toBe('Roteiro compartilhado · Poente');
  });
});
