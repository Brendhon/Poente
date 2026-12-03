import { describe, expect, it } from 'vitest';
import {
  buildCalendarShareData,
  buildCalendarWebcalUrl,
  buildItineraryShareData,
  formatItineraryShareMessage,
} from './trip-share-message';

describe('trip-share-message', () => {
  const shareUrl = 'https://poente.example.com/itinerary#' + 'a'.repeat(43);

  it('builds a contextual itinerary share payload with title and formatted date range', () => {
    expect(
      buildItineraryShareData(shareUrl, {
        title: 'Lisboa em Família',
        startDate: '2027-05-10',
        endDate: '2027-05-14',
      }),
    ).toEqual({
      title: 'Lisboa em Família · Poente',
      text: 'Confira o roteiro "Lisboa em Família" (10 – 14 mai 2027) no Poente:',
      url: shareUrl,
    });
  });

  it('falls back cleanly when itinerary details are unavailable', () => {
    expect(buildItineraryShareData(shareUrl)).toEqual({
      title: 'Roteiro compartilhado · Poente',
      text: 'Veja o roteiro da viagem no Poente:',
      url: shareUrl,
    });
  });

  it('formats a multiline share message for chat paste', () => {
    expect(
      formatItineraryShareMessage(shareUrl, {
        title: 'Lisboa em Família',
        startDate: '2027-05-10',
        endDate: '2027-05-14',
      }),
    ).toBe(`Confira o roteiro "Lisboa em Família" (10 – 14 mai 2027) no Poente:\n${shareUrl}`);
  });

  it('converts HTTP(S) calendar URLs into webcal:// and rejects invalid inputs', () => {
    expect(buildCalendarWebcalUrl('https://api.poente.example.com/calendar/abc.ics')).toBe(
      'webcal://api.poente.example.com/calendar/abc.ics',
    );
    expect(buildCalendarWebcalUrl('http://localhost:8080/calendar/abc.ics')).toBe(
      'webcal://localhost:8080/calendar/abc.ics',
    );
    expect(buildCalendarWebcalUrl('')).toBeNull();
    expect(buildCalendarWebcalUrl('javascript:alert(1)')).toBeNull();
  });

  it('builds a calendar share payload with and without trip name', () => {
    const feedUrl = 'https://api.poente.example.com/calendar/abc.ics';
    expect(buildCalendarShareData(feedUrl, 'Expedição Peru')).toEqual({
      title: 'Agenda · Expedição Peru · Poente',
      text: 'Assine a agenda da viagem "Expedição Peru" no Poente:',
      url: feedUrl,
    });
    expect(buildCalendarShareData(feedUrl)).toEqual({
      title: 'Agenda da viagem · Poente',
      text: 'Assine a agenda da viagem no Poente:',
      url: feedUrl,
    });
  });
});
