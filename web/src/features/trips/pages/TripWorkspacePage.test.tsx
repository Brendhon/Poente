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
import { localStorageKeys } from '@/shared/storage/keys';
import { appLocalStorage } from '@/shared/storage/storage';
import type { ActivityDto, TripItineraryDto } from '../api/activities-api';
import type { TripDto } from '../api/trips-api';
import { EMPTY_TRIP_PROFILE } from '../model/trip-profile-options';
import { TripWorkspacePage } from './TripWorkspacePage';

const originalAdapter = apiClient.defaults.adapter;
const OriginalRequest = globalThis.Request;

const TRIP: TripDto = {
  defaultCurrency: 'BRL',
  currencyFractionDigits: 2,
  id: '550e8400-e29b-41d4-a716-446655440000',
  name: 'Roteiro em Madri',
  description: 'Três dias explorando museus e cafés.',
  country: { code: 'ES', name: 'Espanha' },
  destinations: ['Madri'],
  startDate: '2027-03-10',
  endDate: '2027-03-12',
  status: 'future',
  profile: EMPTY_TRIP_PROFILE,
  createdAt: '2026-11-26T00:00:00Z',
  updatedAt: '2026-11-26T00:00:00Z',
};

const HOTEL_BANNER: ActivityDto = {
  costAmount: null,
  id: 'act-hotel-1',
  tripId: TRIP.id,
  type: 'accommodation',
  subType: 'hotel',
  title: 'Hotel Gran Vía',
  place: {
    placeId: 'place-hotel-1',
    displayName: 'Hotel Gran Vía',
    formattedAddress: 'Gran Vía, 25, Madri, Espanha',
    latitude: 40.42,
    longitude: -3.7,
    primaryType: 'hotel',
    types: ['hotel'],
    rating: 4.7,
    userRatingCount: 1200,
    weekdayDescriptions: [],
    priceLevel: 'PRICE_LEVEL_MODERATE',
    priceRange: null,
    websiteUri: 'https://hotelgranvia.example.com',
    internationalPhoneNumber: '+34 910 000 000',
    googleMapsUri: 'https://maps.google.com/?cid=999',
  },
  startDate: '2027-03-10',
  endDate: '2027-03-12',
  startTime: '15:00',
  endTime: '11:00',
  notes: 'Check-in após 15h',
  status: 'idea',
  createdAt: '2026-11-26T00:00:00Z',
  updatedAt: '2026-11-26T00:00:00Z',
};

const UNTIMED_ITEM: ActivityDto = {
  costAmount: null,
  id: 'act-untimed-1',
  tripId: TRIP.id,
  type: 'leisure',
  subType: 'park',
  title: 'Caminhada pelo Parque do Retiro',
  place: null,
  startDate: '2027-03-10',
  endDate: '2027-03-10',
  startTime: null,
  endTime: null,
  notes: 'Levar garrafa de água',
  status: 'idea',
  createdAt: '2026-11-26T00:00:00Z',
  updatedAt: '2026-11-26T00:00:00Z',
};

const TIMED_MUSEUM: ActivityDto = {
  costAmount: null,
  id: 'act-timed-1',
  tripId: TRIP.id,
  type: 'leisure',
  subType: 'museum',
  title: 'Museu do Prado',
  place: {
    placeId: 'place-prado',
    displayName: 'Museu Nacional do Prado',
    formattedAddress: 'C. de Ruiz de Alarcón, 23, Madri',
    latitude: 40.4137,
    longitude: -3.6921,
    primaryType: 'museum',
    types: ['museum'],
    rating: 4.8,
    userRatingCount: 112400,
    weekdayDescriptions: ['quarta-feira: 10:00 – 20:00'],
    priceLevel: 'PRICE_LEVEL_MODERATE',
    priceRange: {
      startPrice: { currencyCode: 'EUR', amount: 15 },
      endPrice: { currencyCode: 'EUR', amount: 15 },
    },
    websiteUri: 'https://www.museodelprado.es',
    internationalPhoneNumber: '+34 913 30 28 00',
    googleMapsUri: 'https://maps.google.com/?cid=12345',
  },
  startDate: '2027-03-10',
  endDate: '2027-03-10',
  startTime: '10:00',
  endTime: '12:30',
  notes: 'Comprar ingresso online',
  status: 'idea',
  createdAt: '2026-11-26T00:00:00Z',
  updatedAt: '2026-11-26T00:00:00Z',
};

