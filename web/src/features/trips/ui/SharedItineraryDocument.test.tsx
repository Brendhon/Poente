// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SharedItinerary } from '../api/trip-sharing-api';
import { SharedItineraryDocument } from './SharedItineraryDocument';

const ITINERARY: SharedItinerary = {
  title: 'Fim de semana em Curitiba',
  country: 'Brasil',
  destinations: ['Curitiba'],
  startDate: '2027-03-12',
  endDate: '2027-03-13',
  budget: { currency: 'BRL', total: '25.00' },
  days: [
    {
      date: '2027-03-12',
      spans: [],
      timed: [
        {
          title: 'Caminhada pelo centro',
          startDate: '2027-03-12',
          endDate: '2027-03-12',
          startTime: '09:00',
          costAmount: '25.00',
          place: { id: 'place-1', name: 'Local do Google Places', address: 'Endereço do Google' },
        },
      ],
      untimed: [{ title: 'Pausa para café', startDate: '2027-03-12', endDate: '2027-03-12' }],
    },
    {
      date: '2027-03-13',
      spans: [],
      timed: [],
      untimed: [{ title: 'Passeio no parque', startDate: '2027-03-13', endDate: '2027-03-13' }],
    },
  ],
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

describe('SharedItineraryDocument', () => {
  it('focuses and smoothly scrolls to the chosen public day while preserving the public link fragment', async () => {
    const url = '/itinerary#' + 'a'.repeat(43);
    window.history.replaceState(null, '', url);
    render(<SharedItineraryDocument itinerary={ITINERARY} />);

    const heading = screen.getByRole('heading', { name: 'sábado, 13 de março' });
    const scrollIntoView = vi.fn();
    heading.scrollIntoView = scrollIntoView;
    await userEvent.click(screen.getByRole('button', { name: 'Ir para o dia' }));
    await userEvent.click(await screen.findByRole('menuitemradio', { name: /13 de março/ }));

    await waitFor(() =>
      expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' }),
    );
    expect(heading).toHaveFocus();
    expect(window.location.pathname + window.location.hash).toBe(url);
  });

  it('uses instant scroll when prefers-reduced-motion is enabled', async () => {
    vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: true,
    } as MediaQueryList);
    render(<SharedItineraryDocument itinerary={ITINERARY} />);

    const heading = screen.getByRole('heading', { name: 'sábado, 13 de março' });
    const scrollIntoView = vi.fn();
    heading.scrollIntoView = scrollIntoView;
    await userEvent.click(screen.getByRole('button', { name: 'Ir para o dia' }));
    await userEvent.click(await screen.findByRole('menuitemradio', { name: /13 de março/ }));

    await waitFor(() =>
      expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'auto', block: 'start' }),
    );
    expect(heading).toHaveFocus();
  });

  it('prints every activity from a collapsed preview and keeps the printable projection clean', async () => {
    const nativeWindow = Object.getOwnPropertyDescriptor(
      HTMLIFrameElement.prototype,
      'contentWindow',
    )?.get;
    const print = vi.fn();
    vi.spyOn(HTMLIFrameElement.prototype, 'contentWindow', 'get').mockImplementation(function (
      this: HTMLIFrameElement,
    ) {
      const frameWindow: Window | null = nativeWindow?.call(this) ?? null;
      if (frameWindow) frameWindow.print = print;
      return frameWindow;
    });
    window.history.replaceState(null, '', '/itinerary#' + 'a'.repeat(43));
    render(<SharedItineraryDocument itinerary={ITINERARY} embedded compact />);
    expect(screen.getByText('Passeio no parque')).not.toBeVisible();
    expect(screen.getByText('Pausa para café')).not.toBeVisible();

    await userEvent.click(screen.getByRole('button', { name: 'Imprimir ou salvar em PDF' }));
    await waitFor(() => expect(print).toHaveBeenCalledOnce());

    const frame = document.querySelector<HTMLIFrameElement>('iframe[title="Impressão do roteiro"]');
    const printable = frame?.contentDocument?.body;
    expect(printable).toHaveTextContent('Passeio no parque');
    expect(printable).toHaveTextContent('Pausa para café');
    expect(printable).toHaveTextContent('Total estimado R$ 25,00');
    expect(printable?.querySelector('[hidden]')).toBeNull();
    expect(printable?.querySelector('a')?.getAttribute('href')).toContain('google.com/maps');
    expect(printable).not.toHaveTextContent(/Local do Google Places|Endereço do Google/);
    expect(printable?.innerHTML).not.toContain('a'.repeat(43));
  });

  it('renders general expenses when costs are included and hides them otherwise', () => {
    const withExpenses: SharedItinerary = {
      ...ITINERARY,
      budget: { currency: 'BRL', total: '665.00' },
      expenses: [
        {
          title: 'Combustível e pedágios',
          category: 'transportation',
          costAmount: '640.00',
          notes: 'Ida e volta',
        },
      ],
    };

    const { rerender } = render(<SharedItineraryDocument itinerary={withExpenses} />);
    expect(screen.getByRole('region', { name: 'Custos gerais' })).toBeInTheDocument();
    expect(screen.getByText('Combustível e pedágios')).toBeInTheDocument();
    expect(screen.getByText(/R\$\s*640,00/)).toBeInTheDocument();

    rerender(
      <SharedItineraryDocument
        itinerary={{ ...withExpenses, budget: undefined, expenses: undefined }}
      />,
    );
    expect(screen.queryByRole('region', { name: 'Custos gerais' })).not.toBeInTheDocument();
  });
});
