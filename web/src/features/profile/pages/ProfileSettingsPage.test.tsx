// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SignInPage } from '@/features/auth';
import { apiClient } from '@/shared/api/http-client';
import * as runtimeConfig from '@/shared/environment/runtime-config';
import { applyLocale } from '@/shared/i18n';
import { ROUTES } from '@/shared/routes/routes';
import {
  AuthProvider,
  getAccessToken,
  getCachedUser,
  RequireAuth,
  saveAuthSession,
  setAccessToken,
} from '@/shared/session';
import { localStorageKeys } from '@/shared/storage/keys';
import type { UserProfile } from '../api/profile-api';
import { ProfileSettingsPage } from './ProfileSettingsPage';

const emptySavedResponse = (config: InternalAxiosRequestConfig) => ({
  data: { items: [], total: 0, page: 0, size: 20 },
  status: 200,
  statusText: 'OK',
  headers: new AxiosHeaders(),
  config,
});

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
    preferredLocale: null,
  });
}

function renderProfileSettings(guardProfile = false) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, retryDelay: 0 } },
  });
  const profileRoute = { path: ROUTES.profile, element: <ProfileSettingsPage /> };
  const router = createMemoryRouter(
    [
      { path: ROUTES.home, element: <div>Painel Principal</div> },
      { path: ROUTES.login, element: <SignInPage /> },
      guardProfile ? { element: <RequireAuth />, children: [profileRoute] } : profileRoute,
    ],
    { initialEntries: [ROUTES.profile] },
  );

  render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </QueryClientProvider>,
  );
  return { queryClient, router };
}

async function setupAccountDeletion({
  wrongAccount = false,
  unavailableProfile = false,
}: { wrongAccount?: boolean; unavailableProfile?: boolean } = {}) {
  setupAuthSession();
  vi.spyOn(runtimeConfig, 'getRuntimeConfig').mockReturnValue({
    appUrl: 'http://localhost:3000',
    apiBaseUrl: 'http://localhost:8080',
    googleClientId: 'test-client',
  });
  const initialize = vi.fn();
  vi.stubGlobal('google', {
    accounts: {
      id: {
        initialize,
        renderButton(parent: HTMLElement) {
          const button = document.createElement('button');
          const { callback, nonce } = initialize.mock.lastCall![0];
          button.textContent = 'Entrar com o Google';
          button.onclick = () => callback({ credential: `token-${nonce}` });
          parent.append(button);
        },
      },
    },
  });

  const deletion = vi.fn();
  let challengeCount = 0;
  apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    if (config.url === '/profile/saved-travelers') return emptySavedResponse(config);
    function response(data: unknown, status = 200) {
      return { data, status, statusText: String(status), headers: new AxiosHeaders(), config };
    }
    switch (config.url) {
      case '/auth/me':
        return response({
          id: 'u-1',
          email: 'ana@example.com',
          name: 'Ana Silva',
          pictureUrl: null,
          preferredLocale: null,
        });
      case '/profile':
        if (unavailableProfile) throw new AxiosError('Network Error', 'ERR_NETWORK', config);
        return response(EXISTING_PROFILE);
      case '/auth/me/deletion/challenge':
        return response({ nonce: `challenge-${++challengeCount}` });
      case '/auth/me/deletion':
        deletion(JSON.parse(config.data as string), config.headers.get('Authorization'));
        if (wrongAccount) {
          wrongAccount = false;
          throw new AxiosError(
            'Forbidden',
            'ERR_BAD_REQUEST',
            config,
            undefined,
            response({ code: 'GOOGLE_ACCOUNT_MISMATCH' }, 403),
          );
        }
        return response(undefined, 204);
      default:
        throw new Error(`Unexpected request: ${config.method} ${config.url}`);
    }
  };
  return { deletion, initialize, ...renderProfileSettings(true) };
}

function setupLanguageSettings(failSave = false) {
  setupAuthSession();
  const saves: unknown[] = [];
  apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    const response = (data: unknown, status = 200) => ({
      data,
      status,
      statusText: String(status),
      headers: new AxiosHeaders(),
      config,
    });
    const account = { id: 'u-1', email: 'ana@example.com', name: 'Ana Silva', pictureUrl: null };
    if (config.url === '/auth/me') return response({ ...account, preferredLocale: 'pt-BR' });
    if (config.url === '/profile') return response(EXISTING_PROFILE);
    if (config.url === '/profile/saved-travelers') {
      return response({
        page: 0,
        size: 20,
        total: 1,
        items: [
          {
            id: 'saved-1',
            details: {
              name: 'Conceição',
              ageGroup: 'adult',
              preferredPace: 'relaxed',
              travelInterests: ['Gastronomia', 'Mercados locais'],
              notes: 'Preferir pausas',
            },
          },
        ],
      });
    }
    if (config.method === 'put' && config.url === '/auth/me/locale') {
      const body = JSON.parse(config.data as string) as { preferredLocale: string };
      saves.push(body);
      if (failSave) {
        failSave = false;
        throw new AxiosError('Network Error', 'ERR_NETWORK', config);
      }
      return response({ ...account, preferredLocale: body.preferredLocale });
    }
    throw new Error(`Unexpected request: ${config.method} ${config.url}`);
  };
  const rendered = renderProfileSettings(true);
  return { saves, ...rendered };
}

