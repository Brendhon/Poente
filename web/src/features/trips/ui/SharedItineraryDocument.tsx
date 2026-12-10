import { useTranslation } from 'react-i18next';
import loraFontUrl from '@fontsource/lora/files/lora-latin-600-normal.woff2?url';
import jakartaFontUrl from '@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-400-normal.woff2?url';
import jakartaSemiboldUrl from '@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-600-normal.woff2?url';
import { CalendarDays, MapPin, Printer } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { formatBudgetAmount } from '@/shared/format/budget-amount';
import { getIntlLocale, useActiveLocale } from '@/shared/i18n';
import { Button, ChoiceMenu, Skeleton } from '@/shared/ui';
import type { SharedItinerary, SharedItineraryItem } from '../api/trip-sharing-api';
import { getCategoryMeta } from '../model/activity-categories';
import { formatActivityTime } from '../model/itinerary-formatters';
import { formatTripDateRange, parseIsoDate } from '../model/trip-dates';
import printStyles from './shared-itinerary-print.css?inline';

function createDayFormatters(intlLocale: string) {
  return {
    dayFormat: new Intl.DateTimeFormat(intlLocale, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }),
    printDayFormat: new Intl.DateTimeFormat(intlLocale, { day: '2-digit', month: 'short' }),
    weekdayFormat: new Intl.DateTimeFormat(intlLocale, { weekday: 'long' }),
  };
}

