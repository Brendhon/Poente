// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyLocale, DEFAULT_LOCALE } from '@/shared/i18n';
import { GIS_SCRIPT_SRC } from '../model/google-identity';
import { GoogleSignInButton } from './GoogleSignInButton';

type GoogleWindow = Window & {
  google?: {
    accounts?: {
      id?: {
        initialize: ReturnType<typeof vi.fn>;
        renderButton: ReturnType<typeof vi.fn>;
        disableAutoSelect: ReturnType<typeof vi.fn>;
      };
    };
  };
};

afterEach(() => {
  cleanup();
  applyLocale(DEFAULT_LOCALE);
  delete (window as GoogleWindow).google;
  document.querySelectorAll(`script[src="${GIS_SCRIPT_SRC}"]`).forEach((el) => el.remove());
});

describe('GoogleSignInButton', () => {
  it('shows error alert when GIS script fails and recovers on retry', async () => {
    const user = userEvent.setup();
    render(<GoogleSignInButton clientId="client-123" onCredential={vi.fn()} />);

    const firstScript = document.querySelector<HTMLScriptElement>(
      `script[src="${GIS_SCRIPT_SRC}"]`,
    );
    expect(firstScript).not.toBeNull();

    fireEvent.error(firstScript!);

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Não foi possível carregar o botão de login do Google.',
      );
    });
    expect(document.querySelector(`script[src="${GIS_SCRIPT_SRC}"]`)).toBeNull();

    const initialize = vi.fn();
    const renderButton = vi.fn((parent: HTMLElement) => {
      const btn = document.createElement('button');
      btn.textContent = 'Entrar com o Google';
      parent.appendChild(btn);
    });

    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    const retryScript = document.querySelector<HTMLScriptElement>(
      `script[src="${GIS_SCRIPT_SRC}"]`,
    );
    expect(retryScript).not.toBeNull();

    (window as GoogleWindow).google = {
      accounts: {
        id: {
          initialize,
          renderButton,
          disableAutoSelect: vi.fn(),
        },
      },
    };
    fireEvent.load(retryScript!);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Entrar com o Google' })).toBeInTheDocument();
    });
    expect(initialize).toHaveBeenCalledTimes(1);
    expect(renderButton).toHaveBeenCalledTimes(1);
    expect(renderButton).toHaveBeenLastCalledWith(
      expect.any(HTMLElement),
      expect.objectContaining({ locale: 'pt-BR' }),
    );
  });

  it('re-renders the Google button when the active locale switches between pt-BR and en', async () => {
    const initialize = vi.fn();
    const renderButton = vi.fn((parent: HTMLElement, options: { locale?: string }) => {
      const btn = document.createElement('button');
      btn.textContent = options.locale === 'en' ? 'Sign in with Google' : 'Entrar com o Google';
      const frame = document.createElement('iframe');
      frame.title = 'Botão de login do Google';
      parent.append(btn, frame);
    });

    (window as GoogleWindow).google = {
      accounts: {
        id: {
          initialize,
          renderButton,
          disableAutoSelect: vi.fn(),
        },
      },
    };

    render(<GoogleSignInButton clientId="client-123" onCredential={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Entrar com o Google' })).toBeInTheDocument();
      expect(screen.getByTitle('Entrar com o Google')).toBeInTheDocument();
    });
    expect(renderButton).toHaveBeenLastCalledWith(
      expect.any(HTMLElement),
      expect.objectContaining({ locale: 'pt-BR' }),
    );

    act(() => {
      applyLocale('en');
    });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Sign in with Google' })).toBeInTheDocument();
      expect(screen.getByTitle('Sign in with Google')).toBeInTheDocument();
    });
    expect(renderButton).toHaveBeenLastCalledWith(
      expect.any(HTMLElement),
      expect.objectContaining({ locale: 'en' }),
    );
    expect(initialize).toHaveBeenCalledTimes(1);
  });
});
