// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiClient, setUnauthorizedHandler } from '@/shared/api/http-client';
import { ApiReadinessProvider, useApiReadiness } from '@/shared/providers';
import { localStorageKeys } from '@/shared/storage/keys';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './AuthProvider';
import { RequireAuth } from './RequireAuth';
import { getAccessToken, getCachedUser, saveAuthSession } from './auth-session';

const originalAdapter = apiClient.defaults.adapter;

afterEach(() => {
  cleanup();
  apiClient.defaults.adapter = originalAdapter;
  setUnauthorizedHandler(null);
  window.localStorage.clear();
});

function AuthProbe() {
  const { status, user, signOut } = useAuth();
  return (
    <div>
      <span data-testid="status">{status}</span>
      <span data-testid="user">{user?.name ?? 'none'}</span>
      <button type="button" onClick={signOut}>
        Sair
      </button>
    </div>
  );
}

describe('AuthProvider', () => {
  it('hydrates authenticated user from GET /auth/me and clears only session keys on signOut', async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient();
    queryClient.setQueryData(['trips'], [{ id: 't-1' }]);

    window.localStorage.setItem('poente:pref', 'kept');
    saveAuthSession('valid-jwt', {
      id: 'u-1',
      email: 'old@example.com',
      name: 'Old Name',
      pictureUrl: null,
      preferredLocale: null,
    });

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => ({
      data: {
        id: 'u-1',
        email: 'ana@example.com',
        name: 'Ana Silva',
        pictureUrl: 'https://lh3.googleusercontent.com/a/ana',
        preferredLocale: null,
      },
      status: 200,
      statusText: 'OK',
      headers: new AxiosHeaders(),
      config,
    });

    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <AuthProbe />
        </AuthProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('authenticated');
    });
    expect(screen.getByTestId('user')).toHaveTextContent('Ana Silva');
    expect(getCachedUser()?.name).toBe('Ana Silva');

    await user.click(screen.getByRole('button', { name: 'Sair' }));

    expect(screen.getByTestId('status')).toHaveTextContent('unauthenticated');
    expect(screen.getByTestId('user')).toHaveTextContent('none');
    expect(getAccessToken()).toBeNull();
    expect(getCachedUser()).toBeNull();
    expect(window.localStorage.getItem('poente:pref')).toBe('kept');
    expect(queryClient.getQueryData(['trips'])).toBeUndefined();
  });

  it('clears expired token when bootstrap GET /auth/me returns 401', async () => {
    const queryClient = new QueryClient();
    window.localStorage.setItem('poente:pref', 'kept');
    saveAuthSession('expired-jwt', {
      id: 'u-1',
      email: 'ana@example.com',
      name: 'Ana Silva',
      pictureUrl: null,
      preferredLocale: null,
    });

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      throw new AxiosError(
        'Unauthorized',
        'ERR_BAD_REQUEST',
        config,
        {},
        {
          status: 401,
          statusText: 'Unauthorized',
          headers: new AxiosHeaders(),
          config,
          data: { error: 'Unauthorized', code: 'UNAUTHORIZED', message: 'Expired' },
        },
      );
    };

    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <AuthProbe />
        </AuthProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('unauthenticated');
    });
    expect(getAccessToken()).toBeNull();
    expect(getCachedUser()).toBeNull();
    expect(window.localStorage.getItem('poente:pref')).toBe('kept');
  });

  it('ends session and clears cached queries when a protected request returns 401', async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(['trips'], [{ id: 't-1' }]);
    window.localStorage.setItem('poente:pref', 'kept');

    saveAuthSession('valid-jwt', {
      id: 'u-1',
      email: 'ana@example.com',
      name: 'Ana Silva',
      pictureUrl: null,
      preferredLocale: null,
    });

    const adapter = vi.fn(async (config: InternalAxiosRequestConfig) => {
      if (config.url === '/auth/me') {
        return {
          data: {
            id: 'u-1',
            email: 'ana@example.com',
            name: 'Ana Silva',
            pictureUrl: null,
            preferredLocale: null,
          },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }

      throw new AxiosError(
        'Unauthorized',
        'ERR_BAD_REQUEST',
        config,
        {},
        {
          status: 401,
          statusText: 'Unauthorized',
          headers: new AxiosHeaders(),
          config,
          data: { error: 'Unauthorized', code: 'UNAUTHORIZED', message: 'Expired' },
        },
      );
    });

    apiClient.defaults.adapter = adapter;

    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <AuthProbe />
        </AuthProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('authenticated');
    });

    await expect(apiClient.get('/trips')).rejects.toThrow();

    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('unauthenticated');
    });
    expect(getAccessToken()).toBeNull();
    expect(getCachedUser()).toBeNull();
    expect(window.localStorage.getItem('poente:pref')).toBe('kept');
    expect(queryClient.getQueryData(['trips'])).toBeUndefined();
  });

  it('syncs cross-tab sign-out, storage clear, and account switch via storage events', async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(['trips'], [{ id: 't-1' }]);

    saveAuthSession('token-a', {
      id: 'u-1',
      email: 'ana@example.com',
      name: 'Ana Silva',
      pictureUrl: null,
      preferredLocale: null,
    });

    let activeUser = {
      id: 'u-1',
      email: 'ana@example.com',
      name: 'Ana Silva',
      pictureUrl: null,
      preferredLocale: null,
    };

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => ({
      data: activeUser,
      status: 200,
      statusText: 'OK',
      headers: new AxiosHeaders(),
      config,
    });

    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <AuthProbe />
        </AuthProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('user')).toHaveTextContent('Ana Silva');
    });

    // Another tab switches to a different account.
    activeUser = {
      id: 'u-2',
      email: 'bruno@example.com',
      name: 'Bruno Costa',
      pictureUrl: null,
      preferredLocale: null,
    };
    window.localStorage.setItem(localStorageKeys.accessToken, 'token-b');
    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: localStorageKeys.accessToken,
          oldValue: 'token-a',
          newValue: 'token-b',
        }),
      );
    });

    await waitFor(() => {
      expect(screen.getByTestId('user')).toHaveTextContent('Bruno Costa');
    });
    expect(queryClient.getQueryData(['trips'])).toBeUndefined();

    // Another tab calls localStorage.clear() (key === null).
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: null }));
    });

    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('unauthenticated');
    });
  });

  it('ignores stale /auth/me response that resolves after signOut', async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient();

    saveAuthSession('slow-jwt', {
      id: 'u-1',
      email: 'ana@example.com',
      name: 'Ana Silva',
      pictureUrl: null,
      preferredLocale: null,
    });

    let resolveRequest: ((value: unknown) => void) | null = null;
    apiClient.defaults.adapter = (config: InternalAxiosRequestConfig) =>
      new Promise((resolve) => {
        resolveRequest = () =>
          resolve({
            data: {
              id: 'u-1',
              email: 'ana@example.com',
              name: 'Ana Silva',
              pictureUrl: null,
              preferredLocale: null,
            },
            status: 200,
            statusText: 'OK',
            headers: new AxiosHeaders(),
            config,
          });
      });

    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <AuthProbe />
        </AuthProvider>
      </QueryClientProvider>,
    );

    expect(screen.getByTestId('status')).toHaveTextContent('loading');

    await user.click(screen.getByRole('button', { name: 'Sair' }));
    expect(screen.getByTestId('status')).toHaveTextContent('unauthenticated');

    await act(async () => {
      resolveRequest?.(undefined);
    });

    expect(screen.getByTestId('status')).toHaveTextContent('unauthenticated');
    expect(getAccessToken()).toBeNull();
  });

  it('waits for /actuator/health to succeed before calling /auth/me', async () => {
    saveAuthSession('valid-jwt', {
      id: 'u-1',
      email: 'ana@example.com',
      name: 'Ana Silva',
      pictureUrl: null,
      preferredLocale: null,
    });

    const queryClient = new QueryClient();
    const callOrder: string[] = [];
    let resolveHealth!: () => void;

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      callOrder.push(config.url ?? '');
      if (config.url === '/actuator/health') {
        await new Promise<void>((resolve) => {
          resolveHealth = resolve;
        });
        return {
          data: { status: 'UP' },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      return {
        data: {
          id: 'u-1',
          email: 'ana@example.com',
          name: 'Ana Silva',
          pictureUrl: null,
          preferredLocale: null,
        },
        status: 200,
        statusText: 'OK',
        headers: new AxiosHeaders(),
        config,
      };
    };

    render(
      <QueryClientProvider client={queryClient}>
        <ApiReadinessProvider>
          <AuthProvider>
            <AuthProbe />
          </AuthProvider>
        </ApiReadinessProvider>
      </QueryClientProvider>,
    );

    expect(screen.getByTestId('status')).toHaveTextContent('loading');
    await waitFor(() => {
      expect(callOrder).toEqual(['/actuator/health']);
    });

    await act(async () => {
      resolveHealth();
    });

    await waitFor(() => {
      expect(screen.getByTestId('status')).toHaveTextContent('authenticated');
    });
    expect(callOrder).toEqual(['/actuator/health', '/auth/me']);
  });

  it('keeps an already-authenticated RequireAuth route mounted when notifyPossiblySleeping triggers mid-session', async () => {
    saveAuthSession('valid-jwt', {
      id: 'u-1',
      email: 'ana@example.com',
      name: 'Ana Silva',
      pictureUrl: null,
      preferredLocale: null,
    });

    let resolveSecondHealth!: () => void;
    let healthCalls = 0;

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.url === '/actuator/health') {
        healthCalls += 1;
        if (healthCalls === 2) {
          await new Promise<void>((resolve) => {
            resolveSecondHealth = resolve;
          });
        }
        return {
          data: { status: 'UP' },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      return {
        data: {
          id: 'u-1',
          email: 'ana@example.com',
          name: 'Ana Silva',
          pictureUrl: null,
          preferredLocale: null,
        },
        status: 200,
        statusText: 'OK',
        headers: new AxiosHeaders(),
        config,
      };
    };

    const user = userEvent.setup();
    const queryClient = new QueryClient();

    function ProtectedWorkspace() {
      const { notifyPossiblySleeping } = useApiReadiness();
      return (
        <div>
          <span>Conteúdo Montado</span>
          <button type="button" onClick={() => void notifyPossiblySleeping()}>
            Acordar novamente
          </button>
        </div>
      );
    }

    render(
      <QueryClientProvider client={queryClient}>
        <ApiReadinessProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={['/']}>
              <Routes>
                <Route element={<RequireAuth />}>
                  <Route path="/" element={<ProtectedWorkspace />} />
                </Route>
              </Routes>
            </MemoryRouter>
          </AuthProvider>
        </ApiReadinessProvider>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Conteúdo Montado')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Acordar novamente' }));
    expect(screen.getByText('Conteúdo Montado')).toBeInTheDocument();

    await act(async () => {
      resolveSecondHealth();
    });
    expect(screen.getByText('Conteúdo Montado')).toBeInTheDocument();
  });
  it('keeps the latest language save when an earlier one resolves later', async () => {
    const user = userEvent.setup();
    saveAuthSession('valid-jwt', {
      id: 'u-1',
      email: 'ana@example.com',
      name: 'Ana Silva',
      pictureUrl: null,
      preferredLocale: null,
    });
    const pending: Array<() => void> = [];
    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      const account = { id: 'u-1', email: 'ana@example.com', name: 'Ana Silva', pictureUrl: null };
      const reply = (preferredLocale: string | null) => ({
        data: { ...account, preferredLocale },
        status: 200,
        statusText: 'OK',
        headers: new AxiosHeaders(),
        config,
      });
      if (config.url === '/auth/me') return reply(null);
      const { preferredLocale } = JSON.parse(String(config.data)) as { preferredLocale: string };
      return new Promise((resolve) => pending.push(() => resolve(reply(preferredLocale))));
    };

    function LocaleProbe() {
      const { status, user: current, updatePreferredLocale } = useAuth();
      return (
        <div>
          <span data-testid="status">{status}</span>
          <span data-testid="locale">{current?.preferredLocale ?? 'none'}</span>
          <button type="button" onClick={() => void updatePreferredLocale('pt-BR')}>
            pt-BR
          </button>
          <button type="button" onClick={() => void updatePreferredLocale('en')}>
            en
          </button>
        </div>
      );
    }

    render(
      <QueryClientProvider client={new QueryClient()}>
        <AuthProvider>
          <LocaleProbe />
        </AuthProvider>
      </QueryClientProvider>,
    );
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('authenticated'));

    await user.click(screen.getByRole('button', { name: 'pt-BR' }));
    await user.click(screen.getByRole('button', { name: 'en' }));
    await waitFor(() => expect(pending).toHaveLength(2));
    await act(async () => pending[1]());
    await act(async () => pending[0]());

    expect(screen.getByTestId('locale')).toHaveTextContent('en');
    expect(getCachedUser()?.preferredLocale).toBe('en');
  });
});