const TIMED_CAFE_CONFLICT: ActivityDto = {
  costAmount: null,
  id: 'act-timed-2',
  tripId: TRIP.id,
  type: 'food',
  subType: 'cafe',
  title: 'Café da Manhã Especial',
  place: null,
  startDate: '2027-03-10',
  endDate: '2027-03-10',
  startTime: '11:30',
  endTime: '12:15',
  notes: null,
  status: 'idea',
  createdAt: '2026-11-26T00:00:00Z',
  updatedAt: '2026-11-26T00:00:00Z',
};

const SAMPLE_ITINERARY: TripItineraryDto = {
  budget: { currency: 'BRL', total: '101.00', averagePerTraveler: '50.50' },
  tripId: TRIP.id,
  startDate: TRIP.startDate,
  endDate: TRIP.endDate,
  days: [
    {
      dayNumber: 1,
      date: '2027-03-10',
      dailyDurationMinutes: 195,
      hasTimeConflicts: true,
      banners: [HOTEL_BANNER],
      untimedItems: [UNTIMED_ITEM],
      timedItems: [
        {
          activity: { ...TIMED_MUSEUM, costAmount: '101.00' },
          durationMinutes: 150,
          hasTimeConflict: true,
          conflictingActivityIds: [TIMED_CAFE_CONFLICT.id],
        },
        {
          activity: TIMED_CAFE_CONFLICT,
          durationMinutes: 45,
          hasTimeConflict: true,
          conflictingActivityIds: [TIMED_MUSEUM.id],
        },
      ],
    },
    {
      dayNumber: 2,
      date: '2027-03-11',
      dailyDurationMinutes: 0,
      hasTimeConflicts: false,
      banners: [HOTEL_BANNER],
      untimedItems: [],
      timedItems: [],
    },
    {
      dayNumber: 3,
      date: '2027-03-12',
      dailyDurationMinutes: 0,
      hasTimeConflicts: false,
      banners: [HOTEL_BANNER],
      untimedItems: [],
      timedItems: [],
    },
  ],
};

function renderWorkspace(initialEntry = ROUTES.tripDetails(TRIP.id)) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, retryDelay: 0 } },
  });

  const router = createMemoryRouter(
    [
      { path: ROUTES.home, element: <div>Dashboard Viagens</div> },
      { path: ROUTES.tripDetailsPattern, element: <TripWorkspacePage /> },
      { path: ROUTES.tripEditPattern, element: <div>Configurações Rota</div> },
      { path: ROUTES.activityNewPattern, element: <div>Nova Atividade Rota</div> },
      { path: ROUTES.activityEditPattern, element: <div>Editar Atividade Rota</div> },
    ],
    { initialEntries: [initialEntry] },
  );

  return render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  appLocalStorage.removeItem(localStorageKeys.itineraryView);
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
  appLocalStorage.removeItem(localStorageKeys.itineraryView);
  vi.unstubAllGlobals();
  apiClient.defaults.adapter = originalAdapter;
});

