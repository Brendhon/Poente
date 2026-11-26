export interface SafeStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function createSafeStorage(resolver: () => Storage | null): SafeStorage {
  return {
    getItem(key) {
      try {
        return resolver()?.getItem(key) ?? null;
      } catch {
        return null;
      }
    },
    setItem(key, value) {
      try {
        resolver()?.setItem(key, value);
      } catch {
        // Storage may be unavailable in restricted contexts; fail quietly.
      }
    },
    removeItem(key) {
      try {
        resolver()?.removeItem(key);
      } catch {
        // Ignore storage errors on cleanup.
      }
    },
  };
}

export const appLocalStorage = createSafeStorage(() =>
  typeof window !== 'undefined' ? window.localStorage : null,
);

export const appSessionStorage = createSafeStorage(() =>
  typeof window !== 'undefined' ? window.sessionStorage : null,
);
