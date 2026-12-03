// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { PageHeader } from './PageHeader';

afterEach(() => {
  cleanup();
});

describe('PageHeader', () => {
  it('names the back destination and repeats it as a hidden hint', () => {
    render(
      <MemoryRouter>
        <PageHeader
          title="Viajantes"
          description="Viagem a Lisboa"
          back={{ to: '/trips', label: 'Voltar ao roteiro' }}
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Viajantes' })).toBeInTheDocument();
    const back = screen.getByRole('link', { name: 'Voltar ao roteiro' });
    expect(back).toHaveAttribute('href', '/trips');
    expect(back.querySelector('span[aria-hidden="true"]')).toHaveTextContent('Voltar ao roteiro');
  });

  it('omits the back link when no destination is given', () => {
    render(
      <MemoryRouter>
        <PageHeader title="Boas-vindas" />
      </MemoryRouter>,
    );

    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
