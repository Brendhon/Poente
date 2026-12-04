// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { ROUTES } from '@/shared/routes/routes';
import { TripWorkspaceActions } from './TripWorkspaceActions';

const TRIP_ID = '550e8400-e29b-41d4-a716-446655440000';

afterEach(() => {
  cleanup();
});

describe('TripWorkspaceActions', () => {
  it('renders Viajantes, budget slot, Calendário, Compartilhar, and Nova atividade preserving itinerarySearch', () => {
    const search = '?view=agenda&day=2027-03-10';
    render(
      <MemoryRouter>
        <TripWorkspaceActions
          tripId={TRIP_ID}
          itinerarySearch={search}
          view="agenda"
          dayDate="2027-03-10"
          travelerCount={2}
          travelerNames="Ana, Bruno"
          budgetControl={<button type="button">Orçamento · R$ 150,00</button>}
        />
      </MemoryRouter>,
    );

    const travelersLink = screen.getByRole('link', { name: '2 viajantes' });
    expect(travelersLink).toHaveAttribute('href', `${ROUTES.tripTravelers(TRIP_ID)}${search}`);
    expect(travelersLink).toHaveAttribute('title', 'Ana, Bruno');
    expect(travelersLink).not.toHaveTextContent('Ana, Bruno');

    const budgetButton = screen.getByRole('button', { name: /Orçamento/ });
    expect(budgetButton).toBeInTheDocument();

    const calendarLink = screen.getByRole('link', { name: 'Calendário' });
    expect(calendarLink).toHaveAttribute('href', `${ROUTES.tripCalendar(TRIP_ID)}${search}`);

    const shareLink = screen.getByRole('link', { name: 'Compartilhar' });
    expect(shareLink).toHaveAttribute('href', `${ROUTES.tripSharing(TRIP_ID)}${search}`);

    const newActivityLink = screen.getByRole('link', { name: 'Nova atividade' });
    expect(newActivityLink).toHaveAttribute(
      'href',
      ROUTES.activityNew(TRIP_ID, { date: '2027-03-10' }),
    );

    expect(screen.queryByRole('button', { name: /Mais/i })).not.toBeInTheDocument();
  });

  it('uses fallback Viajantes label when travelerCount is 0 and omits date on overview', () => {
    render(
      <MemoryRouter>
        <TripWorkspaceActions
          tripId={TRIP_ID}
          itinerarySearch="?view=overview"
          view="overview"
          dayDate="2027-03-10"
          travelerCount={0}
          travelerNames={undefined}
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: 'Viajantes' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Nova atividade' })).toHaveAttribute(
      'href',
      ROUTES.activityNew(TRIP_ID),
    );
  });
});
