import { describe, expect, it } from 'vitest';
import { parseRuntimeConfig } from './runtime-config';

describe('parseRuntimeConfig', () => {
  it('accepts valid apiBaseUrl and googleClientId and normalizes values', () => {
    const config = parseRuntimeConfig({
      apiBaseUrl: 'https://api.afora.app///',
      googleClientId: '  client-123.apps.googleusercontent.com  ',
    });
    expect(config).toEqual({
      apiBaseUrl: 'https://api.afora.app',
      googleClientId: 'client-123.apps.googleusercontent.com',
    });
  });

  it('rejects missing or invalid apiBaseUrl', () => {
    expect(() => parseRuntimeConfig({ googleClientId: 'client-123' })).toThrow(
      /Invalid \/environment\.json/,
    );
    expect(() =>
      parseRuntimeConfig({ apiBaseUrl: 'not-a-url', googleClientId: 'client-123' }),
    ).toThrow(/Invalid \/environment\.json/);
  });

  it('rejects missing or blank googleClientId', () => {
    expect(() => parseRuntimeConfig({ apiBaseUrl: 'https://api.afora.app' })).toThrow(
      /Invalid \/environment\.json/,
    );
    expect(() =>
      parseRuntimeConfig({ apiBaseUrl: 'https://api.afora.app', googleClientId: '   ' }),
    ).toThrow(/Invalid \/environment\.json/);
  });
});
