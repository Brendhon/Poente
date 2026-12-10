// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { localStorageKeys } from '@/shared/storage/keys';
import { getDeviceLocale, resolveInitialLocale, setDeviceLocale } from './locale-preference';

afterEach(() => {
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe('locale preference', () => {
  it('follows the browser languages while the device has no explicit choice', () => {
    vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['en-US']);

    expect(getDeviceLocale()).toBeNull();
    expect(resolveInitialLocale()).toBe('en');
  });

  it('prefers the explicit device choice over the browser languages', () => {
    vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['en-US']);
    setDeviceLocale('pt-BR');

    expect(window.localStorage.getItem(localStorageKeys.locale)).toBe('pt-BR');
    expect(resolveInitialLocale()).toBe('pt-BR');
  });

  it('ignores an unsupported stored value', () => {
    window.localStorage.setItem(localStorageKeys.locale, 'fr');

    expect(getDeviceLocale()).toBeNull();
  });
});
