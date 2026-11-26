// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { apiClient, setUnauthorizedHandler } from '@/shared/api/http-client';
import { ROUTES } from '@/shared/routes/routes';
import { AuthProvider, getAccessToken, RequireAuth, saveAuthSession } from '@/shared/session';
import { AppLayout } from './AppLayout';

const originalAdapter = apiClient.defaults.adapter;

afterEach(() => {
  cleanup();
  apiClient.defaults.adapter = originalAdapter;
  setUnauthorizedHandler(null);
  window.localStorage.clear();
});

describe('AppLayout', () => {
  it('renders authenticated user info and signs out when clicking Sair', async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient();

    saveAuthSession('valid-jwt', {
      id: 'u-1',
      email: 'ana@example.com',
      name: 'Ana Silva',
      pictureUrl: null,
    });

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => ({
      data: {
        id: 'u-1',
        email: 'ana@example.com',
        name: 'Ana Silva',
        pictureUrl: null,
      },
      status: 200,
      statusText: 'OK',
      headers: new AxiosHeaders(),
      config,
    });

    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <MemoryRouter initialEntries={[ROUTES.home]}>
            <Routes>
              <Route path={ROUTES.login} element={<div>Tela de Login</div>} />
              <Route element={<RequireAuth />}>
                <Route element={<AppLayout />}>
                  <Route path={ROUTES.home} element={<div>Painel Principal</div>} />
                </Route>
              </Route>
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Painel Principal')).toBeInTheDocument();
    });

    expect(screen.getByRole('link', { name: 'Poente' })).toHaveAttribute('href', ROUTES.home);
    expect(document.querySelector('img[src="/logo.svg"]')).not.toBeNull();
    expect(screen.getAllByText('Ana Silva').length).toBeGreaterThan(0);
    expect(screen.getByText('AS')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Sair da conta' }));

    await waitFor(() => {
      expect(screen.getByText('Tela de Login')).toBeInTheDocument();
    });
    expect(getAccessToken()).toBeNull();
  });

  it('renders avatar image with referrerPolicy="no-referrer" and falls back to initials on error', async () => {
    const queryClient = new QueryClient();

    saveAuthSession('valid-jwt', {
      id: 'u-1',
      email: 'ana@example.com',
      name: 'Ana Silva',
      pictureUrl: 'https://lh3.googleusercontent.com/a/avatar',
    });

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => ({
      data: {
        id: 'u-1',
        email: 'ana@example.com',
        name: 'Ana Silva',
        pictureUrl: 'https://lh3.googleusercontent.com/a/avatar',
      },
      status: 200,
      statusText: 'OK',
      headers: new AxiosHeaders(),
      config,
    });

    render(
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <MemoryRouter initialEntries={[ROUTES.home]}>
            <Routes>
              <Route element={<RequireAuth />}>
                <Route element={<AppLayout />}>
                  <Route path={ROUTES.home} element={<div>Painel Principal</div>} />
                </Route>
              </Route>
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Painel Principal')).toBeInTheDocument();
    });

    const avatarImg = document.querySelector<HTMLImageElement>(
      'img[src="https://lh3.googleusercontent.com/a/avatar"]',
    );
    expect(avatarImg).not.toBeNull();
    expect(avatarImg).toHaveAttribute('referrerpolicy', 'no-referrer');

    fireEvent.error(avatarImg!);

    await waitFor(() => {
      expect(screen.getByText('AS')).toBeInTheDocument();
    });
  });
});
