// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import type { PropsWithChildren, ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyLocale, DEFAULT_LOCALE } from '@/shared/i18n';
import { apiClient } from '@/shared/api/http-client';
import { AuthProvider } from '@/shared/session';
import { SWIPE_THRESHOLD_PX } from '../model/deck';
import { TravelerMessage } from './AtlasTurn';
import { LodgingDeck } from './LodgingDeck';
import { OptionsDeck } from './OptionsDeck';
import { QuestionBlock } from './QuestionBlock';
import { SourcesBlock } from './SourcesBlock';

const originalAdapter = apiClient.defaults.adapter;

afterEach(() => {
  cleanup();
  applyLocale(DEFAULT_LOCALE);
  vi.useRealTimers();
  vi.restoreAllMocks();
  apiClient.defaults.adapter = originalAdapter;
});

/** Serves the given place routes; any other request fails as Places being down. */
function servePlaces(routes: Record<string, unknown>) {
  apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    if (config.url && config.url in routes) {
      return {
        data: routes[config.url],
        status: 200,
        statusText: 'OK',
        headers: new AxiosHeaders(),
        config,
      };
    }
    throw new AxiosError('Service Unavailable', 'ERR_BAD_RESPONSE', config);
  };
}

function withQueries(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(ui, {
    wrapper: ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={client}>
        <AuthProvider>{children}</AuthProvider>
      </QueryClientProvider>
    ),
  });
}

const choices = [
  { id: '1', label: 'Praia' },
  { id: '2', label: 'Museus' },
  { id: '3', label: 'Gastronomia' },
];

const lodgingBlock = {
  type: 'lodging' as const,
  area: 'Santos',
  arrival: '2027-05-12',
  departure: '2027-05-16',
  adults: 2,
  children: 1,
  rooms: 1,
  queriedAt: '2026-12-10T16:00:00Z',
  options: [
    {
      id: 'hotel',
      name: 'Hotel em Santos',
      location: null,
      imageUrl: 'https://imgcy.trivago.com/hotel.jpeg',
      stars: 4,
      reviewRating: 8.9,
      reviewCount: 9841,
      amenities: ['Wi-Fi', 'Spa'],
      advertiser: 'Operador',
      currency: 'BRL',
      perNight: 'R$250',
      perStay: 'R$1.000',
      conditions: ['Cancelamento gratuito'],
      url: 'https://www.trivago.com.br/hotel',
    },
    {
      id: 'pousada',
      name: 'Pousada na Praia',
      location: null,
      advertiser: 'Outro',
      currency: 'BRL',
      perNight: 'R$200',
      perStay: null,
      conditions: [],
      url: 'https://www.trivago.com.br/pousada',
    },
  ],
};

