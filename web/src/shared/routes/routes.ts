/** Search params the trip workspace shares with the Atlas panel. */
export const ATLAS_PARAMS = {
  open: 'atlas',
  focusDate: 'focusDate',
  focusActivity: 'focusActivity',
} as const;

export const ROUTES = {
  home: '/',
  login: '/login',
  onboarding: '/onboarding',
  profile: '/profile',
  savedTravelerNew: '/profile/saved-travelers/new',
  savedTravelerEditPattern: '/profile/saved-travelers/edit/:travelerId',
  savedTravelerEdit: (id: string) => `/profile/saved-travelers/edit/${encodeURIComponent(id)}`,
  tripNew: '/trips/new',
  tripDetailsPattern: '/trips/details/:tripId',
  tripSharingPattern: '/trips/sharing/:tripId',
  tripSharing: (id: string) => `/trips/sharing/${encodeURIComponent(id)}`,
  tripCalendarPattern: '/trips/calendar/:tripId',
  tripCalendar: (id: string) => `/trips/calendar/${encodeURIComponent(id)}`,
  sharedItinerary: '/itinerary',
  assistant: '/assistant',
  tripDetails: (
    tripId: string,
    options?: {
      activityId?: string;
      day?: string;
      view?: string;
      atlas?: boolean;
      focusDate?: string;
      focusActivity?: string;
    },
  ) => {
    const query = new URLSearchParams();
    if (options?.activityId) query.set('activity', options.activityId);
    if (options?.view) query.set('view', options.view);
    if (options?.day) query.set('day', options.day);
    if (options?.atlas) query.set(ATLAS_PARAMS.open, '1');
    if (options?.focusDate) query.set(ATLAS_PARAMS.focusDate, options.focusDate);
    if (options?.focusActivity) query.set(ATLAS_PARAMS.focusActivity, options.focusActivity);
    return `/trips/details/${encodeURIComponent(tripId)}${query.size ? `?${query}` : ''}`;
  },
  tripTravelersPattern: '/trips/travelers/:tripId',
  tripTravelers: (tripId: string) => `/trips/travelers/${encodeURIComponent(tripId)}`,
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
