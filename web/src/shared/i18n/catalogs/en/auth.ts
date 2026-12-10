import type { CatalogShape } from '../../catalog-shape';
import type { auth as ptBR } from '../pt-BR/auth';

export const auth = {
  highlights: {
    itineraryTitle: 'A day-by-day itinerary',
    itineraryDescription: 'See where you’re staying, what you’re doing, and when.',
    atlasTitle: 'You decide what to change',
    atlasDescription: 'Atlas suggests changes and waits for your approval.',
    googleTitle: 'Sign in with Google',
    googleDescription: 'Poente creates your account the first time you sign in with Google.',
  },
  heroTitle: 'Plan your trip <em>your way.</em>',
  documentTitle: 'Poente — Trip planner',
  tagline: 'Trip planner',
  heroDescription:
    'Keep itineraries, places, and expenses together, with an AI assistant to help you plan at your own pace.',
  welcome: 'Welcome to Poente',
  signInHint: 'Sign in with your Google account to see and plan your trips.',
  returnHint: 'Sign in to return to the page you were trying to open.',
  checkingSession: 'Checking your session',
  sessionError: {
    title: 'We couldn’t verify your session',
    description: 'Check your connection and try again.',
    signIn: 'Back to sign-in',
  },
  signingIn: 'Signing in…',
  errors: {
    network: 'We couldn’t connect. Check your connection and try again.',
    invalidGoogle: 'We couldn’t verify your Google account. Try signing in again.',
    invalidRequest: 'Google didn’t provide all the information we need. Try again.',
    signIn: 'We couldn’t sign you in. Try again in a moment.',
  },
  google: {
    buttonTitle: 'Sign in with Google',
    loadError: 'We couldn’t load the Google sign-in button.',
    loading: 'Loading Google sign-in',
  },
  preview: {
    tripName: 'Fall on the Atlantic coast',
    tripDescription: 'Alfama viewpoints, walks along the Tagus, and a day trip to Sintra.',
    proposal: 'Atlas · Proposal',
  },
} as const satisfies CatalogShape<typeof ptBR>;