describe('TripWorkspacePage', () => {
  it('renders loading skeleton, recovers from itinerary error on retry, and opens a day from the overview with focus on its heading', async () => {
    const user = userEvent.setup();
    let failItinerary = true;

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.url === `/trips/${TRIP.id}`) {
        return {
          data: TRIP,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.url === `/trips/${TRIP.id}/travelers`) {
        return {
          data: { items: [{ name: 'Ana' }], manualTravelerCount: 1 },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.url === `/trips/${TRIP.id}/itinerary`) {
        if (failItinerary) {
          throw new AxiosError('Network Error', 'ERR_NETWORK', config);
        }
        return {
          data: SAMPLE_ITINERARY,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    };

    renderWorkspace();

    expect(
      screen.getByRole('status', { name: 'Carregando roteiro da viagem' }),
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível carregar o roteiro');
    });

    expect(screen.getByRole('link', { name: 'Configurações da viagem' })).toBeInTheDocument();
    expect(
      screen.queryByRole('group', { name: 'Visualização do roteiro' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Orçamento/ })).not.toBeInTheDocument();

    failItinerary = false;
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    const travelersLink = await screen.findByRole('link', { name: '2 viajantes' });
    expect(travelersLink).toHaveAttribute('title', 'Ana');
    expect(screen.queryByText('Média estimada por pessoa')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Orçamento.*101,00/ }));
    const budget = await screen.findByRole('dialog', { name: 'Orçamento da viagem' });
    expect(
      within(budget).getByRole('button', { name: 'Adicionar custo geral' }),
    ).toBeInTheDocument();
    expect(within(budget).queryByLabelText(/Descrição/)).not.toBeInTheDocument();
    expect(budget).toHaveTextContent(/Total estimado\s*R\$\s*101,00/);
    expect(budget).toHaveTextContent(/Média estimada por pessoa\s*R\$\s*50,50/);
    await user.click(within(budget).getByRole('button', { name: 'Fechar' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Roteiro em Madri' })).toBeInTheDocument();
    });

    expect(screen.getByRole('navigation', { name: 'Dias do roteiro' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Dia 1' })).toBeInTheDocument();
    expect(screen.getByText('3h 15min planejadas')).toBeInTheDocument();
    expect(screen.getAllByText('Conflito de horário').length).toBeGreaterThan(0);
    expect(screen.getByText('Sobrepõe com: Café da Manhã Especial')).toBeInTheDocument();
    expect(screen.getByText('Check-in')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Visão geral' }));
    await user.click(screen.getByRole('button', { name: /^Dia 2 / }));
    expect(screen.getByRole('heading', { name: 'Dia 2' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Dia 2' })).toHaveFocus();
    expect(screen.getByText('Estadia')).toBeInTheDocument();
  });

  it('opens the activity detail sheet with Google Places metadata and confirms deletion', async () => {
    const user = userEvent.setup();
    let deleteCalled = false;

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.url === `/trips/${TRIP.id}`) {
        return {
          data: TRIP,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.url === `/trips/${TRIP.id}/itinerary`) {
        return {
          data: deleteCalled
            ? {
                ...SAMPLE_ITINERARY,
                days: SAMPLE_ITINERARY.days.map((day) => ({
                  ...day,
                  hasTimeConflicts: false,
                  timedItems: day.timedItems.filter((item) => item.activity.id !== TIMED_MUSEUM.id),
                })),
              }
            : SAMPLE_ITINERARY,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (
        config.method === 'get' &&
        config.url === `/trips/${TRIP.id}/activities/${TIMED_MUSEUM.id}`
      ) {
        return {
          data: TIMED_MUSEUM,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.url === `/places/${TIMED_MUSEUM.place!.placeId}/photos`) {
        return {
          data: {
            photos: [
              {
                uri: 'https://lh3.googleusercontent.com/p/prado',
                widthPx: 800,
                heightPx: 600,
                authors: [{ displayName: 'Ana', uri: 'https://maps.google.com/contrib/1' }],
              },
            ],
          },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (
        config.method === 'delete' &&
        config.url === `/trips/${TRIP.id}/activities/${TIMED_MUSEUM.id}`
      ) {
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

    renderWorkspace();

    await waitFor(() => {
      expect(screen.getByText('Museu do Prado')).toBeInTheDocument();
    });

    const museumHeading = screen.getByRole('heading', { name: 'Museu do Prado' });
    await user.click(museumHeading.closest('button')!);

    await waitFor(() => {
      const dialog = screen.getByRole('dialog');
      expect(dialog).toBeInTheDocument();
      expect(within(dialog).getByText('Museu Nacional do Prado')).toBeInTheDocument();
      expect(within(dialog).getByText('C. de Ruiz de Alarcón, 23, Madri')).toBeInTheDocument();
      expect(within(dialog).getByText('4.8 (112.400)')).toBeInTheDocument();
      expect(
        within(dialog).getByRole('img', { name: 'Foto 1 de 1 de Museu Nacional do Prado' }),
      ).toHaveAttribute('src', 'https://lh3.googleusercontent.com/p/prado');
      expect(within(dialog).getByRole('link', { name: /Ana/ })).toHaveAttribute(
        'href',
        'https://maps.google.com/contrib/1',
      );
      expect(within(dialog).getByRole('link', { name: /Abrir no Google Maps/i })).toHaveAttribute(
        'href',
        'https://maps.google.com/?cid=12345',
      );
      expect(within(dialog).getByRole('link', { name: /Editar atividade/i })).toHaveAttribute(
        'href',
        ROUTES.activityEdit(TRIP.id, TIMED_MUSEUM.id),
      );
    });

    await user.click(screen.getByRole('button', { name: 'Excluir' }));
    expect(screen.getByText('Excluir atividade?')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Excluir atividade' }));

    await waitFor(() => {
      expect(deleteCalled).toBe(true);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    // Opening a second activity after deletion must still fetch fresh activity details.
    const cafeHeading = screen.getByRole('heading', { name: 'Café da Manhã Especial' });
    let secondActivityFetched = false;
    const prevAdapter = apiClient.defaults.adapter!;
    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (
        config.method === 'get' &&
        config.url === `/trips/${TRIP.id}/activities/${TIMED_CAFE_CONFLICT.id}`
      ) {
        secondActivityFetched = true;
        return {
          data: TIMED_CAFE_CONFLICT,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      return prevAdapter(config);
    };

    await user.click(cafeHeading.closest('button')!);
    await waitFor(() => {
      expect(secondActivityFetched).toBe(true);
      expect(
        within(screen.getByRole('dialog')).getByText('Café da Manhã Especial'),
      ).toBeInTheDocument();
    });
  });

  it('handles missing activity deep link (?activity=) and DayJumpNav click cleanly', async () => {
    const user = userEvent.setup();

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.url === `/trips/${TRIP.id}`) {
        return {
          data: TRIP,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.url === `/trips/${TRIP.id}/itinerary`) {
        return {
          data: SAMPLE_ITINERARY,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.url === `/trips/${TRIP.id}/activities/missing-act`) {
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
            data: { error: 'Not Found', code: 'ACTIVITY_NOT_FOUND', message: 'Activity not found' },
          },
        );
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    };

    renderWorkspace(ROUTES.tripDetails(TRIP.id, { activityId: 'missing-act' }));

    await waitFor(() => {
      expect(
        within(screen.getByRole('dialog')).getByText('Atividade não encontrada'),
      ).toBeInTheDocument();
    });

    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Fechar' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    const jumpNav = screen.getByRole('navigation', { name: 'Dias da agenda' });
    const nextDay = within(jumpNav).getByRole('button', { name: /^Dia 2/ });
    await user.click(nextDay);
    expect(await screen.findByRole('heading', { name: 'Dia 2' })).toBeInTheDocument();
    expect(nextDay).toHaveAttribute('aria-current', 'date');
    // Switching days inside the agenda keeps the reader's scroll position.
    expect(scrollIntoView).not.toHaveBeenCalled();
    delete (Element.prototype as Partial<Element>).scrollIntoView;
  });

  it('shows an empty agenda for the selected day', async () => {
    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.url === `/trips/${TRIP.id}`) {
        return {
          data: TRIP,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.url === `/trips/${TRIP.id}/itinerary`) {
        return {
          data: {
            tripId: TRIP.id,
            startDate: TRIP.startDate,
            endDate: TRIP.endDate,
            budget: { currency: 'BRL', total: '0.00', averagePerTraveler: '0.00' },
            days: [
              {
                dayNumber: 1,
                date: '2027-03-10',
                dailyDurationMinutes: 0,
                hasTimeConflicts: false,
                banners: [],
                untimedItems: [],
                timedItems: [],
              },
            ],
          },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    };

    renderWorkspace();

    await waitFor(() => {
      expect(
        screen.getByText('Nenhuma atividade registrada para este dia ainda.'),
      ).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Dia 1' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Orçamento' })).toHaveTextContent(/^Orçamento$/);
    });
  });

  it('wraps very long unbroken trip descriptions, names, and destinations without horizontal overflow', async () => {
    const longName = 'Viagem'.repeat(40);
    const longDescription = 'a'.repeat(300);
    const longDestination = 'CidadeMuitoLongaSemEspacos'.repeat(6);
    const user = userEvent.setup();

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.url === `/trips/${TRIP.id}`) {
        return {
          data: {
            ...TRIP,
            name: longName,
            description: longDescription,
            destinations: [longDestination],
          },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.url === `/trips/${TRIP.id}/itinerary`) {
        return {
          data: SAMPLE_ITINERARY,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    };

    renderWorkspace();

    const heading = await screen.findByRole('heading', { name: longName });
    expect(heading).toHaveClass('wrap-anywhere');

    const destinationLabel = screen.getByText(longDestination);
    expect(destinationLabel).toHaveClass('truncate');

    const summary = screen.getByText('Sobre a viagem');
    await user.click(summary);

    const descriptionParagraph = screen.getByText(longDescription);
    expect(descriptionParagraph).toHaveClass('wrap-anywhere');

    const detailsElement = summary.closest('details');
    expect(detailsElement).toHaveClass('min-w-0', 'max-w-full');
  });

  it('displays activity costs on cards and detail sheet, and persists preferred itinerary view', async () => {
    const user = userEvent.setup();
    const pricedHotel: ActivityDto = { ...HOTEL_BANNER, costAmount: '1520.00' };
    const itineraryWithCost: TripItineraryDto = {
      ...SAMPLE_ITINERARY,
      budget: { currency: 'BRL', total: '1520.00', averagePerTraveler: '506.67' },
      days: SAMPLE_ITINERARY.days.map((d) => ({
        ...d,
        banners: d.banners.map((b) => (b.id === HOTEL_BANNER.id ? pricedHotel : b)),
      })),
    };

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.url === `/trips/${TRIP.id}`) {
        return { data: TRIP, status: 200, statusText: 'OK', headers: new AxiosHeaders(), config };
      }
      if (config.url === `/trips/${TRIP.id}/itinerary`) {
        return {
          data: itineraryWithCost,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.url === `/trips/${TRIP.id}/activities/${pricedHotel.id}`) {
        return {
          data: pricedHotel,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.url === `/places/${pricedHotel.place!.placeId}/photos`) {
        return {
          data: { photos: [] },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    };

    const firstRender = renderWorkspace();

    const hotelHeading = await screen.findByText('Hotel Gran Vía', { selector: 'h3' });
    const hotelCard = hotelHeading.closest('button');
    expect(hotelCard).not.toBeNull();
    expect(hotelCard).toHaveTextContent(/R\$\s*1\.520,00/);

    await user.click(hotelCard!);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Custo estimado')).toBeInTheDocument();
    expect(within(dialog).getByText(/R\$\s*1\.520,00/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Fechar detalhes da atividade' }));

    await user.click(screen.getByRole('button', { name: 'Visão geral' }));
    expect(appLocalStorage.getItem(localStorageKeys.itineraryView)).toBe('overview');
    const day2OverviewButton = screen.getByRole('button', { name: /^Dia 2 / });
    expect(day2OverviewButton.closest('article')).toHaveTextContent(/R\$\s*1\.520,00/);

    // Re-mounting without ?view= should honor the persisted preference ('overview').
    firstRender.unmount();
    renderWorkspace();
    expect(await screen.findByRole('button', { name: /^Dia 1 / })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Visão geral' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    // Explicit ?view=agenda overrides saved preference.
    cleanup();
    renderWorkspace(ROUTES.tripDetails(TRIP.id, { view: 'agenda' }));
    expect(await screen.findByRole('heading', { name: 'Dia 1' })).toBeInTheDocument();
  });

  it('automatically enriches an eligible activity without a place once when opened', async () => {
    const user = userEvent.setup();
    let enrichCalls = 0;
    const unplaced: ActivityDto = {
      ...UNTIMED_ITEM,
      canEnrichPlace: true,
    };
    const enriched: ActivityDto = {
      ...UNTIMED_ITEM,
      canEnrichPlace: false,
      place: {
        placeId: 'place-retiro',
        displayName: 'Parque do Retiro',
        formattedAddress: 'Retiro, Madri',
        latitude: 40.415,
        longitude: -3.684,
        primaryType: 'park',
        types: ['park'],
        rating: 4.9,
        userRatingCount: 50000,
        weekdayDescriptions: [],
        priceLevel: null,
        priceRange: null,
        websiteUri: null,
        internationalPhoneNumber: null,
        googleMapsUri: 'https://maps.google.com/?cid=77',
      },
    };
    const itineraryState: TripItineraryDto = {
      ...SAMPLE_ITINERARY,
      days: [
        {
          ...SAMPLE_ITINERARY.days[0],
          untimedItems: [unplaced],
        },
        ...SAMPLE_ITINERARY.days.slice(1),
      ],
    };

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.url === `/trips/${TRIP.id}`) {
        return { data: TRIP, status: 200, statusText: 'OK', headers: new AxiosHeaders(), config };
      }
      if (config.url === `/trips/${TRIP.id}/itinerary`) {
        return {
          data:
            enrichCalls > 0
              ? {
                  ...itineraryState,
                  days: [
                    { ...itineraryState.days[0], untimedItems: [enriched] },
                    ...itineraryState.days.slice(1),
                  ],
                }
              : itineraryState,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.url === `/trips/${TRIP.id}/activities/${unplaced.id}` && config.method === 'get') {
        return {
          data: enrichCalls > 0 ? enriched : unplaced,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (
        config.url === `/trips/${TRIP.id}/activities/${unplaced.id}/enrich-place` &&
        config.method === 'post'
      ) {
        enrichCalls += 1;
        return {
          data: enriched,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.url === `/places/place-retiro/photos`) {
        return {
          data: { photos: [] },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    };

    renderWorkspace();

    const untimedHeading = await screen.findByText('Caminhada pelo Parque do Retiro', {
      selector: 'h3',
    });
    await user.click(untimedHeading.closest('button')!);
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Retiro, Madri')).toBeInTheDocument();
    expect(enrichCalls).toBe(1);

    // Reopening the activity must not call enrich-place again.
    await user.click(within(dialog).getByRole('button', { name: 'Fechar detalhes da atividade' }));
    const reopenedHeading = await screen.findByText('Caminhada pelo Parque do Retiro', {
      selector: 'h3',
    });
    await user.click(reopenedHeading.closest('button')!);
    expect(
      await within(screen.getByRole('dialog')).findByText('Retiro, Madri'),
    ).toBeInTheDocument();
    expect(enrichCalls).toBe(1);
  });

  it('exposes Configurações in the header and renders Viajantes, Calendário, Compartilhar, and Nova atividade in one tap without Mais', async () => {
    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.url === `/trips/${TRIP.id}`) {
        return { data: TRIP, status: 200, statusText: 'OK', headers: new AxiosHeaders(), config };
      }
      if (config.url === `/trips/${TRIP.id}/itinerary`) {
        return {
          data: SAMPLE_ITINERARY,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    };

    renderWorkspace();

    const settingsLink = await screen.findByRole('link', { name: 'Configurações da viagem' });
    const travelersLink = screen.getByRole('link', { name: 'Viajantes' });
    const calendarLink = screen.getByRole('link', { name: 'Calendário' });
    const shareLink = screen.getByRole('link', { name: 'Compartilhar' });
    const newActivityLink = screen.getByRole('link', { name: 'Nova atividade' });

    expect(screen.queryByRole('button', { name: 'Mais ações da viagem' })).not.toBeInTheDocument();
    expect(settingsLink).toHaveAttribute(
      'href',
      `${ROUTES.tripEdit(TRIP.id)}?view=agenda&day=2027-03-10`,
    );
    expect(travelersLink).toHaveAttribute(
      'href',
      `${ROUTES.tripTravelers(TRIP.id)}?view=agenda&day=2027-03-10`,
    );
    expect(calendarLink).toHaveAttribute(
      'href',
      `${ROUTES.tripCalendar(TRIP.id)}?view=agenda&day=2027-03-10`,
    );
    expect(shareLink).toHaveAttribute(
      'href',
      `${ROUTES.tripSharing(TRIP.id)}?view=agenda&day=2027-03-10`,
    );
    expect(
      settingsLink.compareDocumentPosition(
        screen.getByRole('group', { name: 'Visualização do roteiro' }),
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      calendarLink.compareDocumentPosition(shareLink) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      shareLink.compareDocumentPosition(newActivityLink) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('lists, creates, edits, and deletes general trip expenses from the budget region', async () => {
    const user = userEvent.setup();
    let expenses = [
      {
        id: 'exp-1',
        tripId: TRIP.id,
        title: 'Combustível e pedágios',
        category: 'transportation' as const,
        costAmount: '640',
        notes: 'Onix 1.0',
        createdAt: '2027-03-01T10:00:00Z',
        updatedAt: '2027-03-01T10:00:00Z',
      },
    ];

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.url === `/trips/${TRIP.id}`) {
        return { data: TRIP, status: 200, statusText: 'OK', headers: new AxiosHeaders(), config };
      }
      if (config.url === `/trips/${TRIP.id}/itinerary`) {
        const total = expenses.reduce((sum, item) => sum + Number(item.costAmount), 0);
        return {
          data: {
            ...SAMPLE_ITINERARY,
            budget: {
              currency: 'BRL',
              total: total.toFixed(2),
              averagePerTraveler: (total / 2).toFixed(2),
            },
            expenses,
          },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.method === 'post' && config.url === `/trips/${TRIP.id}/expenses`) {
        const payload = JSON.parse(String(config.data));
        const created = {
          id: 'exp-2',
          tripId: TRIP.id,
          title: payload.title,
          category: payload.category,
          costAmount: payload.cost.amount,
          notes: payload.notes,
          createdAt: '2027-03-01T11:00:00Z',
          updatedAt: '2027-03-01T11:00:00Z',
        };
        expenses = [...expenses, created];
        return {
          data: created,
          status: 201,
          statusText: 'Created',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.method === 'put' && config.url === `/trips/${TRIP.id}/expenses/exp-1`) {
        const payload = JSON.parse(String(config.data));
        expenses = expenses.map((item) =>
          item.id === 'exp-1'
            ? {
                ...item,
                title: payload.title,
                category: payload.category,
                costAmount: payload.cost.amount,
                notes: payload.notes,
              }
            : item,
        );
        return {
          data: expenses[0],
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.method === 'delete' && config.url === `/trips/${TRIP.id}/expenses/exp-2`) {
        expenses = expenses.filter((item) => item.id !== 'exp-2');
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

    renderWorkspace();

    const trigger = await screen.findByRole('button', { name: /Orçamento.*640,00/ });
    await user.click(trigger);

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Combustível e pedágios')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Adicionar custo geral' }));
    await user.type(within(dialog).getByLabelText(/Descrição/), 'Alimentação avulsa');
    await user.selectOptions(within(dialog).getByLabelText(/Categoria/), 'food');
    await user.type(within(dialog).getByLabelText(/Valor estimado \(BRL\)/), '450,00');
    await user.click(within(dialog).getByRole('button', { name: 'Adicionar custo' }));

    expect(await within(dialog).findByText('Alimentação avulsa')).toBeInTheDocument();

    const firstRow = within(dialog).getByText('Combustível e pedágios').closest('li')!;
    await user.click(within(firstRow).getByRole('button', { name: 'Editar' }));
    const valueInput = within(dialog).getByLabelText(/Valor estimado \(BRL\)/);
    await user.clear(valueInput);
    await user.type(valueInput, '600,00');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar alterações' }));

    expect(await within(dialog).findByText(/R\$\s*600,00/)).toBeInTheDocument();

    const secondRow = within(dialog).getByText('Alimentação avulsa').closest('li')!;
    await user.click(within(secondRow).getByRole('button', { name: 'Excluir' }));
    await user.click(within(secondRow).getByRole('button', { name: 'Confirmar exclusão' }));

    await waitFor(() =>
      expect(within(dialog).queryByText('Alimentação avulsa')).not.toBeInTheDocument(),
    );

    await user.click(within(dialog).getByRole('button', { name: 'Fechar' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Orçamento/ })).toHaveTextContent(/R\$\s*600,00/),
    );
  });
});
