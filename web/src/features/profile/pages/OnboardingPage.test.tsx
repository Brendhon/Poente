// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { createMemoryRouter, Link, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '@/shared/api/http-client';
import { ROUTES } from '@/shared/routes/routes';
import { AuthProvider, saveAuthSession } from '@/shared/session';
import type { UserProfile } from '../api/profile-api';
import { OnboardingPage } from './OnboardingPage';

const originalAdapter = apiClient.defaults.adapter;
const OriginalRequest = globalThis.Request;

const EMPTY_PROFILE: UserProfile = {
  birthDate: null,
  mobilityAccessibility: 'none',
  mobilityAccessibilityNote: null,
  travelInterests: [],
  preferredPace: null,
  onboardingCompletedAt: null,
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

function renderOnboarding(initialState?: { from?: string }) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, retryDelay: 0 } },
  });
  const router = createMemoryRouter(
    [
      { path: ROUTES.home, element: <div>Painel Principal</div> },
      { path: ROUTES.tripNew, element: <div>Nova Viagem</div> },
      {
        path: ROUTES.onboarding,
        element: (
          <div>
            <Link to={ROUTES.home}>Ir ao início</Link>
            <OnboardingPage />
          </div>
        ),
      },
    ],
    {
      initialEntries: [{ pathname: ROUTES.onboarding, state: initialState }],
    },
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

describe('OnboardingPage', () => {
  it('completes the 3-step onboarding flow, preserves selections when going back, and navigates to dashboard', async () => {
    const user = userEvent.setup();
    let capturedPutPayload: unknown = null;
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
          data: EMPTY_PROFILE,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.url === '/profile' && config.method === 'put') {
        capturedPutPayload = JSON.parse(config.data as string);
        return {
          data: {
            ...(capturedPutPayload as Record<string, unknown>),
            onboardingCompletedAt: '2026-11-27T18:00:00Z',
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

    renderOnboarding();

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Sobre você e sua mobilidade' }),
      ).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText('Data de nascimento (opcional)'), '2099-01-01');
    await user.click(screen.getByRole('button', { name: 'Próximo' }));

    await waitFor(() => {
      expect(
        screen.getByText('A data de nascimento não pode estar no futuro.'),
      ).toBeInTheDocument();
    });
    expect(
      screen.getByRole('heading', { name: 'Sobre você e sua mobilidade' }),
    ).toBeInTheDocument();

    const birthInput = screen.getByLabelText('Data de nascimento (opcional)');
    expect(birthInput).toHaveFocus();
    await user.clear(birthInput);
    await user.type(birthInput, '1992-06-15');
    await user.click(screen.getByRole('radio', { name: /Caminhadas curtas/i }));
    await user.type(
      screen.getByLabelText('Observação sobre mobilidade ou acessibilidade (opcional)'),
      'Preferir pausas',
    );
    await user.click(screen.getByRole('button', { name: 'Próximo' }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'O que você mais gosta nas viagens' }),
      ).toBeInTheDocument();
    });

    expect(
      screen.getByRole('heading', { name: 'O que você mais gosta nas viagens' }),
    ).toHaveFocus();
    expect(screen.getByText('Passo 2 de 3')).toHaveAttribute('aria-live', 'polite');
    await user.click(screen.getByRole('button', { name: 'Gastronomia' }));
    await user.click(screen.getByRole('button', { name: 'Cultura e museus' }));
    await user.click(screen.getByRole('button', { name: 'Voltar' }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Sobre você e sua mobilidade' }),
      ).toBeInTheDocument();
    });
    expect(screen.getByLabelText('Data de nascimento (opcional)')).toHaveValue('1992-06-15');

    await user.click(screen.getByRole('button', { name: 'Próximo' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Gastronomia' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    });
    await user.click(screen.getByRole('button', { name: 'Próximo' }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Qual ritmo combina com seu dia' }),
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole('radio', { name: /Equilibrado/i }));
    await user.click(screen.getByRole('button', { name: 'Concluir perfil' }));

    await waitFor(() => {
      expect(screen.getByText('Painel Principal')).toBeInTheDocument();
    });

    expect(capturedPutPayload).toEqual({
      birthDate: '1992-06-15',
      mobilityAccessibility: 'limited_walking',
      mobilityAccessibilityNote: 'Preferir pausas',
      travelInterests: ['gastronomy', 'culture'],
      preferredPace: 'balanced',
      onboardingAction: 'complete',
    });
  });

  it('allows skipping onboarding at any step and navigates to intended route', async () => {
    const user = userEvent.setup();
    let capturedPutPayload: unknown = null;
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
          data: EMPTY_PROFILE,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      if (config.url === '/profile' && config.method === 'put') {
        capturedPutPayload = JSON.parse(config.data as string);
        return {
          data: {
            ...EMPTY_PROFILE,
            onboardingSkippedAt: '2026-11-27T18:00:00Z',
          },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    };

    renderOnboarding({ from: ROUTES.tripNew });

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Sobre você e sua mobilidade' }),
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Pular por agora' }));

    await waitFor(() => {
      expect(screen.getByText('Nova Viagem')).toBeInTheDocument();
    });

    expect(capturedPutPayload).toEqual({
      birthDate: null,
      mobilityAccessibility: 'none',
      mobilityAccessibilityNote: null,
      travelInterests: [],
      preferredPace: null,
      onboardingAction: 'skip',
    });
  });

  it('guards unsaved onboarding edits when navigating away and redirects if already onboarded', async () => {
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
          data: EMPTY_PROFILE,
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    };

    renderOnboarding();

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Sobre você e sua mobilidade' }),
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole('radio', { name: /Cadeira de rodas/i }));
    await user.click(screen.getByRole('link', { name: 'Ir ao início' }));

    await waitFor(() => {
      expect(screen.getByText('Sair do onboarding?')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Sair sem salvar' }));
    await waitFor(() => {
      expect(screen.getByText('Painel Principal')).toBeInTheDocument();
    });
  });

  it('redirects away when profile is already onboarded and handles initial load error with retry', async () => {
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
          data: {
            ...EMPTY_PROFILE,
            onboardingCompletedAt: '2026-11-27T18:00:00Z',
          },
          status: 200,
          statusText: 'OK',
          headers: new AxiosHeaders(),
          config,
        };
      }
      throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    };

    renderOnboarding();

    await waitFor(() => {
      expect(screen.getByText('Não foi possível carregar seu perfil')).toBeInTheDocument();
    });

    shouldFail = false;
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    await waitFor(() => {
      expect(screen.getByText('Painel Principal')).toBeInTheDocument();
    });
  });

  it('shows inline error alert if completing onboarding fails', async () => {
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
          data: EMPTY_PROFILE,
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

    renderOnboarding();

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Sobre você e sua mobilidade' }),
      ).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Pular por agora' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível conectar ao servidor');
    });
  });
});