function SharedItem({
  item,
  currency,
  hidden,
}: {
  item: SharedItineraryItem;
  currency?: string;
  hidden: boolean;
}) {
  const { t } = useTranslation('trips');
  const locale = useActiveLocale();
  const isMultiDay = item.startDate !== item.endDate;
  const hours = item.startTime
    ? [
        formatActivityTime(item.startTime, locale),
        item.endTime && formatActivityTime(item.endTime, locale),
      ]
        .filter(Boolean)
        .join(' – ')
    : item.endTime
      ? t('time.until', { time: formatActivityTime(item.endTime, locale) })
      : t('time.noTimeShared');
  const placeSearch = item.place
    ? new URLSearchParams({ api: '1', query: item.title, query_place_id: item.place.id })
    : null;

  return (
    <li
      hidden={hidden}
      data-print-show={hidden || undefined}
      className="shared-itinerary-item grid grid-cols-1 gap-1 py-3 sm:grid-cols-[7rem_minmax(0,1fr)_auto] sm:gap-4"
    >
      <p className="shared-itinerary-item-time text-sm text-text-secondary tabular-nums">
        {isMultiDay ? (
          <span className="block">{formatTripDateRange(item.startDate, item.endDate, locale)}</span>
        ) : null}
        {hours}
      </p>
      <div className="min-w-0">
        <p className="shared-itinerary-item-title font-semibold wrap-anywhere">{item.title}</p>
        {item.place && placeSearch ? (
          <div className="shared-itinerary-place mt-1 text-sm wrap-anywhere text-text-secondary">
            <p className="shared-itinerary-print-hide">
              {[item.place.name, item.place.address].filter(Boolean).join(' · ')}
              <span className="block text-xs">{t('place.mapsAttribution')}</span>
            </p>
            <a
              href={`https://www.google.com/maps/search/?${placeSearch}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center rounded-sm text-accent-text underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-accent-text"
              aria-label={t('sharing.mapsLink', { name: item.place.name })}
            >
              {t('place.googleMaps')}
            </a>
          </div>
        ) : null}
      </div>
      {currency && item.costAmount !== undefined ? (
        <p className="shared-itinerary-item-cost text-sm font-semibold wrap-anywhere tabular-nums">
          {formatBudgetAmount(item.costAmount, currency, locale)}
        </p>
      ) : null}
    </li>
  );
}

export function SharedItineraryLoading() {
  const { t } = useTranslation('trips');
  return (
    <div role="status" aria-label={t('itinerary.loadingDocument')} className="space-y-4">
      <Skeleton className="h-24 w-full rounded-xl" />
      <Skeleton className="h-48 w-full rounded-xl" />
    </div>
  );
}

export function SharedItineraryDocument({
  itinerary,
  embedded = false,
  compact = false,
}: {
  itinerary: SharedItinerary;
  embedded?: boolean;
  compact?: boolean;
}) {
  const { t } = useTranslation('trips');
  const locale = useActiveLocale();
  const { dayFormat, printDayFormat, weekdayFormat } = useMemo(
    () => createDayFormatters(getIntlLocale(locale)),
    [locale],
  );
  const formatDay = (date: string) => {
    const parsed = parseIsoDate(date);
    return parsed ? dayFormat.format(parsed) : date;
  };
  const content = useRef<HTMLElement>(null);
  const printFrame = useRef<HTMLIFrameElement>(null);
  const [printError, setPrintError] = useState(false);
  const [isPreparingPrint, setIsPreparingPrint] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const headingPrefix = useId();
  const Title = embedded ? 'h3' : 'h1';
  const DayHeading = embedded ? 'h4' : 'h2';
  const isCollapsed = compact && !expanded;
  const firstDay = itinerary.days[0];
  const canExpand =
    itinerary.days.length > 1 ||
    (firstDay && firstDay.spans.length + firstDay.timed.length + firstDay.untimed.length > 1);

  useEffect(() => () => printFrame.current?.remove(), []);

  async function print() {
    const article = content.current;
    if (!article) return;
    setPrintError(false);
    printFrame.current?.remove();
    const frame = document.createElement('iframe');
    frame.title = t('sharing.printTitle');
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
    style.textContent = `
      @font-face { font-family: Lora; src: url("${loraFontUrl}") format("woff2"); font-weight: 600; }
      @font-face { font-family: Jakarta; src: url("${jakartaFontUrl}") format("woff2"); font-weight: 400; }
      @font-face { font-family: Jakarta; src: url("${jakartaSemiboldUrl}") format("woff2"); font-weight: 600; }
      ${printStyles}
      @page { @top-left { content: "${itinerary.title.replace(/\s+/g, ' ').replace(/["\\]/g, '\\$&')}"; } }
      @page :first { @top-left { content: none; } }
    `;
    target.documentElement.lang = locale;
    target.title = t('sharing.printFallback');
    target.head.append(style);
    const printable = target.importNode(article, true);
    printable.querySelectorAll('.shared-itinerary-print-hide').forEach((node) => node.remove());
    printable.querySelectorAll('[data-print-show]').forEach((node) => {
      node.removeAttribute('hidden');
      node.removeAttribute('data-print-show');
    });
    printable.querySelectorAll('a').forEach((link) => link.removeAttribute('aria-label'));
    target.body.append(printable);
    printWindow.addEventListener('afterprint', () => frame.remove(), { once: true });
    setIsPreparingPrint(true);
    try {
      await Promise.allSettled([
        target.fonts?.load('600 24pt Lora'),
        target.fonts?.load('400 11pt Jakarta'),
        target.fonts?.load('600 11pt Jakarta'),
        printable.querySelector('img')?.decode?.(),
      ]);
      if (frame.isConnected) printWindow.print();
    } catch {
      frame.remove();
      setPrintError(true);
    } finally {
      if (printFrame.current === frame) setIsPreparingPrint(false);
    }
  }

  return (
    <div className="min-w-0 space-y-4">
      <article
        ref={content}
        aria-labelledby={`${headingPrefix}-title`}
        className="shared-itinerary space-y-6"
      >
        <header className="shared-itinerary-header space-y-3">
          <div className="shared-itinerary-print-brand" hidden data-print-show>
            <img src="/logo.svg" alt="" width="32" height="32" />
            <span>Poente</span>
          </div>
          <Title
            id={`${headingPrefix}-title`}
            className="shared-itinerary-title font-display text-3xl font-semibold wrap-anywhere md:text-4xl"
          >
            {itinerary.title}
          </Title>
          {!embedded ? (
            <p className="shared-itinerary-print-hide text-xs font-medium text-text-secondary">
              {t('sharing.readOnly')}
            </p>
          ) : null}
          <p className="shared-itinerary-meta flex items-start gap-2 text-sm wrap-anywhere text-text-secondary">
            <MapPin size={17} className="mt-0.5 shrink-0 text-accent-text" aria-hidden="true" />
            {[...itinerary.destinations, itinerary.country].join(' · ')}
          </p>
          <p className="shared-itinerary-meta flex items-center gap-2 text-sm text-text-secondary">
            <CalendarDays size={17} className="shrink-0 text-accent-text" aria-hidden="true" />
            {formatTripDateRange(itinerary.startDate, itinerary.endDate)}
          </p>
          {itinerary.travelers && (
            <div className="text-sm">
              <p className="font-semibold">
                {itinerary.travelers.count === undefined
                  ? t('sharing.countUnknown')
                  : t('traveler.count', { count: itinerary.travelers.count })}
              </p>
              {Boolean(itinerary.travelers.names?.length) && (
                <p className="wrap-anywhere text-text-secondary">
                  {itinerary.travelers.names?.join(', ')}
                </p>
              )}
            </div>
          )}
          {itinerary.budget && (
            <div className="shared-itinerary-total space-y-1 text-sm">
              {itinerary.budget.hasCosts === false ? (
                <p>{t('budget.noAmounts')}</p>
              ) : (
                <>
                  <p className="font-semibold">
                    {t('budget.estimatedTotal')}{' '}
                    {formatBudgetAmount(itinerary.budget.total, itinerary.budget.currency, locale)}
                  </p>
                  {itinerary.budget.averagePerTraveler !== undefined && (
                    <p className="font-semibold">
                      {t('budget.estimatedAverage')}{' '}
                      {formatBudgetAmount(
                        itinerary.budget.averagePerTraveler,
                        itinerary.budget.currency,
                        locale,
                      )}
                    </p>
                  )}
                  <p className="text-text-secondary">{t('sharing.estimateHint')}</p>
                </>
              )}
            </div>
          )}
        </header>
        <div className="shared-itinerary-print-hide flex flex-wrap items-end justify-between gap-3 border-b border-border-subtle pb-5">
          {!isCollapsed && itinerary.days.length > 1 ? (
            <div className="w-full min-w-0 sm:w-auto">
              <ChoiceMenu
                label={t('itinerary.goToDay')}
                restoreFocusOnSelect={false}
                options={itinerary.days.map(({ date }) => ({
                  value: date,
                  label: formatDay(date),
                }))}
                onChange={(date) => {
                  const target = document.getElementById(`${headingPrefix}-${date}`);
                  const reducedMotion =
                    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
                  target?.scrollIntoView?.({
                    behavior: reducedMotion ? 'auto' : 'smooth',
                    block: 'start',
                  });
                  target?.focus({ preventScroll: true });
                }}
              />
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              onClick={() => void print()}
              isLoading={isPreparingPrint}
              leftIcon={<Printer size={17} aria-hidden="true" />}
            >
              {t('sharing.print')}
            </Button>
            {compact && canExpand ? (
              <Button
                variant="ghost"
                aria-expanded={expanded}
                aria-controls={`${headingPrefix}-days`}
                onClick={() => setExpanded(!expanded)}
              >
                {expanded ? t('sharing.collapse') : t('sharing.expand')}
              </Button>
            ) : null}
          </div>
          {printError ? (
            <p role="alert" className="w-full text-sm text-danger">
              {t('sharing.printError')}
            </p>
          ) : null}
        </div>
        <div id={`${headingPrefix}-days`} className="space-y-6">
          {itinerary.days.map((day, dayIndex) => {
            const items = [...day.spans, ...day.timed, ...day.untimed];
            const headingId = `${headingPrefix}-${day.date}`;
            const hidden = isCollapsed && dayIndex > 0;
            const date = parseIsoDate(day.date);
            return (
              <section
                key={day.date}
                hidden={hidden}
                data-print-show={hidden || undefined}
                aria-labelledby={headingId}
                className="shared-itinerary-day"
              >
                <DayHeading
                  id={headingId}
                  tabIndex={-1}
                  className="shared-itinerary-day-heading scroll-mt-24 rounded-sm font-display text-xl font-semibold focus-visible:outline-2 focus-visible:outline-accent-text"
                >
                  <time dateTime={day.date} className="shared-itinerary-print-hide capitalize">
                    {formatDay(day.date)}
                  </time>
                  <time
                    dateTime={day.date}
                    className="shared-itinerary-print-date"
                    hidden
                    data-print-show
                  >
                    {date
                      ? printDayFormat.format(date).replace(/\./g, '').replace(' de ', ' ')
                      : day.date}
                  </time>
                  <span className="shared-itinerary-print-day" hidden data-print-show>
                    {date ? `${weekdayFormat.format(date)} · ` : ''}
                    {t('itinerary.day', { day: dayIndex + 1 })}
                  </span>
                </DayHeading>
                {items.length ? (
                  <ul
                    role="list"
                    className="mt-2 divide-y divide-border-subtle rounded-xl border border-border-subtle bg-bg-surface px-4"
                  >
                    {items.map((item, index) => (
                      <SharedItem
                        key={index}
                        item={item}
                        currency={itinerary.budget?.currency}
                        hidden={isCollapsed && index > 0}
                      />
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-sm text-text-secondary">{t('sharing.emptyDay')}</p>
                )}
              </section>
            );
          })}
        </div>
        {itinerary.budget && itinerary.expenses && itinerary.expenses.length > 0 ? (
          <section
            aria-label={t('budget.generalCosts')}
            className="shared-itinerary-day mt-8 border-t border-border-subtle pt-6"
          >
            <DayHeading className="shared-itinerary-day-heading font-display text-xl font-semibold">
              {t('budget.generalCosts')}
            </DayHeading>
            <ul
              role="list"
              className="mt-2 divide-y divide-border-subtle rounded-xl border border-border-subtle bg-bg-surface px-4"
            >
              {itinerary.expenses.map((expense, index) => (
                <li
                  key={`${expense.title}-${index}`}
                  className="shared-itinerary-expense flex flex-wrap items-baseline justify-between gap-2 py-3 text-sm"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="shared-itinerary-item-title font-medium wrap-anywhere">
                      {expense.title}{' '}
                      <span className="shared-itinerary-meta text-xs font-normal text-text-secondary">
                        · {getCategoryMeta(expense.category, locale).label}
                      </span>
                    </p>
                    {expense.notes ? (
                      <p className="shared-itinerary-meta text-xs text-text-secondary wrap-anywhere">
                        {expense.notes}
                      </p>
                    ) : null}
                  </div>
                  <span className="shared-itinerary-item-cost shrink-0 font-semibold tabular-nums">
                    {formatBudgetAmount(expense.costAmount, itinerary.budget!.currency, locale)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </article>
    </div>
  );
}
