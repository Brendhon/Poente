import { readApiError } from '@/shared/api/error-reader';

export function getSignInErrorMessage(error: unknown): string {
  const parsed = readApiError(error);

  if (parsed.kind === 'network') {
    return 'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.';
  }

  if (parsed.kind === 'api') {
    if (parsed.code === 'INVALID_GOOGLE_TOKEN' || parsed.status === 401) {
      return 'Não foi possível validar sua conta Google. Tente entrar novamente.';
    }
    if (parsed.code === 'VALIDATION_ERROR' || parsed.code === 'INVALID_REQUEST') {
      return 'A resposta de autenticação do Google veio incompleta. Tente novamente.';
    }
  }

  return 'Não foi possível iniciar sua sessão agora. Tente novamente em instantes.';
}
