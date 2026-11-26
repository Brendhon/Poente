// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Button } from './Button';

afterEach(() => {
  cleanup();
});

describe('Button', () => {
  it('defaults to type="button" and renders left and right icons', () => {
    render(
      <Button
        leftIcon={<span data-testid="left-icon" aria-hidden="true" />}
        rightIcon={<span data-testid="right-icon" aria-hidden="true" />}
      >
        Salvar
      </Button>,
    );

    const button = screen.getByRole('button', { name: 'Salvar' });
    expect(button).toHaveAttribute('type', 'button');
    expect(screen.getByTestId('left-icon')).toBeInTheDocument();
    expect(screen.getByTestId('right-icon')).toBeInTheDocument();
  });

  it('disables the button, marks aria-busy, and swaps icons while loading', () => {
    render(
      <Button
        isLoading
        leftIcon={<span data-testid="left-icon" aria-hidden="true" />}
        rightIcon={<span data-testid="right-icon" aria-hidden="true" />}
      >
        Salvando
      </Button>,
    );

    const button = screen.getByRole('button', { name: 'Salvando' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByTestId('left-icon')).not.toBeInTheDocument();
    expect(screen.queryByTestId('right-icon')).not.toBeInTheDocument();
  });

  it('hides icon children while loading in icon-only buttons', () => {
    render(
      <Button size="icon" aria-label="Remover" isLoading>
        <span data-testid="action-icon" aria-hidden="true" />
      </Button>,
    );

    const button = screen.getByRole('button', { name: 'Remover' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByTestId('action-icon')).not.toBeInTheDocument();
  });
});
