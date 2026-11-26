// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { StateFeedback } from './StateFeedback';

afterEach(() => {
  cleanup();
});

describe('StateFeedback', () => {
  it('renders error variant with role="alert" and triggers retry callback', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();

    render(<StateFeedback variant="error" onAction={onRetry} />);

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Não foi possível carregar os dados' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('renders empty variant with role="status" and custom CTA', async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn();

    render(
      <StateFeedback
        variant="empty"
        title="Nenhuma viagem criada"
        description="Crie sua primeira viagem para começar o roteiro."
        actionLabel="Nova viagem"
        onAction={onCreate}
      />,
    );

    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Nenhuma viagem criada' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Nova viagem' }));
    expect(onCreate).toHaveBeenCalledTimes(1);
  });

  it('renders custom action node when provided', () => {
    render(
      <StateFeedback variant="empty" action={<a href="/trips/new">Criar primeira viagem</a>} />,
    );

    expect(screen.getByRole('link', { name: 'Criar primeira viagem' })).toBeInTheDocument();
  });

  it('renders no-matches variant distinct from empty state and clears filters on click', async () => {
    const user = userEvent.setup();
    const onClear = vi.fn();

    render(<StateFeedback variant="no-matches" onAction={onClear} />);

    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Nenhum resultado encontrado' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });
});