describe('LodgingDeck', () => {
  it('shows a stored refresh choice in the interface language', () => {
    applyLocale('en');
    render(<TravelerMessage question="Escolha do turno 7 [refresh-lodging]: Atualizar preços" />);

    expect(screen.getByText('Refresh prices')).toBeVisible();
  });

  it('shows one stay at a time with photo, rating, and credit, and picks it by turn ID', async () => {
    const onAnswer = vi.fn();
    render(
      <LodgingDeck block={lodgingBlock} turnId={7} current readOnly={false} onAnswer={onAnswer} />,
    );
    expect(
      screen.getByRole('region', { name: 'Hospedagens encontradas no trivago' }),
    ).toBeVisible();
    expect(screen.getByText('Preços consultados no trivago')).toBeVisible();
    expect(screen.getByRole('img', { name: 'Foto de Hotel em Santos' })).toHaveAttribute(
      'src',
      'https://imgcy.trivago.com/hotel.jpeg',
    );
    expect(screen.getByText('4 estrelas')).toBeVisible();
    expect(screen.getByText('Nota 8,9 · 9.841 avaliações')).toBeVisible();
    expect(screen.getByText('R$1.000 pela estadia')).toBeVisible();
    expect(screen.getByRole('link', { name: /Ver oferta no trivago/ })).toHaveAttribute(
      'href',
      'https://www.trivago.com.br/hotel',
    );
    expect(screen.queryByText('Pousada na Praia')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Descartar' }));
    expect(screen.getByText('Pousada na Praia')).toBeVisible();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Quero' }));
    await userEvent.click(screen.getByRole('button', { name: 'Atualizar preços' }));
    expect(onAnswer.mock.calls.map(([draft]) => draft.choice)).toEqual([
      { turnId: 7, ids: ['pousada'], labels: ['Pousada na Praia'] },
      { turnId: 7, ids: ['refresh-lodging'], labels: ['Atualizar preços'] },
    ]);
  });

  it('lists a previous quote in the interface language and preserves the offer', () => {
    applyLocale('en');
    render(
      <LodgingDeck
        block={{ ...lodgingBlock, portuguese: true }}
        turnId={7}
        current={false}
        readOnly
        onAnswer={vi.fn()}
      />,
    );
    expect(screen.getByText('Hotel em Santos')).toBeVisible();
    expect(screen.getByText('Pousada na Praia')).toBeVisible();
    expect(screen.getByText('R$1.000 for the stay')).toBeVisible();
    expect(screen.getByRole('link', { name: /Pousada na Praia/ })).toHaveAttribute(
      'href',
      'https://www.trivago.com.br/pousada',
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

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
    servePlaces({});
    const onAnswer = vi.fn();
    withQueries(<OptionsDeck block={block} turnId={9} interactive onAnswer={onAnswer} />);
    expect(screen.getByRole('heading', { name: 'Café Lua' })).toBeInTheDocument();
    expect(screen.queryByText('Bistrô Sol')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Ver no Google Maps/ })).toHaveAttribute(
      'href',
      expect.stringContaining('query_place_id=p1'),
    );

    await userEvent.click(screen.getByRole('button', { name: 'Quero' }));
    expect(screen.getByRole('heading', { name: 'Bistrô Sol' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Descartar' }));
    await userEvent.click(screen.getByRole('button', { name: 'Quero' }));

    expect(screen.getByText('Você escolheu 2 opções')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ver outras opções' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Enviar escolhas (2)' }));
    expect(onAnswer).toHaveBeenCalledWith({
      choice: { turnId: 9, ids: ['p1', 'p3'], labels: ['Café Lua', 'Cantina Mar'] },
    });
  });

  it('sends the picks from any card once something is chosen', async () => {
    servePlaces({});
    const onAnswer = vi.fn();
    withQueries(<OptionsDeck block={block} turnId={9} interactive onAnswer={onAnswer} />);
    expect(screen.queryByRole('button', { name: /Enviar escolhas/ })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Descartar' }));
    await userEvent.click(screen.getByRole('button', { name: 'Quero' }));
    // Going back to the picked card still offers the send, as on the next one.
    await userEvent.click(screen.getByRole('button', { name: 'Opção anterior' }));
    expect(screen.getByRole('heading', { name: 'Bistrô Sol' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Escolhida' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Enviar escolhas (1)' }));
    expect(onAnswer).toHaveBeenCalledWith({
      choice: { turnId: 9, ids: ['p2'], labels: ['Bistrô Sol'] },
    });
  });

  it('answers a single-pick deck with the card chosen, without walking the rest', async () => {
    servePlaces({});
    const onAnswer = vi.fn();
    withQueries(
      <OptionsDeck
        block={{ ...block, mode: 'single' }}
        turnId={9}
        interactive
        onAnswer={onAnswer}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Descartar' }));
    await userEvent.click(screen.getByRole('button', { name: 'Quero' }));

    expect(onAnswer).toHaveBeenCalledWith({
      choice: { turnId: 9, ids: ['p2'], labels: ['Bistrô Sol'] },
    });
    expect(screen.queryByRole('button', { name: /Enviar escolhas/ })).not.toBeInTheDocument();
  });

  it('offers to review or request more options when every option was discarded', async () => {
    servePlaces({});
    const onAnswer = vi.fn();
    withQueries(<OptionsDeck block={block} turnId={9} interactive onAnswer={onAnswer} />);
    for (let i = 0; i < 3; i++)
      await userEvent.click(screen.getByRole('button', { name: 'Descartar' }));
    expect(screen.getByText(/Nenhuma opção escolhida/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Enviar escolhas/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ver outras opções' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Rever' }));
    expect(screen.getByRole('heading', { name: 'Café Lua' })).toBeInTheDocument();

    for (let i = 0; i < 3; i++)
      await userEvent.click(screen.getByRole('button', { name: 'Descartar' }));
    await userEvent.click(screen.getByRole('button', { name: 'Ver outras opções' }));
    expect(onAnswer).toHaveBeenCalledWith({
      choice: { turnId: 9, ids: ['more-options'], labels: ['Ver outras opções'] },
    });
  });

  it('shows the English more-options label and keeps the canonical Atlas choice', async () => {
    applyLocale('en');
    servePlaces({});
    const onAnswer = vi.fn();
    withQueries(
      <OptionsDeck
        block={{ ...block, mode: 'single' }}
        turnId={12}
        interactive
        onAnswer={onAnswer}
      />,
    );
    for (let i = 0; i < 3; i++)
      await userEvent.click(screen.getByRole('button', { name: 'Discard' }));
    await userEvent.click(screen.getByRole('button', { name: 'Show other options' }));
    expect(onAnswer).toHaveBeenCalledWith({
      choice: { turnId: 12, ids: ['more-options'], labels: ['Ver outras opções'] },
    });
  });

  function swipe(
    target: Element,
    points: { startX?: number; startY?: number; endX: number; endY?: number; pointerId?: number },
  ) {
    const startX = points.startX ?? 0;
    const startY = points.startY ?? 0;
    const endY = points.endY ?? startY;
    const pointerId = points.pointerId ?? 1;
    fireEvent.pointerDown(target, { pointerId, clientX: startX, clientY: startY, button: 0 });
    fireEvent.pointerMove(target, {
      pointerId,
      clientX: startX + (points.endX - startX) / 2,
      clientY: endY,
    });
    fireEvent.pointerMove(target, { pointerId, clientX: points.endX, clientY: endY });
    fireEvent.pointerUp(target, { pointerId, clientX: points.endX, clientY: endY });
  }

  it('keeps on right swipe, discards on left swipe, and snaps back below threshold', () => {
    vi.useFakeTimers();
    servePlaces({});
    const onAnswer = vi.fn();
    withQueries(<OptionsDeck block={block} turnId={9} interactive onAnswer={onAnswer} />);

    // Below threshold: snaps back without advancing.
    swipe(screen.getByRole('article'), { endX: SWIPE_THRESHOLD_PX - 12 });
    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(screen.getByRole('heading', { name: 'Café Lua' })).toBeInTheDocument();

    // Right swipe past threshold keeps Café Lua and advances.
    swipe(screen.getByRole('article'), { endX: SWIPE_THRESHOLD_PX + 20 });
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(screen.getByRole('heading', { name: 'Bistrô Sol' })).toBeInTheDocument();

    // Left swipe past threshold discards Bistrô Sol.
    swipe(screen.getByRole('article'), { endX: -(SWIPE_THRESHOLD_PX + 20) });
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(screen.getByRole('heading', { name: 'Cantina Mar' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Enviar escolhas (1)' }));
    expect(onAnswer).toHaveBeenCalledWith({
      choice: { turnId: 9, ids: ['p1'], labels: ['Café Lua'] },
    });
  });

  it('answers immediately on right swipe in single mode', () => {
    vi.useFakeTimers();
    servePlaces({});
    const onAnswer = vi.fn();
    withQueries(
      <OptionsDeck
        block={{ ...block, mode: 'single' }}
        turnId={9}
        interactive
        onAnswer={onAnswer}
      />,
    );

    swipe(screen.getByRole('article'), { endX: SWIPE_THRESHOLD_PX + 20 });
    act(() => {
      vi.advanceTimersByTime(200);
    });

    expect(onAnswer).toHaveBeenCalledWith({
      choice: { turnId: 9, ids: ['p1'], labels: ['Café Lua'] },
    });
  });

  it('never answers with a swipe still exiting', () => {
    vi.useFakeTimers();
    servePlaces({});
    const onAnswer = vi.fn();
    const single = { ...block, mode: 'single' as const };
    const deck = (interactive: boolean) => (
      <OptionsDeck block={single} turnId={9} interactive={interactive} onAnswer={onAnswer} />
    );
    const { rerender } = withQueries(deck(true));

    // The deck turns read-only before the exit animation ends: the pick is dropped.
    swipe(screen.getByRole('article'), { endX: SWIPE_THRESHOLD_PX + 20 });
    rerender(deck(false));
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(onAnswer).not.toHaveBeenCalled();

    // Interactive again: the dropped exit no longer locks the deck.
    rerender(deck(true));
    expect(screen.getByRole('button', { name: 'Quero' })).toBeEnabled();
  });

  it('holds the send button while a kept card is still exiting', () => {
    vi.useFakeTimers();
    servePlaces({});
    withQueries(<OptionsDeck block={block} turnId={9} interactive onAnswer={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Quero' }));

    swipe(screen.getByRole('article'), { endX: SWIPE_THRESHOLD_PX + 20 });
    expect(screen.getByRole('button', { name: 'Enviar escolhas (1)' })).toBeDisabled();
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(screen.getByRole('button', { name: 'Enviar escolhas (2)' })).toBeEnabled();
  });

  it('ignores vertical scroll drags and drags started on interactive controls or photo carousel', async () => {
    servePlaces({
      '/places/p1/photos': {
        photos: [
          {
            uri: 'https://lh3.googleusercontent.com/p/a',
            widthPx: 800,
            heightPx: 600,
            authors: [],
          },
        ],
      },
    });
    withQueries(<OptionsDeck block={block} turnId={9} interactive onAnswer={vi.fn()} />);

    const carousel = await screen.findByRole('group', { name: 'Fotos de Café Lua' });
    vi.useFakeTimers();

    // Dragging starting inside PlacePhotoCarousel does not swipe the card.
    swipe(carousel, { endX: SWIPE_THRESHOLD_PX + 40 });
    // Predominantly vertical drag yields to page scroll.
    swipe(screen.getByRole('article'), { endX: 12, endY: 140 });
    // Dragging starting on a button or link inside the card does not swipe.
    swipe(screen.getByRole('button', { name: 'Quero' }), { endX: SWIPE_THRESHOLD_PX + 40 });
    swipe(screen.getByRole('link', { name: /Ver no Google Maps/ }), {
      endX: -(SWIPE_THRESHOLD_PX + 40),
    });
    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(screen.getByRole('heading', { name: 'Café Lua' })).toBeInTheDocument();
  });

  it('supports keyboard arrows and skips swipe animation under prefers-reduced-motion', async () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation((query: string) => ({
        matches: query === '(prefers-reduced-motion: reduce)',
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    servePlaces({});
    withQueries(<OptionsDeck block={block} turnId={9} interactive onAnswer={vi.fn()} />);

    const card = screen.getByRole('article');
    fireEvent.pointerDown(card, { pointerId: 1, clientX: 0, clientY: 0, button: 0 });
    fireEvent.pointerMove(card, { pointerId: 1, clientX: SWIPE_THRESHOLD_PX + 10, clientY: 0 });
    expect(card.style.transform).toBe('');
    fireEvent.pointerUp(card, { pointerId: 1, clientX: SWIPE_THRESHOLD_PX + 10, clientY: 0 });

    // Commits immediately with reduced motion and updates the polite status counter.
    expect(screen.getByRole('heading', { name: 'Bistrô Sol' })).toBeInTheDocument();
    expect(screen.getByText('2 de 3')).toHaveAttribute('aria-live', 'polite');

    // Keyboard navigation keeps working when focus is inside the deck.
    screen.getByRole('button', { name: 'Quero' }).focus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(screen.getByRole('heading', { name: 'Café Lua' })).toBeInTheDocument();
    screen.getByRole('button', { name: 'Escolhida' }).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('heading', { name: 'Bistrô Sol' })).toBeInTheDocument();
  });
});

describe('OptionsDeck place details', () => {
  const block = {
    type: 'options' as const,
    text: 'Hotéis em Sandton',
    options: [
      { placeId: 'h1', displayName: 'Hotel Gautrain', formattedAddress: 'Rua A, 1' },
      { placeId: 'h2', displayName: 'Hotel Maslow', formattedAddress: null },
    ],
  };
  const photo = (ref: string, author?: string) => ({
    uri: `https://lh3.googleusercontent.com/p/${ref}`,
    widthPx: 800,
    heightPx: 600,
    authors: author ? [{ displayName: author, uri: 'https://maps.google.com/contrib/9' }] : [],
  });

  it('shows photos with credit, rating, price, and the official links of the card on screen', async () => {
    servePlaces({
      '/places/h1': {
        placeId: 'h1',
        displayName: 'Hotel Gautrain',
        rating: 4.4,
        userRatingCount: 1532,
        priceLevel: 'PRICE_LEVEL_MODERATE',
        priceRange: null,
        websiteUri: 'https://hotel-gautrain.example',
        googleMapsUri: 'https://maps.google.com/?cid=77',
      },
      '/places/h1/photos': { photos: [photo('a', 'Ana'), photo('b'), photo('c')] },
    });
    withQueries(<OptionsDeck block={block} turnId={4} interactive onAnswer={vi.fn()} />);

    const carousel = await screen.findByRole('group', { name: 'Fotos de Hotel Gautrain' });
    expect(within(carousel).getByRole('img')).toHaveAccessibleName('Foto 1 de 3 de Hotel Gautrain');
    expect(within(carousel).getByRole('link', { name: /Ana/ })).toHaveAttribute(
      'href',
      'https://maps.google.com/contrib/9',
    );
    expect(within(carousel).getByRole('button', { name: 'Foto anterior' })).toBeDisabled();
    await userEvent.click(within(carousel).getByRole('button', { name: 'Próxima foto' }));
    expect(within(carousel).getByRole('img')).toHaveAttribute(
      'src',
      'https://lh3.googleusercontent.com/p/b',
    );
    expect(within(carousel).getByText('Foto · Google Maps')).toBeInTheDocument();

    expect(await screen.findByText('4,4')).toBeInTheDocument();
    expect(screen.getByText('(1.532 avaliações)')).toBeInTheDocument();
    expect(screen.getByText(/^Preço:/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Site oficial/ })).toHaveAttribute(
      'href',
      'https://hotel-gautrain.example/',
    );
    expect(screen.getByRole('link', { name: /Ver no Google Maps/ })).toHaveAttribute(
      'href',
      'https://maps.google.com/?cid=77',
    );
  });

  it('moves between photos with the arrow keys without skipping the card', async () => {
    servePlaces({ '/places/h1/photos': { photos: [photo('a'), photo('b')] } });
    withQueries(<OptionsDeck block={block} turnId={4} interactive onAnswer={vi.fn()} />);

    const next = await screen.findByRole('button', { name: 'Próxima foto' });
    next.focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('img')).toHaveAccessibleName('Foto 2 de 2 de Hotel Gautrain');
    expect(screen.getByRole('heading', { name: 'Hotel Gautrain' })).toBeInTheDocument();

    // On the last photo the key reaches the deck, which skips to the next card.
    screen.getByRole('button', { name: 'Foto anterior' }).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('heading', { name: 'Hotel Maslow' })).toBeInTheDocument();
  });

  it('keeps the card usable when Places fails, without photos or extra details', async () => {
    servePlaces({});
    withQueries(<OptionsDeck block={block} turnId={4} interactive onAnswer={vi.fn()} />);

    await waitFor(() =>
      expect(screen.queryByRole('status', { name: /Carregando fotos/ })).not.toBeInTheDocument(),
    );
    expect(screen.queryByRole('group', { name: /Fotos de/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Site oficial/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Ver no Google Maps/ })).toHaveAttribute(
      'href',
      expect.stringContaining('query_place_id=h1'),
    );
    expect(screen.getByRole('button', { name: 'Quero' })).toBeEnabled();
  });

  it('drops a photo whose image fails and hides the carousel once none are left', async () => {
    servePlaces({ '/places/h1/photos': { photos: [photo('expired'), photo('ok')] } });
    withQueries(<OptionsDeck block={block} turnId={4} interactive onAnswer={vi.fn()} />);

    (await screen.findByRole('img')).dispatchEvent(new Event('error'));
    await waitFor(() =>
      expect(screen.getByRole('img')).toHaveAttribute(
        'src',
        'https://lh3.googleusercontent.com/p/ok',
      ),
    );
    expect(screen.getByRole('img')).toHaveAccessibleName('Foto 1 de 1 de Hotel Gautrain');

    screen.getByRole('img').dispatchEvent(new Event('error'));
    await waitFor(() =>
      expect(screen.queryByRole('group', { name: /Fotos de/ })).not.toBeInTheDocument(),
    );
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

describe('OptionsDeck notes', () => {
  const block = {
    type: 'options' as const,
    text: 'Restaurantes perto do hotel',
    options: [
      {
        placeId: 'n1',
        displayName: 'Tasca do Chico',
        formattedAddress: 'Rua A, 1',
        note: 'Petiscos tradicionais a dois quarteirões do hotel.',
      },
      { placeId: 'n2', displayName: 'Bistrô Sol', formattedAddress: 'Rua B, 2' },
    ],
  };

  it('shows the note under the place name, and a card without one as before', async () => {
    servePlaces({});
    withQueries(<OptionsDeck block={block} turnId={3} interactive onAnswer={vi.fn()} />);
    // The reply text above the deck is the intro, so the block title is not repeated here.
    expect(screen.queryByText('Restaurantes perto do hotel')).not.toBeInTheDocument();
    const card = screen.getByRole('article', { name: 'Opção 1 de 2' });
    expect(
      within(card).getByText('Petiscos tradicionais a dois quarteirões do hotel.'),
    ).toBeVisible();

    await userEvent.click(screen.getByRole('button', { name: 'Descartar' }));
    const next = screen.getByRole('article', { name: 'Opção 2 de 2' });
    expect(within(next).getByRole('heading', { name: 'Bistrô Sol' })).toBeInTheDocument();
    expect(within(next).queryByText(/Petiscos/)).not.toBeInTheDocument();
  });

  it('lists each note next to its name in the read-only version', () => {
    withQueries(<OptionsDeck block={block} turnId={3} interactive={false} onAnswer={vi.fn()} />);
    const list = screen.getByRole('list', { name: 'Opções sugeridas' });
    expect(within(list).getAllByRole('listitem')[0]).toHaveTextContent(
      'Tasca do Chico — Petiscos tradicionais a dois quarteirões do hotel.',
    );
    expect(within(list).getAllByRole('listitem')[1]).toHaveTextContent(/^Bistrô Sol$/);
  });
});
