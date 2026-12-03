import { CalendarDays, MapPin, Printer } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { formatBudgetAmount } from '@/shared/format/budget-amount';
import { Button, Skeleton } from '@/shared/ui';
import type { SharedItinerary, SharedItineraryItem } from '../api/trip-sharing-api';
import { formatTripDateRange, parseIsoDate } from '../model/trip-dates';
import printStyles from './shared-itinerary-print.css?inline';

const dayFormat = new Intl.DateTimeFormat('pt-BR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

function formatDay(date: string) {
  const parsed = parseIsoDate(date);
  return parsed ? dayFormat.format(parsed) : date;
}

function SharedItem({ item, currency }: { item: SharedItineraryItem; currency?: string }) {
  const isMultiDay = item.startDate !== item.endDate;
  const hours = item.startTime
    ? [item.startTime, item.endTime].filter(Boolean).join(' – ')
    : item.endTime
      ? `Até ${item.endTime}`
      : 'Sem horário';
  const placeSearch = item.place
    ? new URLSearchParams({ api: '1', query: item.title, query_place_id: item.place.id })
    : null;

  return (
    <li className="shared-itinerary-item grid gap-1 py-3 sm:grid-cols-[7rem_minmax(0,1fr)_auto] sm:gap-4">
      <p className="text-sm text-text-secondary tabular-nums">
        {isMultiDay ? (
          <span className="block">{formatTripDateRange(item.startDate, item.endDate)}</span>
        ) : null}
        {hours}
      </p>
      <div className="min-w-0">
        <p className="shared-itinerary-item-title font-semibold wrap-anywhere">{item.title}</p>
        {item.place && placeSearch ? (
          <div className="mt-1 text-sm wrap-anywhere text-text-secondary">
            <p className="shared-itinerary-print-hide">
              {[item.place.name, item.place.address].filter(Boolean).join(' · ')}
              <span className="block text-xs">Dados do Google Maps</span>
            </p>
            <a
              href={`https://www.google.com/maps/search/?${placeSearch}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center rounded-sm text-accent-text underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-accent-text"
              aria-label={`Abrir no Google Maps (${item.place.name}, nova aba)`}
            >
              Abrir no Google Maps
            </a>
          </div>
        ) : null}
      </div>
      {currency && item.costAmount !== undefined ? (
        <p className="text-sm font-semibold wrap-anywhere tabular-nums">
          {formatBudgetAmount(item.costAmount, currency)}
        </p>
      ) : null}
    </li>
  );
}

export function SharedItineraryLoading() {
  return (
    <div role="status" aria-label="Carregando roteiro" className="space-y-4">
      <Skeleton className="h-24 w-full rounded-xl" />
      <Skeleton className="h-48 w-full rounded-xl" />
    </div>
  );
}

export function SharedItineraryDocument({
  itinerary,
  embedded = false,
}: {
  itinerary: SharedItinerary;
  embedded?: boolean;
}) {
  const content = useRef<HTMLElement>(null);
  const printFrame = useRef<HTMLIFrameElement>(null);
  const [printError, setPrintError] = useState(false);
  const headingPrefix = useId();
  const daySelectId = useId();
  const Title = embedded ? 'h2' : 'h1';
  const DayHeading = embedded ? 'h3' : 'h2';

  useEffect(() => () => printFrame.current?.remove(), []);

  function print() {
    const article = content.current;
    if (!article) return;
    setPrintError(false);
    printFrame.current?.remove();
    const frame = document.createElement('iframe');
    frame.title = 'Impressão do roteiro';
    frame.className = 'fixed bottom-0 left-0 h-0 w-0 border-0';
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    document.body.append(frame);
    printFrame.current = frame;
    const target = frame.contentDocument;
    const printWindow = frame.contentWindow;
    if (!target || !printWindow || typeof printWindow.print !== 'function') {
      frame.remove();
      setPrintError(true);
      return;
    }

    const style = target.createElement('style');
    style.textContent = printStyles;
    target.documentElement.lang = 'pt-BR';
    target.title = 'Roteiro Poente';
    target.head.append(style);
    const printable = target.importNode(article, true);
    printable.querySelectorAll('.shared-itinerary-print-hide').forEach((node) => node.remove());
    printable.querySelectorAll('a').forEach((link) => link.removeAttribute('aria-label'));
    target.body.append(printable);
    printWindow.addEventListener('afterprint', () => frame.remove(), { once: true });
    try {
      printWindow.print();
    } catch {
      frame.remove();
      setPrintError(true);
    }
  }

  return (
    <div className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        {itinerary.days.length > 1 ? (
          <div className="min-w-0">
            <label htmlFor={daySelectId} className="mb-1 block text-sm font-medium">
              Ir para o dia
            </label>
            <select
              id={daySelectId}
              value=""
              onChange={(event) =>
                document.getElementById(`${headingPrefix}-${event.target.value}`)?.focus()
              }
              className="min-h-11 max-w-full rounded-lg border border-border-strong bg-bg-elevated px-3 text-sm text-text-primary focus-visible:outline-2 focus-visible:outline-accent-text"
            >
              <option value="" disabled>
                Escolha uma data
              </option>
              {itinerary.days.map(({ date }) => (
                <option key={date} value={date}>
                  {formatDay(date)}
                </option>
              ))}
            </select>
          </div>
        ) : null}
        <Button
          variant="secondary"
          onClick={print}
          leftIcon={<Printer size={17} aria-hidden="true" />}
        >
          Imprimir ou salvar em PDF
        </Button>
      </div>
      {printError ? (
        <p role="alert" className="text-sm text-danger">
          Não foi possível abrir a impressão neste navegador.
        </p>
      ) : null}
      <article
        ref={content}
        aria-labelledby={`${headingPrefix}-title`}
        className="shared-itinerary space-y-6"
      >
        <header className="space-y-3 border-b border-border-subtle pb-6">
          <Title
            id={`${headingPrefix}-title`}
            className="shared-itinerary-title font-display text-3xl font-semibold wrap-anywhere md:text-4xl"
          >
            {itinerary.title}
          </Title>
          <p className="flex items-start gap-2 text-sm wrap-anywhere text-text-secondary">
            <MapPin size={17} className="mt-0.5 shrink-0 text-accent-text" aria-hidden="true" />
            {[...itinerary.destinations, itinerary.country].join(' · ')}
          </p>
          <p className="flex items-center gap-2 text-sm text-text-secondary">
            <CalendarDays size={17} className="shrink-0 text-accent-text" aria-hidden="true" />
            {formatTripDateRange(itinerary.startDate, itinerary.endDate)}
          </p>
          {itinerary.budget ? (
            <p className="text-sm font-semibold">
              Total registrado{' '}
              {formatBudgetAmount(itinerary.budget.total, itinerary.budget.currency)}
            </p>
          ) : null}
        </header>
        {itinerary.days.map((day) => {
          const items = [...day.spans, ...day.timed, ...day.untimed];
          const headingId = `${headingPrefix}-${day.date}`;
          return (
            <section key={day.date} aria-labelledby={headingId} className="shared-itinerary-day">
              <DayHeading
                id={headingId}
                tabIndex={-1}
                className="shared-itinerary-day-heading scroll-mt-24 rounded-sm font-display text-xl font-semibold focus-visible:outline-2 focus-visible:outline-accent-text"
              >
                <time dateTime={day.date} className="capitalize">
                  {formatDay(day.date)}
                </time>
              </DayHeading>
              {items.length ? (
                <ul
                  role="list"
                  className="mt-2 divide-y divide-border-subtle rounded-xl border border-border-subtle bg-bg-surface px-4"
                >
                  {items.map((item, index) => (
                    <SharedItem key={index} item={item} currency={itinerary.budget?.currency} />
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-text-secondary">Sem atividades programadas.</p>
              )}
            </section>
          );
        })}
      </article>
    </div>
  );
}
