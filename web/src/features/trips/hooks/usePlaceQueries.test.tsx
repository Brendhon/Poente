// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { AxiosHeaders } from 'axios';
import type { PropsWithChildren } from 'react';
import { afterEach, expect, it } from 'vitest';
import { apiClient } from '@/shared/api/http-client';
import { applyLocale, DEFAULT_LOCALE, type AppLocale } from '@/shared/i18n';
import { AuthProvider, clearAuthSession, saveAuthSession, useAuth } from '@/shared/session';
import { usePlaceDetailsQuery, usePlacePhotosQuery } from './usePlaceQueries';

const originalAdapter = apiClient.defaults.adapter;

afterEach(() => {
  cleanup();
  clearAuthSession();
  applyLocale(DEFAULT_LOCALE);
  apiClient.defaults.adapter = originalAdapter;
});

function renderPlaceQueries(initialPreference: AppLocale | null) {
  const user = { id: 'u1', email: 'ana@example.com', name: 'Ana', pictureUrl: null };
  let preferredLocale = initialPreference;
  const requests: Array<{ url: string | undefined; language: unknown }> = [];
  saveAuthSession('valid-jwt', { ...user, preferredLocale });

  apiClient.defaults.adapter = async (config) => {
    const language = config.headers.get('Accept-Language');
    let data: unknown;
    if (config.url === '/auth/me') {
      data = { ...user, preferredLocale };
    } else if (config.url === '/auth/me/locale') {
      preferredLocale = (JSON.parse(String(config.data)) as { preferredLocale: AppLocale })
        .preferredLocale;
      data = { ...user, preferredLocale };
    } else {
      requests.push({ url: config.url, language });
      data =
        config.url === '/places/p1/photos'
          ? { photos: [], budgetExhausted: false }
          : { displayName: (preferredLocale ?? language) === 'en' ? 'Museum' : 'Museu' };
    }
    return { data, status: 200, statusText: 'OK', headers: new AxiosHeaders(), config };
  };

  const client = new QueryClient();
  function Wrapper({ children }: PropsWithChildren) {
    return (
      <QueryClientProvider client={client}>
        <AuthProvider>{children}</AuthProvider>
      </QueryClientProvider>
    );
  }

  return {
    requests,
    ...renderHook(
      () => ({
        auth: useAuth(),
        details: usePlaceDetailsQuery('p1'),
        photos: usePlacePhotosQuery('p1'),
      }),
      { wrapper: Wrapper },
    ),
  };
}

it('uses the account preference and reuses the cache when switching back to that language', async () => {
  applyLocale('en');
  const { result, requests } = renderPlaceQueries('pt-BR');
  await waitFor(() => {
    expect(result.current.auth.status).toBe('authenticated');
    expect(result.current.details.data?.displayName).toBe('Museu');
    expect(result.current.photos.isSuccess).toBe(true);
  });

  await act(async () => {
    await result.current.auth.updatePreferredLocale('en');
  });
  await waitFor(() => expect(result.current.details.data?.displayName).toBe('Museum'));

  await act(async () => {
    await result.current.auth.updatePreferredLocale('pt-BR');
  });
  expect(result.current.details.data?.displayName).toBe('Museu');
  expect(
    requests.filter(({ url }) => url === '/places/p1').map(({ language }) => language),
  ).toEqual(['pt-BR', 'en']);
  expect(requests.filter(({ url }) => url === '/places/p1/photos')).toHaveLength(1);
});

it('uses the active interface locale while the account has no preference', async () => {
  applyLocale('pt-BR');
  const { result, requests } = renderPlaceQueries(null);
  await waitFor(() => expect(result.current.details.data?.displayName).toBe('Museu'));

  act(() => applyLocale('en'));
  await waitFor(() => expect(result.current.details.data?.displayName).toBe('Museum'));
  expect(
    requests.filter(({ url }) => url === '/places/p1').map(({ language }) => language),
  ).toEqual(['pt-BR', 'en']);
});
