import type { AppLocale } from '@/shared/i18n/locales';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  pictureUrl: string | null;
  preferredLocale: AppLocale | null;
}

export interface AuthSession {
  accessToken: string;
  tokenType: string;
  expiresAt: string;
  user: AuthUser;
}

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';
