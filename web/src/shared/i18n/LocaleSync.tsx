import { useEffect, useRef } from 'react';
import { useAuth } from '@/shared/session';
import { applyLocale, getActiveLocale } from './i18n';
import { setDeviceLocale } from './locale-preference';
import { resolveSignedInLocale } from './locale-sync';

/** Aligns the interface language with the signed-in account; renders nothing. */
export function LocaleSync() {
  const { status, user, updatePreferredLocale } = useAuth();
  const filledUserIdRef = useRef<string | null>(null);
  const accountLocale = user?.preferredLocale ?? null;
  const userId = user?.id ?? null;

  useEffect(() => {
    if (status !== 'authenticated' || !userId) {
      return;
    }
    const decision = resolveSignedInLocale(accountLocale, getActiveLocale());
    applyLocale(decision.apply);
    if (!decision.persist) {
      setDeviceLocale(decision.apply);
      return;
    }
    // One attempt per session; a failure is retried on the next sign-in.
    if (filledUserIdRef.current === userId) {
      return;
    }
    filledUserIdRef.current = userId;
    updatePreferredLocale(decision.persist).catch(() => undefined);
  }, [status, userId, accountLocale, updatePreferredLocale]);

  return null;
}
