export interface AuthUser {
  id: string;
  email: string;
  name: string;
  pictureUrl: string | null;
}

export interface AuthSession {
  accessToken: string;
  tokenType: string;
  expiresAt: string;
  user: AuthUser;
}

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';
