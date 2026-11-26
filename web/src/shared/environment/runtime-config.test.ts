import { describe, expect, it } from 'vitest';
import { parseRuntimeConfig } from './runtime-config';

describe('parseRuntimeConfig', () => {
  it('accepts a valid apiBaseUrl and trims trailing slashes', () => {
    const config = parseRuntimeConfig({ apiBaseUrl: 'https://api.afora.app///' });
    expect(config).toEqual({ apiBaseUrl: 'https://api.afora.app' });
  });

  it('rejects missing or invalid apiBaseUrl', () => {
    expect(() => parseRuntimeConfig({})).toThrow(/Invalid \/environment\.json/);
    expect(() => parseRuntimeConfig({ apiBaseUrl: 'not-a-url' })).toThrow(
      /Invalid \/environment\.json/,
    );
  });
});
