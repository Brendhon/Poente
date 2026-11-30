// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OptionsDeck } from './OptionsDeck';
import { QuestionBlock } from './QuestionBlock';
import { SourcesBlock } from './SourcesBlock';

afterEach(cleanup);

const choices = [
  { id: '1', label: 'Praia' },
  { id: '2', label: 'Museus' },
  { id: '3', label: 'Gastronomia' },
];

describe('QuestionBlock', () => {
  it('answers a single question on the first click', async () => {
    const onAnswer = vi.fn();
    render(
      <QuestionBlock
        block={{ type: 'question', text: 'O que prefere?', mode: 'single', choices }}
        turnId={7}
        interactive
        onAnswer={onAnswer}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Museus' }));
    expect(onAnswer).toHaveBeenCalledWith({
      choice: { turnId: 7, ids: ['2'], labels: ['Museus'] },
    });
  });

  it('toggles several picks before sending a multi answer', async () => {
    const onAnswer = vi.fn();
    render(
      <QuestionBlock
        block={{ type: 'question', text: 'Interesses?', mode: 'multi', choices }}
        turnId={3}
        interactive
        onAnswer={onAnswer}
      />,
    );
    const beach = screen.getByRole('button', { name: 'Praia' });
    await userEvent.click(beach);
    await userEvent.click(screen.getByRole('button', { name: 'Gastronomia' }));
    expect(beach).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Enviar (2)' }));
    expect(onAnswer).toHaveBeenCalledWith({
      choice: { turnId: 3, ids: ['1', '3'], labels: ['Praia', 'Gastronomia'] },
    });
  });

  it('shows ISO day choices readably but sends the label as given', async () => {
    const onAnswer = vi.fn();
    render(
      <QuestionBlock
        block={{
          type: 'question',
          text: 'Para qual dia?',
          mode: 'single',
          choices: [{ id: '1', label: '2027-06-15' }],
        }}
        turnId={4}
        interactive
        onAnswer={onAnswer}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: '15 de jun 2027' }));
    expect(onAnswer).toHaveBeenCalledWith({
      choice: { turnId: 4, ids: ['1'], labels: ['2027-06-15'] },
    });
  });

  it('keeps an answered question read-only', () => {
    render(
      <QuestionBlock
        block={{ type: 'question', text: 'O que prefere?', mode: 'single', choices }}
        turnId={1}
        interactive={false}
        onAnswer={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: 'Praia' })).toBeDisabled();
  });
});

describe('OptionsDeck', () => {
  const block = {
    type: 'options' as const,
    text: 'Restaurantes perto do hotel',
    options: [
      { placeId: 'p1', displayName: 'Café Lua', formattedAddress: 'Rua A, 1' },
      { placeId: 'p2', displayName: 'Bistrô Sol', formattedAddress: 'Rua B, 2' },
      { placeId: 'p3', displayName: 'Cantina Mar', formattedAddress: null },
    ],
  };

  it('shows one option at a time and sends only the picked place IDs', async () => {
    const onAnswer = vi.fn();
    render(<OptionsDeck block={block} turnId={9} interactive onAnswer={onAnswer} />);
    expect(screen.getByRole('heading', { name: 'Café Lua' })).toBeInTheDocument();
    expect(screen.queryByText('Bistrô Sol')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Ver no Google Maps/ })).toHaveAttribute(
      'href',
      expect.stringContaining('query_place_id=p1'),
    );

    await userEvent.click(screen.getByRole('button', { name: 'Quero esta' }));
    expect(screen.getByRole('heading', { name: 'Bistrô Sol' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Pular' }));
    await userEvent.click(screen.getByRole('button', { name: 'Quero esta' }));

    expect(screen.getByText('Você escolheu 2 opções')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Enviar escolhas (2)' }));
    expect(onAnswer).toHaveBeenCalledWith({
      choice: { turnId: 9, ids: ['p1', 'p3'], labels: ['Café Lua', 'Cantina Mar'] },
    });
  });

  it('offers to review when every option was skipped', async () => {
    render(<OptionsDeck block={block} turnId={9} interactive onAnswer={vi.fn()} />);
    for (let i = 0; i < 3; i++)
      await userEvent.click(screen.getByRole('button', { name: 'Pular' }));
    expect(screen.getByText(/Nenhuma opção escolhida/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Enviar escolhas/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Rever' }));
    expect(screen.getByRole('heading', { name: 'Café Lua' })).toBeInTheDocument();
  });
});

describe('SourcesBlock', () => {
  it('links sources in a new tab and isolates live search suggestions', () => {
    const { container, rerender } = render(
      <SourcesBlock
        block={{
          type: 'sources',
          sources: [{ title: 'recife.pe.gov.br', url: 'https://vertexaisearch.example/r1' }],
          searchSuggestions: ['<div class="chip">Carnaval Recife 2027</div>'],
        }}
      />,
    );
    const link = screen.getByRole('link', { name: /recife\.pe\.gov\.br/ });
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    const frame = container.querySelector('iframe');
    expect(frame).toHaveAttribute('sandbox', 'allow-popups allow-popups-to-escape-sandbox');
    expect(frame?.getAttribute('srcdoc')).toContain('<div class="chip">Carnaval Recife 2027</div>');
    expect(container.querySelector('.chip')).toBeNull();

    rerender(
      <SourcesBlock
        block={{ type: 'sources', sources: [{ title: 'recife.pe.gov.br', url: 'https://x' }] }}
      />,
    );
    expect(container.querySelector('iframe')).toBeNull();
  });
});
