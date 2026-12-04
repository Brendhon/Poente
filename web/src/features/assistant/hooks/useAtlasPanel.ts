import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ATLAS_PARAMS } from '@/shared/routes/routes';
import type { AtlasFocus } from '../model/atlas-types';
import { useMediaQuery } from '@/shared/hooks/useMediaQuery';

/** Wide enough for the itinerary and a docked Atlas column side by side. */
export const DOCKED_QUERY = '(min-width: 1280px)';

export function useAtlasPanel() {
  const docked = useMediaQuery(DOCKED_QUERY);
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const isOpen = searchParams.get(ATLAS_PARAMS.open) === '1';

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
    const next = new URLSearchParams(searchParams);
    next.set(ATLAS_PARAMS.open, '1');
    setSearchParams(next, {
      replace: docked,
      preventScrollReset: true,
      state: { atlasOpenedHere: !docked },
    });
  }

  function close() {
    if (!docked && location.state?.atlasOpenedHere && location.key !== 'default') {
      navigate(-1);
      return;
    }
    setSearchParams(withoutAtlas(searchParams), { replace: true, preventScrollReset: true });
  }

  function clearFocus() {
    const next = new URLSearchParams(searchParams);
    next.delete(ATLAS_PARAMS.focusDate);
    next.delete(ATLAS_PARAMS.focusActivity);
    setSearchParams(next, { replace: true, preventScrollReset: true, state: location.state });
  }

  return { docked, isOpen, open, close, focus, clearFocus };
}
