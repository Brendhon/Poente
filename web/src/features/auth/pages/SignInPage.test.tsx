// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient, setUnauthorizedHandler } from '@/shared/api/http-client';
import * as runtimeConfig from '@/shared/environment/runtime-config';
import { applyLocale } from '@/shared/i18n';
import { ApiReadinessProvider } from '@/shared/providers';
import { ROUTES } from '@/shared/routes/routes';
import { AuthProvider, getAccessToken, RequireAuth, saveAuthSession } from '@/shared/session';
import { localStorageKeys } from '@/shared/storage/keys';
import type { GoogleCredentialResponse } from '../model/google-identity';
import { SignInPage } from './SignInPage';

const originalAdapter = apiClient.defaults.adapter;

type GoogleWindow = Window & {
  google?: {
    accounts?: {
      id?: {
        initialize: (config: {
          client_id: string;
          callback: (response: GoogleCredentialResponse) => void;
        }) => void;
        renderButton: (parent: HTMLElement) => void;
        disableAutoSelect: () => void;
      };
    };
  };
};

let capturedCallback: ((response: GoogleCredentialResponse) => void) | null = null;

beforeEach(() => {
  capturedCallback = null;
  applyLocale('pt-BR');
  vi.spyOn(runtimeConfig, 'getRuntimeConfig').mockReturnValue({
    appUrl: 'http://localhost:3000',
    apiBaseUrl: 'http://localhost:8080',
    googleClientId: 'test-client-id.apps.googleusercontent.com',
  });

  (window as GoogleWindow).google = {
    accounts: {
      id: {
        initialize: vi.fn((config) => {
          capturedCallback = config.callback;
        }),
        renderButton: vi.fn((parent) => {
          const btn = document.createElement('button');
          btn.textContent = 'Entrar com o Google';
          parent.appendChild(btn);
        }),
        disableAutoSelect: vi.fn(),
      },
    },
  };
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  apiClient.defaults.adapter = originalAdapter;
  setUnauthorizedHandler(null);
  delete (window as GoogleWindow).google;
  window.localStorage.clear();
});

