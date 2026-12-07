import { localStorageKeys } from '@/shared/storage/keys';
import { appLocalStorage } from '@/shared/storage/storage';
import { isAppLocale, resolveBrowserLocale, type AppLocale } from './locales';

/** Returns the language the traveler picked explicitly on this device, if any. */
export function getDeviceLocale(): AppLocale | null {
  const stored = appLocalStorage.getItem(localStorageKeys.locale);
  return isAppLocale(stored) ? stored : null;
}

export function setDeviceLocale(locale: AppLocale): void {
  appLocalStorage.setItem(localStorageKeys.locale, locale);
}

/** Startup language before any account is known: device choice, then browser languages. */
export function resolveInitialLocale(): AppLocale {
  const languages = typeof navigator === 'undefined' ? [] : (navigator.languages ?? []);
  return getDeviceLocale() ?? resolveBrowserLocale(languages);
}
