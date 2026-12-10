import { readApiError } from '@/shared/api/error-reader';

export function getProfileLoadErrorKey(error: unknown) {
  const parsed = readApiError(error);

  if (parsed.kind === 'network') {
    return 'errors.network';
  }

  return 'errors.load';
}

export function getProfileSaveErrorKey(error: unknown) {
  const parsed = readApiError(error);

  if (parsed.kind === 'network') {
    return 'errors.saveNetwork';
  }

  if (
    parsed.kind === 'api' &&
    (parsed.code === 'VALIDATION_ERROR' ||
      parsed.code === 'INVALID_REQUEST' ||
      parsed.status === 400)
  ) {
    return 'errors.invalid';
  }

  return 'errors.save';
}

export function getSavedTravelerErrorKey(
  error: unknown,
  fallback: 'loadDescription' | 'saveError' | 'removeError',
) {
  const { kind, status, code } = readApiError(error);
  if (kind === 'network') return 'errors.network';
  if (code === 'SAVED_TRAVELER_NOT_FOUND' || status === 404) return 'savedTravelers.notFound';
  if (
    fallback === 'saveError' &&
    (code === 'VALIDATION_ERROR' || code === 'INVALID_REQUEST' || status === 400)
  ) {
    return 'savedTravelers.invalid';
  }
  return `savedTravelers.${fallback}` as const;
}
