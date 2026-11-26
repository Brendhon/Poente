// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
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
  });
});
