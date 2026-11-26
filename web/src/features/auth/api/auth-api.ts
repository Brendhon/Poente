import { apiClient } from '@/shared/api/http-client';
import type { AuthSession } from '@/shared/session';

export interface GoogleSignInPayload {
  idToken: string;
}

export async function signInWithGoogle(idToken: string): Promise<AuthSession> {
  const { data } = await apiClient.post<AuthSession>('/auth/google', {
    idToken,
  } satisfies GoogleSignInPayload);
  return data;
}
