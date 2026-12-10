import type { CatalogShape } from '../../catalog-shape';
import type { common as ptBRCommon } from '../pt-BR/common';

export const common = {
  deck: {
    region: 'Options suggested by Atlas',
    card: 'Option {{index}} of {{total}}',
    position: '{{index}} of {{total}}',
    keep: 'Keep',
    chosen: 'Chosen',
    discard: 'Discard',
    back: 'Previous option',
    send: 'Send picks ({{count}})',
    picked_one: 'You picked {{count}} option',
    picked_other: 'You picked {{count}} options',
    none: 'No option picked. Review the options or ask Atlas for others.',
    review: 'Review',
  },
  lodging: {
    distance: '{{distance}} km from the search point in a straight line',
    overlap:
      'Another stay overlaps these dates. Check whether you want to keep both in the itinerary.',
    source: 'Prices checked on trivago',
    current: 'Checked {{time}}. Confirm the final price on the booking site.',
    previous: 'Previous quote from {{time}}',
    adults_one: '{{count}} adult',
    adults_other: '{{count}} adults',
    children_one: '{{count}} child',
    children_other: '{{count}} children',
    rooms_one: '{{count}} room',
    rooms_other: '{{count}} rooms',
    stay: '{{amount}} for the stay',
    night: '{{amount}} per night',
    open: 'View offer on trivago',
    newTab: '(opens in a new tab)',
    rating_one: 'Rated {{rating}} · {{formattedCount}} review',
    rating_other: 'Rated {{rating}} · {{formattedCount}} reviews',
    stars_one: '{{count}} star',
    stars_other: '{{count}} stars',
    photo: 'Photo of {{name}}',
    region: 'Stays found on trivago',
    refresh: 'Refresh prices',
  },
  language: {
    label: 'Language',
    description: 'Choose the language of the Poente interface. The change applies to this account.',
    saved: 'Language changed to {{language}}.',
    saveError: "We couldn't save the language to your account.",
    retry: 'Try again',
  },
  actions: {
    retry: 'Try again',
    confirm: 'Confirm',
    cancel: 'Cancel',
    close: 'Close',
    back: 'Previous',
    next: 'Next',
    edit: 'Edit',
    remove: 'Remove',
    keepEditing: 'Keep editing',
    leaveWithoutSaving: 'Leave without saving',
    clearFilters: 'Clear filters',
  },
  shell: {
    accountMenu: 'Account menu for {{name}}',
    profile: 'Profile settings',
    loadingProfile: 'Loading profile',
    skipToMain: 'Skip to main content',
    signOut: 'Sign out',
    loadingPage: 'Loading page',
  },
  notFound: {
    documentTitle: 'Page not found · Poente',
    title: 'Page not found',
    description: 'This page may have moved or no longer exists.',
    home: 'Back to home',
  },
  choiceMenu: {
    selection: '{{label}}: {{selection}}',
  },
  form: {
    review: 'Review the fields below',
  },
  unsaved: {
    title: 'Discard unsaved changes?',
    description: 'You have unsaved changes. If you leave now, you’ll lose them.',
  },
  wakeup: {
    starting: 'Starting the server…',
    loading: 'Loading your itineraries…',
    almostReady: 'Almost ready…',
    title: 'Getting Poente ready…',
    description:
      'The server goes to sleep when it’s idle. It usually takes about 15 seconds to wake up. You can stay on this page.',
    timeout: 'The server took too long to respond',
    timeoutDescription:
      'We couldn’t connect. Check your connection and try again in a few seconds.',
  },
  feedback: {
    error: {
      title: 'We couldn’t load the data',
      description: 'Check your connection and try again.',
    },
    empty: {
      title: 'Nothing here yet',
      description: 'Add your first item to start organizing your trip.',
    },
    'no-matches': {
      title: 'No results found',
      description: 'No items match your current filters.',
    },
  },
} as const satisfies CatalogShape<typeof ptBRCommon>;
