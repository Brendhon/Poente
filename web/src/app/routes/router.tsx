import { Suspense } from 'react';
import { createBrowserRouter } from 'react-router-dom';
import { SignInPage } from '@/features/auth';
import { TripsDashboardPage } from '@/features/trips';
import { AppLayout } from '@/layouts/AppLayout';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { ROUTES } from '@/shared/routes/routes';
import { RequireAuth } from '@/shared/session';
import { Skeleton } from '@/shared/ui';
import { lazyWithRetry } from './lazy-with-retry';

const CreateTripPage = lazyWithRetry(() =>
  import('@/features/trips/pages/CreateTripPage').then((mod) => ({
    default: mod.CreateTripPage,
  })),
);

const TripWorkspacePage = lazyWithRetry(() =>
  import('@/features/trips/pages/TripWorkspacePage').then((mod) => ({
    default: mod.TripWorkspacePage,
  })),
);

const AtlasPage = lazyWithRetry(() =>
  import('@/features/assistant/pages/AtlasPage').then((mod) => ({
    default: mod.AtlasPage,
  })),
);

const AtlasTripLayout = lazyWithRetry(() =>
  import('@/features/assistant/ui/AtlasTripLayout').then((mod) => ({
    default: mod.AtlasTripLayout,
  })),
);

const TripTravelersPage = lazyWithRetry(() =>
  import('@/features/trips/pages/TripTravelersPage').then((mod) => ({
    default: mod.TripTravelersPage,
  })),
);

const TripSettingsPage = lazyWithRetry(() =>
  import('@/features/trips/pages/TripSettingsPage').then((mod) => ({
    default: mod.TripSettingsPage,
  })),
);

const CreateActivityPage = lazyWithRetry(() =>
  import('@/features/trips/pages/CreateActivityPage').then((mod) => ({
    default: mod.CreateActivityPage,
  })),
);

const EditActivityPage = lazyWithRetry(() =>
  import('@/features/trips/pages/EditActivityPage').then((mod) => ({
    default: mod.EditActivityPage,
  })),
);

const OnboardingPage = lazyWithRetry(() =>
  import('@/features/profile/pages/OnboardingPage').then((mod) => ({
    default: mod.OnboardingPage,
  })),
);

const ProfileSettingsPage = lazyWithRetry(() =>
  import('@/features/profile/pages/ProfileSettingsPage').then((mod) => ({
    default: mod.ProfileSettingsPage,
  })),
);

const SavedTravelerFormPage = lazyWithRetry(() =>
  import('@/features/profile/pages/SavedTravelerFormPage').then((mod) => ({
    default: mod.SavedTravelerFormPage,
  })),
);

const TripSharingPage = lazyWithRetry(() =>
  import('@/features/trips/pages/TripSharingPage').then((mod) => ({
    default: mod.TripSharingPage,
  })),
);

const TripCalendarPage = lazyWithRetry(() =>
  import('@/features/trips/pages/TripCalendarPage').then((mod) => ({
    default: mod.TripCalendarPage,
  })),
);

const SharedItineraryPage = lazyWithRetry(() =>
  import('@/features/trips/pages/SharedItineraryPage').then((mod) => ({
    default: mod.SharedItineraryPage,
  })),
);

export const router = createBrowserRouter([
  {
    path: ROUTES.sharedItinerary,
    element: (
      <Suspense
        fallback={
          <div className="min-h-dvh px-4 pt-20">
            <Skeleton className="mx-auto h-48 max-w-3xl" />
          </div>
        }
      >
        <SharedItineraryPage />
      </Suspense>
    ),
  },
  {
    path: ROUTES.login,
    element: <SignInPage />,
  },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { path: ROUTES.home, element: <TripsDashboardPage /> },
          { path: ROUTES.onboarding, element: <OnboardingPage /> },
          { path: ROUTES.profile, element: <ProfileSettingsPage /> },
          { path: ROUTES.savedTravelerNew, element: <SavedTravelerFormPage /> },
          { path: ROUTES.savedTravelerEditPattern, element: <SavedTravelerFormPage /> },
          { path: ROUTES.tripNew, element: <CreateTripPage /> },
          { path: ROUTES.assistant, element: <AtlasPage /> },
          {
            element: <AtlasTripLayout />,
            children: [{ path: ROUTES.tripDetailsPattern, element: <TripWorkspacePage /> }],
          },
          { path: ROUTES.tripSharingPattern, element: <TripSharingPage /> },
          { path: ROUTES.tripCalendarPattern, element: <TripCalendarPage /> },
          { path: ROUTES.tripTravelersPattern, element: <TripTravelersPage /> },
          { path: ROUTES.tripEditPattern, element: <TripSettingsPage /> },
          { path: ROUTES.activityNewPattern, element: <CreateActivityPage /> },
          { path: ROUTES.activityEditPattern, element: <EditActivityPage /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
]);