beforeEach(() => {
  applyLocale('pt-BR');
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
  vi.restoreAllMocks();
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
      if (config.url === '/profile/saved-travelers') return emptySavedResponse(config);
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

    const preferences = await screen.findByRole('heading', {
      name: 'Interesses e ritmo',
    });
    expect(preferences).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Dados e mobilidade' })).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Equilibrado/i })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Dados e mobilidade' }));
    expect(screen.getByLabelText('Data de nascimento (opcional)')).toHaveValue('1992-06-15');
    expect(screen.getByRole('radio', { name: /Caminhadas curtas/i })).toBeChecked();
    expect(preferences).not.toBeVisible();
  });

  it('saves updated preferences and resets dirty state', async () => {
    const user = userEvent.setup();
    let capturedPayload: unknown = null;
    setupAuthSession();

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.url === '/profile/saved-travelers') return emptySavedResponse(config);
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

    await user.click(await screen.findByRole('button', { name: 'Natureza' }));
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

    await user.click(screen.getByRole('link', { name: 'Voltar às minhas viagens' }));
    await waitFor(() => {
      expect(screen.getByText('Painel Principal')).toBeInTheDocument();
    });
  });

  it('guards unsaved changes with ConfirmDialog when navigating away', async () => {
    const user = userEvent.setup();
    setupAuthSession();

    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.url === '/profile/saved-travelers') return emptySavedResponse(config);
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

    await user.click(await screen.findByRole('button', { name: 'Praias' }));
    await user.click(screen.getByRole('link', { name: 'Voltar às minhas viagens' }));

    await waitFor(() => {
      expect(screen.getByText('Descartar alterações?')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Continuar editando' }));
    expect(screen.getByRole('heading', { name: 'Configurações' })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Voltar às minhas viagens' }));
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
      if (config.url === '/profile/saved-travelers') return emptySavedResponse(config);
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

    await user.click(await screen.findByRole('button', { name: 'Limpar ritmo' }));
    expect(screen.getByRole('radio', { name: /Equilibrado/i })).not.toBeChecked();

    await user.click(screen.getByRole('button', { name: 'Descartar alterações' }));
    expect(screen.getByRole('radio', { name: /Equilibrado/i })).toBeChecked();

    await user.click(screen.getByRole('button', { name: 'Natureza' }));
    await user.click(screen.getByRole('button', { name: 'Salvar preferências' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível conectar ao servidor');
    });
  });

  it('switches the language at once and saves it on the account', async () => {
    const user = userEvent.setup();
    const { saves, router } = setupLanguageSettings();

    await user.click(await screen.findByRole('button', { name: 'Idioma' }));
    expect(router.state.location.hash).toBe('#language');
    await user.click(screen.getByRole('button', { name: 'Idioma: Português (Brasil)' }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'English' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Language changed to English.');
    expect(saves).toEqual([{ preferredLocale: 'en' }]);
    expect(document.documentElement.lang).toBe('en');
    expect(window.localStorage.getItem(localStorageKeys.locale)).toBe('en');
    expect(getCachedUser()?.preferredLocale).toBe('en');
    expect(router.state.location.pathname).toBe(ROUTES.profile);
    expect(router.state.location.hash).toBe('#language');
    expect(document.title).toBe('My profile · Poente');
    await user.click(screen.getByRole('button', { name: 'Interests and pace' }));
    expect(router.state.location.hash).toBe('#preferences');
    expect(screen.getByRole('button', { name: 'Culture and museums' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('radio', { name: /Balanced/ })).toBeChecked();

    await user.click(screen.getByRole('button', { name: 'Saved travelers' }));
    expect(router.state.location.hash).toBe('#saved-travelers');
    expect(await screen.findByRole('link', { name: 'Edit Conceição' })).toHaveAttribute(
      'href',
      ROUTES.savedTravelerEdit('saved-1'),
    );
    expect(
      screen.getByText('Ages 18–59 · Relaxed · Food and dining, Mercados locais · Preferir pausas'),
    ).toBeInTheDocument();
  });

  it('keeps the new language and offers a retry when saving it fails', async () => {
    const user = userEvent.setup();
    const { saves } = setupLanguageSettings(true);

    await user.click(await screen.findByRole('button', { name: 'Idioma' }));
    await user.click(screen.getByRole('button', { name: 'Idioma: Português (Brasil)' }));
    await user.click(await screen.findByRole('menuitemradio', { name: 'English' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "We couldn't save the language to your account.",
    );
    expect(document.documentElement.lang).toBe('en');

    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Language changed to English.');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(saves).toEqual([{ preferredLocale: 'en' }, { preferredLocale: 'en' }]);
  });

  it('shows affected data and keeps the account on cancellation before or after Google', async () => {
    const user = userEvent.setup();
    const { deletion, initialize } = await setupAccountDeletion();
    await user.click(await screen.findByRole('button', { name: 'Conta' }));
    const open = await screen.findByRole('button', { name: 'Excluir conta' });

    await user.click(open);
    expect(screen.getByRole('dialog', { name: 'Excluir conta' })).toHaveAccessibleDescription(
      /perfil, suas viagens e suas atividades/,
    );
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(open).toHaveFocus();

    await user.click(open);
    const google = await screen.findByRole('button', { name: 'Entrar com o Google' });
    const confirm = screen.getByRole('button', { name: 'Excluir conta definitivamente' });
    expect(confirm).toBeDisabled();
    expect(initialize).toHaveBeenLastCalledWith(
      expect.objectContaining({ nonce: 'challenge-2', auto_select: false }),
    );
    await user.click(google);
    expect(confirm).toBeEnabled();
    expect(deletion).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(deletion).not.toHaveBeenCalled();
    expect(getAccessToken()).toBe('valid-jwt');
  });

  it('reports a different Google account and requires a new challenge before retrying', async () => {
    const user = userEvent.setup();
    const { deletion, initialize } = await setupAccountDeletion({
      wrongAccount: true,
      unavailableProfile: true,
    });

    expect(await screen.findByText('Não foi possível carregar seu perfil')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Conta' }));
    await user.click(await screen.findByRole('button', { name: 'Excluir conta' }));
    await user.click(await screen.findByRole('button', { name: 'Entrar com o Google' }));
    await user.click(screen.getByRole('button', { name: 'Excluir conta definitivamente' }));

    const dialog = within(screen.getByRole('dialog'));
    expect(await dialog.findByRole('alert')).toHaveTextContent(/mesma conta Google/);
    expect(getAccessToken()).toBe('valid-jwt');
    expect(screen.getByRole('button', { name: 'Excluir conta definitivamente' })).toBeDisabled();
    await user.click(dialog.getByRole('button', { name: 'Tentar novamente' }));
    await screen.findByRole('button', { name: 'Entrar com o Google' });
    expect(initialize).toHaveBeenLastCalledWith(expect.objectContaining({ nonce: 'challenge-2' }));
    expect(deletion).toHaveBeenCalledTimes(1);
  });

  it('clears the session and query cache and returns to login after confirming deletion', async () => {
    const user = userEvent.setup();
    const { deletion, queryClient, router } = await setupAccountDeletion();
    deletion.mockImplementationOnce(() => setAccessToken('new-jwt-for-the-same-account'));
    await user.click(await screen.findByRole('button', { name: 'Praias' }));
    await user.click(screen.getByRole('button', { name: 'Conta' }));
    expect(router.state.location.hash).toBe('#account');
    expect(screen.queryByRole('button', { name: 'Praias' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Interesses e ritmo' }));
    expect(screen.getByRole('button', { name: 'Praias' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Conta' }));
    queryClient.setQueryData(['owned-data'], ['viagem']);
    await user.click(screen.getByRole('button', { name: 'Excluir conta' }));
    await user.click(await screen.findByRole('button', { name: 'Entrar com o Google' }));
    await user.click(screen.getByRole('button', { name: 'Excluir conta definitivamente' }));

    expect(await screen.findByText('Bem-vindo ao Poente')).toBeInTheDocument();
    expect(router.state.location.search).toBe('');
    expect(deletion).toHaveBeenCalledExactlyOnceWith(
      { idToken: 'token-challenge-1', confirmed: true },
      'Bearer valid-jwt',
    );
    expect(getAccessToken()).toBeNull();
    expect(getCachedUser()).toBeNull();
    expect(queryClient.getQueryData(['owned-data'])).toBeUndefined();
  });
});
