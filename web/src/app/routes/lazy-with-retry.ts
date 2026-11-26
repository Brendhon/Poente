import { lazy, type ComponentType } from 'react';
import { sessionStorageKeys } from '@/shared/storage/keys';
import { appSessionStorage } from '@/shared/storage/storage';

export function lazyWithRetry<T extends ComponentType<object>>(
  loader: () => Promise<{ default: T }>,
  onReload: () => void = () => window.location.reload(),
) {
  return lazy(async () => {
    try {
      const mod = await loader();
      appSessionStorage.removeItem(sessionStorageKeys.lazyRetry);
      return mod;
    } catch (error) {
      const alreadyRetried = appSessionStorage.getItem(sessionStorageKeys.lazyRetry) === '1';
      if (!alreadyRetried) {
        appSessionStorage.setItem(sessionStorageKeys.lazyRetry, '1');
        // Reload only if sessionStorage actually persisted the flag, preventing infinite loops.
        if (appSessionStorage.getItem(sessionStorageKeys.lazyRetry) === '1') {
          onReload();
          return new Promise<{ default: T }>(() => {});
        }
      }
      throw error;
    }
  });
}
