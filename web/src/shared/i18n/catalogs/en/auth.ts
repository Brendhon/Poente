import type { CatalogShape } from '../../catalog-shape';
import type { auth as ptBR } from '../pt-BR/auth';

export const auth = {
  highlights: {
    itineraryTitle: 'An itinerary for each day',
    itineraryDescription: 'See your stays, outings, and schedule in one place.',
    atlasTitle: 'AI suggestions, your call',
    atlasDescription: 'Your assistant suggests changes and applies them with your approval.',
    googleTitle: 'Sign in with Google',
    googleDescription:
      'Your account is created the first time you sign in. You don’t need a new password.',
  },
  heroTitle: 'Plan your trip <em>your way.</em>',
  documentTitle: 'Poente — Trip planner',
  tagline: 'Trip planner',
  heroDescription:
    'Keep itineraries, places, and expenses together, with an AI assistant to help you plan at your own pace.',
  welcome: 'Welcome to Poente',
  signInHint: 'Sign in with your Google account to see and plan your trips.',
  returnHint: 'After you sign in, we’ll take you back to the page you were opening.',
  checkingSession: 'Checking your session',
  sessionError: {
    title: 'We couldn’t verify your session',
    description: 'Check your connection and try again.',
    signIn: 'Go to sign-in',
  },
  signingIn: 'Signing in…',
  errors: {
    network: 'We couldn’t connect. Check your connection and try again.',
    invalidGoogle: 'We couldn’t verify your Google account. Try signing in again.',
    invalidRequest: 'Google didn’t provide all the information we need. Try again.',
    signIn: 'We couldn’t sign you in. Try again in a moment.',
  },
  google: {
    loadError: 'We couldn’t load the Google sign-in button.',
    loading: 'Loading Google sign-in',
  },
  preview: {
    tripName: 'Fall on the Atlantic Coast',
    tripDescription: 'Alfama viewpoints, walks along the Tagus, and a day trip to Sintra.',
    proposal: 'Atlas · Suggested change',
  },
} as const satisfies CatalogShape<typeof ptBR>;
