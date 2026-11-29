import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { appLocalStorage } from '@/shared/storage/storage';
import { localStorageKeys } from '@/shared/storage/keys';
import { getAtlasModes } from '../api/atlas-api';
import type { AtlasMode } from '../model/atlas-types';
import { atlasKeys } from './atlas-query-keys';

/** The traveler's remembered mode; deep falls back to fast while the server cannot run it. */
export function useAtlasMode() {
  const modesQuery = useQuery({
    queryKey: atlasKeys.modes(),
    queryFn: ({ signal }) => getAtlasModes(signal),
    staleTime: Infinity,
  });
  const [picked, setPicked] = useState<AtlasMode>(() =>
    appLocalStorage.getItem(localStorageKeys.atlasMode) === 'deep' ? 'deep' : 'fast',
  );
  const deepAvailable = modesQuery.data?.includes('deep') ?? false;

  function setMode(mode: AtlasMode) {
    setPicked(mode);
    appLocalStorage.setItem(localStorageKeys.atlasMode, mode);
  }

  return { mode: deepAvailable ? picked : ('fast' as const), deepAvailable, setMode };
}
