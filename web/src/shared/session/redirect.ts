import { ROUTES } from '@/shared/routes/routes';

export const PUBLIC_ROUTES: readonly string[] = [ROUTES.login, ROUTES.sharedItinerary];

export function isPublicRoute(pathname: string): boolean {
  const normalized = pathname.toLowerCase();
  return PUBLIC_ROUTES.some((route) => normalized === route || normalized.startsWith(`${route}/`));
}

/** Ensures post-login redirects stay on same-origin non-public paths to avoid open redirects and loops. */
export function sanitizeNextPath(raw: string | null | undefined): string {
  if (!raw) {
    return ROUTES.home;
  }

  const candidate = raw.trim();
  if (!candidate.startsWith('/') || candidate.startsWith('//') || candidate.startsWith('/\\')) {
    return ROUTES.home;
  }

  if (/[\r\n\t]/.test(candidate)) {
    return ROUTES.home;
  }

  try {
    const parsed = new URL(candidate, 'https://poente.local');
    if (parsed.origin !== 'https://poente.local' || isPublicRoute(parsed.pathname)) {
      return ROUTES.home;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return ROUTES.home;
  }
}

export function buildLoginPath(nextPath?: string | null): string {
  const safeNext = sanitizeNextPath(nextPath);
  return `${ROUTES.login}?next=${encodeURIComponent(safeNext)}`;
}
