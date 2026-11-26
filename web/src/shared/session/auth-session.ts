import { localStorageKeys } from '@/shared/storage/keys';
import { appLocalStorage } from '@/shared/storage/storage';

export function getAccessToken(): string | null {
  return appLocalStorage.getItem(localStorageKeys.accessToken);
}

export function setAccessToken(token: string): void {
  appLocalStorage.setItem(localStorageKeys.accessToken, token);
}

/** Removes only user-scoped session keys so browser-level preferences survive sign-out. */
export function clearAuthSession(): void {
  appLocalStorage.removeItem(localStorageKeys.accessToken);
  appLocalStorage.removeItem(localStorageKeys.user);
}
