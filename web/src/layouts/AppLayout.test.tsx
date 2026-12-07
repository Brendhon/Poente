// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { apiClient, setUnauthorizedHandler } from '@/shared/api/http-client';
import { ROUTES } from '@/shared/routes/routes';
import { AuthProvider, getAccessToken, RequireAuth, saveAuthSession } from '@/shared/session';
import { AppLayout } from './AppLayout';

const originalAdapter = apiClient.defaults.adapter;

const ONBOARDED_PROFILE = {
  birthDate: null,
  mobilityAccessibility: 'none',
  mobilityAccessibilityNote: null,
  travelInterests: [],
  preferredPace: null,
  onboardingCompletedAt: '2026-11-27T10:00:00Z',
  onboardingSkippedAt: null,
};

const FIRST_ACCESS_PROFILE = {
  birthDate: null,
  mobilityAccessibility: 'none',
  mobilityAccessibilityNote: null,
  travelInterests: [],
  preferredPace: null,
  onboardingCompletedAt: null,
  onboardingSkippedAt: null,
};

function renderShell(initialEntry: string = ROUTES.home) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, retryDelay: 0 } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter initialEntries={[initialEntry]}>
          <Routes>
            <Route path={ROUTES.login} element={<div>Tela de Login</div>} />
            <Route element={<RequireAuth />}>
              <Route element={<AppLayout />}>
                <Route path={ROUTES.home} element={<div>Painel Principal</div>} />
                <Route path={ROUTES.onboarding} element={<div>Tela de Onboarding</div>} />
                <Route path={ROUTES.profile} element={<div>Tela de Perfil</div>} />
              </Route>
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  apiClient.defaults.adapter = originalAdapter;
  setUnauthorizedHandler(null);
  window.localStorage.clear();
});

describe('AppLayout', () => {
  it('opens the avatar menu, navigates to profile settings, and signs out', async () => {
    const user = userEvent.setup();

    saveAuthSession('valid-jwt', {
      id: 'u-1',
      email: 'ana@example.com',
      name: 'Ana Silva',
      pictureUrl: null,
      preferredLocale: null,
    });

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.url === '/profile') {
        return {
          data: ONBOARDED_PROFILE,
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

    renderShell();

    await waitFor(() => {
      expect(screen.getByText('Painel Principal')).toBeInTheDocument();
    });

    expect(screen.getByRole('link', { name: 'Poente' })).toHaveAttribute('href', ROUTES.home);
    expect(document.querySelector('img[src="/logo.svg"]')).not.toBeNull();
    const avatar = screen.getByRole('button', { name: 'Menu da conta de Ana Silva' });
    expect(avatar.querySelector('[data-initials]')).toHaveAttribute('data-initials', 'AS');
    expect(avatar).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    avatar.focus();
    await user.keyboard('{Enter}');
    const menu = await screen.findByRole('menu');
    expect(within(menu).getByText('Ana Silva')).toBeInTheDocument();
    expect(within(menu).getByText('ana@example.com')).toBeInTheDocument();
    const settings = within(menu).getByRole('menuitem', { name: 'Configurações do perfil' });
    expect(settings).toHaveAttribute('href', ROUTES.profile);
    await waitFor(() => expect(settings).toHaveFocus());
    await user.keyboard('{ArrowDown}');
    expect(within(menu).getByRole('menuitem', { name: 'Sair' })).toHaveFocus();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(avatar).toHaveFocus());
    expect(avatar).toHaveAttribute('aria-expanded', 'false');

    await user.click(avatar);
    await user.click(screen.getByRole('menuitem', { name: 'Configurações do perfil' }));

    await waitFor(() => {
      expect(screen.getByText('Tela de Perfil')).toBeInTheDocument();
    });

    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    await user.click(avatar);
    expect(screen.getByRole('menuitem', { name: 'Configurações do perfil' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await user.click(screen.getByRole('menuitem', { name: 'Sair' }));

    await waitFor(() => {
      expect(screen.getByText('Tela de Login')).toBeInTheDocument();
    });
    expect(getAccessToken()).toBeNull();
  });

  it('renders avatar image with referrerPolicy="no-referrer" and falls back to initials on error', async () => {
    saveAuthSession('valid-jwt', {
      id: 'u-1',
      email: 'ana@example.com',
      name: 'Ana Silva',
      pictureUrl: 'https://lh3.googleusercontent.com/a/avatar',
      preferredLocale: null,
    });

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.url === '/profile') {
        return {
          data: ONBOARDED_PROFILE,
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
          pictureUrl: 'https://lh3.googleusercontent.com/a/avatar',
          preferredLocale: null,
        },
        status: 200,
        statusText: 'OK',
        headers: new AxiosHeaders(),
        config,
      };
    };

    renderShell();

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
      const avatar = screen.getByRole('button', { name: 'Menu da conta de Ana Silva' });
      expect(avatar.querySelector('[data-initials]')).toHaveAttribute('data-initials', 'AS');
    });
  });

  it('redirects first-access user to /onboarding when profile has not been completed or skipped', async () => {
    saveAuthSession('valid-jwt', {
      id: 'u-1',
      email: 'ana@example.com',
      name: 'Ana Silva',
      pictureUrl: null,
      preferredLocale: null,
    });

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.url === '/profile') {
        return {
          data: FIRST_ACCESS_PROFILE,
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

    renderShell();

    await waitFor(() => {
      expect(screen.getByText('Tela de Onboarding')).toBeInTheDocument();
    });
  });

  it('does not block dashboard access when GET /profile fails', async () => {
    saveAuthSession('valid-jwt', {
      id: 'u-1',
      email: 'ana@example.com',
      name: 'Ana Silva',
      pictureUrl: null,
      preferredLocale: null,
    });

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.url === '/profile') {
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

    renderShell();

    await waitFor(() => {
      expect(screen.getByText('Painel Principal')).toBeInTheDocument();
    });
  });
});
