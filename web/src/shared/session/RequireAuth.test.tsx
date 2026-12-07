// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { apiClient, setUnauthorizedHandler } from '@/shared/api/http-client';
import { ROUTES } from '@/shared/routes/routes';
import { AuthProvider } from './AuthProvider';
import { getAccessToken, saveAuthSession } from './auth-session';
import { RequireAuth } from './RequireAuth';

const originalAdapter = apiClient.defaults.adapter;

afterEach(() => {
  cleanup();
  apiClient.defaults.adapter = originalAdapter;
  setUnauthorizedHandler(null);
  window.localStorage.clear();
});

function LoginSpy() {
  const location = useLocation();
  return <div data-testid="login-location">{`${location.pathname}${location.search}`}</div>;
}

describe('RequireAuth', () => {
  it('redirects unauthenticated visitors to /login preserving next path and query', async () => {
    const queryClient = new QueryClient();

    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <MemoryRouter initialEntries={['/trips/details/42?tab=notes']}>
            <Routes>
              <Route path={ROUTES.login} element={<LoginSpy />} />
              <Route element={<RequireAuth />}>
                <Route path="/trips/details/:id" element={<div>Protected Trip</div>} />
              </Route>
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('login-location')).toHaveTextContent(
        '/login?next=%2Ftrips%2Fdetails%2F42%3Ftab%3Dnotes',
      );
    });
  });

  it('renders protected child route when session is validated', async () => {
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
          <MemoryRouter initialEntries={['/trips/details/42']}>
            <Routes>
              <Route path={ROUTES.login} element={<LoginSpy />} />
              <Route element={<RequireAuth />}>
                <Route path="/trips/details/:id" element={<div>Protected Trip</div>} />
              </Route>
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Protected Trip')).toBeInTheDocument();
    });
  });

  it('shows retryable error state on network failure during bootstrap and recovers on retry', async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient();
    saveAuthSession('valid-jwt', {
      id: 'u-1',
      email: 'ana@example.com',
      name: 'Ana Silva',
      pictureUrl: null,
      preferredLocale: null,
    });

    let shouldFail = true;
    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (shouldFail) {
        throw new AxiosError('Network Error', 'ERR_NETWORK', config);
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
        <AuthProvider>
          <MemoryRouter initialEntries={['/trips/details/42']}>
            <Routes>
              <Route path={ROUTES.login} element={<LoginSpy />} />
              <Route element={<RequireAuth />}>
                <Route path="/trips/details/:id" element={<div>Protected Trip</div>} />
              </Route>
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível validar sua sessão');
    });

    shouldFail = false;
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    await waitFor(() => {
      expect(screen.getByText('Protected Trip')).toBeInTheDocument();
    });
  });

  it('allows signing out from bootstrap error state to reach login', async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient();
    saveAuthSession('valid-jwt', {
      id: 'u-1',
      email: 'ana@example.com',
      name: 'Ana Silva',
      pictureUrl: null,
      preferredLocale: null,
    });

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      throw new AxiosError('Network Error', 'ERR_NETWORK', config);
    };

    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <MemoryRouter initialEntries={['/trips/details/42']}>
            <Routes>
              <Route path={ROUTES.login} element={<LoginSpy />} />
              <Route element={<RequireAuth />}>
                <Route path="/trips/details/:id" element={<div>Protected Trip</div>} />
              </Route>
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Ir para o login' })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Ir para o login' }));

    await waitFor(() => {
      expect(screen.getByTestId('login-location')).toHaveTextContent(
        '/login?next=%2Ftrips%2Fdetails%2F42',
      );
    });
    expect(getAccessToken()).toBeNull();
  });
});
