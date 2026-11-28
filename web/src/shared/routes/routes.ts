export const ROUTES = {
  home: '/',
  login: '/login',
  onboarding: '/onboarding',
  profile: '/profile',
  tripNew: '/trips/new',
  tripDetailsPattern: '/trips/details/:tripId',
  tripDetails: (tripId: string, options?: { activityId?: string; day?: string; view?: string }) => {
    const query = new URLSearchParams();
    if (options?.activityId) query.set('activity', options.activityId);
    if (options?.view) query.set('view', options.view);
    if (options?.day) query.set('day', options.day);
    return `/trips/details/${encodeURIComponent(tripId)}${query.size ? `?${query}` : ''}`;
  },
  tripEditPattern: '/trips/edit/:tripId',
  tripEdit: (tripId: string) => `/trips/edit/${encodeURIComponent(tripId)}`,
  activityNewPattern: '/trips/activities/new/:tripId',
  activityNew: (tripId: string, options?: { date?: string }) =>
    options?.date
      ? `/trips/activities/new/${encodeURIComponent(tripId)}?date=${encodeURIComponent(options.date)}`
      : `/trips/activities/new/${encodeURIComponent(tripId)}`,
  activityEditPattern: '/trips/activities/edit/:tripId/:activityId',
  activityEdit: (tripId: string, activityId: string) =>
    `/trips/activities/edit/${encodeURIComponent(tripId)}/${encodeURIComponent(activityId)}`,
} as const;
