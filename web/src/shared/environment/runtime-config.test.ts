import { afterEach, describe, expect, it, vi } from 'vitest';
import { getRuntimeConfig, parseRuntimeConfig } from './runtime-config';

describe('parseRuntimeConfig', () => {
  it('accepts valid VITE_* URLs and client ID and trims and normalizes values', () => {
    const config = parseRuntimeConfig({
      VITE_APP_URL: '  https://poente.example.com///  ',
      VITE_API_BASE_URL: '  https://api.poente.example.com///  ',
      VITE_GOOGLE_CLIENT_ID: '  client-123.apps.googleusercontent.com  ',
    });
    expect(config).toEqual({
      appUrl: 'https://poente.example.com',
      apiBaseUrl: 'https://api.poente.example.com',
      googleClientId: 'client-123.apps.googleusercontent.com',
    });
  });

  it('rejects missing, invalid, or non-HTTP(S) VITE_APP_URL', () => {
    expect(() =>
      parseRuntimeConfig({
        VITE_API_BASE_URL: 'https://api.poente.example.com',
        VITE_GOOGLE_CLIENT_ID: 'client-123',
      }),
    ).toThrow(/Invalid build environment/);
    expect(() =>
      parseRuntimeConfig({
        VITE_APP_URL: 'not-a-url',
        VITE_API_BASE_URL: 'https://api.poente.example.com',
        VITE_GOOGLE_CLIENT_ID: 'client-123',
      }),
    ).toThrow(/Invalid build environment/);
    expect(() =>
      parseRuntimeConfig({
        VITE_APP_URL: 'ftp://poente.example.com',
        VITE_API_BASE_URL: 'https://api.poente.example.com',
        VITE_GOOGLE_CLIENT_ID: 'client-123',
      }),
    ).toThrow(/Invalid build environment/);
  });

  it('rejects missing, invalid, or non-HTTP(S) VITE_API_BASE_URL', () => {
    expect(() =>
      parseRuntimeConfig({
        VITE_APP_URL: 'https://poente.example.com',
        VITE_GOOGLE_CLIENT_ID: 'client-123',
      }),
    ).toThrow(/Invalid build environment/);
    expect(() =>
      parseRuntimeConfig({
        VITE_APP_URL: 'https://poente.example.com',
        VITE_API_BASE_URL: 'not-a-url',
        VITE_GOOGLE_CLIENT_ID: 'client-123',
      }),
    ).toThrow(/Invalid build environment/);
    expect(() =>
      parseRuntimeConfig({
        VITE_APP_URL: 'https://poente.example.com',
        VITE_API_BASE_URL: 'javascript:alert(1)',
        VITE_GOOGLE_CLIENT_ID: 'client-123',
      }),
    ).toThrow(/Invalid build environment/);
  });

  it('rejects missing or blank VITE_GOOGLE_CLIENT_ID', () => {
    expect(() =>
      parseRuntimeConfig({
        VITE_APP_URL: 'https://poente.example.com',
        VITE_API_BASE_URL: 'https://api.poente.example.com',
      }),
    ).toThrow(/Invalid build environment/);
    expect(() =>
      parseRuntimeConfig({
        VITE_APP_URL: 'https://poente.example.com',
        VITE_API_BASE_URL: 'https://api.poente.example.com',
        VITE_GOOGLE_CLIENT_ID: '   ',
      }),
    ).toThrow(/Invalid build environment/);
  });
});

describe('getRuntimeConfig', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('reads from import.meta.env lazily and caches the parsed config', async () => {
    vi.resetModules();
    vi.stubEnv('VITE_APP_URL', 'https://poente.example.com/');
    vi.stubEnv('VITE_API_BASE_URL', 'https://api.poente.example.com/');
    vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'client-xyz');

    const mod = await import('./runtime-config');
    const first = mod.getRuntimeConfig();
    expect(first).toEqual({
      appUrl: 'https://poente.example.com',
      apiBaseUrl: 'https://api.poente.example.com',
      googleClientId: 'client-xyz',
    });

    vi.stubEnv('VITE_API_BASE_URL', 'https://other.poente.example.com');
    expect(mod.getRuntimeConfig()).toBe(first);
    expect(typeof getRuntimeConfig).toBe('function');
  });
});
