// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { apiClient } from '@/shared/api/http-client';
import type { ActivityDto, ActivityPlaceDto } from '../api/activities-api';
import { ActivityDetailSheet } from './ActivityDetailSheet';

const originalAdapter = apiClient.defaults.adapter;
const FAILURE = 'Não foi possível buscar o local no Google Places.';

const PLACE: ActivityPlaceDto = {
  placeId: 'place-prado',
  displayName: 'Museo del Prado',
  formattedAddress: 'C. de Ruiz de Alarcón, 23, Madri',
  latitude: 40.41,
  longitude: -3.69,
  primaryType: 'museum',
  types: ['museum'],
  rating: 4.8,
  userRatingCount: 1500,
  weekdayDescriptions: ['segunda-feira: 10:00 – 20:00', 'terça-feira: 10:00 – 20:00'],
  priceLevel: null,
  priceRange: null,
  websiteUri: 'https://www.museodelprado.es',
  internationalPhoneNumber: '+34 913 30 28 00',
  googleMapsUri: 'https://maps.google.com/?cid=123',
};

function activity(overrides: Partial<ActivityDto> = {}): ActivityDto {
  return {
    id: 'act-1',
    tripId: 'trip-1',
    type: 'leisure',
    subType: null,
    title: 'Museu do Prado',
    place: null,
    startDate: '2027-03-10',
    endDate: '2027-03-10',
    startTime: '12:00',
    endTime: '14:00',
    notes: null,
    status: 'idea',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    costAmount: null,
    ...overrides,
  };
}

function ok(config: InternalAxiosRequestConfig, data: unknown) {
  return { data, status: 200, statusText: 'OK', headers: new AxiosHeaders(), config };
}

/** Serves the activity read and photos; counts and answers enrichment posts. */
function serve(current: ActivityDto, enriched: () => Promise<ActivityDto>) {
  const calls = { enrich: 0 };
  apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    if (config.method === 'get' && config.url === `/trips/trip-1/activities/${current.id}`) {
      return ok(config, current);
    }
    if (
      config.method === 'post' &&
      config.url === `/trips/trip-1/activities/${current.id}/enrich-place`
    ) {
      calls.enrich += 1;
      return ok(config, await enriched());
    }
    if (config.url?.startsWith('/places/')) {
      return ok(config, { photos: [] });
    }
    throw new Error(`Unexpected request: ${config.method} ${config.url}`);
  };
  return calls;
}

function renderSheet(initial: ActivityDto, currency?: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <ActivityDetailSheet
          tripId="trip-1"
          activityId={initial.id}
          initialActivity={initial}
          currency={currency}
          onClose={() => undefined}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { client };
}

afterEach(() => {
  cleanup();
  apiClient.defaults.adapter = originalAdapter;
});

