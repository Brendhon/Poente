import { describe, expect, it } from 'vitest';
import { buildLoginPath, isPublicRoute, sanitizeNextPath } from './redirect';

describe('session redirect helpers', () => {
  it('identifies public routes case-insensitively', () => {
    expect(isPublicRoute('/login')).toBe(true);
    expect(isPublicRoute('/LOGIN')).toBe(true);
    expect(isPublicRoute('/login/callback')).toBe(true);
    expect(isPublicRoute('/')).toBe(false);
    expect(isPublicRoute('/trips/details/123')).toBe(false);
  });

  it('preserves valid same-origin paths including query and hash', () => {
    expect(sanitizeNextPath('/trips/details/42?tab=itinerary#day-2')).toBe(
      '/trips/details/42?tab=itinerary#day-2',
    );
    expect(sanitizeNextPath('/')).toBe('/');
  });

  it('rejects external URLs, protocol-relative paths, control characters, and login loops', () => {
    expect(sanitizeNextPath(null)).toBe('/');
    expect(sanitizeNextPath('')).toBe('/');
    expect(sanitizeNextPath('https://evil.example.com/phish')).toBe('/');
    expect(sanitizeNextPath('//evil.example.com/phish')).toBe('/');
    expect(sanitizeNextPath('/\\evil.example.com')).toBe('/');
    expect(sanitizeNextPath('/trips\nSet-Cookie: a=b')).toBe('/');
    expect(sanitizeNextPath('/login')).toBe('/');
    expect(sanitizeNextPath('/LOGIN?next=/trips')).toBe('/');
  });

  it('builds /login URL with encoded sanitized next parameter', () => {
    expect(buildLoginPath('/trips/details/42?tab=notes')).toBe(
      '/login?next=%2Ftrips%2Fdetails%2F42%3Ftab%3Dnotes',
    );
    expect(buildLoginPath('https://evil.example.com')).toBe('/login?next=%2F');
  });
});
