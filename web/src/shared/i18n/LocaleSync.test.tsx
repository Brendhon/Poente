// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, waitFor } from '@testing-library/react';
import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { apiClient } from '@/shared/api/http-client';
import { AuthProvider, getCachedUser, saveAuthSession } from '@/shared/session';
import { localStorageKeys } from '@/shared/storage/keys';
import { applyLocale, getActiveLocale } from './i18n';
import { LocaleSync } from './LocaleSync';

const originalAdapter = apiClient.defaults.adapter;

const ACCOUNT = { id: 'u-1', email: 'ana@example.com', name: 'Ana Silva', pictureUrl: null };

beforeEach(() => {
  applyLocale('pt-BR');
});

afterEach(() => {
  cleanup();
  apiClient.defaults.adapter = originalAdapter;
  window.localStorage.clear();
});

function ok(config: InternalAxiosRequestConfig, data: unknown) {
  return { data, status: 200, statusText: 'OK', headers: new AxiosHeaders(), config };
}

function renderSignedIn(meLocale: string | null | undefined, putLocale?: 'fail') {
  const puts: unknown[] = [];
  saveAuthSession('valid-jwt', { ...ACCOUNT, preferredLocale: null });
  apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    if (config.method === 'put' && config.url === '/auth/me/locale') {
      const body = JSON.parse(String(config.data)) as { preferredLocale: string };
      puts.push(body);
      if (putLocale === 'fail') {
        throw new AxiosError(
          'Server error',
          'ERR_BAD_RESPONSE',
          config,
          {},
          {
            status: 500,
            statusText: 'Server Error',
            headers: new AxiosHeaders(),
            config,
            data: { error: 'Internal Server Error', code: 'INTERNAL_ERROR', message: 'boom' },
          },
        );
      }
      return ok(config, { ...ACCOUNT, preferredLocale: body.preferredLocale });
    }
    return ok(config, meLocale === undefined ? ACCOUNT : { ...ACCOUNT, preferredLocale: meLocale });
  };

  render(
    <QueryClientProvider client={new QueryClient()}>
      <AuthProvider>
        <LocaleSync />
      </AuthProvider>
    </QueryClientProvider>,
  );
  return puts;
}

describe('LocaleSync', () => {
  it('applies a set account language over the device choice and stores it on the device', async () => {
    window.localStorage.setItem(localStorageKeys.locale, 'pt-BR');

    const puts = renderSignedIn('en');

    await waitFor(() => expect(window.localStorage.getItem(localStorageKeys.locale)).toBe('en'));
    expect(getActiveLocale()).toBe('en');
    expect(document.documentElement.lang).toBe('en');
    expect(puts).toEqual([]);
  });

  it('fills an account without a language with the active one', async () => {
    applyLocale('en');

    const puts = renderSignedIn(null);

    await waitFor(() => expect(puts).toEqual([{ preferredLocale: 'en' }]));
    await waitFor(() => expect(getCachedUser()?.preferredLocale).toBe('en'));
    expect(getActiveLocale()).toBe('en');
  });

  it('treats a response without the field as no preference', async () => {
    const puts = renderSignedIn(undefined);

    await waitFor(() => expect(puts).toEqual([{ preferredLocale: 'pt-BR' }]));
  });

  it('keeps the interface language and tries once when filling the account fails', async () => {
    applyLocale('en');

    const puts = renderSignedIn(null, 'fail');

    await waitFor(() => expect(puts).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(puts).toHaveLength(1);
    expect(getActiveLocale()).toBe('en');
    expect(getCachedUser()?.preferredLocale).toBeNull();
  });
});
