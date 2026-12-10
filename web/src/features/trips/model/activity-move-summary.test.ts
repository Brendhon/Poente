import { afterEach, describe, expect, it } from 'vitest';
import { applyLocale, DEFAULT_LOCALE } from '@/shared/i18n';
import { formatActivityMoveSummary } from './activity-move-summary';

afterEach(() => {
  applyLocale(DEFAULT_LOCALE);
});

describe('formatActivityMoveSummary', () => {
  it('shows each direction of a swap and distinguishes scheduled and untimed activities', () => {
    const text = formatActivityMoveSummary([
      {
        title: 'Mirante',
        sourceDate: '2027-04-13',
        destinationDate: '2027-04-12',
        startTime: null,
        endTime: null,
      },
      {
        title: 'Praia',
        sourceDate: '2027-04-12',
        destinationDate: '2027-04-13',
        startTime: '09:00',
        endTime: '11:00',
      },
    ]);

    expect(text.split('\n')).toEqual([
      'Mudança no roteiro',
      '• Praia: de segunda-feira, 12 de abril para terça-feira, 13 de abril · 09:00 – 11:00',
      '• Mirante: de terça-feira, 13 de abril para segunda-feira, 12 de abril · Sem horário fixo',
    ]);
  });

  it('appends only the selected meeting point details', () => {
    const meetingPoint = {
      date: '2027-04-13',
      title: 'Almoço',
      startDate: '2027-04-13',
      endDate: '2027-04-13',
      startTime: '12:00',
      endTime: null,
      place: null,
      notes: 'Nota privada',
    };
    const text = formatActivityMoveSummary([], meetingPoint);

    expect(text).toContain(
      'Ponto de encontro: Almoço · terça-feira, 13 de abril · A partir das 12:00',
    );
    expect(text).not.toContain(meetingPoint.notes);
  });

  it('uses only the arrival time for a multi-day meeting point on its first day', () => {
    const text = formatActivityMoveSummary([], {
      date: '2027-04-12',
      title: 'Hotel',
      startDate: '2027-04-12',
      endDate: '2027-04-15',
      startTime: '15:00',
      endTime: '11:00',
      place: null,
    });

    expect(text).toContain(
      'Ponto de encontro: Hotel · segunda-feira, 12 de abril · A partir das 15:00',
    );
    expect(text).not.toContain('11:00');
  });

  it('formats day headings and sorts titles using the active locale (en vs pt-BR)', () => {
    const moves = [
      {
        title: 'Zoo',
        sourceDate: '2027-04-12',
        destinationDate: '2027-04-13',
        startTime: '09:00',
        endTime: '11:00',
      },
      {
        title: 'Aquarium',
        sourceDate: '2027-04-12',
        destinationDate: '2027-04-13',
        startTime: '09:00',
        endTime: '11:00',
      },
    ];

    const enSummary = formatActivityMoveSummary(moves, undefined, 'en');
    expect(enSummary.split('\n')).toEqual([
      'Itinerary change',
      '• Aquarium: from Monday, April 12 to Tuesday, April 13 · 9:00 AM – 11:00 AM',
      '• Zoo: from Monday, April 12 to Tuesday, April 13 · 9:00 AM – 11:00 AM',
    ]);

    applyLocale('pt-BR');
    const ptSummary = formatActivityMoveSummary(moves);
    expect(ptSummary).toContain('segunda-feira, 12 de abril para terça-feira, 13 de abril');
  });
});
