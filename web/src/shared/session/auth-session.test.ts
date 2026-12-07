// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { localStorageKeys } from '@/shared/storage/keys';
import { clearAuthSession, getAccessToken, getCachedUser, saveAuthSession } from './auth-session';

afterEach(() => {
  window.localStorage.clear();
});

describe('auth-session', () => {
  it('saves and reads access token and cached user', () => {
    const user = {
      id: '550e8400-e29b-41d4-a716-446655440000',
      email: 'ana@example.com',
      name: 'Ana Silva',
      pictureUrl: 'https://lh3.googleusercontent.com/a/example',
      preferredLocale: null,
    };

    saveAuthSession('session-jwt', user);

    expect(getAccessToken()).toBe('session-jwt');
    expect(getCachedUser()).toEqual(user);
  });

  it('returns null safely when cached user JSON is corrupted or incomplete', () => {
    window.localStorage.setItem(localStorageKeys.user, '{not-valid-json');
    expect(getCachedUser()).toBeNull();

    window.localStorage.setItem(localStorageKeys.user, JSON.stringify({ id: 'only-id' }));
    expect(getCachedUser()).toBeNull();
  });

  it('reads a user cached before the language field existed as having no preference', () => {
    const legacy = { id: 'u-1', email: 'ana@example.com', name: 'Ana Silva', pictureUrl: null };
    window.localStorage.setItem(localStorageKeys.user, JSON.stringify(legacy));
    expect(getCachedUser()).toEqual({ ...legacy, preferredLocale: null });

    window.localStorage.setItem(
      localStorageKeys.user,
      JSON.stringify({ ...legacy, preferredLocale: 'en' }),
    );
    expect(getCachedUser()?.preferredLocale).toBe('en');

    window.localStorage.setItem(
      localStorageKeys.user,
      JSON.stringify({ ...legacy, preferredLocale: 'es' }),
    );
    expect(getCachedUser()).toEqual({ ...legacy, preferredLocale: null });
  });

  it('keeps the device language on sign-out', () => {
    window.localStorage.setItem(localStorageKeys.locale, 'en');
    saveAuthSession('session-jwt', {
      id: 'u-1',
      email: 'ana@example.com',
      name: 'Ana Silva',
      pictureUrl: null,
      preferredLocale: 'en',
    });

    clearAuthSession();

    expect(window.localStorage.getItem(localStorageKeys.locale)).toBe('en');
  });

  it('clears only user-scoped session keys and preserves unrelated preferences', () => {
    window.localStorage.setItem('poente:theme', 'dark');
    saveAuthSession('session-jwt', {
      id: 'u-1',
      email: 'ana@example.com',
      name: 'Ana Silva',
      pictureUrl: null,
      preferredLocale: null,
    });

    clearAuthSession();

    expect(getAccessToken()).toBeNull();
    expect(getCachedUser()).toBeNull();
    expect(window.localStorage.getItem('poente:theme')).toBe('dark');
  });
});
