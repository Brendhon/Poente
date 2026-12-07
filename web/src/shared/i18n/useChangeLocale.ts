import { useCallback } from 'react';
import { useAuth } from '@/shared/session';
import { applyLocale } from './i18n';
import { setDeviceLocale } from './locale-preference';
import type { AppLocale } from './locales';

/**
 * Switches the interface immediately and remembers the choice on this device; when signed in it
 * also saves it on the account. The returned promise rejects only when that save fails, and the
 * interface keeps the new language either way.
 */
export function useChangeLocale(): (locale: AppLocale) => Promise<void> {
  const { status, updatePreferredLocale } = useAuth();

  return useCallback(
    async (locale: AppLocale) => {
      applyLocale(locale);
      setDeviceLocale(locale);
      if (status === 'authenticated') {
        await updatePreferredLocale(locale);
      }
    },
    [status, updatePreferredLocale],
  );
}
