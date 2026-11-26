import { differenceInCalendarDays, format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function formatLocalIsoDate(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Parses YYYY-MM-DD in local time; never use new Date(iso) which shifts UTC-3 dates back a day. */
export function parseIsoDate(iso: string): Date | null {
  const match = ISO_DATE_PATTERN.exec(iso.trim());
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(year, month - 1, day);

  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  return parsed;
}

export function getTripDurationDays(startDate: string, endDate: string): number {
  const start = parseIsoDate(startDate);
  const end = parseIsoDate(endDate);
  if (!start || !end) {
    return 1;
  }
  return Math.max(1, differenceInCalendarDays(end, start) + 1);
}

export function formatTripDuration(days: number): string {
  return days === 1 ? '1 dia' : `${days} dias`;
}

export function formatTripDateRange(startDate: string, endDate: string): string {
  const start = parseIsoDate(startDate);
  const end = parseIsoDate(endDate);
  if (!start || !end) {
    return `${startDate} – ${endDate}`;
  }

  if (startDate === endDate) {
    return format(start, 'd MMM yyyy', { locale: ptBR });
  }

  const sameYear = start.getFullYear() === end.getFullYear();
  const sameMonth = sameYear && start.getMonth() === end.getMonth();

  if (sameMonth) {
    return `${format(start, 'd', { locale: ptBR })} – ${format(end, 'd MMM yyyy', { locale: ptBR })}`;
  }

  if (sameYear) {
    return `${format(start, 'd MMM', { locale: ptBR })} – ${format(end, 'd MMM yyyy', { locale: ptBR })}`;
  }

  return `${format(start, 'd MMM yyyy', { locale: ptBR })} – ${format(end, 'd MMM yyyy', { locale: ptBR })}`;
}
