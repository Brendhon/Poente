import type { AppLocale } from './locales';

export interface SignedInLocaleDecision {
  /** Language to apply to the interface. */
  apply: AppLocale;
  /** Language to save on the account, or `null` when the account already has one. */
  persist: AppLocale | null;
}

/**
 * After sign-in a set account language wins over the device; an account without one adopts the
 * language currently active on this device.
 */
export function resolveSignedInLocale(
  accountLocale: AppLocale | null,
  activeLocale: AppLocale,
): SignedInLocaleDecision {
  if (accountLocale) {
    return { apply: accountLocale, persist: null };
  }
  return { apply: activeLocale, persist: activeLocale };
}