describe('ActivityDetailSheet', () => {
  it('enriches an unlinked place exactly once and shows the result', async () => {
    const pending = activity({ canEnrichPlace: true });
    const calls = serve(pending, async () => activity({ place: PLACE, canEnrichPlace: false }));
    renderSheet(pending);

    expect(await screen.findByRole('heading', { name: 'Museo del Prado' })).toBeInTheDocument();
    expect(calls.enrich).toBe(1);
  });

  it('reports a failed lookup and retries it only when asked', async () => {
    const pending = activity({ canEnrichPlace: true });
    const answers = [
      () => Promise.reject(new AxiosError('Network Error', 'ERR_NETWORK')),
      () => Promise.resolve(activity({ place: PLACE, canEnrichPlace: false })),
    ];
    const calls = serve(pending, () => answers[calls.enrich - 1]());
    const { client } = renderSheet(pending);

    expect(await screen.findByText(FAILURE)).toBeInTheDocument();
    await waitFor(() => expect(client.isMutating()).toBe(0));
    expect(calls.enrich).toBe(1);

    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));

    expect(await screen.findByRole('heading', { name: 'Museo del Prado' })).toBeInTheDocument();
    expect(screen.queryByText(FAILURE)).not.toBeInTheDocument();
    expect(calls.enrich).toBe(2);
  });

  it('reports a lookup answered without a place while one can still be found', async () => {
    const pending = activity({ canEnrichPlace: true });
    const calls = serve(pending, async () => activity({ canEnrichPlace: true }));
    renderSheet(pending);

    expect(await screen.findByText(FAILURE)).toBeInTheDocument();
    expect(calls.enrich).toBe(1);
  });

  it('stays quiet when the activity is gone, since a retry cannot fix it', async () => {
    const pending = activity({ canEnrichPlace: true });
    const calls = serve(pending, () =>
      Promise.reject(
        new AxiosError('not found', 'ERR_BAD_REQUEST', undefined, undefined, {
          data: { code: 'ACTIVITY_NOT_FOUND' },
          status: 404,
          statusText: 'Not Found',
          headers: {},
          config: { headers: new AxiosHeaders() },
        }),
      ),
    );
    const { client } = renderSheet(pending);

    await waitFor(() => expect(calls.enrich).toBe(1));
    await waitFor(() => expect(client.isMutating()).toBe(0));
    expect(screen.queryByText(FAILURE)).not.toBeInTheDocument();
  });

  it('stays quiet when the lookup finds no matching place', async () => {
    const pending = activity({ canEnrichPlace: true });
    const calls = serve(pending, async () => activity({ canEnrichPlace: false }));
    const { client } = renderSheet(pending);

    await waitFor(() => expect(calls.enrich).toBe(1));
    await waitFor(() => expect(client.isMutating()).toBe(0));
    expect(screen.queryByText(FAILURE)).not.toBeInTheDocument();
    expect(
      screen.queryByText('Buscando informações do local no Google Places…'),
    ).not.toBeInTheDocument();
  });

  it.each([
    ['enrichment is not allowed', activity({ canEnrichPlace: false })],
    ['a place is already linked', activity({ place: PLACE, canEnrichPlace: true })],
  ])('skips enrichment when %s', async (_label, initial) => {
    const calls = serve(initial, async () => initial);
    const { client } = renderSheet(initial);

    await waitFor(() => expect(client.isFetching()).toBe(0));
    expect(calls.enrich).toBe(0);
    expect(
      screen.queryByText('Buscando informações do local no Google Places…'),
    ).not.toBeInTheDocument();
  });

  it('shows the linked place details and external links', async () => {
    const linked = activity({ place: { ...PLACE, openingHoursAsOf: '2026-05-01' } });
    serve(linked, async () => linked);
    renderSheet(linked);

    const card = screen.getByText('Local vinculado').closest('div.rounded-xl') as HTMLElement;
    expect(within(card).getByRole('heading', { name: 'Museo del Prado' })).toBeInTheDocument();
    expect(within(card).getByText('4,8 (1.500)')).toBeInTheDocument();
    expect(within(card).getByText('C. de Ruiz de Alarcón, 23, Madri')).toBeInTheDocument();
    expect(within(card).getByText('+34 913 30 28 00')).toBeInTheDocument();
    expect(within(card).getByText('Horário de funcionamento')).toBeInTheDocument();
    expect(within(card).getByText('segunda-feira: 10:00 – 20:00')).toBeInTheDocument();
    expect(
      within(card).getByText('Horário consultado em 01/05/2026, pode ter mudado.'),
    ).toBeInTheDocument();

    const maps = within(card).getByRole('link', {
      name: /^Abrir no Google Maps\s*\(abre em nova aba\)$/,
    });
    expect(maps).toHaveAttribute('href', 'https://maps.google.com/?cid=123');
    expect(maps).toHaveAttribute('target', '_blank');
    expect(maps).toHaveAttribute('rel', 'noopener noreferrer');

    const site = within(card).getByRole('link', {
      name: /^Site oficial\s*\(abre em nova aba\)$/,
    });
    expect(site).toHaveAttribute('href', 'https://www.museodelprado.es/');
    expect(site).toHaveAttribute('target', '_blank');
    expect(site).toHaveAttribute('rel', 'noopener noreferrer');
    expect(within(site).getByText('(abre em nova aba)')).toHaveClass('sr-only');
  });

  it('shows dates and time tiles, and the cost tile only with a cost and currency', () => {
    const withCost = activity({ costAmount: '45.50' });
    serve(withCost, async () => withCost);
    renderSheet(withCost, 'BRL');

    expect(screen.getByText('Datas')).toBeInTheDocument();
    expect(screen.getByText('Horário')).toBeInTheDocument();
    const tiles = screen.getByText('Datas').closest('div.grid') as HTMLElement;
    expect(within(tiles).getByText('12:00 – 14:00')).toBeInTheDocument();
    expect(screen.getByText('Custo estimado')).toBeInTheDocument();
    expect(screen.getByText(/45,50/)).toBeInTheDocument();
    cleanup();

    const noCost = activity();
    serve(noCost, async () => noCost);
    renderSheet(noCost, 'BRL');
    expect(screen.getByText('Datas')).toBeInTheDocument();
    expect(screen.queryByText('Custo estimado')).not.toBeInTheDocument();
    expect(screen.queryByText('Local vinculado')).not.toBeInTheDocument();
  });
});
