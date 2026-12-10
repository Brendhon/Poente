// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '@/shared/api/http-client';
import * as runtimeConfig from '@/shared/environment/runtime-config';
import { applyLocale, DEFAULT_LOCALE } from '@/shared/i18n';
import { ROUTES } from '@/shared/routes/routes';
import type { TripDto } from '../api/trips-api';
import { EMPTY_TRIP_PROFILE } from '../model/trip-profile-options';
import { TripCalendarPage } from './TripCalendarPage';

const originalAdapter = apiClient.defaults.adapter;
const OriginalRequest = globalThis.Request;

const PERU_TRIP: TripDto = {
  id: 'trip-pe',
  name: 'Expedição Peru',
  description: null,
  country: { code: 'PE', name: 'Peru' },
  destinations: ['Cusco', 'Lima'],
  startDate: '2026-07-10',
  endDate: '2026-07-20',
  status: 'future',
  profile: EMPTY_TRIP_PROFILE,
  defaultCurrency: 'BRL',
  currencyFractionDigits: 2,
  createdAt: '2026-05-01T00:00:00Z',
  updatedAt: '2026-05-01T00:00:00Z',
};

const BRAZIL_TRIP: TripDto = {
  ...PERU_TRIP,
  id: 'trip-br',
  name: 'Viagem ao Amazonas',
  country: { code: 'BR', name: 'Brasil' },
  destinations: ['Manaus'],
};

function renderCalendarPage(tripId: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const router = createMemoryRouter(
    [
      { path: ROUTES.tripCalendarPattern, element: <TripCalendarPage /> },
      { path: ROUTES.tripDetailsPattern, element: <div>Voltou ao roteiro</div> },
    ],
    { initialEntries: [ROUTES.tripCalendar(tripId)] },
  );

  return render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.spyOn(runtimeConfig, 'getRuntimeConfig').mockReturnValue({
    appUrl: 'https://poente.example.com',
    apiBaseUrl: 'https://api.poente.example.com',
    googleClientId: 'test-client',
  });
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
  applyLocale(DEFAULT_LOCALE);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  apiClient.defaults.adapter = originalAdapter;
  Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
  Object.defineProperty(navigator, 'canShare', { value: undefined, configurable: true });
});

