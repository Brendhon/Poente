// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ActivityDto, ItineraryDayDto } from '../api/activities-api';
import type { SharedActivityMove } from '../model/activity-move-summary';
import { ItineraryDaySection } from './ItineraryDaySection';

function activity(overrides: Partial<ActivityDto> & Pick<ActivityDto, 'id' | 'title'>) {
  return {
    tripId: 'trip-1',
    type: 'leisure',
    subType: null,
    place: null,
    startDate: '2027-03-10',
    endDate: '2027-03-10',
    startTime: null,
    endTime: null,
    notes: null,
    status: 'idea',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    costAmount: null,
    ...overrides,
  } satisfies ActivityDto;
}

const HOTEL = activity({
  id: 'hotel',
  title: 'Hotel Boa Viagem',
  type: 'accommodation',
  endDate: '2027-03-12',
  status: 'booked',
  costAmount: '900.00',
});
const MARKET = activity({ id: 'market', title: 'Feira livre', notes: 'Levar sacola' });
const MUSEUM = activity({
  id: 'museum',
  title: 'Museu',
  startTime: '12:00:00',
  endTime: '14:00:00',
});

const DAY: ItineraryDayDto = {
  dayNumber: 1,
  date: '2027-03-10',
  dailyDurationMinutes: 120,
  hasTimeConflicts: false,
  banners: [HOTEL],
  untimedItems: [MARKET],
  timedItems: [
    { activity: MUSEUM, durationMinutes: 120, hasTimeConflict: false, conflictingActivityIds: [] },
  ],
};

const MOVE: SharedActivityMove = {
  title: 'Museu',
  sourceDate: '2027-03-11',
  destinationDate: '2027-03-10',
  startTime: '12:00:00',
  endTime: '14:00:00',
};

function renderDay(day: ItineraryDayDto, movedActivities?: SharedActivityMove[]) {
  const onSelectActivity = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <ItineraryDaySection
          tripId="trip-1"
          day={day}
          days={[day]}
          currency="BRL"
          movedActivities={movedActivities}
          onMoved={vi.fn()}
          onSelectActivity={onSelectActivity}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { onSelectActivity };
}

/** The cards under a section caption such as "Sem horário definido". */
function section(caption: string) {
  const heading = screen.getByText(caption);
  return heading.parentElement as HTMLElement;
}

afterEach(cleanup);

describe('ItineraryDaySection', () => {
  it('shows stays, untimed items and the schedule in their own sections', async () => {
    const user = userEvent.setup();
    const { onSelectActivity } = renderDay(DAY);

    const stays = section('Hospedagem e estadias multi-dia');
    expect(within(stays).getByRole('heading', { name: 'Hotel Boa Viagem' })).toBeInTheDocument();
    expect(within(stays).getByText('Check-in')).toBeInTheDocument();
    expect(within(stays).getByText(/900,00/)).toBeInTheDocument();

    const untimed = section('Sem horário definido');
    expect(within(untimed).getByRole('heading', { name: 'Feira livre' })).toBeInTheDocument();
    expect(within(untimed).getByText('Dia todo / livre')).toBeInTheDocument();
    expect(within(untimed).getByText('Levar sacola')).toBeInTheDocument();
    expect(within(untimed).queryByText('Museu')).not.toBeInTheDocument();

    const schedule = section('Cronograma do dia');
    expect(within(schedule).getByRole('heading', { name: 'Museu' })).toBeInTheDocument();
    expect(screen.queryByText('Nenhuma atividade registrada para este dia ainda.')).toBeNull();

    // Each card's heading sits inside its open button; the status menu is a sibling button.
    await user.click(within(stays).getByRole('heading', { name: 'Hotel Boa Viagem' }));
    await user.click(within(untimed).getByRole('heading', { name: 'Feira livre' }));
    expect(onSelectActivity.mock.calls).toEqual([['hotel'], ['market']]);
  });

  it('names the check-out day of a stay and hides empty sections', () => {
    renderDay({
      ...DAY,
      date: '2027-03-12',
      dayNumber: 3,
      untimedItems: [],
      timedItems: [],
    });

    expect(
      within(section('Hospedagem e estadias multi-dia')).getByText('Check-out'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Sem horário definido')).not.toBeInTheDocument();
    expect(screen.queryByText('Cronograma do dia')).not.toBeInTheDocument();
  });

  it('announces moved activities and offers to share them', () => {
    renderDay(DAY, [MOVE]);
    expect(screen.getByRole('status')).toHaveTextContent('Atividade movida.');
    expect(screen.getByRole('button', { name: 'Compartilhar alteração' })).toBeInTheDocument();

    cleanup();
    renderDay(DAY, [MOVE, { ...MOVE, title: 'Feira livre', startTime: null, endTime: null }]);
    expect(screen.getByRole('status')).toHaveTextContent('2 atividades movidas.');
  });

  it('keeps an empty live region when nothing moved', () => {
    renderDay(DAY);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    expect(screen.queryByRole('button', { name: 'Compartilhar alteração' })).toBeNull();
  });
});
