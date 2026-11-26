import { readApiError } from '@/shared/api/error-reader';

export function getSignInErrorMessage(error: unknown): string {
  const parsed = readApiError(error);

  if (parsed.kind === 'network') {
    return 'Não conseguimos conectar. Confira sua internet e tente de novo.';
  }

  if (parsed.kind === 'api') {
    if (parsed.code === 'INVALID_GOOGLE_TOKEN' || parsed.status === 401) {
      return 'Não conseguimos confirmar sua conta Google. Tente entrar de novo.';
    }
    if (parsed.code === 'VALIDATION_ERROR' || parsed.code === 'INVALID_REQUEST') {
      return 'O Google não enviou todas as informações necessárias. Tente de novo.';
    }
  }

  return 'Não conseguimos fazer seu login agora. Tente de novo em instantes.';
}