describe('TripCalendarPage', () => {
  it('auto-suggests the time zone for a single-zone country, enables submit, and allows navigating back without prompt', async () => {
    const user = userEvent.setup();
    let submittedZone: string | undefined;

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.method === 'get' && config.url === `/trips/${PERU_TRIP.id}`) {
        return {
          data: PERU_TRIP,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.method === 'get' && config.url === `/trips/${PERU_TRIP.id}/calendar`) {
        return {
          data: { active: false },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.method === 'put' && config.url === `/trips/${PERU_TRIP.id}/calendar`) {
        const body = JSON.parse(String(config.data)) as { timeZone: string };
        submittedZone = body.timeZone;
        return {
          data: {
            active: true,
            timeZone: body.timeZone,
            feedPath: '/calendar/abc.ics',
            generation: 'gen-1',
          },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    };

    renderCalendarPage(PERU_TRIP.id);

    const combobox = await screen.findByRole('combobox', { name: /Fuso horário do destino/i });
    await waitFor(() => {
      expect((combobox as HTMLInputElement).value).toContain('Lima');
    });

    expect(screen.getByText('Sugerido automaticamente para Peru.')).toBeInTheDocument();
    expect(
      screen.getByText(/uma atividade às 09:00 no roteiro será marcada às 09:00/i),
    ).toBeInTheDocument();

    const submit = screen.getByRole('button', { name: 'Gerar link da agenda' });
    expect(submit).toBeEnabled();

    // Navigating back without editing must not trigger the unsaved changes dialog.
    await user.click(screen.getByRole('link', { name: /Voltar ao roteiro/i }));
    expect(await screen.findByText('Voltou ao roteiro')).toBeInTheDocument();
    expect(submittedZone).toBeUndefined();
  });

  it('submits the suggested zone and supports searching/selecting in a multi-zone country', async () => {
    const user = userEvent.setup();
    let submittedZone: string | undefined;

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.method === 'get' && config.url === `/trips/${BRAZIL_TRIP.id}`) {
        return {
          data: BRAZIL_TRIP,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.method === 'get' && config.url === `/trips/${BRAZIL_TRIP.id}/calendar`) {
        return {
          data: { active: false },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.method === 'put' && config.url === `/trips/${BRAZIL_TRIP.id}/calendar`) {
        const body = JSON.parse(String(config.data)) as { timeZone: string };
        submittedZone = body.timeZone;
        return {
          data: {
            active: true,
            timeZone: body.timeZone,
            feedPath: '/calendar/br.ics',
            generation: 'gen-1',
          },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    };

    renderCalendarPage(BRAZIL_TRIP.id);

    const combobox = await screen.findByRole('combobox', { name: /Fuso horário do destino/i });
    expect(combobox).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Gerar link da agenda' })).toBeDisabled();

    await user.click(combobox);
    const listbox = await screen.findByRole('listbox', { name: 'Fusos horários' });
    expect(within(listbox).getByText('Fusos de Brasil')).toBeInTheDocument();

    await user.type(combobox, 'manaus');
    const manausOption = within(screen.getByRole('listbox')).getByRole('option', {
      name: /Manaus/i,
    });
    await user.click(manausOption);

    await user.click(screen.getByRole('button', { name: 'Gerar link da agenda' }));

    await waitFor(() => {
      expect(submittedZone).toBe('America/Manaus');
      expect(screen.getByText('Link da agenda criado.')).toBeInTheDocument();
    });
  });

  it('fills the device time zone when clicking Usar fuso deste dispositivo', async () => {
    const user = userEvent.setup();

    const RealDateTimeFormat = Intl.DateTimeFormat;
    vi.spyOn(Intl, 'DateTimeFormat').mockImplementation((locales, options) => {
      if (!locales && !options) {
        return {
          resolvedOptions: () => ({ timeZone: 'America/Sao_Paulo' }),
        } as unknown as Intl.DateTimeFormat;
      }
      return new RealDateTimeFormat(locales, options);
    });

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.method === 'get' && config.url === `/trips/${PERU_TRIP.id}`) {
        return {
          data: PERU_TRIP,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.method === 'get' && config.url === `/trips/${PERU_TRIP.id}/calendar`) {
        return {
          data: { active: false },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    };

    renderCalendarPage(PERU_TRIP.id);

    const shortcut = await screen.findByRole('button', { name: 'Usar fuso deste dispositivo' });
    await user.click(shortcut);

    const combobox = screen.getByRole('combobox', { name: /Fuso horário do destino/i });
    expect((combobox as HTMLInputElement).value).toContain('Sao Paulo');
    expect(screen.getByText(/mesmo fuso do seu dispositivo/i)).toBeInTheDocument();
  });

  it('offers one-tap webcal subscription and native sharing when calendar feed is active', async () => {
    const user = userEvent.setup();
    const shareMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', { value: shareMock, configurable: true });
    Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true });

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.method === 'get' && config.url === `/trips/${PERU_TRIP.id}`) {
        return {
          data: PERU_TRIP,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.method === 'get' && config.url === `/trips/${PERU_TRIP.id}/calendar`) {
        return {
          data: {
            active: true,
            timeZone: 'America/Lima',
            feedPath: '/calendar/abc.ics',
            generation: 'gen-1',
          },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    };

    renderCalendarPage(PERU_TRIP.id);

    const webcalLink = await screen.findByRole('link', { name: 'Assinar no app de agenda' });
    expect(webcalLink).toHaveAttribute('href', 'webcal://api.poente.example.com/calendar/abc.ics');
    expect(document.title).toBe('Agenda · Expedição Peru · Poente');
    expect(screen.getByRole('textbox', { name: 'Endereço da agenda' })).toHaveAccessibleDescription(
      'Qualquer pessoa com este link pode ver títulos, horários, locais e notas das atividades.',
    );

    await user.click(screen.getByRole('button', { name: 'Compartilhar link' }));
    expect(shareMock).toHaveBeenCalledWith({
      title: 'Agenda · Expedição Peru · Poente',
      text: 'Assine a agenda da viagem "Expedição Peru" no Poente:',
      url: 'https://api.poente.example.com/calendar/abc.ics',
    });

    shareMock.mockRejectedValueOnce(new DOMException('Cancelled', 'AbortError'));
    await user.click(screen.getByRole('button', { name: 'Compartilhar link' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    shareMock.mockRejectedValueOnce(new Error('share unavailable'));
    await user.click(screen.getByRole('button', { name: 'Compartilhar link' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'O menu de compartilhamento não abriu. Use Copiar link.',
    );

    act(() => applyLocale('en'));
    expect(screen.getByRole('alert')).toHaveTextContent(
      "The share menu couldn't open. Use Copy link.",
    );
    expect(screen.getByRole('link', { name: 'Subscribe in your calendar app' })).toHaveAttribute(
      'href',
      'webcal://api.poente.example.com/calendar/abc.ics',
    );
    expect(screen.getByText('From URL')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Share link' }));
    expect(shareMock).toHaveBeenLastCalledWith({
      title: 'Calendar · Expedição Peru · Poente',
      text: 'Subscribe to the calendar for "Expedição Peru" on Poente:',
      url: 'https://api.poente.example.com/calendar/abc.ics',
    });
  });
});
