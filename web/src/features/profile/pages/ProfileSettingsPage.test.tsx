// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '@/shared/api/http-client';
import { ROUTES } from '@/shared/routes/routes';
import { AuthProvider, saveAuthSession } from '@/shared/session';
import type { UserProfile } from '../api/profile-api';
import { ProfileSettingsPage } from './ProfileSettingsPage';

const originalAdapter = apiClient.defaults.adapter;
const OriginalRequest = globalThis.Request;

const EXISTING_PROFILE: UserProfile = {
  birthDate: '1992-06-15',
  mobilityAccessibility: 'limited_walking',
  mobilityAccessibilityNote: 'Preferir elevadores',
  travelInterests: ['culture', 'gastronomy'],
  preferredPace: 'balanced',
  onboardingCompletedAt: '2026-11-27T10:00:00Z',
  onboardingSkippedAt: null,
};

function setupAuthSession() {
  saveAuthSession('valid-jwt', {
    id: 'u-1',
    email: 'ana@example.com',
    name: 'Ana Silva',
    pictureUrl: null,
  });
}

function renderProfileSettings() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, retryDelay: 0 } },
  });
  const router = createMemoryRouter(
    [
      { path: ROUTES.home, element: <div>Painel Principal</div> },
      { path: ROUTES.profile, element: <ProfileSettingsPage /> },
    ],
    { initialEntries: [ROUTES.profile] },
  );

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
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
  vi.unstubAllGlobals();
  apiClient.defaults.adapter = originalAdapter;
  window.localStorage.clear();
});

describe('ProfileSettingsPage', () => {
  it('shows loading skeleton, error retry state, and loads existing profile', async () => {
    const user = userEvent.setup();
    let shouldFail = true;
    setupAuthSession();

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.url === '/auth/me') {
        return {
          data: { id: 'u-1', email: 'ana@example.com', name: 'Ana Silva', pictureUrl: null },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.url === '/profile' && config.method === 'get') {
        if (shouldFail) {
          throw new AxiosError('Network Error', 'ERR_NETWORK', config);
        }
        return {
          data: EXISTING_PROFILE,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    };

    renderProfileSettings();

    expect(screen.getByRole('status', { name: 'Carregando perfil' })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Não foi possível carregar seu perfil')).toBeInTheDocument();
    });

    shouldFail = false;
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Meu perfil' })).toBeInTheDocument();
    });

    expect(screen.getByLabelText('Data de nascimento (opcional)')).toHaveValue('1992-06-15');
    expect(screen.getByRole('radio', { name: /Caminhadas curtas/i })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Cultura e museus' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('radio', { name: /Equilibrado/i })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  it('saves updated preferences and resets dirty state', async () => {
    const user = userEvent.setup();
    let capturedPayload: unknown = null;
    setupAuthSession();

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.url === '/auth/me') {
        return {
          data: { id: 'u-1', email: 'ana@example.com', name: 'Ana Silva', pictureUrl: null },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.url === '/profile' && config.method === 'get') {
        return {
          data: EXISTING_PROFILE,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.url === '/profile' && config.method === 'put') {
        capturedPayload = JSON.parse(config.data as string);
        return {
          data: {
            ...(capturedPayload as Record<string, unknown>),
            onboardingCompletedAt: '2026-11-27T10:00:00Z',
            onboardingSkippedAt: null,
          },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    };

    renderProfileSettings();

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Meu perfil' })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Natureza' }));
    await user.click(screen.getByRole('radio', { name: /Tranquilo/i }));
    await user.click(screen.getByRole('button', { name: 'Salvar preferências' }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(
        'Preferências de perfil salvas com sucesso.',
      );
    });

    expect(capturedPayload).toEqual({
      birthDate: '1992-06-15',
      mobilityAccessibility: 'limited_walking',
      mobilityAccessibilityNote: 'Preferir elevadores',
      travelInterests: ['culture', 'gastronomy', 'nature'],
      preferredPace: 'relaxed',
    });

    await user.click(screen.getByRole('link', { name: 'Voltar às viagens' }));
    await waitFor(() => {
      expect(screen.getByText('Painel Principal')).toBeInTheDocument();
    });
  });

  it('guards unsaved changes with ConfirmDialog when navigating away', async () => {
    const user = userEvent.setup();
    setupAuthSession();

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.url === '/auth/me') {
        return {
          data: { id: 'u-1', email: 'ana@example.com', name: 'Ana Silva', pictureUrl: null },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.url === '/profile' && config.method === 'get') {
        return {
          data: EXISTING_PROFILE,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    };

    renderProfileSettings();

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Meu perfil' })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Praias' }));
    await user.click(screen.getByRole('link', { name: 'Voltar às viagens' }));

    await waitFor(() => {
      expect(screen.getByText('Descartar alterações?')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Continuar editando' }));
    expect(screen.getByRole('heading', { name: 'Meu perfil' })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Voltar às viagens' }));
    await waitFor(() => {
      expect(screen.getByText('Descartar alterações?')).toBeInTheDocument();
    });
    await user.click(screen.getByRole('button', { name: 'Sair sem salvar' }));

    await waitFor(() => {
      expect(screen.getByText('Painel Principal')).toBeInTheDocument();
    });
  });

  it('clears pace, discards changes, and shows inline error alert when PUT fails', async () => {
    const user = userEvent.setup();
    setupAuthSession();

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.url === '/auth/me') {
        return {
          data: { id: 'u-1', email: 'ana@example.com', name: 'Ana Silva', pictureUrl: null },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.url === '/profile' && config.method === 'get') {
        return {
          data: EXISTING_PROFILE,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.url === '/profile' && config.method === 'put') {
        throw new AxiosError('Network Error', 'ERR_NETWORK', config);
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    };

    renderProfileSettings();

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Meu perfil' })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Limpar ritmo' }));
    expect(screen.getByRole('radio', { name: /Equilibrado/i })).toHaveAttribute(
      'aria-checked',
      'false',
    );

    await user.click(screen.getByRole('button', { name: 'Descartar alterações' }));
    expect(screen.getByRole('radio', { name: /Equilibrado/i })).toHaveAttribute(
      'aria-checked',
      'true',
    );

    await user.click(screen.getByRole('button', { name: 'Natureza' }));
    await user.click(screen.getByRole('button', { name: 'Salvar preferências' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível conectar ao servidor');
    });
  });
});
