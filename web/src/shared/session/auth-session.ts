import { z } from 'zod';
import { isAppLocale } from '@/shared/i18n/locales';
import { localStorageKeys } from '@/shared/storage/keys';
import { appLocalStorage } from '@/shared/storage/storage';
import type { AuthUser } from './auth-types';

const authUserSchema = z.object({
  id: z.string().min(1),
  email: z.string().min(1),
  name: z.string().min(1),
  pictureUrl: z.string().nullable(),
  // Missing (cached before the field existed) or unsupported values mean no preference.
  preferredLocale: z
    .string()
    .nullish()
    .transform((value) => (isAppLocale(value) ? value : null)),
});

export function getAccessToken(): string | null {
  return appLocalStorage.getItem(localStorageKeys.accessToken);
}

export function setAccessToken(token: string): void {
  appLocalStorage.setItem(localStorageKeys.accessToken, token);
}

export function getCachedUser(): AuthUser | null {
  const raw = appLocalStorage.getItem(localStorageKeys.user);
  if (!raw) {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    const result = authUserSchema.safeParse(parsed);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export function setCachedUser(user: AuthUser): void {
  appLocalStorage.setItem(localStorageKeys.user, JSON.stringify(user));
}

export function saveAuthSession(token: string, user: AuthUser): void {
  setAccessToken(token);
  setCachedUser(user);
}

/** Removes only user-scoped session keys so browser-level preferences survive sign-out. */
export function clearAuthSession(): void {
  appLocalStorage.removeItem(localStorageKeys.accessToken);
  appLocalStorage.removeItem(localStorageKeys.user);
}
