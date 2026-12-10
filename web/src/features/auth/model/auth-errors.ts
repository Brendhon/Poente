import { readApiError } from '@/shared/api/error-reader';

export function getSignInErrorKey(error: unknown) {
  const parsed = readApiError(error);

  if (parsed.kind === 'network') {
    return 'errors.network';
  }

  if (parsed.kind === 'api') {
    if (parsed.code === 'INVALID_GOOGLE_TOKEN' || parsed.status === 401) {
      return 'errors.invalidGoogle';
    }
    if (parsed.code === 'VALIDATION_ERROR' || parsed.code === 'INVALID_REQUEST') {
      return 'errors.invalidRequest';
    }
  }

  return 'errors.signIn';
}
