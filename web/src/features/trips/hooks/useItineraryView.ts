import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMediaQuery } from '@/shared/hooks/useMediaQuery';
import { localStorageKeys } from '@/shared/storage/keys';
import { appLocalStorage } from '@/shared/storage/storage';
import type { TripItineraryDto } from '../api/activities-api';
import type { SharedActivityMove } from '../model/activity-move-summary';
import { formatLocalIsoDate } from '../model/trip-dates';
import { type ItineraryView, resolveItineraryView } from '../model/trip-workspace';

interface UseItineraryViewOptions {
  tripId: string;
  itinerary: TripItineraryDto | undefined;
}

export function useItineraryView({ tripId, itinerary }: UseItineraryViewOptions) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [lastMove, setLastMove] = useState<{
    tripId: string;
    date: string;
    activities: SharedActivityMove[];
  } | null>(null);
  const moveFeedback = lastMove?.tripId === tripId ? lastMove : null;
  const selectedActivityId = searchParams.get('activity');

  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const localDate = formatLocalIsoDate();
  const today = itinerary?.days.find((day) => day.date === localDate);
  const day =
    itinerary?.days.find((item) => item.date === searchParams.get('day')) ??
    today ??
    itinerary?.days[0];
  const view = resolveItineraryView(
    searchParams.get('view'),
    appLocalStorage.getItem(localStorageKeys.itineraryView),
    { hasToday: Boolean(today), isDesktop },
  );
  // Opening a day from the overview focuses its heading synchronously with block 'start'.
  // Keep this effect first so move feedback runs afterward in requestAnimationFrame with block 'nearest'.
  const focusDayHeading = useRef(false);
  useEffect(() => {
    if (focusDayHeading.current && day) {
      const heading = document.getElementById(`day-heading-${day.date}`);
      heading?.focus({ preventScroll: true });
      heading?.scrollIntoView?.({ block: 'start' });
      focusDayHeading.current = false;
    }
  }, [day, view]);

  useEffect(() => {
    if (!moveFeedback || day?.date !== moveFeedback.date) return;
    const frame = requestAnimationFrame(() => {
      const heading = document.getElementById(`day-heading-${moveFeedback.date}`);
      heading?.focus({ preventScroll: true });
      heading?.scrollIntoView?.({ block: 'nearest' });
    });
    return () => cancelAnimationFrame(frame);
  }, [day?.date, moveFeedback]);

  function showView(nextView: ItineraryView, date = day?.date, persist = false) {
    if (persist) {
      appLocalStorage.setItem(localStorageKeys.itineraryView, nextView);
    }
    const next = new URLSearchParams(searchParams);
    focusDayHeading.current = nextView === 'agenda' && view === 'overview';
    next.set('view', nextView);
    if (date) next.set('day', date);
    setSearchParams(next);
  }

  function selectActivity(activityId: string) {
    const next = new URLSearchParams(searchParams);
    next.set('activity', activityId);
    next.set('view', view);
    if (day) next.set('day', day.date);
    setSearchParams(next, { replace: false });
  }

  function closeActivity() {
    if (!searchParams.has('activity')) {
      return;
    }
    const next = new URLSearchParams(searchParams);
    next.delete('activity');
    setSearchParams(next, { replace: true });
  }

  function recordMove(date: string, activities: SharedActivityMove[]) {
    setLastMove({ tripId: itinerary?.tripId ?? tripId, date, activities });
    showView('agenda', date);
  }

  return {
    view,
    day,
    selectedActivityId,
    moveFeedback,
    showView,
    selectActivity,
    closeActivity,
    recordMove,
  };
}
