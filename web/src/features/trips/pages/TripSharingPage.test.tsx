// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '@/shared/api/http-client';
import { ROUTES } from '@/shared/routes/routes';
import type { SharedItinerary } from '../api/trip-sharing-api';
import { TripSharingPage } from './TripSharingPage';

const originalAdapter = apiClient.defaults.adapter;
const TOKEN = 'a'.repeat(43);

const PREVIEW: SharedItinerary = {
  title: 'Lisboa em Família',
  country: 'Portugal',
  destinations: ['Lisboa'],
  startDate: '2027-05-10',
  endDate: '2027-05-14',
  days: [
    {
      date: '2027-05-10',
      spans: [],
      timed: [],
      untimed: [{ title: 'Passeio pela Baixa', startDate: '2027-05-10', endDate: '2027-05-10' }],
    },
  ],
};

function renderSharingPage(tripId = 'trip-1') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const router = createMemoryRouter(
    [
      { path: ROUTES.tripSharingPattern, element: <TripSharingPage /> },
      { path: ROUTES.tripDetailsPattern, element: <div>Voltou</div> },
    ],
    { initialEntries: [ROUTES.tripSharing(tripId)] },
  );
  return render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  apiClient.defaults.adapter = originalAdapter;
  Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
  Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true });
});

describe('TripSharingPage', () => {
  it('shares trip title and date range via native share, copies link/message, and updates page title', async () => {
    const user = userEvent.setup();
    const shareMock = vi.fn().mockResolvedValue(undefined);
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', { value: shareMock, configurable: true });
    Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.method === 'get' && config.url === '/trips/trip-1/sharing') {
        return {
          data: { active: true, token: TOKEN, includeCosts: false },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.method === 'get' && config.url === '/trips/trip-1/sharing/preview') {
        return {
          data: PREVIEW,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    };

    renderSharingPage();

    await waitFor(() => {
      expect(document.title).toBe('Compartilhar · Lisboa em Família · Poente');
    });

    const expectedUrl = `${window.location.origin}/itinerary#${TOKEN}`;

    await user.click(screen.getByRole('button', { name: 'Compartilhar' }));
    expect(shareMock).toHaveBeenCalledWith({
      title: 'Lisboa em Família · Poente',
      text: 'Confira o roteiro "Lisboa em Família" (10 – 14 mai 2027) no Poente:',
      url: expectedUrl,
    });

    shareMock.mockRejectedValueOnce(new DOMException('Cancelled', 'AbortError'));
    await user.click(screen.getByRole('button', { name: 'Compartilhar' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    shareMock.mockRejectedValueOnce(new Error('share failed'));
    await user.click(screen.getByRole('button', { name: 'Compartilhar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'O menu de compartilhamento não abriu. Use Copiar link.',
    );

    await user.click(screen.getByRole('button', { name: 'Copiar link' }));
    expect(writeText).toHaveBeenCalledWith(expectedUrl);
    expect(screen.getByRole('status')).toHaveTextContent('Link copiado.');

    await user.click(screen.getByRole('button', { name: 'Copiar mensagem' }));
    expect(writeText).toHaveBeenCalledWith(
      `Confira o roteiro "Lisboa em Família" (10 – 14 mai 2027) no Poente:\n${expectedUrl}`,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Mensagem com link copiada.');
  });

  it('activates, falls back cleanly when clipboard fails, and revokes a sharing link', async () => {
    const user = userEvent.setup();
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
      configurable: true,
    });

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.method === 'get' && config.url === '/trips/trip-1/sharing') {
        return {
          data: { active: false, includeCosts: false },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.method === 'get' && config.url === '/trips/trip-1/sharing/preview') {
        return {
          data: PREVIEW,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.method === 'put' && config.url === '/trips/trip-1/sharing') {
        return {
          data: { active: true, token: TOKEN, includeCosts: false },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.method === 'delete' && config.url === '/trips/trip-1/sharing') {
        return {
          data: null,
          status: 204,
          statusText: 'No Content',
          headers: new AxiosHeaders(),
          config,
        };
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    };

    renderSharingPage();

    const activate = await screen.findByRole('button', { name: 'Ativar link' });
    await waitFor(() => expect(activate).toBeEnabled());
    await user.click(activate);

    expect(await screen.findByRole('status')).toHaveTextContent('Link ativado.');

    await user.click(screen.getByRole('button', { name: 'Copiar link' }));
    expect(screen.getByLabelText('Endereço do link')).toHaveValue(
      `${window.location.origin}/itinerary#${TOKEN}`,
    );

    await user.click(screen.getByRole('button', { name: 'Copiar mensagem' }));
    expect(screen.getByLabelText('Mensagem pronta para compartilhar')).toHaveValue(
      `Confira o roteiro "Lisboa em Família" (10 – 14 mai 2027) no Poente:\n${window.location.origin}/itinerary#${TOKEN}`,
    );

    await user.click(screen.getByRole('button', { name: 'Desativar link' }));
    const confirmButtons = await screen.findAllByRole('button', { name: 'Desativar link' });
    await user.click(confirmButtons[confirmButtons.length - 1]);

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Link desativado.');
    });
  });
});