describe('SignInPage', () => {
  it('completes Google Sign-In and returns the user to the preserved next path', async () => {
    const queryClient = new QueryClient();

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.url === '/auth/google') {
        return {
          data: {
            accessToken: 'poente-jwt-token',
            tokenType: 'Bearer',
            expiresAt: '2026-12-03T10:15:00Z',
            user: {
              id: '550e8400-e29b-41d4-a716-446655440000',
              email: 'ana@example.com',
              name: 'Ana Silva',
              pictureUrl: null,
              preferredLocale: null,
            },
          },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }

      throw new Error(`Unexpected request: ${config.url}`);
    };

    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <MemoryRouter initialEntries={['/trips/details/99?tab=roteiro']}>
            <Routes>
              <Route path={ROUTES.login} element={<SignInPage />} />
              <Route element={<RequireAuth />}>
                <Route path="/trips/details/:id" element={<div>Detalhes da Viagem</div>} />
              </Route>
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Bem-vindo ao Poente' })).toBeInTheDocument();
      expect(capturedCallback).not.toBeNull();
    });

    await act(async () => {
      capturedCallback?.({ credential: 'google-id-token-xyz' });
    });

    await waitFor(() => {
      expect(screen.getByText('Detalhes da Viagem')).toBeInTheDocument();
    });
    expect(getAccessToken()).toBe('poente-jwt-token');
  });

  it('switches the language on the device only, without leaving the page', async () => {
    const user = userEvent.setup();
    const requests: string[] = [];
    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      requests.push(`${config.method} ${config.url}`);
      throw new Error('No request expected');
    };

    render(
      <QueryClientProvider client={new QueryClient()}>
        <AuthProvider>
          <MemoryRouter initialEntries={[ROUTES.login]}>
            <Routes>
              <Route path={ROUTES.login} element={<SignInPage />} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </QueryClientProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Idioma: Português (Brasil)' }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'English' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Language: English' })).toBeInTheDocument();
    });
    expect(document.documentElement.lang).toBe('en');
    expect(window.localStorage.getItem(localStorageKeys.locale)).toBe('en');
    expect(screen.getByRole('heading', { name: 'Welcome to Poente' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Plan your trip your way.' })).toBeInTheDocument();
    expect(document.title).toBe('Poente — Trip planner');
    expect(requests).toEqual([]);
  });

  it('localizes the existing alert when the rejected sign-in switches language', async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient();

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
          data: {
            error: 'Unauthorized',
            code: 'INVALID_GOOGLE_TOKEN',
            message: 'Google ID token is invalid or expired',
          },
        },
      );
    };

    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <MemoryRouter initialEntries={[ROUTES.login]}>
            <Routes>
              <Route path={ROUTES.login} element={<SignInPage />} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(capturedCallback).not.toBeNull();
    });

    await act(async () => {
      capturedCallback?.({ credential: 'expired-google-token' });
    });

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Não conseguimos confirmar sua conta Google. Tente entrar de novo.',
      );
    });

    await user.click(screen.getByRole('button', { name: 'Idioma: Português (Brasil)' }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'English' }));
    expect(screen.getByRole('alert')).toHaveTextContent('We couldn’t verify your Google account.');
    expect(screen.getByRole('alert')).not.toHaveTextContent(
      'Google ID token is invalid or expired',
    );
  });

  it('redirects already-authenticated users from /login to sanitized next path', async () => {
    const queryClient = new QueryClient();
    saveAuthSession('valid-jwt', {
      id: 'u-1',
      email: 'ana@example.com',
      name: 'Ana Silva',
      pictureUrl: null,
      preferredLocale: null,
    });

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => ({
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

    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <MemoryRouter initialEntries={['/login?next=%2Ftrips%2Fdetails%2F42']}>
            <Routes>
              <Route path={ROUTES.login} element={<SignInPage />} />
              <Route path="/trips/details/:id" element={<div>Viagem Destino</div>} />
              <Route path={ROUTES.home} element={<div>Início</div>} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Viagem Destino')).toBeInTheDocument();
    });
  });

  it('falls back to home when authenticated user visits /login with external next URL', async () => {
    const queryClient = new QueryClient();
    saveAuthSession('valid-jwt', {
      id: 'u-1',
      email: 'ana@example.com',
      name: 'Ana Silva',
      pictureUrl: null,
      preferredLocale: null,
    });

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => ({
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

    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <MemoryRouter initialEntries={['/login?next=https%3A%2F%2Fevil.example.com']}>
            <Routes>
              <Route path={ROUTES.login} element={<SignInPage />} />
              <Route path={ROUTES.home} element={<div>Início Seguro</div>} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Início Seguro')).toBeInTheDocument();
    });
  });

  it('waits for API wakeup and retries /auth/google after a 503 instead of showing an error', async () => {
    const queryClient = new QueryClient();
    let healthChecks = 0;
    let googleSignInCalls = 0;

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.url === '/actuator/health') {
        healthChecks += 1;
        return {
          data: { status: 'UP' },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.url === '/auth/google') {
        googleSignInCalls += 1;
        if (googleSignInCalls === 1) {
          throw new AxiosError(
            'Service Unavailable',
            'ERR_BAD_RESPONSE',
            config,
            {},
            {
              status: 503,
              statusText: 'Service Unavailable',
              headers: new AxiosHeaders(),
              config,
              data: {},
            },
          );
        }
        return {
          data: {
            accessToken: 'poente-jwt-token',
            tokenType: 'Bearer',
            expiresAt: '2026-12-03T10:15:00Z',
            user: {
              id: '550e8400-e29b-41d4-a716-446655440000',
              email: 'ana@example.com',
              name: 'Ana Silva',
              pictureUrl: null,
              preferredLocale: null,
            },
          },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }

      throw new Error(`Unexpected request: ${config.url}`);
    };

    render(
      <QueryClientProvider client={queryClient}>
        <ApiReadinessProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={[ROUTES.login]}>
              <Routes>
                <Route path={ROUTES.login} element={<SignInPage />} />
                <Route element={<RequireAuth />}>
                  <Route path={ROUTES.home} element={<div>Início Logado</div>} />
                </Route>
              </Routes>
            </MemoryRouter>
          </AuthProvider>
        </ApiReadinessProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(capturedCallback).not.toBeNull();
    });

    await act(async () => {
      capturedCallback?.({ credential: 'google-id-token-xyz' });
    });

    await waitFor(() => {
      expect(screen.getByText('Início Logado')).toBeInTheDocument();
    });
    expect(healthChecks).toBeGreaterThanOrEqual(2);
    expect(googleSignInCalls).toBe(2);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('unlocks submission without duplicate alert when API wakeup times out after 503', async () => {
    vi.useFakeTimers();
    const queryClient = new QueryClient();
    let healthCount = 0;

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.url === '/actuator/health') {
        healthCount += 1;
        if (healthCount === 1) {
          return {
            data: { status: 'UP' },
            status: 200,
            statusText: 'OK',
            headers: new AxiosHeaders(),
            config,
          };
        }
        throw new AxiosError('Network Error', 'ERR_NETWORK', config);
      }
      if (config.url === '/auth/google') {
        throw new AxiosError(
          'Service Unavailable',
          'ERR_BAD_RESPONSE',
          config,
          {},
          {
            status: 503,
            statusText: 'Service Unavailable',
            headers: new AxiosHeaders(),
            config,
            data: {},
          },
        );
      }
      throw new Error(`Unexpected request: ${config.url}`);
    };

    render(
      <QueryClientProvider client={queryClient}>
        <ApiReadinessProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={[ROUTES.login]}>
              <Routes>
                <Route path={ROUTES.login} element={<SignInPage />} />
              </Routes>
            </MemoryRouter>
          </AuthProvider>
        </ApiReadinessProvider>
      </QueryClientProvider>,
    );

    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(capturedCallback).not.toBeNull();

    await act(async () => {
      capturedCallback?.({ credential: 'google-id-token-xyz' });
      await vi.advanceTimersByTimeAsync(60_000);
    });

    expect(screen.queryByText('Entrando na sua conta...')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    vi.useRealTimers();
  });
});
