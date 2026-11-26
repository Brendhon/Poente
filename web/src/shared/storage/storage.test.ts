import { describe, expect, it } from 'vitest';
import { APP_STORAGE_PREFIX, localStorageKeys, sessionStorageKeys } from './keys';
import { appLocalStorage, appSessionStorage } from './storage';

describe('storage keys and safe wrappers', () => {
  it('namespaces every storage key under poente:', () => {
    for (const key of [...Object.values(localStorageKeys), ...Object.values(sessionStorageKeys)]) {
      expect(key.startsWith(APP_STORAGE_PREFIX)).toBe(true);
    }
  });

  it('degrades safely when window storage is unavailable (node environment)', () => {
    expect(appLocalStorage.getItem(localStorageKeys.accessToken)).toBeNull();
    expect(() => appLocalStorage.setItem(localStorageKeys.accessToken, 'tok')).not.toThrow();
    expect(() => appSessionStorage.removeItem(sessionStorageKeys.postLoginRedirect)).not.toThrow();
  });
});
