import { useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ATLAS_PARAMS } from '@/shared/routes/routes';
import { localStorageKeys } from '@/shared/storage/keys';
import { appLocalStorage } from '@/shared/storage/storage';
import type { AtlasFocus } from '../model/atlas-types';
import { useMediaQuery } from './useMediaQuery';

/** Wide enough for the itinerary and a docked Atlas column side by side. */
export const DOCKED_QUERY = '(min-width: 1280px)';

/**
 * Open state of the trip Atlas panel. Docked, it stays open unless the traveler closed it (a
 * stored choice); as an overlay it opens only through `?atlas=1`, so Back closes it.
 */
export function useAtlasPanel() {
  const docked = useMediaQuery(DOCKED_QUERY);
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [closedByChoice, setClosedByChoice] = useState(
    () => appLocalStorage.getItem(localStorageKeys.atlasPanelClosed) === '1',
  );
  const requested = searchParams.get(ATLAS_PARAMS.open) === '1';
  const isOpen = requested || (docked && !closedByChoice);

  const focusDate = searchParams.get(ATLAS_PARAMS.focusDate) ?? undefined;
  const focusActivity = searchParams.get(ATLAS_PARAMS.focusActivity) ?? undefined;
  const focus: AtlasFocus | undefined =
    focusDate || focusActivity
      ? {
          ...(focusDate ? { date: focusDate } : {}),
          ...(focusActivity ? { activityId: focusActivity } : {}),
        }
      : undefined;

  function withoutAtlas(params: URLSearchParams) {
    const next = new URLSearchParams(params);
    Object.values(ATLAS_PARAMS).forEach((key) => next.delete(key));
    return next;
  }

  function open() {
    if (docked) {
      appLocalStorage.removeItem(localStorageKeys.atlasPanelClosed);
      setClosedByChoice(false);
      return;
    }
    const next = new URLSearchParams(searchParams);
    next.set(ATLAS_PARAMS.open, '1');
    setSearchParams(next);
  }

  function close() {
    if (docked) {
      appLocalStorage.setItem(localStorageKeys.atlasPanelClosed, '1');
      setClosedByChoice(true);
    } else if (requested && location.key !== 'default') {
      // Opening pushed `?atlas=1`; going back keeps one history entry per open overlay.
      navigate(-1);
      return;
    }
    setSearchParams(withoutAtlas(searchParams), { replace: true });
  }

  function clearFocus() {
    const next = new URLSearchParams(searchParams);
    next.delete(ATLAS_PARAMS.focusDate);
    next.delete(ATLAS_PARAMS.focusActivity);
    setSearchParams(next, { replace: true });
  }

  return { docked, isOpen, open, close, focus, clearFocus };
}
