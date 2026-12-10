// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, describe, expect, it } from 'vitest';
import { apiClient } from '@/shared/api/http-client';
import type { AppLocale } from '@/shared/i18n/locales';
import { PlacePhotoCarousel } from './PlacePhotoCarousel';

const originalAdapter = apiClient.defaults.adapter;
const BUDGET_NOTICE = 'Fotos indisponíveis até o próximo mês';

function servePhotos(body: unknown) {
  apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => ({
    data: body,
    status: 200,
    statusText: 'OK',
    headers: new AxiosHeaders(),
    config,
  });
}

function renderCarousel(locale?: AppLocale) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <PlacePhotoCarousel placeId="place-prado" placeName="Museo del Prado" locale={locale} />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  apiClient.defaults.adapter = originalAdapter;
});

describe('PlacePhotoCarousel', () => {
  it('shows a notice instead of photos once the monthly photo budget is used up', async () => {
    servePhotos({ photos: [], budgetExhausted: true });
    renderCarousel();

    expect(await screen.findByText(BUDGET_NOTICE)).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('shows the photos it got when the budget ran out midway', async () => {
    servePhotos({
      photos: [{ uri: 'https://img.test/a', widthPx: 800, heightPx: 600, authors: [] }],
      budgetExhausted: true,
    });
    renderCarousel();

    expect(
      await screen.findByRole('img', { name: 'Foto 1 de 1 de Museo del Prado' }),
    ).toBeInTheDocument();
    expect(screen.queryByText(BUDGET_NOTICE)).not.toBeInTheDocument();
  });

  it('uses the explicit locale for accessible labels and keeps the place name', async () => {
    servePhotos({
      photos: [{ uri: 'https://img.test/a', widthPx: 800, heightPx: 600, authors: [] }],
    });
    renderCarousel('en');

    expect(
      await screen.findByRole('img', { name: 'Photo 1 of 1 of Museo del Prado' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Photos of Museo del Prado' })).toHaveAttribute(
      'lang',
      'en',
    );
  });

  it('renders nothing for a place without photos', async () => {
    servePhotos({ photos: [], budgetExhausted: false });
    const { container } = renderCarousel();

    await waitFor(() => expect(container).toBeEmptyDOMElement());
    expect(screen.queryByText(BUDGET_NOTICE)).not.toBeInTheDocument();
  });
});
