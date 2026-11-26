export const ROUTES = {
  home: '/',
  login: '/login',
  tripNew: '/trips/new',
  tripEditPattern: '/trips/edit/:tripId',
  tripEdit: (tripId: string) => `/trips/edit/${encodeURIComponent(tripId)}`,
} as const;
